// F87: a dev server's port held by something else: who, and nothing started; the user's ways on (daemon/portBusy.ts)
import assert from 'node:assert/strict'
import { type ChildProcess, spawn } from 'node:child_process'
import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fresh, onFreePort, until } from './helpers.ts'

const SERVE = (port: string) => `require('net').createServer(() => {}).listen(${port}, '127.0.0.1', () => console.log('up'))`
async function server(t: TestContext, port: number): Promise<ChildProcess> {
  const p = spawn(process.execPath, ['-e', SERVE(String(port))], { stdio: ['ignore', 'pipe', 'ignore'] })
  t.after(() => p.kill('SIGKILL'))
  await new Promise(ok => p.stdout!.once('data', ok))
  return p
}

test("F87: the workspace's port held: who, and no tab; --anyway starts; its own dev tab restarts; a look that fails starts it; moved or stopped by the user alone", async t => {
  const rig = await fresh(t, { config: { run: `node -e "${SERVE('process.env.PORT')}"` } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await onFreePort(rig, p.id, { preset: 'none', name: 'one' })
  const devs = async (id = ws.id) => (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === id && x.kind === 'dev')
  const by = await server(t, ws.port)
  const { busy } = await rig.rpc('run', { ws: ws.id })
  assert.deepEqual([busy.port, busy.pid, busy.ws, busy.next > ws.port], [ws.port, by.pid, undefined, true])
  assert.equal((await devs()).length, 0)
  const cli = await rig.cli('run', ws.id)
  assert.deepEqual([cli.code, /Not started: :\d+ is held by \S+ \(pid \d+\), not started by Laki\. Free it, or: laki run \S+ --anyway/.test(cli.err)], [1, true])
  await assert.rejects(rig.rpc('runPort', { ws: ws.id, how: 'stop' }), /not started by Laki: stop it yourself/)
  const agent = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await assert.rejects(rig.rpc('runPort', { ws: ws.id, how: 'move', from: { ws: ws.id, tab: agent.id } }), /move a workspace's port/)
  const on = await rig.cli('run', ws.id, '--anyway')
  assert.equal(on.code, 0, on.err)
  assert.equal((await devs()).length, 1)

  // moved: its port from now on, and its server there; run again: its own tab, no question
  const moved = await rig.rpc('runPort', { ws: ws.id, how: 'move' })
  assert.equal(moved.kind, 'dev')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).port, busy.next)
  await until(async () => /up/.test(await rig.screen((await devs())[0].id)), 'its server')
  assert.equal((await rig.rpc('run', { ws: ws.id })).kind, 'dev', 'Restart')
  await until(async () => /up/.test(await rig.screen((await devs())[0].id)), 'its server again')

  // another workspace's tab on it: named, and stopped there (the first port, free in Laki again, is this one's)
  by.kill('SIGKILL')
  await new Promise(ok => by.once('exit', ok))
  const two = await onFreePort(rig, p.id, { preset: 'none', name: 'two' })
  const sh = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell' })
  await rig.rpc('send', { target: sh.id, text: `node -e "${SERVE(String(two.port))}"` })
  await until(async () => /^up/m.test(await rig.screen(sh.id)), 'a server on its port')
  const { busy: held } = await rig.rpc('run', { ws: two.id, script: 'run' })
  assert.deepEqual([held.ws, held.wsName, held.tab], [ws.id, 'one', sh.name])
  // one Recording mode hides isn't named
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  const { busy: veiled } = await rig.rpc('run', { ws: two.id })
  assert.deepEqual([veiled.ws, veiled.wsName, veiled.tab], ['private', 'a private workspace', undefined])
  await rig.rpc('settingsSet', { recording: false })
  assert.equal((await rig.rpc('runPort', { ws: two.id, how: 'stop' })).kind, 'dev')
  await until(async () => /up/.test(await rig.screen((await devs(two.id))[0].id)), 'on its port')

  // its dev tab up, its port a program's outside it (docker compose's is Docker's): Restart asks nothing
  await rig.rpc('projectSet', { id: p.id, config: { run: 'sleep 60' } })
  const four = await onFreePort(rig, p.id, { preset: 'none', name: 'four' })
  assert.equal((await rig.rpc('run', { ws: four.id })).kind, 'dev')
  await server(t, four.port)
  assert.equal((await rig.rpc('run', { ws: four.id })).kind, 'dev', 'Restart')

  // lsof that fails says nothing of the port
  const three = await onFreePort(rig, p.id, { preset: 'none', name: 'three' })
  await server(t, three.port)
  writeFileSync(join(rig.home, 'bin', 'lsof'), '#!/bin/sh\nexit 2\n')
  chmodSync(join(rig.home, 'bin', 'lsof'), 0o755)
  assert.equal((await rig.rpc('run', { ws: three.id })).kind, 'dev')
})
