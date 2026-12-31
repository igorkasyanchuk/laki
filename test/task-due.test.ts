// A342: a bot's task with a time it is due by: its bot woken once before it, late when it was off; overdue a row in Needs you
// (A196's), moved, waited on or done there; the sooner due first inside a priority
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type BotTask, byTask, stuckSays } from '../src/shared/types.ts'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'

test('A342: a list’s order: priorities first, then the sooner due, then as they were', () => {
  const x = (id: string, o: Partial<BotTask> = {}): BotTask => ({ id, text: id, state: 'open', at: 0, ...o })
  const list = [x('a'), x('late', { due: 9 }), x('low', { pri: 'low', due: 1 }), x('b'), x('soon', { due: 3 }), x('high', { pri: 'high' })]
  assert.deepEqual(list.toSorted(byTask).map(t => t.id), ['high', 'soon', 'late', 'a', 'b', 'low'])
  const s = (due?: number) => ({ id: 'x', text: 'x', since: 0, ...(due && { due }) })
  assert.deepEqual([[s()], [s(1)], [s(1), s(1)], [s(), s(1)]].map(stuckSays), ['a task is stuck', 'a task is overdue', '2 tasks are overdue', '2 tasks are stuck or overdue'])
})

test('A342: due in 30 hours: one wake-up a day before; done or moved: none, or again; off: told late; overdue: a row, Move…, I’ll wait, Done; given: its time goes along', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['fake', 'key'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const a = await rig.rpc('botAdd', { name: 'Alpha' })
  const them = await rig.rpc('botAdd', { name: 'Beta' })
  const A = (args: object) => rig.rpc('botTasks', { ...args, bot: a.id, botKey: BOT_KEY })
  const H = 3600e3
  const t0 = Date.now()
  const tick = (h: number) => rig.rpc('scheduleTick', { now: t0 + h * H })
  const told = async (n: number, how: string) => {
    await until(() => or.hits.length === n, how)
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${a.id}` })).busy, 'answered')
    return JSON.stringify(or.hits.at(-1)!.body.messages.at(-1))
  }
  const quiet = async (n: number, why: string) => (await sleep(250), assert.equal(or.hits.length, n, why))
  for (let i = 0; i < 6; i++) or.answers.push(reply({ content: 'Noted.' }))
  // refused: no time, one past
  await assert.rejects(A({ op: 'add', text: 'x', due: 'one day' }), /due: (When|At what time)\?/)
  await assert.rejects(A({ op: 'add', text: 'x', due: t0 - 1 }), /due: a time to come/)
  const notes = (await A({ op: 'add', text: 'Release notes', due: 'in 30h' })).task
  const gone = (await A({ op: 'add', text: 'Done before', due: 'in 30h' })).task
  await A({ op: 'done', id: gone.id })
  assert.match((await A({ op: 'list' })).tasks.find((x: BotTask & { dueSays?: string }) => x.id === notes.id).dueSays, /^due in 30 h \(/)
  await tick(5)
  await quiet(0, '25 hours before: none')
  await tick(7)
  assert.match(await told(1, 'a day before'), /Your task “Release notes” \(\w+\) is due in 23 h/)
  await tick(8)
  await quiet(1, 'once')
  // moved: told again by the new time; set inside a day: 2 hours before
  await A({ op: 'set', id: notes.id, due: t0 + 10 * H })
  await tick(7.5)
  await quiet(1, '2.5 hours before')
  // off as it comes: it hears once it's on, late
  await rig.rpc('botSet', { id: a.id, off: true })
  await tick(9)
  await tick(12)
  await rig.rpc('botSet', { id: a.id, off: false })
  await quiet(1, 'off')
  await tick(12)
  assert.match(await told(2, 'on again'), /“Release notes” \(\w+\) was due 2 h ago/)
  // overdue, by the real clock: one row
  const stuck = async () => (await rig.rpc('state')).bots.find((x: { id: string }) => x.id === a.id).stuck
  assert.equal(await stuck(), undefined)
  await A({ op: 'set', id: notes.id, due: Date.now() + 700 })
  await sleep(900)
  await rig.rpc('scheduleTick', { now: Date.now() })
  await told(3, 'due')
  const [row, ...more] = await stuck()
  assert.deepEqual([row.id, typeof row.due, more.length], [notes.id, 'number', 0])
  assert.match((await rig.cli('next', '--json')).out, /a task is overdue/)
  await rig.rpc('botTaskStuck', { id: a.id, task: notes.id, act: 'wait' })
  assert.equal(await stuck(), undefined, 'I’ll wait')
  await rig.rpc('botTask', { id: a.id, op: 'due', task: notes.id, due: Date.now() + 600 })
  await until(async () => (await stuck())?.length === 1, 'overdue again')
  await rig.rpc('botTaskStuck', { id: a.id, task: notes.id, act: 'due', due: Date.now() + 40 * H })
  assert.equal(await stuck(), undefined, 'Move…')
  // given: the taker's has its time, and the giver's row isn't told
  await rig.rpc('botTaskGive', { id: a.id, task: notes.id, to: them.id })
  const v = (await rig.rpc('state')).bots
  assert.ok(v.find((x: { id: string }) => x.id === them.id).tasks[0].due > t0 + 39 * H)
  assert.match((await rig.cli('bot', 'tasks', 'Beta')).out, /Release notes {2}due /)
  // cleared
  const c = (await A({ op: 'add', text: 'No hurry', due: 'in 3d' })).task
  assert.equal((await A({ op: 'set', id: c.id, due: '' })).task.due, undefined)
})
