// W111: what a scheduled task was starting as the daemon died (scheduleCut.ts): started once by the next one, or its log
// says it was cut off; never twice
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { ScheduleRun } from '../src/shared/types.ts'
import { heldSays, needsRetry } from '../src/renderer/src/runs.ts'
import { fresh, until } from './helpers.ts'

type Rig = Awaited<ReturnType<typeof fresh>>
const stateFile = (rig: Rig) => join(rig.data, 'state.json')
const kept = (rig: Rig, id: string) => JSON.parse(readFileSync(stateFile(rig), 'utf8')).schedules.find((s: any) => s.id === id)
const look = async (rig: Rig, id: string) => (v => ({ task: v.schedules.find((s: any) => s.id === id), runs: v.runs.filter((r: any) => r.schedule === id) as ScheduleRun[], made: v.workspaces.filter((w: any) => w.schedule === id) }))(await rig.rpc('state'))
// a task's start held in its check until the file is there
async function world(t: Parameters<typeof fresh>[0]) {
  const rig = await fresh(t)
  const go = join(rig.home, 'go')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { scheduleAtOnce: 0 })
  const task = (name: string, o: object = {}) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', name, prompt: name, when: 'every day at 2am', ...o })
  const check = `while [ ! -f '${go}' ]; do sleep 0.05; done; echo go`
  // the daemon killed once the task's start is on disk, and a new one
  const crash = async (id: string, n = 1) => {
    await until(() => kept(rig, id).starting?.length === n, 'its start under way, on disk')
    process.kill(rig.info().pid, 'SIGKILL')
    await rig.stop()
    await rig.start()
    writeFileSync(go, '')
  }
  // the state as it's on disk changed, with no daemon on
  const edit = async (f: (s: any) => void) => {
    await rig.stop()
    const s = JSON.parse(readFileSync(stateFile(rig), 'utf8'))
    f(s)
    writeFileSync(stateFile(rig), JSON.stringify(s))
    await rig.start()
  }
  return { rig, go, p, task, check, crash, edit }
}

test('W111: two due at once, killed as the first starts: each runs once after it, a once task too', async t => {
  const { rig, task, check, crash } = await world(t)
  const a = await task('First', { check })
  const b = await task('Second')
  const c = await task('Once', { when: 'tomorrow at 2am' })
  const now = Math.max(a.next, c.next)
  void rig.rpc('scheduleTick', { now })
  await crash(a.id)
  assert.equal((await look(rig, a.id)).task.starting, undefined, 'not in the view')
  await rig.rpc('scheduleTick', { now: now + 30_000 })
  await rig.rpc('scheduleTick', { now: now + 60_000 })
  for (const s of [a, b, c]) {
    const { runs, made } = await look(rig, s.id)
    assert.deepEqual([runs.length, made.length], [1, 1], s.name)
    assert.match(runs[0].what, /^after a restart \(due 02:00\): started in a new workspace/)
  }
  assert.equal(kept(rig, a.id).starting, undefined)
})

test('W111: one that waited in line, a catch-up, one after another task: killed as it starts, each runs once', async t => {
  const { rig, go, task, check, crash, edit } = await world(t)
  const again = async (id: string, now: number, says: RegExp) => {
    await crash(id)
    await rig.rpc('scheduleTick', { now })
    await rig.rpc('scheduleTick', { now: now + 30_000 })
    const { runs, made } = await look(rig, id)
    assert.deepEqual([runs.length, made.length], [1, 1])
    assert.match(runs[0].what, says)
    rmSync(go)
  }
  const line = await task('Line', { check })
  const now = Date.now()
  await edit(s => (s.schedules.find((x: any) => x.id === line.id).queued = now - 60_000))
  void rig.rpc('scheduleTick', { now })
  await again(line.id, now, /^waited its turn \(due \d\d:\d\d\): started/)
  const wake = await task('Wake', { check })
  await edit(s => (s.schedules.find((x: any) => x.id === wake.id).catchup = { due: now - 60_000, until: now + 3600e3 }))
  void rig.rpc('scheduleTick', { now })
  await again(wake.id, now, /^after wake \(due \d\d:\d\d\): started/)
  const first = await task('Before')
  const next = await task('After', { when: '', after: { task: first.id, when: 'any' }, check })
  await rig.rpc('scheduleRun', { id: first.id })
  await again(next.id, Date.now(), /^after Before.* \(done\): started/)
})

test('W111: one whose workspace was made, or that was cut off once already: a row that says so, no second start; Run now is its retry', async t => {
  const { rig, task, edit } = await world(t)
  const a = await task('Made')
  const b = await task('Twice')
  await rig.rpc('scheduleRun', { id: a.id })
  const ws = (await look(rig, a.id)).made[0]
  const at = Date.now()
  await edit(s => {
    s.runs = []
    s.schedules.find((x: any) => x.id === a.id).starting = [{ id: 'm1', at, since: ws.created - 1 }]
    s.schedules.find((x: any) => x.id === b.id).starting = [{ id: 'm2', at, since: at, again: true }]
  })
  await rig.rpc('scheduleTick', { now: at })
  await rig.rpc('scheduleTick', { now: at + 30_000 })
  const [x, y] = [await look(rig, a.id), await look(rig, b.id)]
  assert.deepEqual([x.runs.map(r => [r.ok, r.what, r.ws]), x.made.length], [[[false, 'cut off by a restart while it was starting', ws.id]], 1])
  assert.deepEqual([y.runs.map(r => [r.ok, r.what, r.ws]), y.made.length], [[[false, 'cut off by a restart while it was starting', undefined]], 0])
  assert.deepEqual(needsRetry([...x.runs, ...y.runs], [a, b]).length, 2, 'both in Needs retry')
})

test('W111: two events in one read, killed between: both run once; one cut off keeps its event for Run it', async t => {
  const { rig, p, task, check, crash, edit } = await world(t)
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:o/repo.git'], { cwd: rig.repo })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  const runs = (...ids: number[]) => writeFileSync(join(rig.env.FAKE_GH, 'runlist.json'), JSON.stringify(ids.map(id => ({ databaseId: id, status: 'completed', conclusion: 'failure', event: 'push', displayTitle: `red ${id}`, url: `https://github.com/o/repo/actions/runs/${id}` }))))
  const s = await task('CI', { project: p.id, when: '', trigger: { event: 'ci.failed', gap: 0 }, check, prompt: 'fix {{event.url}}' })
  runs(1)
  await rig.rpc('eventTick')
  runs(3, 2, 1)
  void rig.rpc('eventTick')
  await crash(s.id, 2)
  await rig.rpc('scheduleTick')
  await rig.rpc('eventTick')
  const { runs: rows, made } = await look(rig, s.id)
  assert.deepEqual([rows.length, made.length, rows.every(r => r.ok)], [2, 2, true])
  await until(() => ['runs/2', 'runs/3'].every(x => rig.fakeLog().some(l => JSON.stringify(l).includes(x))), 'each with its own event')
  await edit(x => {
    const it = x.schedules.find((y: any) => y.id === s.id)
    it.starting = [{ id: 'm3', at: Date.now(), since: Date.now(), again: true, ev: { id: '4', kind: 'ci.failed', words: 'CI failed on main', url: 'https://github.com/o/repo/actions/runs/4' } }]
  })
  await rig.rpc('scheduleTick')
  const [cut] = (await look(rig, s.id)).runs
  assert.deepEqual([cut.what, heldSays(cut)[0]], ['cut off by a restart while it was starting', 'cut off'])
  assert.match((await rig.rpc('scheduleRelease', { run: cut.id })).what, /^you started it, CI failed on main: started/)
})

test('W111: an event in line whose workspace was made: its row alone, no second run nor one with no event, and a task after it starts; one taken out of its gap’s line is first in it again; one that waited over 30 min in line still starts', async t => {
  const { rig, p, task, edit } = await world(t)
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:o/repo.git'], { cwd: rig.repo })
  const ev = (n: number) => ({ id: String(n), kind: 'ci.failed', words: `CI failed ${n}`, url: `https://github.com/o/repo/actions/runs/${n}` })
  const line = await task('Line', { project: p.id, when: '', trigger: { event: 'ci.failed' }, prompt: 'fix {{event.url}}' })
  const after = await task('After', { when: '', after: { task: line.id, when: 'any' } })
  const gap = await task('Gap', { project: p.id, when: '', trigger: { event: 'ci.failed' }, prompt: 'fix {{event.url}}' })
  const often = await task('Often', { when: 'every 2 hours' })
  await rig.rpc('scheduleRun', { id: line.id })
  const ws = (await look(rig, line.id)).made[0]
  const now = Date.now()
  await edit(s => {
    s.runs = []
    const of = (id: string) => s.schedules.find((x: any) => x.id === id)
    Object.assign(of(line.id), { again: { at: now, why: 'line', late: 'tried again', events: [{ run: 'w1', ev: ev(1) }] }, starting: [{ id: 'm1', at: now, since: ws.created - 1, ev: ev(1), waited: 'w1' }] })
    Object.assign(of(gap.id), { ranAt: now - 3600e3, again: { at: now + 30 * 60e3, why: 'gap', events: [{ run: 'w3', ev: ev(3) }] }, starting: [{ id: 'm2', at: now, since: now, ev: ev(2), waited: 'w2' }] })
    of(often.id).starting = [{ id: 'm3', at: now - 40 * 60e3, since: now, late: 'waited its turn (due 02:00)' }]
  })
  await rig.rpc('scheduleTick', { now })
  await rig.rpc('scheduleTick', { now: now + 30_000 })
  const l = await look(rig, line.id)
  assert.deepEqual([l.runs.map(r => r.what), l.made.length, l.task.again], [['cut off by a restart while it was starting'], 1, undefined])
  await until(async () => (await look(rig, after.id)).runs.length === 1, 'the task after it')
  const g = await look(rig, gap.id)
  assert.deepEqual([g.runs.length, g.made.length, g.task.again.runs], [1, 1, ['w3']])
  await until(() => rig.fakeLog().some(x => JSON.stringify(x).includes('runs/2')), 'the oldest first')
  assert.match((await look(rig, often.id)).runs[0].what, /^waited its turn \(due 02:00\): started/)
})

test('W112: laki schedule add --soon hold', async t => {
  const { rig, p } = await world(t)
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:o/repo.git'], { cwd: rig.repo })
  const cli = await rig.cli('schedule', 'add', p.id, '--on', 'ci.failed', '--soon', 'hold', '--json', 'fix it')
  assert.equal(cli.code, 0, cli.err)
  assert.deepEqual((({ trigger, prompt }) => [trigger, prompt])(JSON.parse(cli.out)), [{ event: 'ci.failed', soon: 'hold' }, 'fix it'])
})

test("W111: a workflow's run under way as Laki restarted goes on: its row runs with it, nothing held to start twice, its end told and the task after it started", async t => {
  const { rig, p, task, edit } = await world(t)
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'long', text: '# Long\nWaits.\n\nruns in: main\n\n## start\ninput: task?\nnext: a\n\n## a\nask: Done?\n- Yes → e\n- No → e\n\n## e\nend: success\n' })
  const s = await rig.rpc('scheduleSet', { project: p.id, workflow: 'long', prompt: 'go', when: 'every day at 9am' })
  const after = await task('After', { when: '', after: { task: s.id, when: 'done' } })
  const { flow } = await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await rig.rpc('flowGet', { id: flow })).status === 'waiting', 'its run waits')
  await edit(x => {
    x.runs = []
    x.schedules.find((y: any) => y.id === s.id).starting = [{ id: 'm1', at: Date.now(), since: x.flows.find((f: any) => f.id === flow).started - 1, ev: { id: '1', kind: 'ci.failed', words: 'CI failed 1' } }]
  })
  await rig.rpc('scheduleTick')
  const row = (await look(rig, s.id)).runs[0]
  assert.deepEqual([row.ok, row.state, row.flow, row.held], [true, 'running', flow, undefined])
  await rig.rpc('flowAnswer', { id: flow, n: 0 })
  await until(async () => (await look(rig, s.id)).runs[0].state === 'done', 'its end')
  await until(async () => (await look(rig, after.id)).runs.length === 1, 'the task after it')
})
