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
  // as a tab's laki ask calls: the daemon reads who calls (from)
  const as = (tab: string) => ((m: string, p: any = {}) => rig.rpc(m, { ...p, from: { ws: ws.id, tab } })) as typeof rig.rpc
  const said = await askAgent(as(a.id), b.id, 'is the build done?', a.id, 1)
  assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} ms`)
  assert.match(said, new RegExp(`^\\(${b.id} is waiting for the user.*your question is queued, not started`))
  assert.doesNotMatch(said, /ask again/)
  assert.equal((await rig.rpc('askNow', { tab: b.id })).status, 'waiting')
  // its ask is gone once it returned: a new one from B to A is no cycle
  assert.deepEqual(await as(b.id)('askWait', { target: a.id, on: true }), { ok: true, tab: a.id })
  assert.deepEqual(await rig.rpc('askWait', { target: a.id, on: true }), { ok: true }, 'not an agent: nothing waits')
  // A asks B while B waits on A: refused before anything is sent
  await assert.rejects(askAgent(as(a.id), b.id, 'and you?', a.id, 1), /^Error: a cycle: it waits on your answer already/)
  await as(b.id)('askWait', { on: false })
  // Recording mode: a private workspace's tab is none to another workspace's agent
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'other' })
  const o = await until(() => rig.tab(other.id), 'its agent')
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(rig.rpc('askNow', { tab: b.id, from: { ws: other.id, tab: o.id } }), new RegExp(`no workspace ${b.id}`))
  assert.equal((await rig.rpc('askNow', { tab: b.id, from: { ws: ws.id, tab: a.id } })).status, 'waiting', 'its own workspace: as before')
  assert.deepEqual(await rig.rpc('askNow', { tab: 'nope' }), { gone: true })
})

// A73: the target waits for the user: with the question still in its queue, said so; once it took it up, never "ask again"
test('laki ask: a waiting target says queued, not started, or started and do not ask again', async () => {
  const run = (queued: boolean) => {
    let sent = ''
    const rpc = (async (m: string, p: any = {}) => {
      if (m === 'state') return { tabs: [{ id: 'me', kind: 'agent', name: 'lead', workspace: 'w' }, { id: 'b', kind: 'agent', name: 'helper', workspace: 'w' }], workspaces: [{ id: 'w', name: 'w' }] }
      if (m === 'askWait') return { ok: true }
      if (m === 'send') return (sent = p.text), { tab: 'b', sent: !queued }
      if (m === 'viewTick') return { seq: 1 }
      if (m === 'askNow') return { status: 'waiting', ask: 'Bash: npm test', queue: queued ? [sent] : [] }
      throw new Error(m)
    }) as any
    return askAgent(rpc, 'b', 'and the tests?', 'me', 1)
  }
  const q = await run(true)
  assert.equal(q, '(b is waiting for the user: Bash: npm test; your question is queued, not started: laki screen b)')
  const took = await run(false)
  assert.equal(took, '(b started on your question and now waits for the user: Bash: npm test; do not ask again: laki screen b)')
  for (const said of [q, took]) assert.doesNotMatch(said, /ask again later|laki ask again/)
})
