// The Watch page's tiles (src/renderer/src/watchTiles.ts): one per workspace with an agent at work, its most urgent
// state, asks first; a finished one for 10 minutes; its ask's whole text; archived and idle ones none
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DONE_STAYS, watchTiles } from '../src/renderer/src/watchTiles.ts'

const NOW = 1_000_000_000
const ws = (id: string, more: object = {}) => ({ id, project: 'p', name: id, branch: id, path: `/w/${id}`, ...more }) as never
const tab = (id: string, workspace: string, more: object) => ({ id, workspace, name: id, kind: 'agent', status: 'idle', done: false, ...more }) as never

test('watchTiles: asks first (the oldest first), then failed, working, just done; one tile a workspace; idle, archived and old done none', () => {
  const v = {
    workspaces: [ws('work', { cost: { usd: 1.5 } }), ws('ask1'), ws('ask2'), ws('fail'), ws('done'), ws('old'), ws('idle'), ws('gone', { archived: true }), ws('both')],
    tabs: [
      tab('t-work', 'work', { status: 'running', runAt: NOW - 90_000 }),
      tab('t-ask1', 'ask1', { status: 'waiting', needAt: NOW - 5_000, ask: { at: NOW - 5_000, question: 'Run the migration?', what: 'rails db:migrate', options: [{ n: 1, label: 'Yes' }] } }),
      tab('t-ask2', 'ask2', { status: 'waiting', needAt: NOW - 60_000, ask: { at: NOW - 60_000, options: [{ n: 1, label: 'Yes' }, { n: 2, label: 'No' }] } }),
      tab('t-fail', 'fail', { failed: 'API error 529', needAt: NOW - 1_000 }),
      tab('t-done', 'done', { done: true, needAt: NOW - DONE_STAYS + 1 }),
      tab('t-old', 'old', { done: true, needAt: NOW - DONE_STAYS }),
      tab('t-idle', 'idle', {}),
      tab('t-gone', 'gone', { status: 'running', runAt: NOW }),
      tab('t-both-run', 'both', { status: 'running', runAt: NOW - 10 }),
      tab('t-both-ask', 'both', { status: 'waiting', needAt: NOW - 30_000, ask: { at: 0, options: [] } }),
      tab('t-shell', 'idle', { status: 'running', kind: 'shell' }),
    ],
  }
  const t = watchTiles(v as never, NOW)
  assert.deepEqual(t.map(x => [x.w.id, x.state, x.tab.id]), [
    ['ask2', 'asking', 't-ask2'],
    ['both', 'asking', 't-both-ask'],
    ['ask1', 'asking', 't-ask1'],
    ['fail', 'failed', 't-fail'],
    ['work', 'working', 't-work'],
    ['done', 'done', 't-done'],
  ])
  assert.equal(t.find(x => x.w.id === 'ask1')!.ask, 'Run the migration?\nrails db:migrate', 'its question and what it runs')
  assert.equal(t.find(x => x.w.id === 'ask2')!.ask, 'Yes / No', 'no question: its choices')
  assert.equal(t.find(x => x.w.id === 'both')!.ask, 'It waits for you')
  assert.equal(t.find(x => x.w.id === 'work')!.since, NOW - 90_000)
  assert.equal(t.find(x => x.w.id === 'work')!.cost, 1.5)
  assert.equal(t.find(x => x.w.id === 'ask1')!.cost, undefined)
})

test('watchTiles V59: a working tile carries its plan (done of total) for its ring; none without one, an earlier turn\'s, or not working', () => {
  const items = (...s: string[]) => s.map((state, i) => ({ id: String(i), text: `step ${i}`, state }))
  const v = {
    workspaces: [ws('plan'), ws('none'), ws('stale'), ws('ask')],
    tabs: [
      tab('t-plan', 'plan', { status: 'running', runAt: NOW, plan: { items: items('done', 'now', 'todo') } }),
      tab('t-none', 'none', { status: 'running', runAt: NOW }),
      tab('t-stale', 'stale', { status: 'running', runAt: NOW, plan: { items: items('done'), stale: true } }),
      tab('t-ask', 'ask', { status: 'waiting', needAt: NOW, plan: { items: items('done', 'todo') } }),
    ],
  }
  const by = Object.fromEntries(watchTiles(v as never, NOW).map(x => [x.w.id, x.plan]))
  assert.deepEqual(by, { plan: [1, 3], none: undefined, stale: undefined, ask: undefined })
})
