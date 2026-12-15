import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './helpers.ts'

// S27: laki_consult's agent in the wrapper sandbox (wrapBox.ts consultBox), read only: its own workspace read, not Laki's
// data folder (daemon.json: the daemon's token), not another workspace's or its project's checkout; a key it read is
// redacted before it's kept or answered; consultList is an agent's own workspace's only (rpcGates' OWN_READS). The real
// sandbox-exec on a Mac (bubblewrap on Linux when it's there; none: the reads aren't checked)
test("S27: a consult reads its own workspace only, its answer redacted; consultList is an agent's own workspace's", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, kind: 'shell', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, kind: 'shell', name: 'two' })
  const key = 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123'
  writeFileSync(join(one.path, 'mine.txt'), `hello ${key}\n`)
  writeFileSync(join(two.path, 'theirs.txt'), 'theirs\n')
  writeFileSync(join(rig.repo, 'main.txt'), 'main\n')
  // Linux with no bubblewrap (a container): a pass-through one, as bot-powers' (the reads aren't checked there)
  if (process.platform === 'linux') writeFileSync(join(rig.home, 'bin', 'bwrap'), '#!/bin/sh\n[ "$1" = --args ] && shift 2\nexec "$@"\n', { mode: 0o755 })
  const boxed = await rig.rpc('tabNew', { ws: one.id, preset: 'claude', sandbox: true, perm: '' })
  const from = { ws: one.id, tab: boxed.id }
  const cat = async (f: string) => String((await rig.rpc('tabConsult', { ws: one.id, prompt: `cat ${f}`, from })).answer)
  const mine = await cat(join(one.path, 'mine.txt'))
  assert.match(mine, /^hello /, 'its own workspace: read')
  assert.ok(!mine.includes(key), 'the key it read: redacted in the answer')
  if (process.platform === 'darwin') {
    for (const f of [join(rig.data, 'daemon.json'), join(two.path, 'theirs.txt'), join(rig.repo, 'main.txt')]) assert.match(await cat(f), /^refused E/, f)
  }
  const kept = readFileSync(join(rig.data, 'consults', `${one.id}.json`), 'utf8')
  assert.ok(kept.includes('hello') && !kept.includes(key), 'kept redacted')
  // consultList: another workspace's agent can't read these; its own can, and the window
  const other = await rig.rpc('tabNew', { ws: two.id, preset: 'claude' })
  await assert.rejects(rig.rpc('consultList', { ws: one.id, from: { ws: two.id, tab: other.id } }), /its own workspace's/)
  assert.ok((await rig.rpc('consultList', { ws: one.id, from })).length >= 1)
  assert.ok((await rig.rpc('consultList', { ws: one.id })).length >= 1)
})

// S34: in No project, whose folder (in Laki's data folder) holds every one of its workspaces'
test("S34: a consult in No project reads its own folder, never another's there", async t => {
  const rig = await fresh(t)
  if (process.platform === 'linux') writeFileSync(join(rig.home, 'bin', 'bwrap'), `#!/bin/sh\ntr '\\0' '\\n' <&3 > '${rig.home}/bwrap.args'\n[ "$1" = --args ] && shift 2\nexec "$@"\n`, { mode: 0o755 })
  const one = await rig.rpc('wsNew', { project: ':none', preset: 'shell', prompt: 'one idea' })
  const two = await rig.rpc('wsNew', { project: ':none', preset: 'shell', prompt: 'two ideas' })
  writeFileSync(join(one.path, 'mine.txt'), 'hello from one\n')
  writeFileSync(join(two.path, 'secret.txt'), 'fake words\n')
  const boxed = await rig.rpc('tabNew', { ws: one.id, preset: 'claude', sandbox: true, perm: '' })
  const cat = async (f: string) => String((await rig.rpc('tabConsult', { ws: one.id, prompt: `cat ${f}`, from: { ws: one.id, tab: boxed.id } })).answer)
  assert.match(await cat(join(one.path, 'mine.txt')), /^hello from one/)
  if (process.platform === 'darwin') assert.match(await cat(join(two.path, 'secret.txt')), /^refused E/)
  else assert.ok(!readFileSync(join(rig.home, 'bwrap.args'), 'utf8').split('\n').includes(join(rig.data, 'scratch')), 'no tmpfs over the folder its own is in')
})

// fail closed: no OS sandbox here, a sandboxed agent's consult is refused (it would read outside its own); the user's runs
test("S27: with no OS sandbox, a sandboxed agent's consult is refused; the user's still runs", async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_NO_SANDBOX_EXEC: '1' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, kind: 'shell', name: 'one' })
  const boxed = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', sandbox: true, perm: '' })
  await assert.rejects(rig.rpc('tabConsult', { ws: ws.id, prompt: 'side: x', from: { ws: ws.id, tab: boxed.id } }), /a sandboxed agent can't consult another agent here: no OS sandbox/)
  assert.match((await rig.rpc('tabConsult', { ws: ws.id, prompt: 'side: x' })).answer, /^Answer from p-session/)
})

test("--schema: a consult's JSON checked, one follow-up naming what was wrong; --quiet prints it alone, exit 1 when it still doesn't match", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'q' })
  const file = join(rig.home, 'answer.schema.json')
  writeFileSync(file, JSON.stringify({ type: 'object', required: ['n'], properties: { n: { type: 'integer', minimum: 1 }, tags: { type: 'array', items: { type: 'string' } } }, additionalProperties: false }))
  const r = await rig.cli('consult', ws.id, '--schema', file, '--quiet', 'json: how many?')
  assert.equal(r.code, 0, r.err)
  assert.deepEqual(JSON.parse(r.out), { n: 9, tags: ['a'] })
  assert.equal(r.err.trim(), '') // --quiet: the JSON alone
  const loud = await rig.cli('consult', ws.id, '--schema', file, 'json: how many?')
  assert.match(loud.err, /first answer didn't match \(\$\.n: integer expected, got string\)/)
  const bad = await rig.cli('consult', ws.id, '--schema', file, 'jsonbad: how many?')
  assert.equal(bad.code, 1)
  assert.match(bad.err, /doesn't match the schema.*\$\.n: integer expected, got string/)
  writeFileSync(file, '[1]')
  assert.match((await rig.cli('consult', ws.id, '--schema', file, 'json')).err, /a JSON object/)
})
