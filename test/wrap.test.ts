// P0, S12: a tab's start's keys (LAKI_HOOK, LAKI_TAB_TOKEN) are files of its own in Laki's data folder, never its
// environment, which any process of yours reads (ps eww, sysctl's KERN_PROCARGS2: no Seatbelt rule stops it). Its hooks
// still deliver with them; a wrapped (sandbox-exec) tab reads its own and no sibling's
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test("a tab's keys: 0600 files, not in its env (ps eww); its hooks deliver; a wrapped tab's profile reads its own, no sibling's", { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const rig = await fresh(t)
  const args = join(rig.home, 'sandbox-exec.args')
  writeFileSync(join(rig.home, 'bin', 'sandbox-exec'), `#!/bin/sh\nprintf '%s\\0' "$@" > '${args}'\nwhile [ $# -gt 0 ]; do case "$1" in -p|-D|-f) shift 2;; *) break;; esac; done\nexec "$@"\n`, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // a plain claude tab: its turn's hooks come with the key from its file
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hello', name: 'plain' })
  const tab = (await until(() => rig.tab(ws.id))).id
  await until(async () => (await rig.tab(ws.id)).done, 'its turn ended: the hook delivered', 15000)
  const keys = join(rig.data, 'tabkeys', tab)
  const hook = readFileSync(join(keys, 'hook'), 'utf8')
  const token = readFileSync(join(keys, 'token'), 'utf8')
  for (const f of ['hook', 'token']) assert.equal(statSync(join(keys, f)).mode & 0o777, 0o600, f)
  assert.equal(token.length, 64)
  // its processes' env as ps reads it: the files' paths, never the keys
  const ps = execFileSync('ps', ['eww', '-A', '-o', 'command='], { encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(l => l.includes(`LAKI_TAB=${tab} `))
  assert.ok(ps.length, "its agent's process is there to read")
  assert.ok(ps.every(l => l.includes(`LAKI_TAB_TOKEN_FILE=${join(keys, 'token')}`) && !l.includes(token) && !l.includes(hook) && !/ LAKI_(HOOK|TAB_TOKEN)=/.test(l)), ps.join('\n').slice(0, 400))
  // a wrapped one beside it: its profile reads its own keys, not the plain tab's (real sandbox-exec, the profile as Laki made it)
  await rig.rpc('presetSave', { name: 'gem-box', add: true, set: { agent: 'gemini', wrap: true } })
  const boxed = await rig.rpc('wsNew', { project: p.id, preset: 'gem-box', prompt: 'hello', name: 'boxed' })
  const bt = (await until(() => rig.tab(boxed.id))).id
  await until(() => existsSync(args) && readFileSync(args, 'utf8').includes('(version 1)'), 'its profile')
  const said = readFileSync(args, 'utf8').split('\0')
  const at = said.indexOf('/bin/sh')
  const cat = (f: string) => spawnSync('/usr/bin/sandbox-exec', [...said.slice(0, at), '/bin/cat', f], { encoding: 'utf8' })
  assert.equal(cat(join(rig.data, 'tabkeys', bt, 'token')).status, 0, 'its own')
  const other = cat(join(keys, 'token'))
  assert.notEqual(other.status, 0)
  assert.match(other.stderr, /Operation not permitted/)
  // gone with its tab
  await rig.rpc('tabClose', { id: tab })
  await until(() => !existsSync(keys), 'its keys gone with it')
})
