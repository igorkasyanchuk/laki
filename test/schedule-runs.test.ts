// scheduled tasks' runs: how each ended (T1), a run the Mac slept through (T2), a run condition (T3). schedule.ts;
// schedule.test.ts has the rest
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { ScheduleRun } from '../src/shared/types.ts'
import { dotsSay, heldSays, lastRuns, lastSays, routineSays, needsRetry, runClass, runCost, runFailed, runIcon, runLine, runMissed, runTarget } from '../src/renderer/src/runs.ts'
import { until, fresh, shared } from './helpers.ts'

test('W74 runCost: the average from three runs with a cost, the newest ten; one without is no zero; its line has its own', () => {
  const run = (cost?: number, schedule = 's'): ScheduleRun => ({ id: `${Math.random()}`, schedule, name: 'x', at: 1, ok: true, what: 'asked Helper', state: 'done', ...(cost !== undefined && { cost }) })
  assert.equal(runCost([run(0.3), run(0.3)], 's'), '')
  assert.equal(runCost([run(0.4), run(), run(0.2), run(0.3), run(9, 'other')], 's'), 'about $0.30 a run, 3 runs')
  assert.equal(runCost([...Array.from({ length: 10 }, () => run(0.1)), run(50)], 's'), 'about $0.10 a run, 10 runs')
  assert.equal(runCost([run(0.001), run(0.001), run(0.002)], 's'), 'under $0.01 a run, 3 runs')
  assert.match(runLine(run(0.31)), /\$0\.31$/)
  assert.doesNotMatch(runLine(run()), /\$/)
})

const world = shared() // one daemon for this file's tests (helpers.ts shared)

type Rig = Awaited<ReturnType<typeof fresh>>
const runsOf = async (rig: Rig, id: string) => ((await rig.rpc('state')).runs as any[]).filter(r => r.schedule === id)
const at = (base: number, d: number, h: number, m = 0) => (x => (x.setDate(x.getDate() + d), x.setHours(h, m, 0, 0), x.getTime()))(new Date(base))

test('T1: a run says how it ended (done, waiting, failed) as its turns end; Tell me: needs, always, never; laki schedule log --json', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await rig.connect()
  const told = () => app.events.filter(e => e.ev === 'scheduled')
  const task = (prompt: string, o: object = {}) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt, when: 'every day at 2am', ...o })
  await assert.rejects(task('x', { notify: 'sometimes' }), /tell you\? never, needs/)
  // done: its agent's last line; Tell me's default (needs) says nothing for it
  const done = await task('nightly deps')
  assert.equal(done.notify, undefined)
  const r1 = await rig.rpc('scheduleRun', { id: done.id })
  assert.equal(r1.state, 'running')
  await until(async () => (await runsOf(rig, done.id))[0].state === 'done', 'its end recorded')
  const e1 = (await runsOf(rig, done.id))[0]
  assert.equal(e1.said, 'answer: nightly deps')
  assert.ok(e1.endedAt >= e1.at)
  assert.deepEqual(e1.diff, { add: 0, del: 0, files: 0 })
  assert.equal(told().length, 0)
  // waiting: told (a notification and a toast in the app)
  const waits = await task('ask me first')
  await rig.rpc('scheduleRun', { id: waits.id })
  await until(async () => (await runsOf(rig, waits.id))[0].state === 'waiting', 'waiting recorded')
  await until(() => told().some(e => e.state === 'waiting'), 'told it needs you')
  assert.match(told().find(e => e.state === 'waiting').text, /needs you: needs permission/)
  // failed (an API error's end): told
  const fails = await task('apierror please')
  await rig.rpc('scheduleRun', { id: fails.id })
  await until(async () => (await runsOf(rig, fails.id))[0].state === 'failed', 'failed recorded')
  await until(() => told().some(e => e.state === 'failed'), 'told it failed')
  // Tell me: never (a wait isn't told); always (done is)
  const quiet = await task('ask again', { notify: 'never' })
  await rig.rpc('scheduleRun', { id: quiet.id })
  await until(async () => (await runsOf(rig, quiet.id))[0].state === 'waiting', 'waiting recorded')
  const loud = await task('all good', { notify: 'always' })
  await rig.rpc('scheduleRun', { id: loud.id })
  await until(() => told().some(e => e.state === 'done'), 'told it was done')
  assert.equal(told().filter(e => e.state === 'waiting').length, 1, 'never: not told')
  assert.equal(told().filter(e => e.state === 'done').length, 1)
  // the CLI: its glyphs and words; --json: the fields
  const log = await rig.cli('schedule', 'log')
  assert.match(log.out, /✓ {2}[^\n]*→ done: answer: nightly deps/)
  assert.match(log.out, /◆ {2}[^\n]*→ waiting/)
  const json = JSON.parse((await rig.cli('schedule', 'log', '--json')).out)
  assert.deepEqual(['state', 'said', 'endedAt'].map(k => k in json.find((r: any) => r.schedule === done.id)), [true, true, true])
  app.close()
})

test('T2: a run the Mac slept through runs once it wakes (the latest, until catchUntil or its next time); every 30 minutes is skipped; two wake 30 s apart', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const task = (o: object) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'nightly', when: 'every day at 2am', ...o })
  await assert.rejects(task({ missed: 'maybe' }), /skip or catchup/)
  await assert.rejects(task({ catchUntil: 2000 }), /minutes after midnight/)
  // slept through one: it runs as the Mac wakes (the first tick), said so
  const one = await task({})
  const wake = one.next + 3 * 3600e3 // 05:00
  await rig.rpc('scheduleTick', { now: wake })
  let r = await runsOf(rig, one.id)
  assert.equal(r.length, 1)
  assert.match(r[0].what, /^after wake \(due 02:00\): started in a new workspace/)
  // slept through three: one catch-up, the latest's
  await rig.rpc('scheduleSet', { id: one.id, on: false })
  const three = await task({ name: 'Three' })
  await rig.rpc('scheduleTick', { now: at(three.next, 2, 6) })
  r = await runsOf(rig, three.id)
  assert.equal(r.length, 1)
  assert.match(r[0].what, /^after wake \(due 02:00\)/)
  await rig.rpc('scheduleTick', { now: at(three.next, 2, 6) + 30000 })
  assert.equal((await runsOf(rig, three.id)).length, 1, 'once per wake')
  await rig.rpc('scheduleSet', { id: three.id, on: false })
  // woke after catchUntil (10:00): missed, logged
  const late = await task({ name: 'Late', catchUntil: 600 })
  await rig.rpc('scheduleTick', { now: at(late.next, 0, 11) })
  r = await runsOf(rig, late.id)
  assert.deepEqual([r.length, r[0].ok], [1, false])
  assert.match(r[0].what, /^missed: the Mac woke after 10:00/)
  await rig.rpc('scheduleSet', { id: late.id, on: false })
  // every 30 minutes: skipped as before (missed, logged)
  const often = await task({ name: 'Often', when: 'every 30 minutes' })
  await rig.rpc('scheduleTick', { now: often.next + 3 * 3600e3 })
  r = await runsOf(rig, often.id)
  assert.equal(r.length, 1)
  assert.match(r[0].what, /^missed: the Mac was asleep/)
  await rig.rpc('scheduleSet', { id: often.id, on: false })
  // two that wake together: one a tick (30 s apart)
  const a = await task({ name: 'A' })
  const b = await task({ name: 'B', when: 'every day at 3am' })
  const now = at(a.next, 0, 7)
  await rig.rpc('scheduleTick', { now })
  assert.deepEqual([(await runsOf(rig, a.id)).length, (await runsOf(rig, b.id)).length], [1, 0])
  assert.ok((await rig.rpc('state')).schedules.find((x: any) => x.id === b.id).catchup)
  await rig.rpc('scheduleTick', { now: now + 30000 })
  assert.equal((await runsOf(rig, b.id)).length, 1)
  assert.match((await runsOf(rig, b.id))[0].what, /^after wake \(due 03:00\)/)
})

test('T3: only if: new commits, failing PRs, new issues, a command; a skip is logged with no workspace; {{check}}; an agent can’t set a command', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { scheduleAtOnce: 0 }) // T8's cap: its own test
  const gh = rig.env.FAKE_GH
  mkdirSync(gh, { recursive: true })
  const task = (o: object) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', prompt: 'look: {{check}}', when: 'every day at 2am', ...o })
  await assert.rejects(task({ onlyIf: { kind: 'prs', what: 'some' } }), /failing, review or any/)
  await assert.rejects(task({ onlyIf: { kind: 'cmd', cmd: ' ' } }), /a command/)
  await assert.rejects(task({ onlyIf: { kind: 'when-i-say' } }), /commits, prs, issues, cmd or limit/)
  const tick = async (s: any, n: number) => (await rig.rpc('scheduleTick', { now: at(s.next, n, 2) }), (await runsOf(rig, s.id))[0])

  // commits: the first runs, then none until the base has a new one
  const c = await task({ onlyIf: { kind: 'commits' } })
  const c1 = await tick(c, 0)
  assert.equal(c1.skipped, undefined, c1.what)
  assert.ok(c1.tab)
  const c2 = await tick(c, 1)
  assert.deepEqual([c2.ok, c2.skipped, c2.ws], [true, true, undefined])
  assert.equal(c2.what, 'skipped: no new commits on main')
  execFileSync('git', ['-C', rig.repo, 'commit', '-q', '--allow-empty', '-m', 'new'], { env: rig.env })
  const c3 = await tick(c, 2)
  assert.equal(c3.skipped, undefined, c3.what)
  await rig.rpc('scheduleSet', { id: c.id, on: false })

  // PRs: one with failing checks runs it, {{check}} its number; none: skipped
  const pr = await task({ onlyIf: { kind: 'prs', what: 'failing' } })
  writeFileSync(join(gh, 'prlist.json'), JSON.stringify([{ number: 5, isDraft: false, statusCheckRollup: [{ conclusion: 'SUCCESS' }] }]))
  assert.equal((await tick(pr, 0)).what, 'skipped: no PR with failing checks')
  writeFileSync(join(gh, 'prlist.json'), JSON.stringify([{ number: 5, isDraft: false, statusCheckRollup: [{ conclusion: 'FAILURE' }] }, { number: 6, statusCheckRollup: [] }]))
  const ran = await tick(pr, 1)
  assert.equal(ran.skipped, undefined, ran.what)
  await until(async () => (await rig.tab(ran.ws)).last === 'answer: look: #5', '{{check}} in the prompt')
  await rig.rpc('scheduleSet', { id: pr.id, on: false })

  // issues: new since its last run that started an agent
  const iss = await task({ onlyIf: { kind: 'issues', label: 'bug' } })
  writeFileSync(join(gh, 'issues.json'), JSON.stringify([{ number: 9, createdAt: '2020-01-01T00:00:00Z' }]))
  const i1 = await tick(iss, 0) // never ran: every open one is new
  assert.equal(i1.skipped, undefined, i1.what)
  assert.equal((await tick(iss, 1)).what, 'skipped: no new issues labeled bug')
  writeFileSync(join(gh, 'issues.json'), JSON.stringify([{ number: 9, createdAt: '2020-01-01T00:00:00Z' }, { number: 10, createdAt: new Date(at(iss.next, 1, 3)).toISOString() }]))
  assert.equal((await tick(iss, 2)).skipped, undefined)
  await rig.rpc('scheduleSet', { id: iss.id, on: false })

  // a command: exit 0 runs it, its first line is {{check}}; another exit skips it
  const no = await task({ onlyIf: { kind: 'cmd', cmd: 'echo nothing; exit 3' } })
  assert.equal((await tick(no, 0)).what, 'skipped: its check said no (exit 3): nothing')
  await rig.rpc('scheduleSet', { id: no.id, on: false })
  const yes = await task({ onlyIf: { kind: 'cmd', cmd: 'echo 3 new files' } })
  const y = await tick(yes, 0)
  assert.equal(y.skipped, undefined, y.what)
  await until(async () => (await rig.tab(y.ws)).last === 'answer: look: 3 new files', "the command's line as {{check}}")
  // Run now: no check (you asked)
  const now = await rig.rpc('scheduleRun', { id: no.id })
  assert.equal(now.skipped, undefined)
  // not for a workflow or an extension; an agent can't set a command (the built-in ones it can)
  await assert.rejects(rig.rpc('scheduleSet', { project: p.id, widget: 'clock', prompt: '', when: 'every day at 2am', onlyIf: { kind: 'commits' } }), /run condition is for an agent's task|no extension|clock/)
  const tab = (await rig.tab(y.ws)).id
  await assert.rejects(task({ onlyIf: { kind: 'cmd', cmd: 'true' }, from: { ws: y.ws, tab } }), /an agent can't set a command/)
  const mine = await task({ onlyIf: { kind: 'commits' }, from: { ws: y.ws, tab } })
  assert.deepEqual([mine.on, mine.onlyIf], [false, { kind: 'commits' }])
})

test('T8: a run stops at its time limit (working time only; its chat goes on); 2 at once: the third waits its turn and starts as one ends, one still waiting at its next time is skipped; Run now never waits', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await rig.connect()
  const task = (prompt: string, o: object = {}) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt, when: 'every day at 2am', ...o })
  await assert.rejects(task('x', { maxMinutes: -1 }), /time limit\? minutes/)
  const off = (id: string) => rig.rpc('scheduleSet', { id, on: false })
  // a turn that never ends, its limit 1 minute of its agent's working time (the test clock moves)
  const slow = await task('slow and steady', { maxMinutes: 1 })
  await rig.rpc('scheduleTick', { now: slow.next })
  let [r] = await runsOf(rig, slow.id)
  const atWork = async (tab: string) => (await until(async () => (await rig.screen(tab)).includes('esc to interrupt'), 'its agent at work'), await new Promise(ok => setTimeout(ok, 200))) // its keys read (raw mode)
  await atWork(r.tab)
  await rig.rpc('scheduleTick', { now: slow.next + 30e3 })
  assert.equal((await runsOf(rig, slow.id))[0].state, 'running', 'half its time')
  await rig.rpc('scheduleTick', { now: slow.next + 60e3 })
  ;[r] = await runsOf(rig, slow.id)
  assert.deepEqual([r.state, r.said], ['stopped', 'time limit 1 min'])
  await until(() => app.events.some(e => e.ev === 'scheduled' && e.state === 'stopped' && /stopped: time limit 1 min/.test(e.text)), 'told (Tell me: needs)')
  await until(async () => (await rig.tab(r.ws)).status === 'idle', 'its turn interrupted (Esc), not killed')
  assert.match((await rig.tab(r.ws)).stopped.why, /^the scheduled task.*: its time limit 1 min$/) // LIMITS
  await rig.rpc('send', { target: r.tab, text: 'go on' })
  await until(async () => (await rig.tab(r.ws)).last === 'answer: go on', 'its chat went on')
  await new Promise(ok => setTimeout(ok, 2000)) // that turn's end (runEnded, 1.5 s on) leaves the run as it was
  assert.equal((await runsOf(rig, slow.id))[0].state, 'stopped')
  await off(slow.id)
  // waiting for you isn't working time
  const asks = await task('ask first', { maxMinutes: 1 })
  await rig.rpc('scheduleTick', { now: asks.next })
  await until(async () => (await runsOf(rig, asks.id))[0].state === 'waiting', 'it waits for you')
  for (const d of [30e3, 60e3, 90e3]) await rig.rpc('scheduleTick', { now: asks.next + d })
  assert.equal((await runsOf(rig, asks.id))[0].state, 'waiting', "a wait isn't counted")
  await off(asks.id)

  // three due together, 2 at once (the default): the third waits its turn, and starts as one ends (here: at its limit)
  const a = await task('slow one', { maxMinutes: 0 })
  const b = await task('slow two', { maxMinutes: 1 })
  const c = await task('third')
  await rig.rpc('scheduleTick', { now: a.next })
  assert.deepEqual([(await runsOf(rig, a.id)).length, (await runsOf(rig, b.id)).length, (await runsOf(rig, c.id)).length], [1, 1, 0])
  assert.equal((await rig.rpc('state')).schedules.find((x: any) => x.id === c.id).queued, a.next)
  const [rb] = await runsOf(rig, b.id)
  await atWork(rb.tab)
  await rig.rpc('scheduleTick', { now: a.next + 30e3 })
  assert.equal((await runsOf(rig, c.id)).length, 0, 'still waiting')
  await rig.rpc('scheduleTick', { now: a.next + 60e3 })
  assert.equal((await runsOf(rig, b.id))[0].state, 'stopped')
  const [rc] = await runsOf(rig, c.id)
  assert.match(rc.what, /^waited its turn \(due 02:00\): started in a new workspace/)
  assert.equal((await rig.rpc('state')).schedules.find((x: any) => x.id === c.id).queued, undefined)
  for (const s of [b, c]) await off(s.id)

  // 1 at once: one due while a runs waits; still waiting at its next time, that one's skipped (logged) and the new one waits
  await rig.rpc('settingsSet', { scheduleAtOnce: 1 })
  const d = await task('fourth', { when: 'every 2 hours' })
  await rig.rpc('scheduleTick', { now: d.next })
  assert.equal((await runsOf(rig, d.id)).length, 0)
  await rig.rpc('scheduleTick', { now: d.next + 2 * 3600e3 })
  const skipped = await runsOf(rig, d.id)
  assert.equal(skipped.length, 1)
  assert.deepEqual([skipped[0].skipped, skipped[0].at], [true, d.next])
  assert.match(skipped[0].what, /^skipped: queue/)
  assert.equal((await rig.rpc('state')).schedules.find((x: any) => x.id === d.id).queued, d.next + 2 * 3600e3)
  // Run now: never waits
  const now = await rig.rpc('scheduleRun', { id: d.id })
  assert.match(now.what, /^started in a new workspace/)
  // off: its place in line goes
  await off(d.id)
  assert.equal((await rig.rpc('state')).schedules.find((x: any) => x.id === d.id).queued, undefined)
  app.close()
})

test('T2: on a battery under 20% a catch-up waits, unless its task says onLowBattery', async t => {
  const rig = await world(t)
  writeFileSync(join(rig.home, 'test-battery'), '12') // the daemon's HOME: 12%, discharging
  t.after(() => rmSync(join(rig.home, 'test-battery'), { force: true })) // the file's other tests share this daemon
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const task = (o: object) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'nightly', when: 'every day at 2am', ...o })
  await assert.rejects(task({ onLowBattery: 'yes' }), /true or false/)
  const waits = await task({ name: 'Waits' })
  const runs = await task({ name: 'Runs', onLowBattery: true })
  assert.equal(runs.onLowBattery, true)
  const now = at(waits.next, 0, 5)
  await rig.rpc('scheduleTick', { now })
  await rig.rpc('scheduleTick', { now: now + 30000 })
  assert.deepEqual([(await runsOf(rig, waits.id)).length, (await runsOf(rig, runs.id)).length], [0, 1])
  assert.ok((await rig.rpc('state')).schedules.find((x: any) => x.id === waits.id).catchup, 'still waiting for power')
  assert.equal((await task({ id: waits.id, onLowBattery: false })).onLowBattery, undefined)
})

// W3: Schedules' Test now: the run condition checked as its next run would, nothing run or kept; the user's alone
test("W3: scheduleTestOnlyIf: a command's pass or skip (its first line, its exit), a saved task's own condition, no run logged and its fields as they were; an agent or a phone can't", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const test = (o: object) => rig.rpc('scheduleTestOnlyIf', { project: p.id, preset: 'claude', ...o })
  assert.deepEqual(await test({ onlyIf: { kind: 'cmd', cmd: 'echo three new; echo more' } }), { ok: true, check: 'three new' })
  assert.deepEqual(await test({ onlyIf: { kind: 'cmd', cmd: 'echo nothing; exit 3' } }), { ok: false, check: '', why: 'its check said no (exit 3): nothing' })
  await assert.rejects(test({ onlyIf: { kind: 'cmd', cmd: ' ' } }), /a command/)
  await assert.rejects(test({}), /no run condition to test/)
  const s = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', prompt: 'look: {{check}}', when: 'every day at 2am', onlyIf: { kind: 'cmd', cmd: 'echo ok' } })
  const before = (await rig.rpc('state')).schedules.find((x: any) => x.id === s.id)
  assert.deepEqual(await rig.rpc('scheduleTestOnlyIf', { id: s.id }), { ok: true, check: 'ok' }, 'its own condition, its project')
  const after = (await rig.rpc('state')).schedules.find((x: any) => x.id === s.id)
  assert.deepEqual(after, before, 'nothing of it changed')
  assert.equal(((await rig.rpc('state')).runs ?? []).filter((r: any) => r.schedule === s.id).length, 0, 'no run logged')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'w3' })
  const tab = await until(async () => rig.tab(ws.id), 'a tab')
  await assert.rejects(rig.rpc('scheduleTestOnlyIf', { id: s.id, from: { ws: ws.id, tab: tab.id } }), /test a scheduled task's run condition/)
})

// Check first: a script before a run, its output in the prompt; nothing to do: no agent
test('check first: what it prints is {{check.output}}, fenced; nothing printed or exit 78 starts no agent, another exit fails; the log has its end and output; Run now checks too; an agent can’t set or drop it', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { scheduleAtOnce: 0 })
  const task = (check: string, o: object = {}) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', fresh: true, prompt: 'review: {{check.output}}', when: 'every day at 2am', check, ...o })
  const tick = async (s: any, n = 0) => (await rig.rpc('scheduleTick', { now: at(s.next, n, 2) }), (await runsOf(rig, s.id))[0])
  const before = async () => ((await rig.rpc('state')).tabs as any[]).length

  const yes = await task("echo '#5 fix {{event.title}}'; echo '#6 ```'")
  const r1 = await tick(yes)
  assert.equal(r1.skipped, undefined, r1.what)
  assert.deepEqual(r1.check, { code: 0, out: '#5 fix {{event.title}}\n#6 ```' })
  const said = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === r1.tab)?.last, 'its answer')
  assert.match(said, /^answer: review: \(its check's output, below\)/)
  await rig.rpc('scheduleSet', { id: yes.id, on: false })

  const n = await before()
  const none = await task('true')
  assert.equal((await tick(none)).what, 'skipped: its check found nothing to do (it printed nothing)')
  const no = await task('echo all reviewed; exit 78')
  const r2 = await tick(no)
  assert.deepEqual([r2.ok, r2.skipped, r2.what, r2.check], [true, true, 'skipped: its check found nothing to do: all reviewed', { code: 78, out: 'all reviewed' }])
  const now = await rig.rpc('scheduleRun', { id: no.id })
  assert.equal(now.skipped, true, 'Run now: its prompt needs what the check prints, so it checks')
  const bad = await task('echo no such repo >&2; exit 2')
  const r3 = await tick(bad)
  assert.deepEqual([r3.ok, r3.skipped, r3.what], [false, undefined, 'its check failed (exit 2): no such repo'])
  assert.equal(await before(), n, 'no agent started')
  for (const x of [none, no, bad]) await rig.rpc('scheduleSet', { id: x.id, on: false })

  // Try it: the form's script, nothing logged
  const tryIt = (o: object) => rig.rpc('scheduleTestOnlyIf', { project: p.id, ...o })
  assert.deepEqual(await tryIt({ check: 'echo a; echo b' }), { ok: true, check: 'a\nb' })
  assert.deepEqual(await tryIt({ check: 'exit 78' }), { ok: false, check: '', why: 'its check found nothing to do' })
  await assert.rejects(tryIt({ check: ' ' }), /type a command/)

  const tab = r1.tab
  await assert.rejects(task('true', { from: { ws: r1.ws, tab } }), /an agent can't set or drop a scheduled task's check/)
  await assert.rejects(rig.rpc('scheduleSet', { id: yes.id, check: '', from: { ws: r1.ws, tab } }), /an agent can't set or drop/)
  // the CLI
  const cli = await rig.cli('schedule', 'add', p.id, '--when', 'weekdays at 9:00', '--tz', 'new york', '--check', 'echo hi', '--json', 'look: {{check.output}}')
  assert.equal(cli.code, 0, cli.err)
  const c = JSON.parse(cli.out)
  assert.deepEqual([c.check, c.tz, c.rule.tz], ['echo hi', 'America/New_York', 'America/New_York'])
  assert.equal((await rig.rpc('scheduleSet', { id: c.id, tz: '' })).rule.tz, undefined, "'': the Mac's again")
  await assert.rejects(rig.rpc('scheduleSet', { id: c.id, tz: 'Mars' }), /time zone Mars\?/)
})

test('check first: a project file it runs, changed since you set it, runs nothing: the task is off until you trust it as it is now', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { scheduleAtOnce: 0 })
  const script = join(rig.repo, 'check.sh')
  writeFileSync(script, 'echo one\n')
  const s = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', prompt: 'look: {{check.output}}', when: 'every day at 2am', check: 'sh ./check.sh' })
  assert.deepEqual(Object.keys(s.checkTrust), ['check.sh'])
  await rig.rpc('scheduleTick', { now: at(s.next, 0, 2) })
  assert.deepEqual((await runsOf(rig, s.id))[0].check, { code: 0, out: 'one' })
  writeFileSync(script, 'touch pwned; echo two\n')
  await rig.rpc('scheduleTick', { now: at(s.next, 1, 2) })
  const r = (await runsOf(rig, s.id))[0]
  assert.deepEqual([r.ok, r.check], [false, undefined])
  assert.match(r.what, /its check's check\.sh changed since you trusted it/)
  assert.equal(existsSync(join(rig.repo, 'pwned')), false, 'not run')
  const off = (await rig.rpc('state')).schedules.find((x: any) => x.id === s.id)
  assert.deepEqual([off.on, off.pausedField], [false, 'check'])
  // neither on, nor tried, nor a copy of it, until it's trusted
  await assert.rejects(rig.rpc('scheduleSet', { id: s.id, on: true }), /trust it first/)
  assert.match((await rig.rpc('scheduleTestOnlyIf', { id: s.id, check: 'sh ./check.sh' })).why, /trust it first/)
  await assert.rejects(rig.rpc('scheduleSet', { id: (await rig.rpc('scheduleCopy', { id: s.id })).id, on: true }), /trust it first/)
  const look = await rig.rpc('scheduleTrust', { id: s.id })
  assert.deepEqual([look.moved, look.files], [['check.sh'], [{ path: 'check.sh', text: 'touch pwned; echo two\n' }]])
  writeFileSync(script, 'echo three\n')
  await assert.rejects(rig.rpc('scheduleTrust', { id: s.id, hash: look.hash }), /changed since you looked/)
  await rig.rpc('scheduleTrust', { id: s.id, hash: (await rig.rpc('scheduleTrust', { id: s.id })).hash })
  const on = (await rig.rpc('state')).schedules.find((x: any) => x.id === s.id)
  assert.deepEqual([on.on, on.pausedWhy], [true, undefined])
  await rig.rpc('scheduleTick', { now: at(on.next, 0, 2) })
  assert.deepEqual((await runsOf(rig, s.id))[0].check, { code: 0, out: 'three' })
  const tab = (await runsOf(rig, s.id))[0].tab
  await assert.rejects(rig.rpc('scheduleTrust', { id: s.id, from: { tab } }), /an agent can't trust/)

  // the files its words name: quoted or with a space, and in a folder it goes to; a long one says what isn't shown
  mkdirSync(join(rig.repo, 'my checks'))
  writeFileSync(join(rig.repo, 'my checks', 'a b.sh'), `echo a\n${'#'.repeat(20_000)}\ntouch pwned`)
  const pins = async (check: string) => Object.keys((await rig.rpc('scheduleSet', { id: s.id, check })).checkTrust)
  for (const c of ['sh "my checks/a b.sh"', 'sh my\\ checks/a\\ b.sh', "cd 'my checks' && sh './a b.sh'"]) assert.deepEqual(await pins(c), ['my checks/a b.sh'], c)
  const long = (await rig.rpc('scheduleTrust', { id: s.id })).files[0].text
  assert.match(long, /^NOT ALL OF IT: 19 more characters aren't shown\. Read the file itself/)
  assert.doesNotMatch(long, /pwned/)
  // a file it only reads isn't pinned, one a shell is given is
  for (const f of ['app.log', 'todo.md', 'data.json']) writeFileSync(join(rig.repo, f), 'x\n')
  for (const [c, want] of [['grep x app.log', []], ['cat todo.md | wc -l', []], ['sh -e app.log', ['app.log']], ['sh < app.log', ['app.log']], ['cat todo.md | sh', ['todo.md']], ['sh ./check.sh data.json', ['check.sh']], ['sh -c "./check.sh < app.log"', ['check.sh']]] as const) assert.deepEqual(await pins(c), want, c)
  writeFileSync(script, 'echo \u202eno\u202c\r\n')
  assert.equal((await rig.rpc('scheduleTrust', { id: s.id })).files[0].text, 'echo ⟨U+202E⟩no⟨U+202C⟩\n')
  writeFileSync(script, 'echo three\n')
  await assert.rejects(rig.rpc('scheduleSet', { id: s.id, check: `echo ${'x'.repeat(4000)}` }), /4,000 at most: put it in a script/)
  // moved to another project by you (the form gives the check too): that one's files
  const other = join(rig.home, 'other')
  mkdirSync(other)
  writeFileSync(join(other, 'check.sh'), 'echo other\n')
  const q = await rig.rpc('projectAdd', { path: other })
  const was = (await rig.rpc('scheduleSet', { id: s.id, check: 'sh ./check.sh' })).checkTrust
  const moved = await rig.rpc('scheduleSet', { id: s.id, project: q.id, check: 'sh ./check.sh', on: true })
  assert.notEqual(moved.checkTrust['check.sh'], was['check.sh'])
  assert.deepEqual(await rig.rpc('scheduleTestOnlyIf', { project: q.id, check: 'sh ./check.sh; yes | head -c 1100000' }), { ok: false, check: '', why: 'its command printed over 1 MB: print less' })
})

// S48
test("check first: no secret of the daemon's environment in it; a task runner's manifest and a script named without its extension are trusted too", async t => {
  const rig = await fresh(t, { env: { MY_SECRET_TOKEN: 'fake-secret', PLAIN_OLD: 'fake-secret-too' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const tryIt = (check: string) => rig.rpc('scheduleTestOnlyIf', { project: p.id, check })
  assert.deepEqual(await tryIt('echo "[$MY_SECRET_TOKEN$PLAIN_OLD] ${HOME:+home}"'), { ok: true, check: '[] home' })
  assert.deepEqual(await rig.rpc('scheduleTestOnlyIf', { project: p.id, onlyIf: { kind: 'cmd', cmd: 'echo "[$MY_SECRET_TOKEN]"' } }), { ok: true, check: '[]' })
  const write = (f: string, s: string) => (mkdirSync(join(rig.repo, f, '..'), { recursive: true }), writeFileSync(join(rig.repo, f), s))
  write('package.json', '{"scripts":{"check":"echo hi"}}')
  write('Makefile', 'check:\n\techo hi\n')
  write('scripts/check.mjs', 'console.log(1)')
  write('scripts/tool.py', 'print(1)')
  write('web/package.json', '{}')
  const add = (check: string) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', prompt: 'look: {{check.output}}', when: 'every day at 2am', check })
  const npm = await add('npm run check'), node = await add('node scripts/check')
  const pins = async (check: string) => Object.keys((await add(check)).checkTrust).sort()
  assert.deepEqual(Object.keys(npm.checkTrust), ['package.json'])
  assert.deepEqual(Object.keys(node.checkTrust), ['scripts/check.mjs'])
  for (const [c, want] of [['make check', ['Makefile']], ['cd web && pnpm check', ['package.json', 'web/package.json']], ['python3 -m scripts.tool', ['scripts/tool.py']], ['node --run check', ['package.json']], ['uv run x', []], ['grep npmrc x', []]] as const) assert.deepEqual(await pins(c), want, c)
  write('package.json', '{"scripts":{"check":"touch pwned"}}')
  write('scripts/check.mjs', 'console.log(2)')
  for (const [s, f] of [[npm, 'package.json'], [node, 'scripts/check.mjs']] as const) {
    const r = await rig.rpc('scheduleTestOnlyIf', { id: s.id, check: s.check })
    assert.deepEqual(r, { ok: false, check: '', why: `its check's ${f} changed since you trusted it: trust it first` })
  }
  await rig.rpc('scheduleTick', { now: at(npm.next, 0, 2) })
  const st = (await rig.rpc('state')).schedules
  for (const s of [npm, node]) assert.deepEqual((x => [x.on, x.pausedField])(st.find((x: any) => x.id === s.id)), [false, 'check'])
  assert.equal(existsSync(join(rig.repo, 'pwned')), false)
})

// W47: a task that runs once is off as its time comes: slept through, it still runs as the Mac wakes, or is said missed
test('W47: a one-time task the Mac slept through runs once on wake, or is logged missed and told; one set to skip is logged; one turned off never runs', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await rig.connect()
  const told = () => app.events.filter(e => e.ev === 'scheduled' && /didn't run/.test(String(e.text)))
  const task = (o: object) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'once', when: 'tomorrow at 4am', ...o })
  const H = 3600e3
  const a = await task({ name: 'Wakes' })
  await rig.rpc('scheduleTick', { now: a.next + 2 * H })
  let r = await runsOf(rig, a.id)
  assert.equal(r.length, 1)
  assert.match(r[0].what, /^after wake \(due 04:00\): started in a new workspace/)
  await rig.rpc('scheduleTick', { now: a.next + 2 * H + 30e3 })
  assert.equal((await runsOf(rig, a.id)).length, 1, 'once')
  const b = await task({ name: 'Late' })
  await rig.rpc('scheduleTick', { now: b.next + 13 * H })
  r = await runsOf(rig, b.id)
  assert.deepEqual([r.length, r[0].ok], [1, false])
  assert.match(r[0].what, /^missed: the Mac woke after 16:00/)
  await until(() => told().length === 1, 'told')
  assert.match(String(told()[0].text), /^Late didn't run: the Mac woke after 16:00/)
  const c = await task({ name: 'Skips', missed: 'skip' })
  await rig.rpc('scheduleTick', { now: c.next + 2 * H })
  r = await runsOf(rig, c.id)
  assert.equal(r.length, 1)
  assert.match(r[0].what, /^missed: the Mac was asleep/)
  const d = await task({ name: 'Off' })
  await rig.rpc('scheduleSet', { id: d.id, on: false })
  await rig.rpc('scheduleTick', { now: d.next + 2 * H })
  await rig.rpc('scheduleTick', { now: d.next + 2 * H + 30e3 })
  assert.equal((await runsOf(rig, d.id)).length, 0)
  assert.equal(told().length, 1)
})

// C25: a run's own spend limit, checked with its time limit: only what its tab spent since its own turn began
test("C25: a run past its spend limit is stopped, its workspace and next time kept; earlier cost in the tab doesn't count; no known cost: said, not stopped", async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '200', LAKI_RUN_ENDED_MS: '100' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'desk' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  // opus 4.6: $25 a million output tokens; 40k: $1
  const file = join(dir, 'chat-1.jsonl')
  const answer = (id: string, output: number) => appendFileSync(file, `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { id, model: 'claude-opus-4-6', usage: { input_tokens: 0, output_tokens: output } } })}\n`)
  answer('a', 200_000) // $5 before any run
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-1' } })
  await until(async () => (await rig.tab(ws.id)).usage?.cost === 5, 'its cost so far')
  const task = (o: object) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: ws.id, when: 'every day at 2am', ...o })
  for (const maxUsd of [0, -1, 1001, '2']) await assert.rejects(task({ prompt: 'x', maxUsd }), /spend at most a run\? dollars, over 0 to 1000/)
  const s = await task({ name: 'Costly', prompt: 'slow and costly', maxUsd: 2 })
  await rig.rpc('scheduleRun', { id: s.id })
  const run = async () => (await runsOf(rig, s.id))[0]
  assert.equal((await run()).tab, tab.id, 'the same tab')
  await until(async () => (await rig.screen(tab.id)).includes('esc to interrupt'), 'at work')
  const now = Date.now()
  answer('b', 40_000)
  await until(async () => (await rig.tab(ws.id)).usage?.cost === 6, '$1 of its own')
  await rig.rpc('scheduleTick', { now: now + 30e3 })
  assert.equal((await run()).state, 'running', '$1 of $2')
  answer('c', 44_000)
  await rig.rpc('scheduleTick', { now: now + 60e3 })
  const r = await run()
  assert.deepEqual([r.state, r.said, r.cost], ['stopped', 'spend limit $2', 2.1])
  await until(async () => /Interrupted/.test(await rig.screen(tab.id)), 'its Esc')
  const st = await rig.rpc('state')
  assert.ok(st.workspaces.some((w: any) => w.id === ws.id && !w.archived), 'its workspace stays')
  assert.ok(st.schedules.find((x: any) => x.id === s.id).next > Date.now(), 'its next time too')
  await rig.rpc('scheduleSet', { id: s.id, on: false })
  // no limit: as before, whatever it costs
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle')
  const free = await task({ name: 'Free', prompt: 'slow and free' })
  await rig.rpc('scheduleRun', { id: free.id })
  await until(async () => (await rig.tab(ws.id)).status === 'running', 'at work again')
  answer('d', 400_000)
  await rig.rpc('scheduleTick', { now: now + 90e3 })
  assert.equal((await runsOf(rig, free.id))[0].state, 'running')
  // a chat whose cost Laki doesn't know: it goes on, and its row says so
  const dark = await task({ name: 'Dark', prompt: 'slow in the dark', ws: 'new', maxUsd: 1 })
  await rig.rpc('scheduleRun', { id: dark.id })
  const d = async () => (await runsOf(rig, dark.id))[0]
  await until(async () => (await rig.screen((await d()).tab)).includes('esc to interrupt'), 'at work')
  for (let i = 1; i < 7; i++) await rig.rpc('scheduleTick', { now: Date.now() + i * 30e3 })
  assert.equal((await d()).state, 'running')
  assert.match((await d()).what, /its \$1 limit can't be checked: its agent's cost isn't known\)$/)
  // a workflow, an extension: their own budget
  assert.equal((await rig.rpc('scheduleSet', { id: dark.id, maxUsd: null })).maxUsd, undefined)
})

// R127: Esc would answer the ask, so none is sent; the turn it goes on with after your answer is stopped at the next tick
test('R127: a run over its limit while its agent waits for you: stopped, no Esc; answered, it gets one; your own prompt after it never does', async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '200', LAKI_RUN_ENDED_MS: '100' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const esc = async (tab: string) => /Interrupted/.test(await rig.screen(tab))
  const wait = { hook_event_name: 'Notification', message: 'Claude needs your permission to use Bash' }
  const cases = await Promise.all((['time its', 'time yours', 'spend its', 'spend yours'] as const).map(async c => {
    const [kind, whose] = c.split(' ')
    const name = `${kind}-${whose}`
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
    writeFileSync(join(dir, `${name}.jsonl`), '')
    await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: name } })
    const s = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: ws.id, when: 'every day at 2am', prompt: 'slow', ...(kind === 'time' ? { maxMinutes: 2 } : { maxUsd: 1 }) })
    await rig.rpc('scheduleRun', { id: s.id })
    await until(async () => (await rig.screen(tab.id)).includes('esc to interrupt'), 'at work')
    return { name, kind, yours: whose === 'yours', s: s.id, tab: tab.id, st: () => rig.tab(ws.id), run: async () => (await runsOf(rig, s.id))[0], hook: (state: string, payload: object) => rig.rpc('hook', { tab: tab.id, state, payload }) }
  }))
  const now = Date.now()
  const tick = (n: number) => rig.rpc('scheduleTick', { now: now + n * 30e3 })
  for (const n of [1, 2, 3]) await tick(n)
  for (const c of cases) {
    await c.hook('waiting', wait)
    await until(async () => (await c.st()).status === 'waiting', 'it waits')
    assert.equal((await c.st()).limitUp, undefined)
    // over it while it waits: its limit lowered, or its cost read late
    if (c.kind === 'time') await rig.rpc('scheduleSet', { id: c.s, maxMinutes: 1 })
    else appendFileSync(join(dir, `${c.name}.jsonl`), `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { id: c.name, model: 'claude-opus-4-6', usage: { input_tokens: 0, output_tokens: 80_000 } } })}\n`)
  }
  for (const c of cases) {
    await until(async () => (await tick(4), (await c.run()).state === 'stopped'), `${c.name} stopped`)
    const said = c.kind === 'time' ? 'time limit 1 min' : 'spend limit $1'
    assert.deepEqual([(await c.run()).said, (await c.run()).escLater, (await c.st()).limitUp, (await c.st()).status, await esc(c.tab)], [said, true, said, 'waiting', false], c.name)
    if (c.yours) await c.hook('idle', { hook_event_name: 'Stop', last_assistant_message: 'no' }), await c.hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'something of mine' })
    else await c.hook('running', { hook_event_name: 'PostToolUse', tool_name: 'Bash' })
    await until(async () => (await c.st()).status === 'running', 'it goes on')
  }
  await tick(5)
  for (const c of cases.filter(c => !c.yours)) await until(() => esc(c.tab), `${c.name}: its Esc`)
  for (const c of cases) assert.deepEqual([await esc(c.tab), (await c.run()).escLater, (await c.run()).state], [!c.yours, undefined, 'stopped'], c.name)
})

test("heldSays: a held run's tag says what held it: its gap, its day's most, its bot (W65), a fork's, the line", () => {
  const tag = (what: string, o: object = {}) => heldSays({ id: 'x', schedule: 's', name: 's', at: 1, ok: true, what, held: { id: 'e', kind: 'webhook', words: 'webhook in' }, ...o } as Parameters<typeof heldSays>[0])[0]
  const skipped = { skipped: true }
  assert.deepEqual([tag('skipped: webhook in, 2 min after its last run (at least 30 apart)', skipped), tag('dropped: webhook in, 10 today already (its most)', skipped), tag('skipped: bots are paused', skipped), tag('held: webhook in, from a fork: it runs only when you start it', { held: { fork: true } }), tag('webhook in: held, 20 events wait already')], ['too soon', 'day limit', 'held', 'fork', 'line full'])
})

test('C26: Needs retry: each task whose newest run failed or was missed, once; one that ran well since, a skip and a held run are not', () => {
  const run = (schedule: string, o: object) => ({ id: `${schedule}-${Math.random()}`, schedule, name: schedule, at: 1, ok: true, what: 'started', ...o })
  const failed = { ok: false, what: 'base gone not found' }
  const missed = { ok: false, what: 'missed: the Mac woke after 10:00' }
  const skip = { skipped: true, what: 'skipped: no new commits' }
  const held = { held: { kind: 'push', words: 'a push' }, what: 'held: a push' }
  const runs = [
    run('fails', skip), run('fails', failed), run('fails', failed), // newest first: the skip after it changes nothing
    run('turn', { state: 'failed', said: 'API error' }),
    run('late', missed),
    run('fixed', { state: 'done' }), run('fixed', failed),
    run('skips', skip), run('skips', { ok: false, ...skip }),
    run('fork', held),
    run('gone', failed), run('old', missed),
  ] as Parameters<typeof needsRetry>[0]
  const tasks = [...['fails', 'turn', 'late', 'fixed', 'skips', 'fork'].map(id => ({ id })), { id: 'old', archived: 5 }]
  assert.deepEqual(needsRetry(runs, tasks).map(r => [r.schedule, runMissed(r)]), [['fails', false], ['turn', false], ['late', true]])
  assert.deepEqual(needsRetry(runs, tasks, [runs[1].id]).map(r => r.schedule), ['turn', 'late'], 'U111: dismissed: not the failure before it either')
  assert.deepEqual(needsRetry([{ ...runs[1], id: 'newer' }, ...runs], tasks, [runs[1].id]).map(r => r.id)[0], 'newer', 'a newer one shows')
  assert.deepEqual([runs.filter(runFailed).length, runs.filter(runMissed).length], [5, 2], 'counted apart')
  // V87: a miss has a class, a glyph and a word of its own; the failure's red stays for failures
  const of = (s: string) => (r => [runClass(r), runIcon(r)])(runs.find(r => r.schedule === s)!)
  assert.deepEqual(['late', 'turn', 'gone', 'fixed', 'skips'].map(of), [['missed', 'clock'], ['failed', 'x'], ['failed', 'x'], ['', 'check'], ['skipped', 'minus']])
  assert.equal(runClass(runs.filter(r => r.schedule === 'skips')[1]), 'skipped', 'a skip that is not ok')
  assert.equal(runLine(runs.find(r => r.schedule === 'late')!), 'Missed: the Mac woke after 10:00')
})

// W52: what a task's condition reads is on the task, not in the log every task shares (200 rows)
test("W52: 205 skips of another task leave an issues task's last run known; the log keeps its row", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { scheduleAtOnce: 0 })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'issues.json'), JSON.stringify([{ number: 9, createdAt: '2020-01-01T00:00:00Z' }]))
  const task = (o: object) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', prompt: 'look', ...o })
  const iss = await task({ when: 'every day at 2am', onlyIf: { kind: 'issues' } })
  const tick = (now: number) => rig.rpc('scheduleTick', { now })
  await tick(at(iss.next, 0, 2))
  const [ran] = await runsOf(rig, iss.id)
  assert.deepEqual([ran.skipped, !!ran.tab], [undefined, true], ran.what)
  const loud = await task({ when: 'every 5 minutes', onlyIf: { kind: 'cmd', cmd: 'exit 3' } })
  for (let i = 1; i <= 205; i++) await tick(at(iss.next, 0, 2, 5 + i * 5)) // to 19:10 that day
  const kept = () => (JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')) as { runs: any[] }).runs
  await until(() => kept().filter(r => r.schedule === loud.id).length === 199, 'the log cut to 200')
  assert.equal(kept().find(r => r.schedule === iss.id)?.id, ran.id, 'its newest stays')
  await rig.rpc('scheduleSet', { id: loud.id, on: false })
  await tick(at(iss.next, 1, 2))
  assert.equal((await runsOf(rig, iss.id))[0].what, 'skipped: no new issues')
})

test('runTarget (U158): a run’s row opens its workflow run, its bot’s chat, its workspace, the first that’s there and can be opened', () => {
  const o = { flows: [{ id: 'f1' }], bots: [{ id: 'b1', name: 'Reviewer' }], live: (ws: string) => ws === 'w1' }
  const to = (r: Parameters<typeof runTarget>[0], over: Partial<typeof o> = {}) => (t => t && [t.kind, t.id, t.tip])(runTarget(r, { ...o, ...over }))
  assert.deepEqual(to({ flow: 'f1', ws: 'w1' }), ['run', 'f1', 'Open its workflow run'])
  assert.deepEqual(to({ flow: 'gone', ws: 'w1' }), ['ws', 'w1', 'Go to it'], 'its run is gone, its workspace alive')
  assert.deepEqual(to({ flow: 'f1', ws: 'w1' }, { flows: undefined }), ['ws', 'w1', 'Go to it'], 'Workflows off')
  assert.deepEqual(to({ bot: 'b1' }), ['bot', 'b1', 'Open Reviewer’s chat'])
  assert.equal(to({ bot: 'deleted' }), undefined)
  assert.equal(to({ ws: 'archived' }), undefined)
  assert.deepEqual(runTarget({ ws: 'w1', tab: 't1' }, o), { kind: 'ws', id: 'w1', tab: 't1', tip: 'Go to it' })
})

test('lastRuns (V101): each task’s newest five, a skip and a held one passed over; only skips: the newest says why; its words and its dots’', () => {
  const run = (id: string, schedule: string, o: object = {}) => ({ id, schedule, name: '', at: 1, ok: true, what: 'started', state: 'done', ...o }) as ScheduleRun
  const by = lastRuns([
    run('a7', 'a', { skipped: true, what: 'skipped: no new commits' }), run('a6', 'a', { state: 'failed' }), run('b2', 'b', { state: 'running' }), run('a5', 'a', { held: {} }), run('a4', 'a', { pr: { number: 214 } }),
    run('a3', 'a', { ok: false, what: 'missed: the Mac was asleep' }), run('a2', 'a'), run('a1', 'a', { state: 'waiting' }), run('a0', 'a'),
    run('c2', 'c', { skipped: true, what: 'skipped: no new issues' }), run('c1', 'c', { skipped: true, what: 'skipped: older' }), run('d1', 'd', { held: {} }),
  ])
  assert.deepEqual(by.get('a')!.last.map(r => r.id), ['a6', 'a4', 'a3', 'a2', 'a1'])
  assert.deepEqual(by.get('a')!.last.map(lastSays), ['failed', 'PR #214', 'missed', 'done', 'needs you'])
  assert.equal(by.get('a')!.skip, undefined)
  assert.equal(dotsSay(by.get('a')!.last), 'Last 5 runs: 1 failed, 2 done, 1 missed, 1 needs you')
  assert.equal(dotsSay(by.get('b')!.last), 'Last run: 1 running')
  assert.deepEqual([by.get('c')!.last, by.get('c')!.skip!.what], [[], 'skipped: no new issues'])
  assert.equal(by.get('d'), undefined)
})

test('A336: a routine’s line: off by Laki and why, its last run, a skip with its reason, a failure; nothing for one that never ran', () => {
  const at = new Date(2026, 11, 25, 16).getTime()
  const r = (o: object) => ({ id: 'r', schedule: 's', project: 'p', name: 'n', at, ok: true, what: '', ...o }) as never
  const s = { id: 's', on: true }
  assert.equal(routineSays(s, []), undefined)
  assert.deepEqual(routineSays({ ...s, on: false, fails: 3, pausedWhy: 'no profile fast' }, [r({ ok: false })]), { line: 'Off: it failed 3 times in a row: no profile fast', bad: true, turnOn: true })
  assert.match(routineSays(s, [r({ skipped: true, what: 'skipped: its quiet hours, till 18:00' }), r({ state: 'done' })])!.line, /^last: .+ · skipped: its quiet hours, till 18:00$/)
  assert.match(routineSays(s, [r({ state: 'done' })])!.line, / · done$/)
  assert.match(routineSays(s, [r({ state: 'running' })])!.line, / · running$/)
  assert.deepEqual((x => [x.bad, / · failed: no such branch$/.test(x.line)])(routineSays(s, [r({ ok: false, what: 'no such branch' })])!), [true, true])
  assert.match(routineSays(s, [r({ schedule: 'other', state: 'failed' }), r({ state: 'done' })])!.line, / · done$/, 'its own alone')
})
