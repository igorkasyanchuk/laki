// U37: a bot's background work over its chat (shared/botLive.ts botLiveWork)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TabView } from '../src/shared/types.ts'
import { boardsOf, botLiveWork, botWorkspacesOf } from '../src/shared/botLive.ts'
import type { Bot, BotProc, BotTask } from '../src/shared/types.ts'

const bot = (o: { tasks?: Partial<BotTask>[]; procs?: BotProc[] } = {}) => ({ id: 'b1', tasks: (o.tasks ?? []) as Bot['tasks'], procs: o.procs })
const ws = (id: string, from?: object, more: object = {}) => ({ id, name: `ws ${id}`, ...(from && { fromBot: { id: 'b1', name: 'Lead', ...from } }), ...more })
const tab = (id: string, workspace: string, status: 'running' | 'waiting' | 'idle', more: object = {}) => ({ id, workspace, name: id, kind: 'agent' as const, status, ...more })
const keys = (...a: Parameters<typeof botLiveWork>) => botLiveWork(...a).map(x => x.key)

test('botLiveWork: its workspaces’ agents and shells at work or asking, what waits first, then the longest at it; nothing: none', () => {
  const view = { workspaces: [ws('a', {}), ws('b', {}), ws('mine'), ws('gone', {}, { archived: 1 })], tabs: [tab('a1', 'a', 'running', { runAt: 200, last: 'Writing tests', preset: 'grok' }), tab('a2', 'a', 'running', { runAt: 100 }), tab('b1', 'b', 'waiting', { runAt: 50, needAt: 300 }), tab('b2', 'b', 'idle'), tab('m', 'mine', 'running', { runAt: 1 }), tab('g', 'gone', 'running', { runAt: 1 }), { ...tab('sh', 'a', 'running', { runAt: 400 }), kind: 'shell' as const }, { ...tab('pre', 'a', 'running', { runAt: 1 }), kind: 'preview' as never }] }
  const l = botLiveWork(bot(), view)
  assert.deepEqual(l.map(x => x.key), ['t:b1', 't:a2', 't:a1', 't:sh'])
  assert.deepEqual([l[0].since, l[0].status, l[2].wsName, l[2].last, l[2].preset, l[2].ws, l[2].tab], [300, 'waiting', 'ws a', 'Writing tests', 'grok', 'a', 'a1'])
  assert.deepEqual(keys(bot(), { workspaces: [ws('mine')], tabs: [tab('m', 'mine', 'running')] }), [])
})

// U45: the tabs of one workspace are told apart; its name beside them once several workspaces are at work
test('botLiveWork: names: several tabs in one workspace by their own, a lone default one by its workspace’s', () => {
  const three = [tab('1', 'a', 'running', { runAt: 1, name: 'fable visual ux', preset: 'claude' }), tab('2', 'a', 'running', { runAt: 2, name: 'grok bold wave', preset: 'grok' }), tab('3', 'a', 'waiting', { name: 'claude', preset: 'claude' })]
  const names = (tabs: ReturnType<typeof tab>[], workspaces = [ws('a', {}), ws('b', {})]) => botLiveWork(bot(), { workspaces, tabs }).map(x => [x.name, x.wsName])
  assert.deepEqual(names(three), [['claude', undefined], ['fable visual ux', undefined], ['grok bold wave', undefined]])
  const lone = tab('4', 'b', 'running', { runAt: 3, name: 'claude 2', preset: 'claude' })
  assert.deepEqual(names([...three, lone]), [['claude', 'ws a'], ['fable visual ux', 'ws a'], ['grok bold wave', 'ws a'], ['ws b', undefined]])
  assert.deepEqual(names([lone]), [['ws b', undefined]])
  assert.deepEqual(names([{ ...lone, name: 'fix login' }]), [['fix login', undefined]])
  assert.deepEqual(names([{ ...lone, kind: 'shell' as never, name: 'dev server', preset: undefined } as never, three[0]]), [['fable visual ux', 'ws a'], ['dev server', 'ws b']])
  assert.deepEqual(names([lone], [ws('b', {}, { name: undefined })]), [['claude 2', undefined]])
  // a shell at work isn't its agent: the task that waits on one still says so
  const l = botLiveWork(bot({ tasks: [{ id: 'k', text: 'x', state: 'waiting', ws: ['a'], waitOn: 'agent' }] }), { workspaces: [ws('a', {})], tabs: [{ ...tab('sh', 'a', 'running', { runAt: 1 }), kind: 'shell' as const }] })
  assert.deepEqual(l.map(x => [x.key, x.quiet]), [['t:sh', undefined], ['k:k', true]])
})

test('botLiveWork: a workspace one of its tasks names, once; one moved elsewhere (unfollowed) isn’t its', () => {
  const view = { workspaces: [ws('a', {}), ws('other'), ws('left', { unfollowed: true })], tabs: [tab('a1', 'a', 'running', { runAt: 1 }), tab('o1', 'other', 'running', { runAt: 2 }), tab('l1', 'left', 'running', { runAt: 3 })] }
  assert.deepEqual(keys(bot({ tasks: [{ id: 't', text: 'x', state: 'open', ws: ['a', 'other', 'left'] }] }), view), ['t:a1', 't:o1'])
})

test('botLiveWork: a side thread has its own workspaces alone', () => {
  const view = { workspaces: [ws('a', { thread: 't1' }), ws('b', { thread: 't2' }), ws('c', {})], tabs: [tab('a1', 'a', 'running', { runAt: 1 }), tab('b1', 'b', 'running', { runAt: 2 }), tab('c1', 'c', 'running', { runAt: 3 })] }
  const b = bot({ procs: [{ pid: 7, cmd: 'npm run dev', at: 4 }], tasks: [{ id: 'w', text: 'x', state: 'waiting', ws: ['b'] }] })
  assert.deepEqual(keys(b, view, 't1'), ['t:a1'])
  assert.deepEqual(keys(b, view), ['t:a1', 't:b1', 't:c1', 'p:7:4'])
})

test('botLiveWork: commands running (not the ended), tasks that wait with no agent of theirs at work, mixed', () => {
  const view = { workspaces: [ws('a', {}), ws('b', {})], tabs: [tab('a1', 'a', 'running', { runAt: 10 }), tab('b1', 'b', 'idle')] }
  const b = bot({
    procs: [{ pid: 7, cmd: 'npm run dev', at: 5 }, { pid: 8, cmd: 'ls', at: 1, exit: 0, end: 2 }],
    tasks: [{ id: 'busy', text: 'x', state: 'waiting', ws: ['a'] }, { id: 'ci', text: 'Wait for CI', state: 'waiting', ws: ['b'], waitAt: 20, waitOn: 'ci', waitNote: 'the x64 build' }, { id: 'open', text: 'y', state: 'open' }, { id: 'you', text: 'z', state: 'waiting', waitOn: 'you' }, { id: 'over', text: 'w', state: 'waiting', ws: ['b'], waitAt: 30, waitOn: 'agent' }],
  })
  const l = botLiveWork(b, view)
  assert.deepEqual(l.map(x => x.key), ['k:you', 'p:7:5', 't:a1', 'k:ci', 'k:over'])
  assert.deepEqual(l.map(x => x.status), ['waiting', 'running', 'running', 'held', 'held'], 'only what waits on you is in the waiting color')
  assert.deepEqual([l[1].pid, l[3].on, l[3].since, l[3].last, l[3].task, l[3].quiet, l[4].quiet], [7, 'ci', 20, 'the x64 build', 'ci', undefined, true], 'its agent not at work: said so')
})

// W55, A114: the task boards the Workspaces tab shows, and mailbox.ts keeps
test('boardsOf: one a thread, of the workspaces it started and those you gave it; another bot’s none', () => {
  const kept = (bot: string) => ({ keptBy: { id: bot, name: 'x' } })
  assert.deepEqual(boardsOf('b1', [ws('a', { thread: 't1' }), ws('b', { thread: 't1' }), ws('c', undefined, kept('b1')), ws('d', undefined, kept('b2')), ws('e')]), ['t1', ''])
  assert.deepEqual(boardsOf('b2', [ws('a', {}, kept('b2'))]), [''], "another bot's, given to this one")
})

// A44: where a bot works and why; in one of yours, its own tabs alone
test('botWorkspacesOf: started, a task of its, a tab it opened, an agent it messaged: each once, the first reason; only in its projects', () => {
  const f = (bot: string) => [{ id: 'f', bot, name: 'x', state: 'armed' as const, at: 1 }]
  const spaces = [ws('a', {}, { project: 'p' }), ws('task', undefined, { project: 'p' }), ws('opened', undefined, { project: 'p' }), ws('told', undefined, { project: 'p' }), ws('no', undefined, { project: 'p' }), ws('else', undefined, { project: 'q' })]
  const tabs = [
    tab('a1', 'a', 'running', { byBot: 'b1', follows: f('b1') }), tab('k1', 'task', 'running'), tab('o1', 'opened', 'running', { byBot: 'b1' }), tab('o2', 'opened', 'running', { follows: f('b1') }), tab('o3', 'opened', 'running'),
    tab('m1', 'told', 'running', { follows: f('b1') }), tab('m2', 'told', 'running', { follows: f('b2') }), tab('n1', 'no', 'running', { byBot: 'b2' }), tab('e1', 'else', 'running', { byBot: 'b1' }),
  ]
  const b = { ...bot({ tasks: [{ id: 't', text: 'x', state: 'open', ws: ['task', 'a'] }] }), projects: ['p'] }
  const its = (x = b as Parameters<typeof botWorkspacesOf>[0]) => botWorkspacesOf(x, spaces, tabs).map(y => [y.ws.id, y.why, y.tabs])
  assert.deepEqual(its(), [['a', 'started', undefined], ['task', 'task', undefined], ['opened', 'tab', ['o1', 'o2']], ['told', 'messaged', ['m1']]])
  assert.deepEqual(its({ ...b, projects: ['q'] }), [['else', 'tab', ['e1']]], 'S86: one it started outside them: not its any more')
  assert.deepEqual(its({ ...b, projects: undefined }).at(-1), ['else', 'tab', ['e1']], 'no projects: every one')
  assert.deepEqual(keys(b, { workspaces: spaces, tabs }).sort(), ['t:a1', 't:k1', 't:m1', 't:o1', 't:o2'])
  assert.deepEqual(keys(b, { workspaces: spaces, tabs }, 'thread'), [], 'a side thread: its own alone')
})

test('C50: a helper’s context in percent where its agent says one, no key else; a signed-out one waits on you, first', () => {
  const tab = (id: string, more: object) => ({ id, workspace: 'w', name: id, kind: 'agent', status: 'running', runAt: 5, ...more }) as unknown as TabView
  const view = { workspaces: [{ id: 'w', name: 'w', fromBot: { id: 'b', name: 'B' } }], tabs: [tab('claude 1', { preset: 'claude', context: { used: 142e3, max: 200e3 } }), tab('grok 1', { preset: 'grok' }), tab('codex 1', { preset: 'codex', status: 'idle', signedOut: { agent: 'Codex', step: 'out', at: 9 }, last: 'x' }), tab('codex 2', { preset: 'codex', status: 'idle', signedOut: { agent: 'Codex', step: 'in', at: 9 } })] }
  const its = botLiveWork({ id: 'b' }, view)
  assert.deepEqual(its.map(x => [x.tab, x.status, x.context, x.out, 'context' in x]), [['codex 1', 'waiting', undefined, 'out', false], ['claude 1', 'running', 71, undefined, true], ['grok 1', 'running', undefined, undefined, false]])
  assert.deepEqual([its[0].last, its[0].since], [undefined, 9])
})
