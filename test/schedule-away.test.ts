// #1: scheduled tasks on away and back (schedule.ts awayCheck, from the app's presence): an away task runs once an
// away that has lasted its minutes; a back task as you're back from at least that long away; a wake nobody touched
// isn't back; {{away.*}} in the prompt; its fields checked
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'
import { fillAway, fillEvent } from '../src/shared/fence.ts'

test('away and back: once an away, after its minutes; back after a long enough away; a wake untouched is not back', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const task = (event: string, o: object, prompt: string) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', prompt, trigger: { event, ...o } })
  await assert.rejects(task('back', { wait: 9 }, 'x'), /0 to 5/)
  await assert.rejects(task('away', { away: 0 }, 'x'), /1 to 1440/)
  const away = await task('away', { away: 15, gap: 0 }, 'Run the tests: away {{away.minutes}} min ({{away.reason}})')
  const back = await task('back', { away: 10, gap: 0 }, 'Catch me up: I was away {{away.minutes}} min since {{away.since}}')
  const runs = async (id: string) => ((await rig.rpc('state')).runs ?? []).filter((r: { schedule: string }) => r.schedule === id)
  const presence = (o: object) => rig.rpc('presence', o)

  await presence({ idle: 5, locked: false }) // at the Mac
  await presence({ idle: 5 * 60, locked: false }) // idle 5 min: away, not long enough
  assert.equal((await runs(away.id)).length, 0)
  await presence({ idle: 16 * 60, locked: true }) // 16 min: the away task runs, once
  await until(async () => (await runs(away.id)).length === 1, 'the away task ran')
  await presence({ idle: 17 * 60, locked: true })
  assert.equal((await runs(away.id)).length, 1, 'once an away')
  assert.match((await runs(away.id))[0].event, /you stepped away \(idle\) 16 min ago/)
  await presence({ idle: 0, locked: false }) // back after 17 min: the back task runs
  await until(async () => (await runs(back.id)).length === 1, 'the back task ran')
  assert.match((await runs(back.id))[0].event, /you're back after 17 min away/)
  const ran = (await runs(back.id))[0]
  assert.ok(ran.ok, ran.what)

  // a short away: no back; a wake nobody touched isn't back, a key after it is
  await presence({ idle: 2 * 60, locked: false })
  await presence({ idle: 0, locked: false })
  assert.equal((await runs(back.id)).length, 1, 'a 2-minute away is no back')
  await presence({ idle: 0, locked: false, slept: Date.now() - 30 * 60e3 }) // woke after 30 min asleep, nobody touched it
  assert.equal((await runs(back.id)).length, 1, 'a wake untouched is not back')
  await new Promise(r => setTimeout(r, 1100))
  await presence({ idle: 0.5, locked: false }) // a key since the wake
  await until(async () => (await runs(back.id)).length === 2, 'back after the sleep')
  assert.ok((await runs(back.id)).some((r: { event: string }) => /back after 30 min away \(asleep\)/.test(r.event)), 'from the sleep')
})

test('{{away.*}} in the prompt: minutes, since (HH:MM), reason; none (Run now): empty', () => {
  const since = new Date(2026, 11, 9, 14, 5).getTime()
  const ev = { kind: 'back' as const, words: "you're back after 42 min away (locked)", away: { minutes: 42, since, reason: 'lock' as const } }
  assert.equal(fillEvent('Away {{away.minutes}} min from {{away.since}} ({{away.reason}}): catch me up', ev), 'Away 42 min from 14:05 (lock): catch me up')
  assert.equal(fillEvent('Catch me up', ev), "Catch me up\n\nWhat started it: you're back after 42 min away (locked).")
  assert.equal(fillAway('Away {{away.minutes}} min'), 'Away  min')
})

// W1: away and back kept across a restart (state.awayState, as they change): an away task already run isn't run again,
// a longer one still runs at its minutes (the away's start kept), back after it; one kept over a day ago is dropped
test('away and back survive a daemon restart: a task run is not run again, a longer one runs at its minutes', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const task = (event: string, o: object, prompt: string) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', prompt, trigger: { event, ...o } })
  const short = await task('away', { away: 10, gap: 0 }, 'A short away')
  const long = await task('away', { away: 20, gap: 0 }, 'A long away')
  const back = await task('back', { away: 10, gap: 0 }, 'Back')
  const runs = async (id: string) => ((await rig.rpc('state')).runs ?? []).filter((r: { schedule: string }) => r.schedule === id)
  const presence = (o: object) => rig.rpc('presence', o)
  const file = join(rig.data, 'state.json')
  const kept = () => JSON.parse(readFileSync(file, 'utf8')).awayState

  await presence({ idle: 5, locked: false })
  await presence({ idle: 12 * 60, locked: true }) // 12 min: the short one runs
  await until(async () => (await runs(short.id)).length === 1, 'the short away task ran')
  await until(() => kept()?.away?.ran?.includes(short.id), 'kept, its run too')
  await rig.stop()
  await rig.start()
  await presence({ idle: 14 * 60, locked: true }) // the same away after the restart
  await new Promise(r => setTimeout(r, 500))
  assert.equal((await runs(short.id)).length, 1, 'not run again')
  assert.equal((await runs(long.id)).length, 0)
  await presence({ idle: 21 * 60, locked: true })
  await until(async () => (await runs(long.id)).length === 1, 'the long one at its minutes')
  assert.match((await runs(long.id))[0].event, /you stepped away \(locked\) 21 min ago/)
  await presence({ idle: 0, locked: false })
  await until(async () => (await runs(back.id)).length === 1, 'back')
  assert.match((await runs(back.id))[0].event, /you're back after 21 min away \(locked\)/)

  // a day old: dropped, a new away runs the short one again
  await rig.stop()
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), awayState: { away: { since: Date.now() - 30 * 60e3, reason: 'lock', ran: [short.id] }, saved: Date.now() - 25 * 3600e3 } }))
  await rig.start()
  await presence({ idle: 11 * 60, locked: true })
  await until(async () => (await runs(short.id)).length === 2, 'a day-old away forgotten')
})
