import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { consultDraft } from '../src/shared/fence.ts'
import { fresh, until } from './helpers.ts'

// S27's sandbox hides a Mac's Keychain (R60): the rest sign in with a key
const KEY = { ANTHROPIC_API_KEY: 'fake-secret' }

// S27: laki_consult's agent in the wrapper sandbox (wrapBox.ts consultBox), read only: its own workspace read, not Laki's
// data folder (daemon.json: the daemon's token), not another workspace's or its project's checkout; a key it read is
// redacted before it's kept or answered; consultList is an agent's own workspace's only (rpcGates' OWN_READS). The real
// sandbox-exec on a Mac (bubblewrap on Linux when it's there; none: the reads aren't checked)
test("S27: a consult reads its own workspace only, its answer redacted; consultList is an agent's own workspace's", async t => {
  const rig = await fresh(t, { env: KEY })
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

// R60: that sandbox hides the Keychain, where claude keeps its sign-in: the account's setup-token, by a sentinel through
// Laki's proxy (claudeProxy.ts), or a key of the env's; neither: refused before it starts
test('R60: a sandboxed consult on claude signs in with the setup-token or a key of yours; with neither it says so, claude never started', { skip: process.platform !== 'darwin' && 'a Mac\'s Keychain' }, async t => {
  const seen: string[] = []
  const api = createServer((q, r) => (seen.push(String(q.headers.authorization)), q.resume().on('end', () => r.end('{"ok":true}'))))
  await new Promise<void>(ok => api.listen(0, '127.0.0.1', ok))
  t.after(() => api.close())
  const rig = await fresh(t, { env: { LAKI_TEST_ANTHROPIC_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`, ANTHROPIC_API_KEY: '' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, kind: 'shell', name: 'one' })
  const runs = () => (existsSync(join(rig.home, 'fake.log')) ? rig.fakeLog() : []).filter(l => l.bin === 'claude' && l.args[0] === '-p')
  const ask = (prompt: string) => rig.rpc('tabConsult', { ws: ws.id, preset: 'claude', prompt })
  await assert.rejects(ask('side: x'), /^Error: Sandboxed consult cannot read macOS Keychain\. Add a setup-token in Settings > Agents & profiles \(claude setup-token\) or use laki ask\.$/)
  assert.equal(runs().length, 0, 'claude never started')

  const token = 'sk-ant-fake-token-for-tests-only'
  const saved = async () => (await rig.rpc('accounts')).find((a: any) => a.agent === 'claude').boxToken
  assert.equal(await saved(), false)
  await assert.rejects(rig.rpc('accountToken', { account: 'home', token: 'nope' }), /claude setup-token prints one/)
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await assert.rejects(rig.rpc('accountToken', { account: 'home', token, from: { ws: ws.id, tab: tab.id } }), /sign-in token/)
  await rig.rpc('accountToken', { account: 'home', token })
  assert.equal(await saved(), true)
  assert.equal((await ask('upstream please')).answer, '200 {"ok":true}', 'through the proxy')
  assert.deepEqual(seen, [`Bearer ${token}`], 'the real token only upstream')
  const run = runs().at(-1)
  assert.match(run.env.CLAUDE_CODE_OAUTH_TOKEN, /^sk-ant-oat01-laki-/)
  for (const x of [run, await rig.rpc('state'), await rig.rpc('accounts'), await rig.rpc('consultList', { ws: ws.id }), readFileSync(join(rig.data, 'state.json'), 'utf8'), await rig.rpc('log', {}).catch(() => '')]) assert.ok(!JSON.stringify(x).includes(token), 'nowhere else')

  // a key in your env outranks it: as it is, no proxy
  await rig.rpc('accountToken', { account: 'home', token: '' })
  await rig.rpc('settingsSet', { env: { ANTHROPIC_API_KEY: 'fake-secret' } })
  assert.match((await ask('side: x')).answer, /^Answer from p-session/)
  assert.deepEqual([runs().at(-1).env.ANTHROPIC_API_KEY, runs().at(-1).env.CLAUDE_CODE_OAUTH_TOKEN], ['fake-secret', undefined])
})

// S34: in No project, whose folder (in Laki's data folder) holds every one of its workspaces'
test("S34: a consult in No project reads its own folder, never another's there", async t => {
  const rig = await fresh(t, { env: KEY })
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
  const rig = await fresh(t, { env: KEY })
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
  // A80: kept with what its schema made of it: counts, none of its words
  const kept = await rig.rpc('consultList', { ws: ws.id })
  assert.deepEqual(kept.map((c: any) => [c.ok, c.schema]), [[true, { tries: 2, failed: 1 }], [true, { tries: 2, failed: 0 }], [true, { tries: 2, failed: 0 }]])
  writeFileSync(file, '[1]')
  assert.match((await rig.cli('consult', ws.id, '--schema', file, 'json')).err, /a JSON object/)
})

// R61: fetch gave up after 300 s with no answer begun; the CLI's calls go over node:http, ended by the caller's time alone
test('R61: a slow answer comes whole past any limit of fetch; its own limit says how long; an abort closes the socket', async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-rpc-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const closed: string[] = []
  const api = createServer((q, r) => {
    let b = ''
    q.on('data', d => (b += d)).on('end', () => {
      const m = JSON.parse(b).method
      r.on('close', () => r.writableEnded || closed.push(m))
      if (m === 'ping') setTimeout(() => r.end(JSON.stringify({ result: 'pong' })), 700)
    })
  })
  await new Promise<void>(ok => api.listen(0, '127.0.0.1', ok))
  t.after(() => (api.closeAllConnections(), api.close()))
  writeFileSync(join(home, 'daemon.json'), JSON.stringify({ pid: process.pid, port: (api.address() as AddressInfo).port, token: 'fake-secret' }))
  const run = (code: string) => new Promise<string>(ok => {
    const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', `globalThis.fetch = () => { throw new Error('fetch used') }\nconst { rpc } = await import(${JSON.stringify(join(import.meta.dirname, '../src/shared/conn.ts'))})\n${code}`], { env: { ...process.env, LAKI_HOME: home, LAKI_TAB_TOKEN: '', LAKI_TAB: '' } })
    let out = ''
    p.stdout.on('data', d => (out += d)), p.stderr.on('data', d => (out += d))
    p.on('exit', () => ok(out.trim()))
  })
  assert.equal(await run("console.log(await rpc('ping', {}, 5000))"), 'pong')
  assert.equal(await run("await rpc('tabConsult', {}, 300).catch(e => console.log(e.message))"), "timed out after 0.3 s: Laki's daemon hadn't answered tabConsult yet")
  assert.equal(await run("const c = new AbortController(); setTimeout(() => c.abort(new Error('my own end')), 200); await rpc('alertShow', {}, 5000, c.signal).catch(e => console.log(e.message))"), 'my own end')
  await until(() => closed.includes('tabConsult') && closed.includes('alertShow'), 'their sockets closed')
})

// X38: a consult at work, as it goes: consult.progress to the windows (its files, a path each, never what's in them),
// laki consult's line by its key, Info's live row and Stop; stdout the answer alone; an agent that says nothing: its seconds
test('X38: a consult says what it reads as it goes; stdout stays the answer; Stop ends it', async t => {
  const rig = await fresh(t, { env: KEY })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, kind: 'shell', name: 'one' })
  for (const f of ['a.ts', 'b.ts', 'c.ts']) writeFileSync(join(ws.path, f), `secret: ghp_${'x1Y2'.repeat(9)}\n`)
  const c = await rig.connect()
  t.after(() => c.close())
  const key = 'k-test-1'
  const asked = rig.rpc('tabConsult', { ws: ws.id, prompt: 'files a.ts b.ts c.ts', progressKey: key })
  const mid = await until(async () => (x => x.files >= 1 && x)(await rig.rpc('consultProgress', { key })), 'a file read')
  assert.equal(mid.step, 'Read')
  const live = (await rig.rpc('consultList', { ws: ws.id }))[0]
  assert.deepEqual([live.live, live.files >= 1, /^Read [abc]\.ts$/.test(live.step)], [true, true, true])
  const r = await asked
  assert.equal(r.answer, 'Read 3 files.')
  assert.deepEqual(await rig.rpc('consultProgress', { key }), { done: true })
  const ev = c.events.filter((e: any) => e.ev === 'consult.progress' && e.ws === ws.id)
  assert.ok(ev.some((e: any) => e.step === 'Read' && /^[abc]\.ts$/.test(e.file)), JSON.stringify(ev)) // whichever: twice a second at most, the fake reads one each 400 ms
  assert.ok(!JSON.stringify(ev).includes('ghp_'), 'a path, never what is in it')
  assert.equal((await rig.rpc('consultList', { ws: ws.id }))[0].live, undefined, 'kept as done')

  // laki consult in a pipe: stdout the answer alone
  const out = await rig.cli('consult', ws.id, 'files a.ts')
  assert.equal(out.out, 'Read 1 files.\n', out.err)

  // Stop: the one at work ends, kept as stopped
  const slow = rig.rpc('tabConsult', { ws: ws.id, prompt: 'slow down' }).catch((e: Error) => e)
  const id = (await until(async () => (await rig.rpc('consultList', { ws: ws.id })).find((x: any) => x.live), 'at work')).id
  await assert.rejects(rig.rpc('consultStop', { id, from: { ws: ws.id, tab: (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).id } }), /stop a consult/)
  await rig.rpc('consultStop', { id })
  assert.ok((await slow) instanceof Error)
  assert.equal((await rig.rpc('consultList', { ws: ws.id })).find((x: any) => x.id === id).error, 'stopped')
})

test('X38 stepsOf: claude tool calls by their path in the folder; codex items; anything else none', async () => {
  const { stepsOf } = await import('../src/daemon/ai.ts')
  const tool = (name: string, input: object) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'hm' }, { type: 'tool_use', name, input }] } })
  assert.deepEqual(stepsOf(tool('Read', { file_path: '/w/src/a.ts' }), 'claude', '/w'), [{ step: 'Read', file: 'src/a.ts' }])
  assert.deepEqual(stepsOf(tool('Read', { file_path: '/etc/hosts' }), 'claude', '/w'), [{ step: 'Read', file: 'hosts' }], 'outside: its name alone')
  assert.deepEqual(stepsOf(tool('Grep', { pattern: 'TODO' }), 'claude', '/w'), [{ step: 'Grep', file: 'TODO' }])
  assert.deepEqual(stepsOf(JSON.stringify({ type: 'item.started', item: { type: 'command_execution', command: 'cat .env' } }), 'codex'), [{ step: 'reading' }], 'a command: never its words')
  assert.deepEqual(stepsOf('not json', 'claude'), [])
  assert.deepEqual(stepsOf(JSON.stringify({ type: 'result', result: 'x' }), 'claude'), [])
})

// A56: Council: two other profiles read the plan, each in one read-only call (no tool to edit with: claude's --tools ''),
// three lines joined from their replies; one profile alone: refused
test('A56: council: two other profiles, read-only calls (no tools), three lines; fewer than two others: refused', async t => {
  const { councilJoin } = await import('../src/daemon/verify.ts')
  assert.deepEqual(councilJoin([{ name: 'a', text: 'agree: small steps\ndisagree: no tests\nchange: add one' }, { name: 'b', text: '**Agree:** fine\n- change: rename it' }, { name: 'c', error: 'off' }]), {
    agree: 'small steps (a) · fine (b)',
    disagree: 'no tests (a)',
    change: 'add one (a) · rename it (b)',
  })
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { presets: [{ name: 'claude', agent: 'claude' }, { name: 'second', agent: 'claude' }, { name: 'third', agent: 'claude' }] })
  const r = await rig.rpc('council', { prompt: 'Add a dark mode toggle to settings', preset: 'claude' })
  assert.deepEqual(r.said.map((s: { name: string; text?: string }) => [s.name, !!s.text]), [['second', true], ['third', true]])
  const calls = readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(x => x.bin === 'claude' && x.args?.at(-1)?.startsWith('The plan:'))
  assert.equal(calls.length, 2)
  for (const c of calls) {
    assert.equal(c.args[c.args.indexOf('--tools') + 1], '', 'no tools at all')
    assert.ok(!c.args.some((a: string) => /^--(allowedTools|dangerously-skip-permissions|permission-mode|mcp-config)$/.test(a)), c.args.join(' '))
  }
  await rig.rpc('settingsSet', { presets: [{ name: 'claude', agent: 'claude' }, { name: 'second', agent: 'claude' }] })
  await assert.rejects(rig.rpc('council', { prompt: 'x', preset: 'claude' }), /two other Claude or Codex profiles/)
})

test('A80: consultDraft says how much of a long answer it cut', () => {
  const of = (n: number) => consultDraft({ preset: 'codex', prompt: 'why?', answer: 'x'.repeat(n) })
  assert.match(of(12_000), /\n```\nCut: its first 8,000 characters of 12,000 /)
  assert.ok(!of(8000).includes('Cut:') && of(8000).endsWith('\n\nGo on from it: '))
})
