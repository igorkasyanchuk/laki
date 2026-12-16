// U37: a bot's background work over its chat (shared/botLive.ts botLiveWork)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botLiveWork } from '../src/shared/botLive.ts'
import type { Bot, BotProc, BotTask } from '../src/shared/types.ts'

const bot = (o: { tasks?: Partial<BotTask>[]; procs?: BotProc[] } = {}) => ({ id: 'b1', tasks: (o.tasks ?? []) as Bot['tasks'], procs: o.procs })
const ws = (id: string, from?: object, more: object = {}) => ({ id, name: `ws ${id}`, ...(from && { fromBot: { id: 'b1', name: 'Lead', ...from } }), ...more })
const tab = (id: string, workspace: string, status: 'running' | 'waiting' | 'idle', more: object = {}) => ({ id, workspace, name: id, kind: 'agent' as const, status, ...more })
const keys = (...a: Parameters<typeof botLiveWork>) => botLiveWork(...a).map(x => x.key)

test('botLiveWork: its workspaces’ agents at work or asking, what waits first, then the longest at it; nothing: none', () => {
  const view = { workspaces: [ws('a', {}), ws('b', {}), ws('mine'), ws('gone', {}, { archived: 1 })], tabs: [tab('a1', 'a', 'running', { runAt: 200, last: 'Writing tests', preset: 'grok' }), tab('a2', 'a', 'running', { runAt: 100 }), tab('b1', 'b', 'waiting', { runAt: 50, needAt: 300 }), tab('b2', 'b', 'idle'), tab('m', 'mine', 'running', { runAt: 1 }), tab('g', 'gone', 'running', { runAt: 1 }), { ...tab('sh', 'a', 'running', { runAt: 1 }), kind: 'shell' as const }] }
  const l = botLiveWork(bot(), view)
  assert.deepEqual(l.map(x => x.key), ['t:b1', 't:a2', 't:a1'])
  assert.deepEqual([l[0].since, l[0].status, l[2].name, l[2].last, l[2].preset, l[2].ws, l[2].tab], [300, 'waiting', 'ws a', 'Writing tests', 'grok', 'a', 'a1'])
  assert.deepEqual(keys(bot(), { workspaces: [ws('mine')], tabs: [tab('m', 'mine', 'running')] }), [])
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
