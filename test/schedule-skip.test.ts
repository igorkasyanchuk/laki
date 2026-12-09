// Skip next run (schedule.ts scheduleSkip, laki schedule skip): the run due at the task's next time doesn't happen,
// logged, never caught up; the one after runs; --undo before it puts it back; a task on an event has none to skip
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { fresh } from './helpers.ts'

test('skip next run: that one skipped (you asked), the next runs; --undo restores it; an event task refuses', async t => {
  const rig = await fresh(t)
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:o/repo.git'], { cwd: rig.repo })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const s = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'nightly deps', when: 'every day at 2am' })
  const v = async () => await rig.rpc('state')
  const task = async () => (await v()).schedules.find((x: { id: string }) => x.id === s.id)

  assert.equal((await rig.rpc('scheduleSkip', { id: s.id })).skip, s.next)
  await rig.rpc('scheduleTick', { now: s.next + 30e3 }) // half a minute late: still that one
  let w = await v()
  assert.deepEqual(w.runs.map((r: { what: string; skipped?: boolean }) => [r.what, r.skipped]), [['skipped (you asked)', true]])
  assert.equal(w.workspaces.length, 0, 'no workspace made')
  const t2 = await task()
  assert.equal(t2.skip, undefined)
  assert.equal(t2.next, (d => d.setDate(d.getDate() + 1))(new Date(s.next)))
  // never caught up: the tick long after it (the Mac asleep) logs no missed run of it
  await rig.rpc('scheduleTick', { now: s.next + 3 * 3600e3 })
  assert.equal((await v()).runs.length, 1)
  // the one after runs
  await rig.rpc('scheduleTick', { now: t2.next })
  w = await v()
  assert.equal(w.runs.length, 2)
  assert.ok(w.runs[0].ok && !w.runs[0].skipped, w.runs[0].what)

  // --undo before its time: it runs after all
  const t3 = await task()
  const cli = await rig.cli('schedule', 'skip', s.id)
  assert.equal(cli.code, 0, cli.err)
  assert.match(cli.out, /skipped; the one after runs/)
  assert.equal((await task()).skip, t3.next)
  const undo = await rig.cli('schedule', 'skip', s.id, '--undo')
  assert.equal(undo.code, 0, undo.err)
  assert.equal((await task()).skip, undefined)
  await rig.rpc('scheduleTick', { now: t3.next })
  w = await v()
  assert.equal(w.runs.length, 3)
  assert.ok(!w.runs[0].skipped, w.runs[0].what)

  // the Mac asleep past the skipped one and the one after: that one caught up as usual
  const t4 = await task()
  await rig.rpc('scheduleSkip', { id: s.id })
  const day = 24 * 3600e3
  await rig.rpc('scheduleTick', { now: t4.next + day + 3600e3 })
  w = await v()
  assert.deepEqual(w.runs.slice(0, 2).map((r: { at: number; skipped?: boolean }) => [r.at === t4.next, !!r.skipped]), [[false, false], [true, true]], JSON.stringify(w.runs.slice(0, 2)))

  // on an event: no next run to skip
  const ev = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'fix CI', trigger: { event: 'ci.failed' } })
  await assert.rejects(rig.rpc('scheduleSkip', { id: ev.id }), /runs on an event: no next run to skip/)
})
