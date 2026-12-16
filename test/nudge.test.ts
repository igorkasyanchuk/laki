// the nudge (daemon/nudge.ts, shared/todos.ts): an agent that ends its turn with its own to-dos open is told once
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { asksYou, nudgeSaid, nudgeText, planWaits, type TabPlan } from '../src/shared/todos.ts'
import { fresh, sleep, until } from './helpers.ts'

const plan = (...items: string[]): TabPlan => ({ items: items.map(t => (t.startsWith('✓') ? { text: t.slice(1), state: 'done' as const } : { text: t, state: 'todo' as const })) })

test('the nudge: its words, what an item waits on, an answer that asks you', () => {
  const p = plan('✓Read', 'Fix the total.', 'Run the tests')
  assert.equal(nudgeText(p), 'To-dos (Laki): you stopped with 2 of 3 to-dos open: Fix the total; Run the tests. Finish them, or say what each one waits on.')
  assert.equal(nudgeSaid(nudgeText(p)), '2 of 3 to-dos open')
  assert.equal(nudgeSaid('to-dos (Laki)? no'), undefined)
  assert.match(nudgeText(plan(...'abcdefg')), /: a; b; c; d; e; and 2 more\. Finish/)
  for (const t of ['Merge (waits on CI)', 'Wait for the review', 'Deploy until #123 merges', 'Ship once CI is green', 'Blocked by the API team', 'Pick a name: your choice', 'Release after the PR is approved']) assert.equal(planWaits(plan('✓Read', t)), true, t)
  for (const t of ['Fix the waiting state', 'Add an until helper', 'Show a pending badge', 'Run the tests', 'Clean up after the run']) assert.equal(planWaits(plan(t)), false, t)
  assert.equal(planWaits(plan('✓Wait for CI', 'Merge')), false, 'done: no wait')
  for (const t of ['Two ways.\n\nWhich one do you want?', 'Done so far. Let me know how to go on.', 'Want me to update the docs too?**', 'CI is running.\n\nI’m waiting for it to finish.']) assert.equal(asksYou(t), true, t)
  for (const t of ['Fixed the parser.', 'Why did it fail? A typo.\n\nFixed it.\n\nThe tests still need a run.']) assert.equal(asksYou(t), false, t)
})

test('the nudge: sent once as a turn ends with open to-dos, the end told only then; not over a question, a wait, a queue or the switch off; again after your next prompt', async t => {
  const rig = await fresh(t, { env: { LAKI_NUDGE_MS: '400' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'n' })
  const tab = (await rig.tab(ws.id)).id
  const app = await rig.connect()
  const now = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)
  const ends = () => app.events.filter(e => e.ev === 'turn' && e.kind === 'done' && e.tab === tab)
  const screen = () => rig.screen(tab)
  const nudges = async () => [...(await screen()).matchAll(/answer: To-dos \(Laki\)/g)].length
  await until(async () => /> $/m.test(await screen()), 'the agent up')
  await rig.rpc('send', { target: tab, text: 'todo Fix it;Test it' })
  await until(async () => (await nudges()) === 1, 'nudged')
  await until(async () => (await now()).status === 'idle', 'its turn over')
  assert.match((await now()).last, /^answer: To-dos \(Laki\): you stopped with 2 of 2 to-dos open: Fix it; Test it\. Finish them/)
  await until(() => ends().length === 1, 'the end told')
  await sleep(800) // past LAKI_NUDGE_MS: its list is open still, and nothing more is sent
  assert.deepEqual([await nudges(), ends().length], [1, 1])

  await rig.rpc('send', { target: tab, text: 'todo Merge it (waits on CI)' })
  await until(() => ends().length === 2, 'told at once: it says what it waits on')
  await rig.rpc('send', { target: tab, text: 'todo Pick one;Build it?' })
  await until(() => ends().length === 3, 'told at once: its answer asks you')
  await rig.rpc('settingsSet', { todoNudge: false })
  await rig.rpc('send', { target: tab, text: 'todo Fix it' })
  await until(() => ends().length === 4, 'off')
  await sleep(800)
  assert.equal(await nudges(), 1)
  await rig.rpc('settingsSet', { todoNudge: true })
  await rig.rpc('send', { target: tab, text: 'todo Ship it' })
  await until(async () => /you stopped with 1 of 1 to-dos open: Ship it/.test(await screen()), 'a prompt of yours since: nudged again')
  await until(async () => (await now()).status === 'idle', 'its turn over')

  // your next message goes first: no line about the last one's list after it
  const n = await nudges()
  const sofar = ends().length
  await rig.rpc('send', { target: tab, text: 'todo Race it' })
  await until(async () => /answer: todo Race it/.test(await screen()), 'its answer')
  await rig.rpc('send', { target: tab, text: 'continue, then stop' })
  await until(() => ends().length > sofar, 'told')
  await sleep(800)
  assert.equal(await nudges(), n)

  // you type there before the line goes: yours stay yours
  const held = ends().length
  await rig.rpc('send', { target: tab, text: 'todo Type it' })
  await rig.rpc('input', { tab, data: 'half a th' })
  await until(() => ends().length === held + 1, 'the end told as it was')
  await sleep(300)
  assert.doesNotMatch(await screen(), /to-dos open: Type it/)
  app.close()
})

// R54
test('the nudge: Esc before it goes cancels it; an agent with no prompt hook that never takes it ends as it was', async t => {
  const rig = await fresh(t, { env: { LAKI_NUDGE_MS: '500', LAKI_NUDGE_TAKEN_MS: '1500', FAKE_DEAF: '1' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await rig.connect()
  t.after(() => app.close())
  const ends = (tab: string) => app.events.filter(e => e.ev === 'turn' && e.kind === 'done' && e.tab === tab).length
  const now = async (tab: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)
  const up = async (preset: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset, name: preset })
    const tab = (await rig.tab(ws.id)).id
    await until(async () => /> $/m.test(await rig.screen(tab)), `${preset} up`)
    return tab
  }
  const claude = await up('claude')
  await rig.rpc('send', { target: claude, text: 'todo Stop it' })
  await until(async () => /answer: todo Stop it/.test(await rig.screen(claude)), 'its answer')
  await until(async () => (await now(claude)).status === 'running', 'held for the nudge')
  await rig.rpc('input', { tab: claude, data: '\x1b' })
  await until(() => ends(claude) === 1, 'the end told as it was')
  await sleep(700)
  assert.doesNotMatch(await rig.screen(claude), /to-dos open: Stop it/)

  const codex = await up('codex')
  await rig.rpc('hook', { tab: codex, state: 'running', payload: { hook_event_name: 'PreToolUse', tool_name: 'TodoWrite', tool_input: { todos: [{ content: 'Fix it', status: 'pending' }] } } })
  const was = ends(codex)
  await rig.rpc('hook', { tab: codex, state: 'done', payload: { type: 'agent-turn-complete', 'thread-id': 't1', 'last-assistant-message': 'Did some.' } })
  await until(async () => /to-dos open: Fix it/.test(await rig.screen(codex)), 'nudged')
  assert.deepEqual([ends(codex), (await now(codex)).status], [was, 'running'], 'its end held')
  await until(() => ends(codex) === was + 1, 'the end told after all')
  assert.equal((await now(codex)).status, 'idle')
})
