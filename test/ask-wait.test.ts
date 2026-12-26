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

// R155: a question queued behind a turn of the user's, taken out of the queue: that turn's answer is never its own
test("laki ask: a question taken out of its target's queue, or changed there, ends as no answer, never with the turn under way's; one delivered gets its own; one moved in the queue too", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'busy' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await until(async () => (await rig.tab(ws.id)).status === 'idle' && /> $/m.test(await rig.screen(tab.id)), 'up')
  const hook = (state: string, payload: object) => rig.rpc('hook', { tab: tab.id, state, payload })
  const now = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  const work = () => hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'mine' })
  const end = (last: string) => hook('done', { hook_event_name: 'Stop', last_assistant_message: last })
  const ask = (q: string) => askAgent(rig.rpc as never, tab.id, q, undefined, 1).then(r => r, (e: Error) => `error: ${e.message}`)
  const seen = async (n: number) => until(async () => (q => q?.length === n && q)((await now()).queue), `${n} queued`)
  for (const how of ['removed', 'changed'] as const) {
    await work()
    const a = ask(`hush: is it ${how}?`)
    const q = await seen(1)
    await new Promise(r => setTimeout(r, 1200)) // it looked once
    await rig.rpc('queueSet', { tab: tab.id, queue: how === 'removed' ? [] : ['hush: something else'], was: q })
    assert.match(await a, /^error: your question to .* was taken out of its queue, or changed there, before its agent got it/)
    await rig.rpc('queueClear', { target: tab.id })
    await end(`USERS-${how}`)
  }
  // delivered as the turn ends, moved behind another first: its own answer, not that turn's
  await work()
  await rig.rpc('send', { target: tab.id, text: 'hush: first', whenIdle: true })
  const a = ask('hush: and this one?')
  const q = await seen(2)
  await rig.rpc('queueSet', { tab: tab.id, queue: [q[1], q[0]], was: q, places: [1, 0] })
  await end('USERS-3')
  await until(async () => (await now()).queue?.length === 1, 'typed in')
  assert.match(await a, /^answer: [\s\S]*hush: and this one\?$/, "its own (the fake agent answers with its prompt), not the user's turn's")
  // an agent's, with what its send takes out (a zero-width space, a no-break one): still its own question, not one taken out
  await until(async () => (await now()).status === 'idle', 'free')
  const by = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  const as = (m: string, q: object) => rig.rpc(m, { ...q, from: { ws: ws.id, tab: by.id } })
  const b = await askAgent(as as never, tab.id, 'hush: is\u00a0it 10\u202fMB\u200b?', by.id, 1).then(r => r, (e: Error) => `error: ${e.message}`)
  assert.doesNotMatch(b, /^error: your question/)
  assert.match(b, /is it 10 MB\?/)
})

test("R183: a question typed in before a restart is known to have gone after it, not taken for one taken out of the queue", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'asks' })
  const a = await until(() => rig.tab(ws.id), 'its agent')
  const b = await rig.rpc('tabNew', { ws: ws.id, kind: 'agent', preset: 'claude', name: 'helper' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === b.id)?.status === 'idle', 'the helper idle')
  const as = (m: string, q: object) => rig.rpc(m, { ...q, from: { ws: ws.id, tab: a.id } })
  await as('askWait', { target: b.id, on: true, minutes: 5 })
  const after = Date.now()
  await rig.rpc('send', { target: b.id, text: 'hush: is it done?', whenIdle: true })
  await until(async () => (await as('askNow', { tab: b.id, text: 'hush: is it done?', after })).went, 'typed in')
  await rig.stop()
  await rig.start()
  assert.ok((await as('askNow', { tab: b.id, text: 'hush: is it done?', after })).went, 'after a restart too')
  assert.equal((await as('askNow', { tab: b.id, text: 'never sent', after })).went, null)
  assert.equal(JSON.stringify(await rig.rpc('state')).includes('"asked"'), false, 'not in the view')
})
