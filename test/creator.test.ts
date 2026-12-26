// Created by (shared/types.ts madeBy): the open tab's maker first, then its workspace's
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { followedBy, madeBy } from '../src/shared/types.ts'

const T = (id: string, workspace: string, o: { alias?: string; byBot?: string; parentTab?: string } = {}) => ({ id, workspace, name: id, ...o })
const mine = { id: 'w1', name: 'api-fix' }
const bots = [{ id: 'b1', name: 'Rita' }]
const v = (tabs: ReturnType<typeof T>[], workspaces: Parameters<typeof madeBy>[0][] = [mine], b = bots) => ({ tabs, workspaces, bots: b })

test('madeBy: a tab in your workspace: yours none, a bot’s and an agent’s each its own', () => {
  const lead = T('lead', 'w1', { alias: 'lead' })
  const all = v([lead])
  assert.equal(madeBy(mine, lead, all), undefined)
  assert.equal(madeBy(mine, undefined, all), undefined)
  assert.deepEqual(madeBy(mine, { byBot: 'b1' }, all), { kind: 'bot', of: 'tab', name: 'Rita', bot: 'b1' })
  assert.deepEqual(madeBy(mine, { parentTab: 'lead' }, all), { kind: 'agent', of: 'tab', name: '@lead', tab: 'lead', ws: 'w1' })
  assert.equal(madeBy(mine, { parentTab: 'closed' }, all), undefined, 'a closed parent: nothing known')
  assert.equal(madeBy(mine, { byBot: 'gone' }, all), undefined, 'a deleted bot, its name never kept on the tab')
})

test('madeBy: a workspace’s own maker, by its name now; the tab’s goes first', () => {
  const byBot = { id: 'w2', name: 'bot-work', fromBot: { id: 'b1', name: 'Rita was' } }
  assert.deepEqual(madeBy(byBot, undefined, v([], [byBot])), { kind: 'bot', of: 'workspace', name: 'Rita', bot: 'b1' })
  assert.equal(madeBy(byBot, undefined, v([], [byBot], []))!.name, 'Rita was', 'deleted: as it was')
  assert.equal(madeBy(byBot, { byBot: 'b1' }, v([], [byBot], []))!.name, 'Rita was')
  const lead = T('lead', 'w1')
  const worker = { id: 'w3', name: 'worker', from: 'w1', fromTab: 'lead' }
  assert.deepEqual(madeBy(worker, undefined, v([lead], [mine, worker])), { kind: 'agent', of: 'workspace', name: 'lead', tab: 'lead', ws: 'w1' })
  assert.deepEqual(madeBy(worker, undefined, v([], [mine, worker])), { kind: 'agent', of: 'workspace', name: 'api-fix', tab: undefined, ws: 'w1' }, 'its agent closed: its workspace')
  assert.equal(madeBy(worker, undefined, v([], [{ ...mine, archived: true } as never, worker])), undefined)
  assert.equal(madeBy(worker, { byBot: 'b1' }, v([lead], [mine, worker]))!.name, 'Rita')
  const client = { id: 'w4', client: 'Grok Bot' }
  assert.deepEqual(madeBy(client, undefined, v([], [client])), { kind: 'client', of: 'workspace', name: 'Grok Bot' })
})

test('followedBy (V103): the bot you gave it to, by its name now, with its thread; off, deleted or Bots off: none; a stopped one says so', () => {
  const bs = [{ id: 'b1', name: 'Reviewer' }, { id: 'b2', name: 'Lead' }, { id: 'b3', name: 'Off', off: true }]
  const to = (id: string, o: object = {}) => ({ keptBy: { id, name: 'as it was', ...o } })
  assert.deepEqual(followedBy(to('b1'), bs), { id: 'b1', name: 'Reviewer' })
  assert.deepEqual(followedBy({ ...to('b1', { thread: 't1' }), fromBot: { id: 'b2', name: 'Lead' } } as never, bs), { id: 'b1', name: 'Reviewer', thread: 't1' }, 'made by another')
  assert.equal(followedBy(to('b3'), bs), undefined)
  assert.equal(followedBy(to('gone'), bs), undefined)
  assert.equal(followedBy(to('b1'), undefined), undefined)
  assert.equal(followedBy({}, bs), undefined)
  assert.deepEqual(followedBy(to('b1', { stopped: true }), bs), { id: 'b1', name: 'Reviewer', stopped: true })
})
