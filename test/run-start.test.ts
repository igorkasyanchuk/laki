// R173: whether a scheduled run really began (shared/runStart.ts), and its one second start (daemon/runCheck.ts)
import assert from 'node:assert/strict'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { leftNothing, type RunStart, skipOn, skipTime, START_CHECK, startOf, startSays } from '../src/shared/runStart.ts'
import type { ScheduleRun } from '../src/shared/types.ts'
import { fresh, openrouter, reply, seen, sleep, until } from './helpers.ts'

const M = 60e3
const at = (o: Partial<RunStart> = {}): RunStart => ({ sentAt: 100 * M, is: 'delivered', ...o })
const there = { there: true, known: true }

test('R173: a start\'s state is from facts: a turn begun after the hand-over, its queue, its end; a clock set back waits again', () => {
  const is = (s: RunStart, f: object, now: number, ended = false) => (x => [x.is, x.next])(startOf(s, ended, { ...there, ...f }, now))
  assert.deepEqual(is(at(), {}, 102 * M), ['delivered', 105 * M])
  assert.deepEqual(is(at(), {}, 105 * M), ['lost', undefined])
  assert.deepEqual(is(at(), {}, 40 * M), ['delivered', 45 * M])
  assert.deepEqual(is(at({ beganAt: 101 * M }), {}, 105 * M), ['working', undefined])
  assert.deepEqual(is(at({ beganAt: 99 * M }), {}, 105 * M), ['lost', undefined], 'activity before it doesn\'t count')
  assert.deepEqual(is(at({ beganAt: 101 * M, again: { at: 105 * M, why: 'x' } }), {}, 111 * M), ['lost', undefined], 'nor the first try\'s after the second start')
  assert.deepEqual(is(at(), { queued: true, hold: 'behind claude’s turn' }, 105 * M), ['queued', 115 * M])
  assert.deepEqual(is(at(), {}, 105 * M, true), ['finished', undefined])
  assert.deepEqual(is(at(), { known: false }, 105 * M), ['delivered', undefined], 'an agent that says no turns: never called lost')
  assert.deepEqual(is(at({ is: 'queued' }), {}, 115 * M), ['delivered', 120 * M], 'what it waited for is over: its five minutes from now')
  assert.equal(startOf(at(), false, { there: false, known: true }, 105 * M).why, 'its tab was closed')
  assert.equal(START_CHECK, 5 * M)
})

test('R173: what a skip waits on, and which steps leave nothing', () => {
  assert.deepEqual(['release v0.110.0', 'pr #26', 'workspace fix-cart', 'check: fix-cart', 'time 23:30'].map(skipOn), [{ kind: 'release', ref: '0.110.0' }, { kind: 'pr', ref: '26' }, { kind: 'workspace', ref: 'fix-cart' }, { kind: 'check', ref: 'fix-cart' }, { kind: 'time', ref: '23:30' }])
  assert.deepEqual(['release latest; rm -rf', 'pr abc', 'the moon', '', 7].map(skipOn), Array(5).fill(undefined))
  const noon = new Date(2026, 11, 24, 23, 0).getTime()
  assert.equal(skipTime('23:30', noon), noon + 30 * M)
  assert.equal(new Date(skipTime('0:15', noon)!).getDate(), 25, 'the next day\'s')
  assert.deepEqual([skipTime('25:00', noon), skipTime('soon', noon)], [undefined, undefined])
  assert.deepEqual([leftNothing(['look', 'pr', 'tasksRead']), leftNothing(['look', 'merge']), leftNothing(['run']), leftNothing(['other']), leftNothing(['start'])], [true, false, false, false, false])
  assert.equal(startSays({ ...at(), is: 'queued', why: 'behind claude’s turn' }, true), 'queued: behind claude’s turn')
  assert.equal(startSays(at({ is: 'working', again: { at: 1, why: 'no turn began in its tab' } }), true), 'working · started again once: no turn began in its tab')
  assert.equal(startSays(at({ is: 'finished' }), false), '')
})

const usage = { prompt_tokens: 10, completion_tokens: 2, cost: 0 }
const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, usage)
const CHECK = 700

// a bot whose routine skips its run while release 0.110.0 is under way (24 December's 23:00)
async function skipping(t: Parameters<typeof fresh>[0], o: { first?: [string, object] } = {}) {
  const or = await openrouter(t as never, [], body => {
    const last = body.messages.findLast((m: { role: string }) => m.role === 'user')
    const text = JSON.stringify(last.content)
    const tools = body.messages.slice(body.messages.indexOf(last)).filter((m: { role: string }) => m.role === 'tool').length
    if (text.includes('You skipped this run')) return reply({ content: 'Did the pass: 3 cards.' }, usage)
    if (o.first && !tools) return call(...o.first)
    return tools > (o.first ? 1 : 0) ? reply({ content: 'Skipped: the release is running.' }, usage) : call('laki_bot_tasks', { op: 'skip', why: 'release 0.110.0 is running', on: 'release 0.110.0' })
  })
  const gh = join((await import('node:os')).tmpdir(), `laki-gh-${process.pid}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(gh, { recursive: true })
  t.after(() => rmSync(gh, { recursive: true, force: true }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_START_CHECK_MS: `${CHECK}`, FAKE_GH: gh } })
  writeFileSync(join(rig.repo, 'package.json'), JSON.stringify({ build: { publish: { provider: 'github', owner: 'acme', repo: 'shop-releases' } } }))
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const b = await rig.rpc('botAdd', { name: 'Coordinator' })
  const s = await rig.rpc('scheduleSet', { project: p.id, askBot: b.id, prompt: 'The nightly pass', when: 'every day at 11pm', name: 'Nightly' })
  const run = async (): Promise<ScheduleRun> => ((await rig.rpc('state')).runs ?? []).find((r: ScheduleRun) => r.schedule === s.id)
  const tick = () => rig.rpc('scheduleTick', { now: s.next + 1000 })
  const asks = async () => (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat.filter((m: { laki?: boolean }) => m.laki).length
  await rig.rpc('scheduleTick', { now: s.next })
  await until(async () => (await run())?.start?.is === 'skipped', 'its skip', 20_000)
  return { rig, gh, b, s, run, tick, asks }
}

test('R173: a run its bot skipped over a release that\'s published by now starts again, once; the skip never reads as done', async t => {
  const w = await skipping(t)
  let r = await w.run()
  assert.deepEqual([r.skipped, r.state, r.what], [true, undefined, 'skipped: release 0.110.0 is running'])
  await w.tick()
  r = (await until(async () => (x => (x.start!.skip!.checked ? x : undefined))(await w.run()), 'looked at', 20_000))!
  assert.deepEqual([r.start!.skip!.checked, r.start!.skip!.now, r.start!.again], ['holds', 'release 0.110.0 isn’t published', undefined])
  writeFileSync(join(w.gh, 'release-tag.json'), '{"draft":false}')
  await sleep(CHECK + 100) // its second look's time
  await w.tick()
  r = (await until(async () => (x => (x.state === 'done' ? x : undefined))(await w.run()), 'its second start done', 20_000))!
  assert.deepEqual([r.said, r.skipped, !!r.start!.again, await w.asks()], ['Did the pass: 3 cards.', undefined, true, 2])
  // a restart, and every later tick: never a third
  await w.rig.stop()
  await w.rig.start()
  await sleep(CHECK + 100)
  await w.tick()
  await sleep(300) // long enough for one more ask to be in its chat
  assert.equal(await w.asks(), 2)
})

test('R173: a release that\'s still a draft: no second start; a first try that did something: a notice, no second start', async t => {
  const w = await skipping(t, { first: ['laki_bot_remember', { text: 'x' }] })
  writeFileSync(join(w.gh, 'release-tag.json'), '{"draft":true}')
  await w.tick()
  await until(async () => (await w.run()).start!.skip!.checked === 'holds', 'it holds', 20_000)
  assert.equal(await w.asks(), 1)
  const o = await skipping(t, { first: ['laki_bot_run', { cmd: 'true' }] })
  const app = await o.rig.connect()
  writeFileSync(join(o.gh, 'release-tag.json'), '{"draft":false}')
  await o.tick()
  const r = (await until(async () => (x => (x.start!.told ? x : undefined))(await o.run()), 'its notice', 20_000))!
  assert.match(r.start!.skip!.now!, /not started again: its first try did something/)
  const said = (await seen(app, (e: any) => e.ev === 'notice' && e.title === 'A scheduled task didn’t start', 'its notice in the window')) as { text: string }
  assert.ok(/Its first try did something/.test(said.text) && !/Nothing was changed/.test(said.text), said.text)
  assert.equal(await o.asks(), 1)
})

async function agent(t: Parameters<typeof fresh>[0], env: Record<string, string>) {
  const rig = await fresh(t, { env: { LAKI_START_CHECK_MS: `${CHECK}`, ...env } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'here' })
  const tab = await until(() => rig.tab(w.id), 'its agent')
  const status = async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === tab.id)?.status
  await until(async () => (await status()) === 'idle', 'idle', 20_000)
  const s = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: w.id, prompt: 'Look at it', when: 'every day at 11pm', name: 'Look' })
  const run = async (): Promise<ScheduleRun> => (await rig.rpc('state')).runs.find((r: ScheduleRun) => r.schedule === s.id)
  return { rig, tab, s, run, status, tick: () => rig.rpc('scheduleTick', { now: s.next + 1000 }) }
}
test('R173: an agent that never starts: lost, its words sent once more, then one notice, over a restart too', async t => {
  const w = await agent(t, { FAKE_EATS: 'Look at it' })
  const ate = () => w.rig.fakeLog().filter((l: { ate?: string }) => l.ate).length
  await w.rig.rpc('scheduleTick', { now: w.s.next })
  await until(() => ate() === 1, 'its first words', 20_000)
  assert.equal((await w.run()).start!.is, 'delivered')
  await until(async () => (await w.tick(), (await w.run()).start!.again), 'its second start', 20_000)
  await until(() => ate() === 2, 'its words again', 20_000)
  const r = (await until(async () => (await w.tick(), (x => (x.start!.told ? x : undefined))(await w.run())), 'its notice', 20_000))!
  assert.deepEqual([r.start!.is, r.start!.why, r.start!.again!.why], ['lost', 'no turn began', 'no turn began in its tab'])
  await w.rig.stop()
  await w.rig.start()
  await sleep(CHECK + 100) // a third look's time, were there one
  await w.tick()
  await sleep(300) // long enough for its words to come
  assert.equal(ate(), 2)
})
test('R173: words behind a long turn are queued, saying behind what, then work, once', async t => {
  const w = await agent(t, { FAKE_TURN_MS: '3500' })
  await w.rig.rpc('send', { target: w.tab.id, text: 'yours first' })
  await until(async () => (await w.status()) === 'running', 'at work', 20_000)
  await w.rig.rpc('scheduleTick', { now: w.s.next })
  await sleep(CHECK + 100) // its look's time
  await w.tick()
  const q = await w.run()
  if (!q.start!.beganAt) assert.deepEqual([q.start!.is, q.start!.why], ['queued', 'behind claude’s turn']) // on a slow Mac your turn may be over by its look
  await until(async () => (await w.tick(), (await w.run()).start!.is === 'working'), 'its turn', 30_000)
  const done = (await until(async () => (x => (x.endedAt ? x : undefined))(await w.run()), 'its end', 30_000))!
  assert.ok(done.start!.beganAt! >= done.start!.sentAt && !done.start!.again, JSON.stringify(done.start))
})

test('R173: an agent behind its workspace\'s setup script waits, however long that takes: its words go once', async t => {
  const rig = await fresh(t, { env: { LAKI_START_CHECK_MS: `${CHECK}` }, config: { setup: 'while [ ! -e "$LAKI_PROJECT_PATH/go" ]; do sleep 0.1; done' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { setup: 'while [ ! -e "$LAKI_PROJECT_PATH/go" ]; do sleep 0.1; done' } })
  const s = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'Look at it', when: 'every day at 11pm', name: 'Look' })
  const run = async (): Promise<ScheduleRun> => (await rig.rpc('state')).runs?.find((r: ScheduleRun) => r.schedule === s.id)
  const tick = () => rig.rpc('scheduleTick', { now: s.next + 1000 })
  await rig.rpc('scheduleTick', { now: s.next })
  await until(async () => (await run())?.start, 'handed over', 20_000)
  await sleep(CHECK + 100) // its look's time, the script still going
  await tick()
  const r = await run()
  assert.deepEqual([r.start!.is, r.start!.why, r.start!.again], ['queued', 'its workspace’s setup script runs', undefined])
  writeFileSync(join(rig.repo, 'go'), '')
  await until(async () => (await tick(), (await run()).start!.beganAt), 'its turn', 20_000)
  assert.equal((await run()).start!.again, undefined)
  assert.equal((await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === r.tab).queue, undefined, 'its words not queued a second time')
})
