// C2: a sandboxed claude's ask to run one command outside its sandbox (Bash's dangerouslyDisableSandbox): Allow this
// command once answers that ask with its Yes (the tab stays in its sandbox, nothing restarts); Restart without sandbox
// still takes the tab out of it. Both the user's alone: never an agent's, never a phone at Answer only
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { ANSWER_OK, REMOTE_NO } from '../src/daemon/gates.ts'
import { fresh, until } from './helpers.ts'

test('sandbox: Allow this command once answers its ask, the tab stays in its sandbox and nothing restarts; Restart without sandbox still takes it out; neither from an agent or a phone at Answer only', async t => {
  for (const m of ['tabBoxOnce', 'tabUnbox']) assert.ok(REMOTE_NO.has(m) && !ANSWER_OK.has(m), `${m}: no phone`)
  const rig = await fresh(t, { env: { LAKI_ANSWER_HOLD_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const tab = (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', sandbox: true })).id
  const started = () => (existsSync(rig.env.FAKE_LOG) ? rig.fakeLog().filter(l => l.bin === 'claude') : [])
  const screen = () => rig.rpc('screen', { target: tab }) as Promise<string>
  const view = async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === tab)
  await until(async () => /> $/m.test(await screen()), 'the fake claude up')
  assert.equal(started().length, 1)
  await assert.rejects(rig.rpc('tabBoxOnce', { tab }), /isn't asking to run a command outside its sandbox/)
  await rig.rpc('send', { target: tab, text: 'menu' })
  await until(async () => (await view())?.ask, 'its menu')
  await rig.rpc('hook', { tab, state: 'waiting', payload: { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'curl x.dev', dangerouslyDisableSandbox: true } } })
  assert.deepEqual((await view()).boxed, { cmd: 'curl x.dev', why: 'it asks to run it outside the sandbox', ask: true })
  await assert.rejects(rig.rpc('tabBoxOnce', { tab, from: { ws: ws.id, tab } }), /an agent can't run a command outside its sandbox/)
  // S66: another ask in the same turn, not the sandbox's: the card's command goes with it, its Yes never answers this one
  await rig.rpc('hook', { tab, state: 'waiting', payload: { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'git push' } } })
  assert.equal((await view()).boxed, undefined)
  await assert.rejects(rig.rpc('tabBoxOnce', { tab }), /isn't asking to run a command outside its sandbox/)
  await rig.rpc('hook', { tab, state: 'waiting', payload: { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'curl x.dev', dangerouslyDisableSandbox: true } } })
  assert.deepEqual(await rig.rpc('tabBoxOnce', { tab }), { picked: 'Yes' })
  await until(async () => /picked: Yes/.test(await screen()), 'its Yes taken')
  const after = await view()
  assert.deepEqual([after.sandbox, after.boxed], [true, undefined], 'still in its sandbox')
  assert.equal(started().length, 1, 'nothing restarted')
  assert.match(rig.out, /allowed once outside it: curl x\.dev/, 'in the log')
  // the restart: still there, still the user's
  assert.deepEqual(await rig.rpc('tabUnbox', { tab }), { restarted: true })
  assert.equal((await view()).sandbox, false)
  await until(() => started().length === 2, 'started again, out of its sandbox')
  assert.match(rig.out, /restarted without its sandbox/, 'in the log')
})
