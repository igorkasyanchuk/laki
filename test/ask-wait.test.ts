// A65: laki ask returns at once when its target waits for the user; a question that would close a cycle is refused
// before anything is sent; the target is read alone (askNow) as the view moves
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { askJson, type Schema } from '../src/shared/jsonSchema.ts'
import { askAgent, askFor, tools, waitSaid, waitTabs } from '../src/shared/tools.ts'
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
  assert.equal((await as(b.id)('askWait', { target: a.id, on: true })).tab, a.id)
  assert.deepEqual(await rig.rpc('askWait', { target: a.id, on: true }), { ok: true }, 'not an agent: nothing waits')
  // A asks B while B waits on A: refused before anything is sent
  await assert.rejects(askAgent(as(a.id), b.id, 'and you?', a.id, 1), /^Error: a cycle: it waits on your answer already/)
  await as(b.id)('askWait', { on: false })
  // A284, A287: from a terminal: --schema ends with where the question is (exit 2), and laki wait at once, two queued behind the ask
  const schema = join(rig.data, 'ok.schema.json')
  writeFileSync(schema, JSON.stringify({ type: 'object', required: ['ok'] }))
  const quiet = await rig.cli('ask', b.id, 'Done?', '--schema', schema, '--quiet')
  assert.deepEqual([quiet.code, quiet.out.trim()], [2, ''])
  assert.match(quiet.err, /is waiting for the user/)
  const json = await rig.cli('ask', b.id, 'Done now?', '--schema', schema, '--json')
  assert.deepEqual([json.code, JSON.parse(json.out).state], [2, 'queued'])
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === b.id).queue.filter((q: string) => /didn't match/.test(q)).length, 0, 'no follow-up')
  const w0 = Date.now()
  const wait = await rig.cli('wait', `${ws.id}/${b.id}`, '--timeout', '20m')
  assert.ok(wait.code === 2 && Date.now() - w0 < 15_000, `${wait.code} in ${Date.now() - w0} ms`)
  assert.match(wait.out, /waiting: .*\(\d queued after it\)/)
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

test('A286: the same words as the answer before are an answer: known by when its turn ended, however quick; with no such time, never the old answer', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '20' } }) // a turn quicker than a look
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'same' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await until(async () => (await rig.tab(ws.id)).status === 'idle' && /> $/m.test(await rig.screen(tab.id)), 'up')
  const ask = () => askFor(rig.rpc as never, tab.id, 'are the tests green?', undefined, 1)
  const one = await ask()
  assert.ok(one.said && !one.state, JSON.stringify(one))
  const t0 = Date.now()
  assert.deepEqual(await ask(), one, 'the same words, an answer again')
  assert.ok(Date.now() - t0 < 30_000, 'at once, not at its time limit')
  // the end of a turn under way before the question is typed in isn't its answer
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'mine' } })
  const late = ask()
  await until(async () => (await rig.tab(ws.id)).queue?.length === 1, 'queued behind it')
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { hook_event_name: 'Stop', last_assistant_message: 'theirs' } })
  assert.equal((await late).said, one.said, 'its own, not the one under way')
  // an agent whose turns end with no words of their own: an unchanged last answer is never handed back
  let look = 0
  const rpc = (async (m: string) => (m === 'state' ? { tabs: [{ id: 'b', kind: 'agent', name: 'grok', workspace: 'w', last: 'old' }], workspaces: [{ id: 'w' }] } : m === 'send' ? { tab: 'b', sent: true } : m === 'viewTick' ? { seq: 1 } : m === 'askNow' ? { status: look++ ? 'idle' : 'running', last: 'old', went: { last: 'old' } } : null)) as never
  assert.deepEqual(await askFor(rpc, 'b', 'and now?', undefined, 1), { said: '(no reply text came back: laki screen b shows it)', state: 'silent' })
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

test("A285: every open question of a tab counts for a cycle: the end of one leaves the others; through a third too; an end with no id clears all; one past its time holds nobody", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'asks' })
  const a = (await until(() => rig.tab(ws.id), 'its agent') as any).id
  const [b, c] = [(await rig.rpc('tabNew', { ws: ws.id, kind: 'agent', preset: 'claude', name: 'b' })).id, (await rig.rpc('tabNew', { ws: ws.id, kind: 'agent', preset: 'claude', name: 'c' })).id]
  const ask = (tab: string, target: string) => rig.rpc('askWait', { target, on: true, from: { ws: ws.id, tab } })
  const over = (tab: string, id?: string) => rig.rpc('askWait', { on: false, id, from: { ws: ws.id, tab } })
  const cycle = (tab: string, target: string) => assert.rejects(ask(tab, target), /a cycle: it waits on your answer already/)
  const [ab, ac] = [await ask(a, b), await ask(a, c)]
  await cycle(b, a)
  // one that fails as it's sent (no such tab) ends none of the others
  await assert.rejects(askAgent(((m: string, x: object) => rig.rpc(m, { ...x, from: { ws: ws.id, tab: a } })) as any, `${ws.id}/none`, 'and you?', a, 1), /no tab none/)
  await cycle(b, a)
  await over(a, ac.id)
  await cycle(b, a)
  await over(a, ab.id)
  const ba = await ask(b, a)
  await over(b, ba.id)
  // A, B, C, A
  await ask(a, b)
  await ask(b, c)
  await cycle(c, a)
  await over(b) // an older laki: no id
  await over(c, (await ask(c, a)).id)
  await ask(a, c)
  await over(a)
  await ask(c, a)
})

test("A284: --schema checks the agent's words alone: a question that waits is sent once, a wrong answer twice, a wait on the follow-up no third", async () => {
  const schema = { type: 'object', required: ['ok'] } as unknown as Schema
  const run = (turns: { status: string; last?: string; queued?: boolean }[]) => {
    const sent: string[] = []
    const rpc = (async (m: string, p: any = {}) => {
      if (m === 'state') return { tabs: [{ id: 'b', kind: 'agent', name: 'helper', workspace: 'w', last: sent.length ? turns[sent.length - 1].last : undefined }], workspaces: [{ id: 'w', name: 'w' }] }
      if (m === 'send') return sent.push(p.text), { tab: 'b' }
      if (m === 'viewTick') return { seq: 1 }
      if (m === 'askNow') return (x => ({ status: x.status, last: x.last, ask: 'Bash: npm test', queue: x.queued ? [sent.at(-1)] : [], went: x.queued ? null : { last: undefined } }))(turns[sent.length - 1])
      throw new Error(m)
    }) as any
    const answer = async (q: string) => (r => (r.state ? Promise.reject(new Error(`state ${r.state}`)) : r.said))(await askFor(rpc, 'b', q, undefined, 1))
    return askJson(answer, 'Done?', schema).then(r => ({ sent: sent.length, r }), (e: Error) => ({ sent: sent.length, e: e.message }))
  }
  assert.deepEqual(await run([{ status: 'waiting', queued: true }]), { sent: 1, e: 'state queued' })
  assert.deepEqual(await run([{ status: 'waiting' }]), { sent: 1, e: 'state started' })
  assert.equal((await run([{ status: 'idle', last: 'yes' }, { status: 'idle', last: '{"ok":true}' }]) as any).sent, 2)
  assert.deepEqual(await run([{ status: 'idle', last: 'yes' }, { status: 'waiting' }]), { sent: 2, e: 'state started' })
})

test('A287: one that asks the user ends laki wait whatever is queued behind it; an idle one with a queue still works; stuck is not asking', async () => {
  const tab = (id: string, o: object) => ({ id, kind: 'agent', name: id, workspace: 'w', status: 'idle', ...o })
  const run = async (...tabs: object[]) => {
    const r = await waitTabs((async () => ({ workspaces: [{ id: 'w', name: 'w' }], tabs })) as any, ['w'], 30, 10)
    return [r.timedOut, r.tabs.map(x => [x.status, x.queued]), waitSaid(r)]
  }
  const asks = tab('a', { status: 'waiting', ask: { tool: 'Bash', what: 'npm publish' }, queue: ['x', 'y'] })
  assert.deepEqual(await run(asks), [false, [['waiting', 2]], 'w/a waits for the user'])
  assert.equal((await run(asks, tab('b', { status: 'running' })))[0], true, 'another one works: on')
  assert.deepEqual(await run(tab('b', { queue: ['x'] })), [true, [['running', undefined]], 'still running: call laki_wait again'])
  const stuck = tab('c', { status: 'running', stuck: { why: 'its limit', next: 'wait' } })
  assert.deepEqual(await run(stuck), [false, [['stuck', undefined]], 'w/c is stuck: its line says why'])
  assert.deepEqual((await run(stuck, asks))[2], 'w/a waits for the user; w/c is stuck')
  assert.equal((await run(tab('d', {})))[2], 'all idle')
})

test('A292: laki wait @name: that agent alone, the tab it was at first; closed: said; unknown: refused; with a workspace beside it', async () => {
  const tab = (id: string, o: object = {}) => ({ id, kind: 'agent', name: id, workspace: 'w', status: 'idle', ...o })
  const run = async (targets: string[], ...looks: object[][]) => {
    let n = 0
    const rpc = async () => ({ workspaces: [{ id: 'w', name: 'w' }, { id: 'web', name: 'web' }], tabs: looks[Math.min(n++, looks.length - 1)] })
    const r = await waitTabs(rpc as never, targets, looks.length > 1 ? 1700 : 60, 10) // the first look comes 1.5 s in
    return [r.timedOut, r.tabs.map(x => `${x.ws}/${x.tab} ${x.status}`), waitSaid(r)]
  }
  const busy = tab('b', { status: 'running' })
  assert.deepEqual(await run(['@Review'], [tab('a', { alias: 'review' }), busy]), [false, ['w/a idle'], 'all idle'], 'the other one runs on')
  assert.deepEqual(await run(['@review'], [tab('a', { alias: 'review', status: 'running' }), tab('b')], [tab('a', { status: 'running' }), tab('b', { alias: 'review' })], [tab('a', { status: 'waiting' }), tab('b', { alias: 'review' })]), [false, ['w/a waiting'], 'w/a waits for the user'], 'its name went to another tab')
  assert.deepEqual(await run(['@review', 'web'], [tab('a', { alias: 'review', status: 'running' }), tab('c', { workspace: 'web', status: 'running' })], [tab('c', { workspace: 'web', status: 'running' })]), [false, ['web/c running', 'w/a closed'], 'w/@review was closed: wait again for the others'])
  const gone = [tab('a', { alias: 'review', status: 'running' }), tab('c', { workspace: 'web', status: 'running' })]
  assert.equal((await run(['@review', 'web'], gone, [tab('c', { workspace: 'web', status: 'waiting' })]))[2], 'w/@review was closed; web/c waits for the user', 'who asks is said too')
  assert.equal((await run(['@review'], gone, []))[2], 'w/@review was closed', 'no others to wait for')
  assert.deepEqual(await run(['@review', 'web'], [tab('a', { alias: 'review' }), tab('c', { workspace: 'web' })]), [false, ['w/a idle', 'web/c idle'], 'all idle'])
  await assert.rejects(run(['@nobody'], [tab('a')]), /no agent is named @nobody \(laki agents lists the names\)/)
})

test('A291: laki_ask_bot: a busy bot says queued, one that takes too long goes on, and neither is to be asked again', async () => {
  let asks = 0
  const run = (answer: () => Promise<unknown>) => tools((async (m: string) => (m === 'state' ? { bots: [{ id: 'b1', name: 'Planner' }] } : m === 'botAsk' ? (asks++, answer()) : null)) as never, 'w').find(x => x.name === 'laki_ask_bot')!.run
  const said = await run(async () => ({ queued: 2 }))({ bot: 'planner', question: 'is it done?' })
  assert.match(String(said), /^Queued in Planner's chat \(2 waiting\).*Do not ask again: .*laki bot chat "Planner"/)
  const late = await run(() => new Promise(() => {}))({ bot: 'b1', question: 'and now?', wait_minutes: 0.1 })
  assert.match(String(late), /^Planner has not answered in 0\.1 minutes and goes on\. Do not ask again/)
  assert.equal(asks, 2)
  await assert.rejects(run(async () => ({ text: 'x' }))({ bot: 'Planner', question: ' ' }), /what to ask it/)
})
