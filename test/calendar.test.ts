import assert from 'node:assert/strict'
import { test } from 'node:test'
import { movedTo, parseAt, whenOf } from '../src/shared/when.ts'
import { until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

test('parseAt: lengths from now, dates, a day and time; nonsense says how', () => {
  const now = new Date(2026, 9, 16, 18, 0).getTime() // a Friday, 6pm
  assert.equal(parseAt('in 2h', now), now + 2 * 3600000)
  assert.equal(parseAt('in 30 minutes', now), now + 30 * 60000)
  assert.equal(parseAt('in 3 days', now), now + 3 * 86400000)
  assert.equal(parseAt('2026-10-20', now), new Date(2026, 9, 20, 9, 0).getTime()) // a date: 9am
  assert.equal(parseAt('2026-10-20 14:30', now), new Date(2026, 9, 20, 14, 30).getTime())
  assert.equal(parseAt('tomorrow at 10am', now), new Date(2026, 9, 17, 10, 0).getTime())
  assert.equal(parseAt('mon at 9am', now), new Date(2026, 9, 19, 9, 0).getTime())
  assert.equal(parseAt('at 5pm', now), new Date(2026, 9, 17, 17, 0).getTime()) // past today: tomorrow's
  assert.equal(parseAt(12345, now), 12345)
  for (const bad of ['2026-02-31', '2026-10-20 25:00', 'whenever', '']) assert.ok('error' in (parseAt(bad, now) as object), bad)
})

test('whenOf: words that repeat make a rule and its next time, any other one moment', () => {
  const now = new Date(2026, 9, 16, 18, 0).getTime() // a Friday, 6pm
  assert.deepEqual(whenOf('every weekday at 9am', now), { at: new Date(2026, 9, 19, 9, 0).getTime(), every: 'every weekday at 9am' }) // Monday's
  assert.deepEqual(whenOf('mondays at 5pm', now), { at: new Date(2026, 9, 19, 17, 0).getTime(), every: 'mondays at 5pm' })
  assert.deepEqual(whenOf('daily at 7:30', now), { at: new Date(2026, 9, 17, 7, 30).getTime(), every: 'daily at 7:30' })
  assert.deepEqual(whenOf('mon at 9am', now), { at: new Date(2026, 9, 19, 9, 0).getTime() }) // one Monday
  assert.deepEqual(whenOf('in 2h', now), { at: now + 2 * 3600000 })
  assert.ok('error' in (whenOf('every weekday', now) as object), 'no time')
  assert.ok('error' in (whenOf('whenever', now) as object))
})

test('reminders that repeat: rung, then moved to their next time; set once again by other words', async t => {
  const rig = await world(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const r = await rig.rpc('reminderAdd', { at: 'every day at 9am', text: 'Standup' })
  assert.equal(r.every, 'every day at 9am')
  const first = r.at
  const rung = await rig.rpc('reminderTick', { now: first + 1000 })
  assert.deepEqual(rung.map((x: any) => x.id), [r.id])
  const after = (await rig.rpc('state')).reminders.find((x: any) => x.id === r.id)
  assert.equal(after.fired, undefined, 'not done: it comes again')
  assert.ok(after.at > first + 1000 && after.at - first <= 2 * 86400000, 'its next time')
  assert.deepEqual(await rig.rpc('reminderTick', { now: first + 2000 }), [], 'once each time')
  await assert.rejects(rig.rpc('reminderAdd', { at: 'every weekday', text: 'x' }), /time/)
  await assert.rejects(rig.rpc('reminderAdd', { every: 'tomorrow at 9am', text: 'x' }), /doesn't repeat/)
  const once = await rig.rpc('reminderSet', { id: r.id, at: 'in 2h' })
  assert.equal(once.every, undefined, 'other words: once')
  assert.equal((await rig.rpc('reminderSet', { id: r.id, every: 'mondays at 10am' })).every, 'mondays at 10am')
  assert.equal((await rig.rpc('reminderSet', { id: r.id, every: null })).every, undefined)
})

test('reminders: on unless Calendar is off; added, moved, ticked off, rung once while the app is open, removed', async t => {
  const rig = await world(t)
  assert.deepEqual((await rig.rpc('state')).reminders, [], 'on by default')
  await rig.rpc('settingsSet', { calendar: false })
  await assert.rejects(rig.rpc('reminderAdd', { at: 'in 1h', text: 'x' }), /turn Calendar on/)
  assert.equal((await rig.rpc('state')).reminders, undefined, 'none in the view while off')
  await rig.rpc('settingsSet', { calendar: true })
  await assert.rejects(rig.rpc('reminderAdd', { at: 'in 1h', text: '  ' }), /needs its text/)
  await assert.rejects(rig.rpc('reminderAdd', { at: 'someday', text: 'x' }), /in 2h/) // says how
  const later = await rig.rpc('reminderAdd', { at: 'in 2h', text: 'Check CI', by: 'Laki AI' })
  const due = await rig.rpc('reminderAdd', { at: Date.now() - 1000, text: 'Standup notes' })
  assert.equal(later.by, 'Laki AI')
  let v = await rig.rpc('state')
  assert.deepEqual(v.reminders.map((r: any) => r.text), ['Standup notes', 'Check CI'], 'in time order')

  // nobody connected: nothing rings, it waits
  assert.deepEqual(await rig.rpc('reminderTick', { now: Date.now() }), [])
  const ws = await rig.connect()
  t.after(() => ws.close())
  await until(() => ws.events.some(e => e.ev === 'reminder' && e.reminder === due.id), 'the due one rings as the app connects')
  assert.deepEqual(await rig.rpc('reminderTick', { now: Date.now() }), [], 'once')
  assert.equal(ws.events.filter(e => e.ev === 'reminder').length, 1)

  // moved later: it rings again then; done: never
  await rig.rpc('reminderSet', { id: due.id, at: 'in 1h' })
  assert.equal((await rig.rpc('state')).reminders.find((r: any) => r.id === due.id).fired, undefined)
  await rig.rpc('reminderSet', { id: later.id, done: true })
  const rung = await rig.rpc('reminderTick', { now: Date.now() + 3 * 3600000 })
  assert.deepEqual(rung.map((r: any) => r.id), [due.id], 'the moved one, not the done one')
  await rig.rpc('reminderRm', { id: later.id })
  v = await rig.rpc('state')
  assert.deepEqual(v.reminders.map((r: any) => r.id), [due.id])
  await assert.rejects(rig.rpc('reminderRm', { id: 'nope' }), /no reminder nope/)

  // the CLI's laki remind and laki reminders
  const r = await rig.cli('remind', 'tomorrow at 9am', 'Release', 'notes')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /^reminder \w+ at /)
  const ls = await rig.cli('reminders')
  assert.match(ls.out, /Release notes/)
})

test("reminders: a tab's names who added one (its agent and workspace); done ones leave the view after a few months", async t => {
  const rig = await world(t)
  await rig.rpc('settingsSet', { calendar: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  const mine = await rig.rpc('reminderAdd', { at: 'in 1h', text: 'Ship it', tab: tab.id })
  assert.equal(mine.by, `claude in ${ws.name ?? ws.id}`)
  assert.equal((await rig.rpc('reminderAdd', { at: 'in 1h', text: 'Said', by: 'Laki AI', tab: tab.id })).by, 'Laki AI', 'a by said wins')
  assert.equal((await rig.rpc('reminderAdd', { at: 'in 1h', text: 'Nobody', tab: 'nope' })).by, undefined)

  const day = 86400000
  const old = await rig.rpc('reminderAdd', { at: Date.now() - 100 * day, text: 'Old and done' })
  const recent = await rig.rpc('reminderAdd', { at: Date.now() - 10 * day, text: 'Recent and done' })
  const open = await rig.rpc('reminderAdd', { at: Date.now() - 200 * day, text: 'Old, never ticked' })
  for (const r of [old, recent]) await rig.rpc('reminderSet', { id: r.id, done: true })
  const ids = (await rig.rpc('state')).reminders.map((r: any) => r.id)
  assert.ok(!ids.includes(old.id), 'done long ago: out of the view')
  assert.ok(ids.includes(recent.id) && ids.includes(open.id), 'done lately, or not done: in it')
})

test('U191: a reminder on another day keeps its clock time, a DST change between them or not', () => {
  const tz = process.env.TZ
  process.env.TZ = 'America/New_York' // clocks go forward on Mar 8, back on Nov 1, 2026
  try {
    const at = (m: number, d: number, h: number, min = 0) => new Date(2026, m, d, h, min).getTime()
    assert.equal(movedTo(at(2, 3, 9, 5), at(2, 5, 0)), at(2, 5, 9, 5))
    assert.equal(movedTo(at(2, 6, 9), at(2, 10, 0)), at(2, 10, 9), 'into summer time')
    assert.equal(at(2, 10, 9) - at(2, 6, 9), 4 * 86400e3 - 3600e3)
    assert.equal(movedTo(at(9, 30, 23, 30), at(10, 2, 13)), at(10, 2, 23, 30), 'back out of it; any time on the day')
    assert.equal(movedTo(at(2, 3, 9), at(2, 1, 0)), at(2, 1, 9), 'back a day')
  } finally {
    process.env.TZ = tz
  }
})

test('U191: a reminder edited: text and time together; its text alone leaves a time that has passed', async t => {
  const rig = await world(t)
  const r = await rig.rpc('reminderAdd', { at: 'in 1h', text: 'Check the deploy' })
  const at = Date.now() + 5 * 3600e3
  const both = await rig.rpc('reminderSet', { id: r.id, text: 'Check the logs', at })
  assert.deepEqual([both.text, both.at], ['Check the logs', at])
  const old = await rig.rpc('reminderAdd', { at: Date.now() - 1000, text: 'Rang' })
  const words = await rig.rpc('reminderSet', { id: old.id, text: 'Rang once', ws: '', important: false })
  assert.deepEqual([words.text, words.at], ['Rang once', old.at])
})

test('an important reminder rings marked so (a card on screen); set and unset; laki remind --important', async t => {
  const rig = await world(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const r = await rig.rpc('reminderAdd', { at: Date.now() - 1000, text: 'Call the bank', important: true })
  assert.equal(r.important, true)
  await rig.rpc('reminderTick', { now: Date.now() })
  await until(() => ws.events.some(e => e.ev === 'reminder' && e.reminder === r.id), 'it rings')
  assert.equal(ws.events.find(e => e.ev === 'reminder' && e.reminder === r.id).important, true)
  assert.equal((await rig.rpc('reminderSet', { id: r.id, important: false })).important, undefined)
  const plain = await rig.rpc('reminderAdd', { at: 'in 1h', text: 'x', important: 'yes' })
  assert.equal(plain.important, undefined, 'only true marks it')
  const said = await rig.cli('remind', 'in 2h', 'Check', 'the', 'oven', '--important')
  assert.match(said.out, /as a card on screen/)
  assert.ok((await rig.rpc('state')).reminders.some((x: any) => x.text === 'Check the oven' && x.important))
})
