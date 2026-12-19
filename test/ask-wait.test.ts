// A65: laki ask returns at once when its target waits for the user; a question that would close a cycle is refused
// before anything is sent; the target is read alone (askNow) as the view moves
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { askAgent } from '../src/shared/tools.ts'
import { fresh, until } from './helpers.ts'

test('laki ask: a target waiting for a permission answers within 3 s with its question; A asks B while B asks A: a cycle', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'asks' })
  const a = await until(() => rig.tab(ws.id), 'its agent')
  const b = await rig.rpc('tabNew', { ws: ws.id, kind: 'agent', preset: 'claude', name: 'helper' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === b.id)?.status === 'idle', 'the helper idle')
  await rig.rpc('hook', { tab: b.id, state: 'waiting', payload: { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm -rf build' } } })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === b.id)?.status === 'waiting', 'it waits')
  const t0 = Date.now()
  const said = await askAgent(rig.rpc, b.id, 'is the build done?', a.id, 1)
  assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} ms`)
  assert.match(said, new RegExp(`^\\(${b.id} is waiting for the user.*your question is queued for it`))
  assert.equal((await rig.rpc('askNow', { tab: b.id })).status, 'waiting')
  // its ask is gone once it returned: a new one from B to A is no cycle
  assert.deepEqual(await rig.rpc('askWait', { asker: b.id, target: a.id, on: true }), { ok: true, tab: a.id })
  // A asks B while B waits on A: refused before anything is sent
  await assert.rejects(askAgent(rig.rpc, b.id, 'and you?', a.id, 1), /^Error: a cycle: it waits on your answer already/)
  await rig.rpc('askWait', { asker: b.id, on: false })
  assert.deepEqual(await rig.rpc('askNow', { tab: 'nope' }), { gone: true })
})
