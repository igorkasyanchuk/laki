// Q2: the talk key's pill: who a recording goes to by default, Tab's next, the time it shows (shared/talk.ts)
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { type RemindAsk, remindCall, remindWhen } from '../src/shared/remindSaid.ts'
import { AI_TO, BOT_TO, CONVO_IDLE_MS, convoEnd, endpoint, type Ep, FLAT, LIVE_OVERLAP_MS, LIVE_WAITING, liveJoin, livePieces, liveQueue, liveUsd, phoneCall, type PhoneRun, pieceEnd, routeOf, type RouteTab, speechSpan, talkDefault, talkFlows, talkingOver, talkName, talkNext, talkShot, talkTime, type TalkTo, UTTER_END_MS } from '../src/shared/talk.ts'
import { convoNext, convoTake, heardNotes, heardOf, heldWord, spokenNo, talkStopped } from '../src/shared/talk.ts'
import { heldSay, heldSpoken, PILL_MAX, pillAnswer } from '../src/shared/speak.ts'
import { liveEngineOf, liveFinal, liveOn, rateTimes, voicePerMinute, voicePrice, voiceRecords } from '../src/shared/types.ts'
import { VOICE_MODELS } from '../src/shared/voiceModels.ts'
import { liveStart, liveStop, speechRun, speechSweep } from '../src/main/speech.ts'
import type { SpeechLine } from '../src/shared/speech.ts'
import { earconsOn, voiceFix } from '../src/shared/types.ts'

const list: TalkTo[] = [
  { tab: 'a', name: 'checkout-flow', status: 'running' },
  { tab: 'b', name: 'fix-cart', status: 'waiting', at: 100 },
  { tab: 'c', name: 'dark-mode', status: 'waiting', at: 300 },
  { tab: 'd', name: 'docs', status: 'idle' },
]

test("B27: the end that wasn't written down and the AI fix not taken reach the small windows, in words; nothing to say: none", () => {
  const r = { text: 'open the PR and', cut: 'no internet', aiSkipped: 'too different', fixed: ['x'], swaps: [] }
  assert.deepEqual(heardOf(r), { text: 'open the PR and', cut: 'no internet', aiSkipped: 'too different' })
  assert.deepEqual(heardNotes(heardOf(r)), ["The end wasn't written down: no internet", 'AI fix not taken: it changed too much'])
  assert.deepEqual(heardOf({ text: 'open it' }), { text: 'open it' })
  assert.deepEqual([heardNotes({}), heardNotes(undefined), heardNotes({ cut: '' })], [[], [], []])
})

test('Q2: the default: the agent that asked last, else the one last sent to while it is there, else a new task', () => {
  assert.equal(talkDefault(list, 'a'), 'c', 'the newest ask, over the last sent')
  const none = list.map(f => ({ ...f, status: 'running' }))
  assert.equal(talkDefault(none, 'd'), 'd')
  assert.equal(talkDefault(none, 'gone'), '', 'one gone since: a new task')
  assert.equal(talkDefault(none), '')
  assert.equal(talkDefault([]), '')
})

test("Q2: Tab goes round the agents, then a new task; ⇧Tab back; a name and the time", () => {
  assert.equal(talkNext(list, 'a'), 'b')
  assert.equal(talkNext(list, 'd'), '', 'a new task after the last')
  assert.equal(talkNext(list, ''), 'a', 'round')
  assert.equal(talkNext(list, 'a', true), '')
  assert.equal(talkNext(list, 'gone'), 'b', 'one gone: from the first')
  assert.equal(talkName(list, 'c'), 'dark-mode')
  assert.equal(talkName(list, ''), 'new task')
  assert.equal(talkName(list, AI_TO), 'Laki AI')
  assert.deepEqual([0, 7000, 62000, 600500].map(talkTime), ['0:00', '0:07', '1:02', '10:00'])
})

// Q5: a dictation routed by its first words
const tabs: RouteTab[] = [
  { tab: 't1', name: 'checkout-flow', status: 'running', project: 'shop', alias: 'pay' },
  { tab: 't2', name: 'dark-mode', status: 'idle', project: 'site' },
  { tab: 't3', name: 'оплата', status: 'idle', project: 'shop' },
]
const projects = [{ id: 'shop', name: 'Shop' }, { id: 'site', name: 'Landing site' }]
const route = (text: string, more = {}) => routeOf(text, { tabs, projects, aiOn: true, ...more })

test('Q5: each rule: Laki AI, a new task (in a project), a workspace, an @name; the address left out', () => {
  assert.deepEqual(route('Laki, what are my agents doing?'), { target: { kind: 'ai' }, rest: 'what are my agents doing?', how: 'Laki AI' })
  assert.deepEqual(route('Jarvis: stop them', { aiWord: 'Jarvis' }).target, { kind: 'ai' }, 'the word set for it')
  assert.deepEqual(route('Laki, hi', { aiOn: false }).target, { kind: 'default' }, 'Laki AI off: no route')
  assert.deepEqual(route('New task: add a dark mode toggle'), { target: { kind: 'new' }, rest: 'add a dark mode toggle', how: 'a new task' })
  assert.deepEqual(route('New task in landing site, fix the header').target, { kind: 'new', project: 'site' })
  assert.deepEqual(route('new task in nowhere, fix it').target, { kind: 'default' }, 'no such project: not a guess')
  assert.deepEqual(route('Checkout flow, fix the button'), { target: { kind: 'tab', tab: 't1' }, rest: 'fix the button', how: 'checkout-flow' })
  assert.deepEqual(route('Check out flow — fix the button').target, { kind: 'tab', tab: 't1' }, 'spaces left out')
  assert.deepEqual(route('Checkot flow. Fix the button').target, { kind: 'tab', tab: 't1' }, 'a letter off; a sentence end is a pause')
  assert.deepEqual(route('Dark mod... make it darker').target, { kind: 'tab', tab: 't2' })
  assert.deepEqual(route('at pay, retry the charge').target, { kind: 'tab', tab: 't1' }, 'its @name said aloud')
  assert.deepEqual(route('@pay: retry').target, { kind: 'tab', tab: 't1' })
  assert.deepEqual(route('Оплата, додай кнопку').target, { kind: 'tab', tab: 't3' }, 'a name in another script, as written')
  assert.deepEqual(route('oplata, add a button').target, { kind: 'tab', tab: 't3' }, 'and transliterated')
})

test('Q5: near misses and limits: no pause after it, more than 4 words, two it could be; word fixes first; empty rest', () => {
  assert.deepEqual(route('check out the cart and fix the total'), { target: { kind: 'default' }, rest: 'check out the cart and fix the total', how: '' })
  assert.deepEqual(route('Check out the cart.').target, { kind: 'default' }, 'not its name')
  assert.deepEqual(route('Checkout flow fix the button').target, { kind: 'default' }, 'no pause after the name')
  assert.deepEqual(route('please could you check the checkout flow, then fix it').target, { kind: 'default' }, 'past the first 4 words')
  const twins = [...tabs, { tab: 't4', name: 'checkout-flow', status: 'idle', project: 'site' }]
  assert.deepEqual(routeOf('Checkout flow, fix it', { tabs: twins, projects }).target, { kind: 'default' }, 'two of that name: not a guess')
  const short = [{ tab: 'u', name: 'ui', status: 'idle' }]
  assert.deepEqual(routeOf('Hi, rename the button', { tabs: short, projects }).target, { kind: 'default' }, 'a short name only as it is')
  assert.deepEqual(routeOf('UI, rename the button', { tabs: short, projects }).target, { kind: 'tab', tab: 'u' })
  assert.deepEqual(route('Lucky, how is it going', { fixes: 'lucky → Laki', fix: voiceFix }).target, { kind: 'ai' }, 'word fixes first')
  assert.deepEqual(route('Checkout flow.'), { target: { kind: 'tab', tab: 't1' }, rest: '', how: 'checkout-flow' }, 'nothing after it: the caller says so')
  assert.deepEqual(route('').target, { kind: 'default' })
})

// Q10: the talk key to Laki AI: Tab reaches it, words that ask for the screen take it along; "Laki AI" as heard
test('Q10: Tab goes on to Laki AI while it is on; screen words in a few languages; Laki AI said or misheard', () => {
  const list: TalkTo[] = [{ tab: 'a', name: 'one', status: 'idle' }]
  assert.deepEqual([talkNext(list, '', false, true), talkNext(list, AI_TO, false, true), talkNext(list, 'a', true, true)], [AI_TO, 'a', AI_TO], 'after a new task; then round; back from the first')
  assert.equal(talkNext(list, '', false, false), 'a', 'off: never Laki AI')
  for (const s of ['take a screenshot of this', 'what is on my screen?', 'Look at the screen shot', 'зроби скріншот', 'що на екрані', 'сделай скриншот', 'was ist auf dem Bildschirm', 'zrób zrzut ekranu'])
    assert.equal(talkShot(s), true, s)
  for (const s of ['make the button blue', 'start a task in shop', 'скажи привіт', 'fix the fullscreen button', 'add a screening step', 'додай екранування лапок', 'the screens folder', 'turn on the screen reader', 'check the screen recording permission', 'add a скрининг step'])
    assert.equal(talkShot(s), false, s)
  for (const said of ['Laki AI, start a task', 'Lucky AI, start a task', 'Lucky, start a task', 'Лакі, start a task', 'Laki A.I., start a task', 'Lackey AI: start a task'])
    assert.deepEqual(route(said), { target: { kind: 'ai' }, rest: 'start a task', how: 'Laki AI' }, said)
  assert.deepEqual(route('Lucky AI, hi', { aiWord: 'Jarvis' }).target, { kind: 'default' }, 'another word set: only it')
  assert.deepEqual(route('Jarvis AI, hi', { aiWord: 'Jarvis' }).target, { kind: 'ai' }, 'its word with AI after it')
  assert.deepEqual(route('Lucky AI, hi', { aiOn: false }).target, { kind: 'default' })
})

// Q11: a speech-to-text model's price from OpenRouter's pricing
test("Q11: prices: per second as an hour's, Microsoft's per hour as it is, by the token, free; junk none", () => {
  assert.equal(voicePrice({ prompt: '0.0000166667', completion: '0' }), '$0.06/h')
  assert.equal(voicePrice({ prompt: '0.00000333', completion: '0' }), '$0.012/h')
  assert.equal(voicePrice({ prompt: '0.0000716666666667' }), '$0.26/h')
  assert.equal(voicePrice({ prompt: '0.1', completion: '0' }), '$0.10/h', "MAI's: an hour's already")
  assert.equal(voicePrice({ prompt: '0.36', completion: '0' }), '$0.36/h')
  assert.equal(voicePrice({ prompt: '0.0000025', completion: '0.00001' }), '$2.50 / $10 per M tokens')
  assert.equal(voicePrice({ prompt: '0.00000125', completion: '0.000005' }), '$1.25 / $5 per M tokens', 'whole dollars plain; floats rounded first')
  assert.equal(voicePrice({ prompt: '0.000002', completion: '0.0000125' }), '$2 / $12.50 per M tokens')
  assert.equal(voicePrice({ prompt: '0', completion: '0' }), 'free')
  for (const p of [undefined, {}, { prompt: '' }, { prompt: 'x' }, { prompt: '-1' }, { prompt: '0.1', completion: 'NaN' }]) assert.equal(voicePrice(p), undefined, JSON.stringify(p))
})

test('Q6: Fn: held opens and its release inserts; two quick taps lock, the next press stops; a slow second tap, another key, a blur', async () => {
  const { fnStep, FN0, HOLD_MS, TAP2_MS } = await import('../src/shared/talk.ts')
  type Ev = Parameters<typeof fnStep>[1]
  // events at fake times; each step's action, '' left out
  const run = (evs: [Ev, number][], lock = true, other = false) => {
    let s = FN0
    const out: string[] = []
    for (const [e, t] of evs) {
      const [n, d] = fnStep(s, e, t, lock, other)
      s = n
      if (d) out.push(`${d}@${t}`)
    }
    return { out, s }
  }
  // hold: down, the timer, up
  assert.deepEqual(run([['down', 0], ['held', HOLD_MS], ['up', 900]]).out, ['open@200', 'insert@900'])
  // a single tap: nothing
  assert.deepEqual(run([['down', 0], ['up', 80]]).out, [])
  // double tap: locked (the second press within TAP2_MS of the first's release), recording on after the release
  const two = run([['down', 0], ['up', 80], ['down', 80 + TAP2_MS], ['up', 80 + TAP2_MS + 60]])
  assert.deepEqual(two.out, [`lock@${80 + TAP2_MS + 60}`])
  assert.equal(two.s.locked, true)
  // locked: another key and a blur keep it; the next press stops it, its release does nothing more
  const stop = run([['down', 0], ['up', 80], ['down', 200], ['up', 260], ['key', 1000], ['blur', 2000], ['down', 5000], ['held', 5200], ['up', 5600]])
  assert.deepEqual(stop.out, ['lock@260', 'insert@5000'])
  assert.equal(stop.s.locked, false)
  // too slow a second tap: no lock
  assert.deepEqual(run([['down', 0], ['up', 80], ['down', 80 + TAP2_MS + 1], ['up', 80 + TAP2_MS + 50]]).out, [])
  // a second press held long: a hold, not a lock
  assert.deepEqual(run([['down', 0], ['up', 80], ['down', 200], ['held', 400], ['up', 1500]]).out, ['open@400', 'insert@1500'])
  // a tap then a hold-length press whose timer is late: nothing
  assert.deepEqual(run([['down', 0], ['up', 80], ['down', 200], ['up', 200 + HOLD_MS]]).out, [])
  // Lock by double tap off: two taps are two taps
  assert.deepEqual(run([['down', 0], ['up', 80], ['down', 200], ['up', 260]], false).out, [])
  // another key while held drops it; a blur while held inserts
  assert.deepEqual(run([['down', 0], ['held', 200], ['key', 300], ['up', 400]]).out, ['open@200', 'drop@300'])
  assert.deepEqual(run([['down', 0], ['held', 200], ['blur', 300]]).out, ['open@200', 'insert@300'])
  // a native menu opened while held (main's 'cut', a blur): the let-go it took never comes; nothing records on, and a
  // press before the mic opened never opens it (its timer late)
  assert.deepEqual(run([['down', 0], ['held', 200], ['blur', 300], ['held', 600], ['up', 9000]]).out, ['open@200', 'insert@300'])
  assert.deepEqual(run([['down', 0], ['blur', 100], ['held', 200]]).out, [])
  // a locked one ended by itself (Esc, the cap): Fn after starts afresh, a tap after doesn't stop anything
  assert.deepEqual(run([['down', 0], ['up', 80], ['down', 200], ['up', 260], ['end', 3000], ['down', 4000], ['up', 4050]]).out, ['lock@260'])
  // the recording ended while Fn is held (the mic button): its release does nothing
  assert.deepEqual(run([['down', 0], ['held', 200], ['end', 300], ['up', 400]]).out, ['open@200'])
  // a recording the mic button or a screenshot started: a Fn press stops it and inserts, its hold and release nothing more
  assert.deepEqual(run([['down', 1000], ['held', 1200], ['up', 1600]], true, true).out, ['insert@1000'])
  assert.deepEqual(run([['down', 1000], ['up', 1050]], false, true).out, ['insert@1000'])
})

test('Q6: the level meter: silence 0, a tone in between, clipped at 1; the line when it hears nothing', async () => {
  const { levelOf, FLAT, quietSay } = await import('../src/shared/talk.ts')
  // Stop after silence: only a time Settings offers, only once that long has been quiet; heard before: typed, else dropped
  const { silenceEnd } = await import('../src/shared/talk.ts')
  assert.equal(silenceEnd(29_999, 30, true), undefined)
  assert.equal(silenceEnd(30_000, 30, true), 'type')
  assert.equal(silenceEnd(120_000, 120, false), 'drop')
  assert.equal(silenceEnd(600_000, undefined, true), undefined)
  assert.equal(silenceEnd(600_000, 1, true), undefined, 'a time Settings never offered')
  assert.equal(levelOf(new Uint8Array(512).fill(128)), 0)
  const tone = Uint8Array.from({ length: 512 }, (_, i) => 128 + Math.round(10 * Math.sin(i / 4)))
  assert.ok(levelOf(tone) > FLAT && levelOf(tone) < 1)
  assert.equal(levelOf(Uint8Array.from({ length: 512 }, (_, i) => (i % 2 ? 0 : 255))), 1)
  assert.equal(quietSay('MacBook Pro Microphone'), "I can't hear you: check the input (MacBook Pro Microphone)")
})

test('Q14 endpoint: an utterance ends 1.2 s under FLAT after speech; a blip is no speech; silence before it never ends one', () => {
  const run = (frames: [number, number][]) => {
    let s: Ep = {}
    const ends: number[] = []
    for (const [t, l] of frames) {
      const [n, end] = endpoint(s, l, t)
      s = n
      if (end) ends.push(t)
    }
    return { s, ends }
  }
  const quiet = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / 60) + 1 }, (_, i): [number, number] => [from + i * 60, FLAT / 2])
  const loud = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / 60) + 1 }, (_, i): [number, number] => [from + i * 60, 0.2])
  assert.deepEqual(run(quiet(0, 10_000)).ends, [], 'nothing said: no end (the conversation\'s minute ends it)')
  const said = run([...quiet(0, 1000), ...loud(1000, 2500), ...quiet(2560, 5000)])
  assert.equal(said.ends.length, 1)
  assert.ok(said.ends[0] >= 2500 + UTTER_END_MS && said.ends[0] < 2500 + UTTER_END_MS + 120, String(said.ends[0]))
  assert.deepEqual(run([...loud(1000, 1600), ...quiet(1660, 2600), ...loud(2660, 3000), ...quiet(3060, 6000)]).ends.length, 1, 'a pause under 1.2 s is the same utterance')
  assert.deepEqual(run([...loud(1000, 1060), ...quiet(1120, 4000)]).ends, [], 'a click: no utterance')
  assert.deepEqual(run([...loud(1000, 1060), ...quiet(1120, 4000)]).s, {}, 'and listening goes on from nothing')
  assert.equal(talkingOver({ from: 1000, loud: 1100 }), false)
  assert.equal(talkingOver({ from: 1000, loud: 1200 }), true, 'speech under way: Laki stops speaking (headphones)')
  assert.equal(CONVO_IDLE_MS, 60_000)
})

test('Q14 convoEnd: stop, that\'s all, bye (Ukrainian and Russian too) end it, as the whole utterance only', () => {
  for (const t of ['Stop.', "That's all", 'that is all!', 'Bye', 'um, bye', 'Goodbye', 'Стоп', 'Це все', 'Бувай', 'До побачення', 'Это всё', 'Пока', 'до свидания']) assert.ok(convoEnd(t), t)
  for (const t of ['stop the dev server', "that's all for the tests, now docs", 'bye the way', 'say goodbye to the old API', 'все тести', 'пока не трогай', 'все', 'Всё.', 'усе', '']) assert.ok(!convoEnd(t), t)
  assert.ok(convoEnd('стоп', 'uk-UA') && convoEnd('stop', 'uk-UA'), 'English with any language')
  assert.ok(!convoEnd('пока', 'uk'), 'its language only, and English')
})


// a workflow by its start word and its name: one match, several, a name that is a workspace's too
test('Q5: "Run <workflow>." routes to that workflow; two it could be both, never a guess; without the start word a workspace of that name wins', () => {
  const flows = [
    { key: 'yours::deploy-check', name: 'Deploy check' },
    { key: 'project:shop:nightly', name: 'Nightly tests' },
    { key: 'project:site:nightly', name: 'Nightly tests' },
    { key: 'yours::dark-mode', name: 'dark mode' },
  ]
  const f = (text: string) => routeOf(text, { tabs, projects, aiOn: true, flows })
  assert.deepEqual(f('Run deploy check.'), { target: { kind: 'flow', flows: ['yours::deploy-check'] }, rest: '', how: 'the workflow Deploy check' })
  assert.deepEqual(f('Start the workflow deploy chek: for the release').target, { kind: 'flow', flows: ['yours::deploy-check'] }, 'a letter off, its words after')
  assert.equal(f('Start the workflow deploy chek: for the release').rest, 'for the release')
  assert.deepEqual(f('Запусти deploy check.').target, { kind: 'flow', flows: ['yours::deploy-check'] }, 'Ukrainian')
  assert.deepEqual(f('Run nightly tests.'), { target: { kind: 'flow', flows: ['project:shop:nightly', 'project:site:nightly'] }, rest: '', how: '2 workflows' })
  assert.deepEqual(f('Dark mode, fix the contrast').target, { kind: 'tab', tab: 't2' }, 'no start word: the workspace')
  assert.deepEqual(f('Run dark mode.').target, { kind: 'flow', flows: ['yours::dark-mode'] }, 'the start word: the workflow')
  assert.deepEqual(f('Run the tests, then fix them').target, { kind: 'default' }, 'no workflow of that name: nothing')
  assert.deepEqual(route('Run deploy check.').target, { kind: 'default' }, 'no workflows given: as before')
})

test("the phone's talk button: routeOf's pick as its call; nothing named, the tab in front or the newest waiting; Answer only, a waiting agent's message alone", () => {
  const list: RouteTab[] = [...tabs, { tab: 't4', name: 'api-tests', status: 'waiting', at: 5, project: 'site' }, { tab: 't5', name: 'old-ask', status: 'waiting', at: 1, project: 'site' }]
  const call = (text: string, o: { front?: string; answerOnly?: boolean } = {}) => phoneCall(routeOf(text, { tabs: list, projects, aiOn: true }), { tabs: list, ...o })
  assert.deepEqual(call('Dark mode, make it darker'), { method: 'send', params: { target: 't2', text: 'make it darker' }, to: 'dark-mode' })
  assert.deepEqual(call('New task in Shop: add a coupon field'), { method: 'wsNew', params: { project: 'shop', prompt: 'add a coupon field' }, to: 'a new task in Shop' })
  assert.deepEqual(call('Laki, what is running?'), { method: 'aiAsk', params: { text: 'what is running?' }, to: 'Laki AI' })
  assert.deepEqual(call('yes go ahead', { front: 't1' }), { method: 'send', params: { target: 't1', text: 'yes go ahead' }, to: 'checkout-flow' }, 'nothing named: the tab in front')
  assert.deepEqual(call('yes go ahead'), { method: 'send', params: { target: 't4', text: 'yes go ahead' }, to: 'api-tests' }, 'else the newest that waits')
  assert.match((call('Dark mode,') as { none: string }).none, /Nothing after “dark-mode”/)
  // Answer only: a waiting agent, by its name or as the default; never a new task, Laki AI or a working one
  assert.deepEqual(call('Old ask: yes', { answerOnly: true }), { method: 'send', params: { target: 't5', text: 'yes' }, to: 'old-ask' })
  for (const text of ['New task: add a field', 'Laki, hi there', 'Dark mode, darker']) assert.match((call(text, { answerOnly: true }) as { none: string }).none, /^Answer only/, text)
  assert.equal('none' in phoneCall({ target: { kind: 'default' }, rest: 'hm', how: '' }, { tabs: tabs }), true, 'nothing named, nothing waiting: asked who')
  // M26: a note and a To-do: their own calls, never a message to the tab in front; refused at Answer only
  assert.deepEqual(call('Note: check the limits', { front: 't1' }), { method: 'noteSave', params: { add: 'check the limits' }, to: 'Notes › Voice' })
  assert.deepEqual(call('To-do in Shop: update deps', { front: 't1' }), { method: 'todoAdd', params: { project: 'shop', text: 'update deps' }, to: 'Backlog · Shop' })
  for (const text of ['Note: check the limits', 'To-do in Shop: update deps']) assert.match((call(text, { answerOnly: true }) as { none: string }).none, /^Answer only: (Notes|Backlog)/)
  assert.deepEqual(phoneCall(routeOf('Note: x', { tabs: list, projects, note: false }), { tabs: list, front: 't1' }), { method: 'send', params: { target: 't1', text: 'Note: x' }, to: 'checkout-flow' }, 'turned off: words like any')
})

// M8: workflows from the phone: started with Full access, a harmless ask answered at Answer only too
test("the phone's talk button: Run <workflow> starts it at Full access, opens its Run sheet when it needs something first; a short answer goes to the one run that asks, never a Confirm's", () => {
  const start = { kind: 'start' }
  const list = talkFlows([
    { id: 'deploy-check', name: 'Deploy check', source: 'yours', problems: [], blocks: [start, { kind: 'agent' }] },
    { id: 'nightly', name: 'Nightly', source: 'project', project: 'site', problems: [], blocks: [start] },
    { id: 'triage', name: 'Triage bug', source: 'yours', problems: [], blocks: [{ kind: 'start', inputs: [{ optional: true }, {}] }] },
    { id: 'strange', name: 'Strange one', source: 'project', project: 'shop', untrusted: true, problems: [], blocks: [start] },
    { id: 'tpl', name: 'A template', source: 'builtin', problems: [], blocks: [start] },
    { id: 'bad', name: 'Broken', source: 'yours', problems: ['x'], blocks: [start] },
    { id: 'agents', name: 'An agent wrote', source: 'yours', problems: [], byAgent: true, blocks: [start] },
  ])
  assert.deepEqual(list.map(f => [f.key, f.ask]), [['yours::deploy-check', undefined], ['project:site:nightly', undefined], ['yours::triage', 'inputs'], ['project:shop:strange', 'untrusted']])
  const idle: RouteTab[] = [{ tab: 't1', name: 'checkout-flow', status: 'running', project: 'shop' }]
  const call = (text: string, o: Partial<Parameters<typeof phoneCall>[1]> = {}) => phoneCall(routeOf(text, { tabs: idle, flows: list, projects, aiOn: true }), { tabs: idle, flows: list, projects, ...o })
  assert.deepEqual(call('Run deploy check.', { front: 't1' }), { method: 'flowStart', params: { workflow: 'deploy-check', source: 'yours', project: 'shop', trigger: 'voice' }, to: 'workflow Deploy check' })
  assert.deepEqual(call('Run nightly: only the api', { front: 't1' }), { method: 'flowStart', params: { workflow: 'nightly', source: 'project', project: 'site', task: 'only the api', trigger: 'voice' }, to: 'workflow Nightly' }, "a project's own: there")
  assert.deepEqual(call('Run triage bug.'), { open: 'laki://workflows/triage?source=yours&run=1', to: 'Triage bug needs its inputs' })
  assert.deepEqual(call('Run strange one.'), { open: 'laki://workflows/strange?source=project&project=shop&run=1', to: "Strange one isn't allowed yet" })
  for (const text of ['Run deploy check.', 'Run triage bug.']) assert.match((call(text, { answerOnly: true }) as { none: string }).none, /^Answer only: the workflow .* starts on the Mac/)

  const run = (more: Partial<PhoneRun> = {}): PhoneRun => ({ id: 'r1', name: 'Deploy check', kind: 'ask', quick: true, question: 'Try again?', options: ['Yes', 'No'], ...more })
  for (const answerOnly of [false, true]) {
    assert.deepEqual(call('Yes.', { answerOnly, runs: [run()] }), { method: 'flowAnswer', params: { id: 'r1', n: 0, q: 'Try again?' }, to: 'Deploy check: Yes' })
    assert.deepEqual(call('blue', { answerOnly, runs: [run({ options: ['Green', 'Blue', 'Red'] })] }), { method: 'flowAnswer', params: { id: 'r1', n: 1, q: 'Try again?' }, to: 'Deploy check: Blue' }, "a choice's own words")
  }
  const none = (o: object) => (call('Yes.', { answerOnly: true, ...o }) as { none: string }).none
  assert.match(none({ runs: [run({ kind: 'confirm' })] }), /^Answer only/)
  assert.match(none({ runs: [run({ quick: undefined, question: 'Ship it?' })] }), /^Answer only/, 'one that ships: a tap')
  assert.match(none({ runs: [run(), run({ id: 'r2' })] }), /2 workflows ask/)
  const asks: RouteTab[] = [{ ...idle[0], status: 'waiting' }]
  assert.equal((phoneCall(routeOf('Yes.', { tabs: asks, projects }), { tabs: asks, runs: [run()], answerOnly: true }) as { method: string }).method, 'send', 'an agent that waits goes first')
  assert.equal((call('make it darker', { front: 't1', runs: [run()] }) as { method: string }).method, 'send', 'not an answer: the tab in front')
})

test("earconsOn: Fn's and the talk key's sounds on by default, off with notifications' sound None unless turned on, never in Quiet", () => {
  assert.equal(earconsOn({}, false), true)
  assert.equal(earconsOn(undefined, false), true)
  assert.equal(earconsOn({ notifySound: 'none' }, false), false, 'sounds muted: off by default')
  assert.equal(earconsOn({ notifySound: 'none', voice: { earcons: true } }, false), true, 'turned on: on')
  assert.equal(earconsOn({ voice: { earcons: false } }, false), false)
  assert.equal(earconsOn({ voice: { earcons: true } }, true), false, 'Quiet: never')
})

// Live transcription: main's speechRun on a fake laki-speech: its arguments to args.json, a partial at once, its
// recording written as it goes; a line on stdin: the final; SIGTERM: one too, as the real one
function fakeSpeech(t: { after: (f: () => void) => void }, body = '') {
  const dir = mkdtempSync(join(tmpdir(), 'laki-speech-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const bin = join(dir, 'laki-speech')
  writeFileSync(bin, `#!${process.execPath}
const fs = require('node:fs'), a = process.argv.slice(2), say = o => console.log(JSON.stringify(o))
fs.writeFileSync(${JSON.stringify(join(dir, 'args.new'))}, JSON.stringify(a)); fs.renameSync(${JSON.stringify(join(dir, 'args.new'))}, ${JSON.stringify(join(dir, 'args.json'))}) // whole once it's there
${body}
if (a[0] === '--wav') fs.writeFileSync(a[1], Buffer.alloc(8000, 7))
const end = () => (say({ final: 'Fix the bug.' }), process.exit(0))
process.stdin.once('data', end); process.on('SIGTERM', end) // before its first words: a stop right after them finds it
say({ level: 0.4 }); say({ partial: 'fix the' }); say({ partial: 'fix the bug' })
`)
  chmodSync(bin, 0o755)
  return { bin, args: () => JSON.parse(readFileSync(join(dir, 'args.json'), 'utf8')) as string[] }
}
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise(r => setTimeout(r, 20))
  assert.ok(ok())
}

test('live transcription: its words as you talk, then the final and its recording, gone from disk', async t => {
  const fake = fakeSpeech(t)
  const got: (SpeechLine | { kind: 'end' })[] = []
  const run = speechRun(fake.bin, { locale: 'uk-UA', words: ['Laki', 'checkout-flow'], wav: true }, x => got.push(x))
  await until(() => got.some(x => x.kind === 'partial' && x.text === 'fix the bug'))
  const [flag, file, ...rest] = fake.args()
  assert.deepEqual([flag, rest], ['--wav', ['uk-UA', 'Laki', 'checkout-flow']])
  assert.deepEqual([statSync(dirname(file)).mode & 0o777, statSync(file).mode & 0o777], [0o700, 0o600])
  run.stop(true)
  const r = await run.done
  assert.equal(r.text, 'Fix the bug.')
  assert.equal(Buffer.from(r.audio!, 'base64').length, 8000)
  assert.equal(existsSync(dirname(file)), false)
  assert.deepEqual(got.map(x => x.kind), ['level', 'partial', 'partial', 'final', 'end'])
  // Cloud and Local: the recording's exact text takes the preview's place; else the words heard here
  assert.deepEqual(liveFinal(r), { audio: r.audio })
  assert.deepEqual(liveFinal({ text: 'Fix the bug.' }), { text: 'Fix the bug.' })
  assert.throws(() => liveFinal({ text: '', error: 'The microphone is off' }), /microphone is off/)
})

test('live transcription: Esc drops it: no words, no recording, nothing on disk', async t => {
  const fake = fakeSpeech(t)
  const got: string[] = []
  const run = speechRun(fake.bin, { locale: 'en-US', wav: true }, x => got.push(x.kind))
  await until(() => got.includes('partial'))
  run.stop(false)
  assert.deepEqual(await run.done, { text: '' })
  assert.equal(existsSync(dirname(fake.args()[1])), false)
})

test('live transcription: the process ends while it listens: its recording goes too', async t => {
  const fake = fakeSpeech(t)
  const was = process.listeners('exit')
  const run = speechRun(fake.bin, { locale: 'en-US', wav: true }, () => {})
  await until(() => existsSync(join(dirname(fake.bin), 'args.json')) && existsSync(fake.args()[1]))
  const [quit, ...more] = process.listeners('exit').filter(f => !was.includes(f))
  assert.equal(more.length, 0)
  quit(0)
  assert.equal(existsSync(dirname(fake.args()[1])), false)
  run.stop(false)
  await run.done
  assert.deepEqual(process.listeners('exit'), was)
})

test("live transcription: dropped and started again: the old one's end and its late stop never reach the new one", async t => {
  const fake = fakeSpeech(t)
  const w = {}, got: string[] = []
  const start = (id: number, o = async (): Promise<{ locale: string } | undefined> => ({ locale: 'en-US' })) => liveStart(w, id, fake.bin, o, x => got.push(`${id} ${x.kind}`))
  const one = await start(1)
  await until(() => got.includes('1 partial'))
  const two = (await start(2))!
  await one!.done // its final and its end, late
  await until(() => got.includes('2 partial'))
  assert.deepEqual(got.filter(x => /final|end/.test(x)), [])
  assert.deepEqual(await liveStop(w, 1, false), { text: '' }) // meant for the first
  assert.deepEqual(await liveStop(w, 2, true), { text: 'Fix the bug.' })
  await two.done
  // started again before the first had its words, or its window gone meanwhile: that one never opens the mic
  let words = () => {}
  const slow = start(3, () => new Promise(r => (words = () => r({ locale: 'en-US' }))))
  const four = await start(4)
  words()
  assert.equal(await slow, undefined)
  assert.equal(await start(5, async () => undefined), undefined)
  await four!.done
})

test('live transcription: one at a time; an engine that fails or is missing says why, its folder gone', async t => {
  const fake = fakeSpeech(t)
  const got: string[] = []
  const one = speechRun(fake.bin, { locale: 'en-US' }, x => got.push(x.kind))
  await until(() => got.includes('partial'))
  const two = speechRun(fake.bin, { locale: 'en-US' }, () => {}) // the talk pill takes the mic: what the first heard is kept
  assert.deepEqual(await one.done, { text: 'Fix the bug.' })
  two.stop(false)
  await two.done
  const bad = fakeSpeech(t, "say({ error: 'The microphone is off for Laki', code: 'mic-denied' }); process.exit(3)")
  assert.deepEqual(await speechRun(bad.bin, { locale: 'en-US', wav: true }, () => {}).done, { text: '', error: 'The microphone is off for Laki' })
  assert.equal(existsSync(dirname(bad.args()[1])), false)
  assert.match((await speechRun(join(dirname(bad.bin), 'nope'), { locale: 'en-US', wav: true }, () => {}).done).error!, /ENOENT/)
})

test('live transcription: a recording stops by itself, kept, at its longest; one too big to write down says so', async t => {
  const fake = fakeSpeech(t)
  const r = await speechRun(fake.bin, { locale: 'en-US', wav: true }, () => {}, 400).done
  assert.equal(r.text, 'Fix the bug.')
  assert.equal(Buffer.from(r.audio!, 'base64').length, 8000)
  const big = fakeSpeech(t, "process.on('exit', () => fs.truncateSync(a[1], 40 << 20))")
  const it = await speechRun(big.bin, { locale: 'en-US', wav: true }, () => {}, 400).done
  assert.equal(it.audio, undefined)
  assert.match(it.error!, /too long to write down/)
  assert.deepEqual(liveFinal(it), { text: 'Fix the bug.' }, 'what was heard here is still typed')
  assert.equal(existsSync(dirname(big.args()[1])), false)
})

test("live transcription: a crash's recordings go as Laki starts, another running Laki's and anything else stay", t => {
  const was = process.env.TMPDIR
  const dir = (process.env.TMPDIR = mkdtempSync(join(tmpdir(), 'laki-sweep-')))
  t.after(() => {
    if (was === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = was
    rmSync(dir, { recursive: true, force: true })
  })
  const gone = spawnSync(process.execPath, ['-e', '']).pid
  const old = new Date(Date.now() - 3600_000)
  const make = (n: string, at?: Date) => (mkdirSync(join(dir, n)), writeFileSync(join(dir, n, 'a.wav'), 'x'), at && utimesSync(join(dir, n), at, at))
  make(`laki-voice-${gone}-abc123`)
  make(`laki-voice-${process.pid}-old123`, old) // its number is another program's by now
  make('laki-voice-aBcDeF', old) // an older Laki's: no number
  make(`laki-voice-${process.pid}-live12`)
  make('laki-voice-123abc')
  make('laki-other', old)
  make('voice-notes', old)
  speechSweep()
  process.env.TMPDIR = join(dir, 'gone')
  speechSweep() // a TMPDIR that's gone never stops a start
  assert.deepEqual(readdirSync(dir).sort(), ['laki-other', 'laki-voice-123abc', `laki-voice-${process.pid}-live12`, 'voice-notes'].sort())
})

test('live transcription: off unless turned on, and only where Laki Speech is in the build; the engine stays as picked', () => {
  assert.equal(liveOn(undefined, true), false)
  assert.equal(liveOn({ engine: 'cloud' }, true), false)
  assert.equal(liveOn({ live: true }, false), false, 'Linux, a dev run')
  assert.equal(liveOn({ live: true, on: false }, true), false, 'Voice off')
  assert.equal(liveOn({ live: true }, true), true)
  assert.equal(voiceRecords({ live: true }), false, "macOS dictation's own engine: no recording to send")
})

// B5: one price for every speech-to-text model: dollars for a minute of talk
test('voicePerMinute: by the second, by the hour, by the token (a guess), free; what Cloud live sends over it; junk none', () => {
  const near = (a: number | undefined, b: number) => assert.ok(Math.abs(a! - b) < 1e-9, `${a} for ${b}`)
  const hour = voicePerMinute({ prompt: '0.1', completion: '0' })!
  near(hour.usdPerMin, 0.1 / 60)
  assert.deepEqual([hour.label, hour.estimated], ['$0.0017/min', undefined])
  const second = voicePerMinute({ prompt: '0.0000166667' })!
  near(second.usdPerMin, 0.0000166667 * 60)
  assert.equal(second.label, '$0.001/min')
  const gpt = voicePerMinute({ prompt: '0.0000025', completion: '0.00001' })!
  near(gpt.usdPerMin, 0.0000025 * 1920 + 0.00001 * 200)
  assert.deepEqual([gpt.label, gpt.estimated], ['~$0.0068/min', true], "OpenAI's own estimate: $0.006")
  assert.deepEqual(voicePerMinute({ prompt: '0', completion: '0' }), { usdPerMin: 0, label: 'Free ($0/min)' })
  assert.deepEqual(voicePerMinute({ prompt: 0 }, { multiplier: 1.5 }), { usdPerMin: 0, label: 'Free ($0/min)' }, 'free pieces are free')
  const live = voicePerMinute({ prompt: 0.1 }, { multiplier: 1.5 })!
  near(live.usdPerMin, 0.15 / 60)
  assert.deepEqual([live.label, live.estimated], ['~$0.0025/min', true], "what pieces add is a guess")
  assert.deepEqual(rateTimes(hour, 1.5), live)
  for (const x of [1, 0, -2, NaN, Infinity]) assert.deepEqual(rateTimes(hour, x), hour, `times ${x}`)
  assert.equal(voicePerMinute({ prompt: 12 })!.label, '$0.20/min')
  for (const no of [undefined, {}, { prompt: '' }, { prompt: '-1' }, { prompt: 'x' }, { prompt: 1, completion: 'x' }]) assert.equal(voicePerMinute(no), undefined)
  assert.ok(VOICE_MODELS.every(m => voicePerMinute(m[2]) && voicePrice(m[2])), 'each model Laki comes with has both')
})

test('liveEngineOf: this Mac unless Cloud or Local has the text; Cloud live only asked for, with Cloud, and with no Laki Speech too', () => {
  assert.equal(liveEngineOf(undefined), 'mac')
  assert.equal(liveEngineOf({ live: true }), 'mac')
  assert.equal(liveEngineOf({ live: true, engine: 'cloud' }), 'hybrid')
  assert.equal(liveEngineOf({ live: true, engine: 'local' }), 'hybrid')
  assert.equal(liveEngineOf({ live: true, engine: 'cloud', liveEngine: 'mac' }), 'mac')
  assert.equal(liveEngineOf({ live: true, engine: 'cloud', liveEngine: 'cloud' }), 'cloud')
  assert.equal(liveEngineOf({ live: true, engine: 'local', liveEngine: 'cloud' }), 'hybrid', 'a Whisper here was picked: nothing leaves for the cloud')
  assert.equal(liveEngineOf({ live: true, liveEngine: 'hybrid' }), 'mac', 'nothing else to write it')
  assert.equal(liveOn({ live: true, engine: 'cloud', liveEngine: 'cloud' }, false), true)
  assert.equal(liveOn({ engine: 'cloud', liveEngine: 'cloud' }, true), false, 'the switch is live')
  assert.equal(liveOn({ live: true, on: false, engine: 'cloud', liveEngine: 'cloud' }, true), false)
})

test('Cloud live: a piece ends at a pause past 2.5 s, else mid-word at 4; only its speech is sent, none of a silent one', () => {
  assert.deepEqual([[1000, 900], [2500, 0], [2500, 80], [2500, 160], [3900, 40], [4000, 0], [4000, 500]].map(([age, quiet]) => pieceEnd(age, quiet)), [undefined, undefined, undefined, 'gap', undefined, 'cut', 'gap'])
  const rate = 16000
  const sound = (...parts: [ms: number, loud: number][]) => Float32Array.from(parts.flatMap(([ms, loud]) => Array.from({ length: (ms * rate) / 1000 }, (_, i) => loud * Math.sin(i / 8))))
  assert.equal(speechSpan(sound([3000, 0]), rate), undefined)
  assert.equal(speechSpan(sound([3000, 0.001]), rate), undefined, "a quiet room's hum")
  assert.equal(speechSpan(sound([1000, 0], [40, 0.5], [1000, 0]), rate), undefined, 'a click')
  assert.equal(speechSpan(new Float32Array(0), rate), undefined)
  const [from, to] = speechSpan(sound([1000, 0], [800, 0.3], [1200, 0]), rate)!
  assert.deepEqual([from, to].map(x => (x / rate) * 1000), [800, 2000], 'its quiet ends go, but for 160 ms or so')
  assert.deepEqual(speechSpan(sound([500, 0.3]), rate), [0, 8000])
})

test('Cloud live: pieces joined: words said in both once, one sentence through a short pause, two over a long one', () => {
  assert.equal(liveJoin('', ' Deploy the '), 'Deploy the')
  assert.equal(liveJoin('Deploy the', ''), 'Deploy the')
  assert.equal(liveJoin('Deploy the check out.', 'Check out flow to staging.', { over: true, pause: 0 }), 'Deploy the check out flow to staging.')
  assert.equal(liveJoin('One two three four', 'four', { over: true }), 'One two three four')
  assert.equal(liveJoin('It is very', 'very good', { pause: 100 }), 'It is very very good', 'nothing shared: said twice')
  assert.equal(liveJoin('Run the tests.', 'Then push.', { pause: 900 }), 'Run the tests. Then push.')
  assert.equal(liveJoin('Run the tests.', 'A quick one', { pause: 100 }), 'Run the tests a quick one')
  assert.equal(liveJoin('So.', "I'm done", { pause: 100 }), "So I'm done")
  assert.equal(liveJoin('Open the.', 'API docs', { pause: 100 }), 'Open the API docs')
  assert.equal(liveJoin('Wait…', 'What?', { pause: 100 }), 'Wait… what?')
  assert.equal(liveJoin('Зроби кнопку.', 'Кнопку синьою', { over: true, pause: 0 }), 'Зроби кнопку синьою')
})

// E9: Cloud live's line of pieces, with no microphone: in order, one at a time; what wasn't written down goes whole, alone
const wait = (ms = 0) => new Promise(r => setTimeout(r, ms))
const heardAs = (text: string, cost?: number) => ({ text, before: 100, after: 100, cost })
test('liveQueue: pieces in order, one at a time, joined; their cost added up; a quiet one adds nothing', async () => {
  const on: [string, string][] = []
  let at = 0
  let most = 0
  const q = liveQueue<string>({ on: (t, usd) => on.push([t, liveUsd(usd)]), cancel: () => assert.fail('nothing to call off'), send: async p => ((most = Math.max(most, ++at)), await wait(2), at--, p === '-' ? { quiet: 900 } : heardAs(p, 0.002)) })
  q.add('Fix the.'), q.add('The login page.', true), q.add('-'), q.add('Then ship it.')
  assert.deepEqual(await q.stop(), { text: 'Fix the login page. Then ship it.', usd: 0.006, tail: 100 })
  assert.equal(most, 1)
  assert.deepEqual(on, [['Fix the.', '~$0.002'], ['Fix the login page.', '~$0.004'], ['Fix the login page. Then ship it.', '~$0.006']])
  assert.equal(liveUsd(0.123), '~$0.12')
})
test('liveQueue: one that fails ends the live words: only it and what came after is left, what was written is kept (nothing paid twice)', async () => {
  const sent: string[] = []
  let off = 0
  const q = liveQueue<string>({ on: () => {}, cancel: () => off++, send: async p => (sent.push(p), await wait(1), p === 'b' ? Promise.reject(new Error('429')) : heardAs(p)) })
  q.add('a'), q.add('b', true), q.add('c')
  for (let i = 0; i < 400 && !q.failed(); i++) await wait(5) // a loaded Mac's timers come late, together
  assert.equal(q.failed(), true)
  q.add('d')
  assert.deepEqual(await q.stop(), { text: 'a', usd: 0, tail: 100, rest: { p: 'b', over: true } })
  assert.deepEqual([sent, off], [['a', 'b'], 1], 'nothing sent after it')
})
test('liveQueue: a slow network: past LIVE_WAITING waiting no more is sent, and Stop never hangs on them', async () => {
  let go = () => {}
  const sent: string[] = []
  const q = liveQueue<string>({ on: () => {}, cancel: () => go(), send: p => (sent.push(p), new Promise((_, no) => (go = () => no(new Error('stopped'))))) })
  q.add('p0')
  await wait(1)
  for (let i = 1; i <= LIVE_WAITING; i++) q.add(`p${i}`)
  assert.equal(q.failed(), true)
  assert.deepEqual(await q.stop(), { text: '', usd: 0, tail: 0, rest: { p: 'p0', over: false } })
  assert.deepEqual(sent, ['p0'])
})
test('liveQueue: Esc with one on its way: its late words go nowhere, a Stop under way gives nothing', async () => {
  let answer = (_: ReturnType<typeof heardAs>) => {}
  let off = 0
  const q = liveQueue<string>({ on: () => assert.fail('after Esc'), cancel: () => off++, send: () => new Promise(ok => (answer = ok)) })
  q.add('a')
  await wait(1)
  const done = q.stop()
  q.drop(), q.drop()
  answer(heardAs('a'))
  assert.deepEqual(await done, { text: '', usd: 0, tail: 0 })
  assert.equal(off, 1)
})
test('liveQueue: a limit a recording (B10): told once, the words kept, the last piece too', async () => {
  const told: number[] = []
  const q: ReturnType<typeof liveQueue<string>> = liveQueue<string>({ on: () => {}, cancel: () => assert.fail('never dropped'), cap: 0.02, capped: usd => told.push(usd), send: async p => heardAs(p, 0.01) })
  q.add('one'), q.add('two')
  await wait(5)
  q.add('three')
  assert.deepEqual(await q.stop(), { text: 'one two three', usd: 0.03, tail: 100 })
  assert.deepEqual(told, [0.02])
  const own: ReturnType<typeof liveQueue<string>> = liveQueue<string>({ on: () => {}, cancel: () => {}, cap: 0.01, capped: () => assert.fail('you stopped it, not the limit'), send: async p => heardAs(p, 0.01) })
  own.add('one')
  await own.stop()
})
test('livePieces: cut mid-word, the old recorder goes on a little; Esc ends it at once, its timer too; a Stop writes it down', async () => {
  const recs: { stopped: number }[] = []
  const rec = () => {
    const r = { stopped: 0 }
    recs.push(r)
    const n = recs.length
    return { at: Date.now() - 5000, stop: async () => (r.stopped ||= performance.now(), `piece ${n}`) } // each past LIVE_HARD_MS already
  }
  const esc = livePieces<string>({ rec, on: () => assert.fail('after Esc'), cancel: () => {}, send: async () => heardAs('x') })
  esc.level(1)
  assert.deepEqual(recs.map(r => !!r.stopped), [false, false], 'both record: the overlap')
  esc.drop()
  assert.deepEqual(recs.map(r => !!r.stopped), [true, true], 'off at once')
  esc.level(1)
  assert.equal(recs.length, 2, 'and none started after')
  const sent: string[] = []
  const l = livePieces<string>({ rec, on: () => {}, cancel: () => {}, send: async p => (sent.push(await p.blob), heardAs(await p.blob)) })
  l.level(1)
  const t = performance.now()
  assert.equal((await l.stop()).text, 'piece 3 piece 4')
  assert.ok(performance.now() - t < 200, 'never waits for the overlap to end')
  assert.deepEqual(sent, ['piece 3', 'piece 4'])
})
// M10: the phone's button records live only when Cloud live is what Settings › Voice has (a phone has no Laki Speech)
test("the phone's Cloud live: on with Engine Cloud, Live transcription on and Live engine Cloud live", () => {
  assert.equal(liveOn({ engine: 'cloud', live: true, liveEngine: 'cloud' }, false), true)
  for (const v of [undefined, { engine: 'cloud' }, { engine: 'cloud', live: true }, { engine: 'cloud', liveEngine: 'cloud' }, { engine: 'local', live: true, liveEngine: 'cloud' }, { engine: 'cloud', live: true, liveEngine: 'cloud', on: false }] as Parameters<typeof liveOn>[0][]) assert.equal(liveOn(v, false), false, JSON.stringify(v))
})

test("B12 spokenNo: a no, a pause or a because, then its words; a sentence that only starts with no is a message", () => {
  assert.equal(spokenNo('No, because the tests are slow. Use vitest'), 'because the tests are slow. Use vitest')
  assert.equal(spokenNo('no because it touches main'), 'because it touches main')
  assert.equal(spokenNo('Deny, use pnpm instead'), 'use pnpm instead')
  assert.equal(spokenNo("Don't — run lint first"), 'run lint first')
  assert.equal(spokenNo('Ні, бо тести повільні', 'uk-UA'), 'бо тести повільні')
  for (const t of ['no', 'No.', 'no I meant the other file', 'nothing, because', 'yes, because', 'fix the no-op, please', '']) assert.equal(spokenNo(t), undefined, t)
  assert.equal(spokenNo('Ні, бо тести', 'en'), undefined, "another language's no")
})

test('B11: a held turn said: its file and reason, never its line; keep or undo as the whole answer', () => {
  const held = { file: 'src/deploy/ship.ts', reason: 'npm publish' }
  assert.equal(heldSay(held), 'Turn held in ship.ts: npm publish. Keep or undo?')
  const key = `sk-ant-${'a1B2'.repeat(12)}`
  assert.ok(!heldSay({ file: 'x.ts', reason: `token ${key}` }).includes(key.slice(8)), 'no secret out loud')
  // at once with Speak asks on; in a conversation whatever it says; never in Quiet, Recording mode, a private workspace or on speakers with Only on headphones
  assert.equal(heldSpoken(held, { on: true }), heldSay(held))
  assert.equal(heldSpoken(held, {}), '')
  assert.equal(heldSpoken(held, {}, true), heldSay(held))
  for (const no of ['quiet', 'recording', 'private', 'silent']) assert.equal(heldSpoken(held, { on: true, [no]: true }, true), '', no)
  assert.equal(heldWord('Keep it.'), 'keep')
  assert.equal(heldWord('undo'), 'undo')
  assert.equal(heldWord('Undo the turn!'), 'undo')
  for (const t of ['keep going with the tests', 'undo the last commit', 'yes', '']) assert.equal(heldWord(t), undefined, t)
})

test("B14 convoTake: with an agent at work another's ask waits, one a tab, the oldest first; its own and a held turn's are read; another's finish is nothing", () => {
  const ask = (tab: string, text = `${tab} asks`) => ({ tab, kind: 'ask' as const, text })
  let r = convoTake([], ask('b'), 'a')
  assert.deepEqual([r.now, r.later.map(x => x.tab)], [undefined, ['b']])
  r = convoTake(r.later, ask('c'), 'a')
  r = convoTake(r.later, ask('b', 'b asks again'), 'a')
  assert.deepEqual(r.later.map(x => x.text), ['b asks again', 'c asks'], 'one a tab, its place kept')
  const later = r.later
  assert.deepEqual(convoTake(later, ask('a'), 'a').now, ask('a'), "the current agent's: read")
  assert.deepEqual(convoTake(later, { tab: 'b', kind: 'done', text: 'x' }, 'a'), { later }, "another's finish: nothing")
  assert.deepEqual(convoTake(later, { tab: 'a', kind: 'done', text: 'x' }, 'a').now?.text, 'x')
  const held = { tab: 'b', kind: 'ask' as const, text: 'Turn held', alert: 'h1' }
  assert.deepEqual(convoTake(later, held, 'a'), { now: held, later }, 'a held turn is urgent')
  assert.deepEqual(convoTake(later, ask('b')), { now: ask('b'), later: [later[1]] }, 'nobody waited on: read now, not twice')
  for (const t of ['next', 'Next.', 'далі']) assert.ok(convoNext(t), t)
  for (const t of ['next add a test', 'go on', 'weiter']) assert.ok(!convoNext(t), `${t}: the agent's`)
})

test("B13: the talk pill's Cloud live line: each piece's words show before the end, cost beside them, the start cut; Esc calls the piece under way off", async () => {
  const { liveLine } = await import('../src/shared/talk.ts')
  const shown: string[] = []
  let n = 0
  const rec = () => ({ at: Date.now() - 5000, stop: async () => `p${++n}` })
  const l = livePieces<string>({ rec, on: (text, usd) => shown.push(liveLine(text, usd, 20)), cancel: () => {}, send: async p => heardAs(await p.blob === 'p1' ? 'fix the login' : 'and its test', 0.001) })
  l.level(1) // past its longest: cut, the old one goes on a little
  await until(() => shown.length > 0)
  assert.deepEqual(shown, ['fix the login · ~$0.001'], 'the words so far, before the end')
  const end = await l.stop()
  assert.equal(end.text, 'fix the login and its test')
  assert.equal(shown.at(-1), '…e login and its test · ~$0.002')
  let off = 0
  const esc = livePieces<string>({ rec, on: () => assert.fail('after Esc'), cancel: () => off++, send: () => new Promise(() => {}) })
  esc.level(1)
  await wait(LIVE_OVERLAP_MS + 50) // its first piece on its way
  esc.drop()
  assert.equal(off, 1, 'the piece on its way called off')
})

test('B17: a short spoken pick answers a window that waits: left or right of two pictures, a word of one choice, its place, its one enum field; a sentence is a message', async () => {
  const { popupPick } = await import('../src/shared/talk.ts')
  const cmp = { id: 'p1', title: 'Which header?', compare: true, choices: ['Keep the old one', 'Use the new one'] }
  assert.deepEqual(popupPick('left', cmp), { id: 'p1', label: 'Keep the old one', choice: 'Keep the old one' })
  assert.deepEqual(popupPick('Ліве.', cmp)?.label, 'Keep the old one')
  assert.deepEqual(popupPick('the right one', cmp)?.label, 'Use the new one')
  const env = { id: 'p2', title: 'Where?', choices: ['Deploy to staging', 'Deploy to prod', 'Wait'] }
  assert.equal(popupPick('prod', env)?.label, 'Deploy to prod')
  assert.equal(popupPick('the second', env)?.label, 'Deploy to prod')
  assert.equal(popupPick('deploy', env), undefined, 'a word of two of them')
  assert.equal(popupPick('left', env), undefined, 'left and right: two pictures only')
  assert.equal(popupPick('I think we should deploy it to prod after lunch', env), undefined, 'a sentence is a message')
  const form = { id: 'p3', title: 'Size?', pick: { name: 'size', options: [{ value: 's', label: 'Small' }, { value: 'l', label: 'Large' }] } }
  assert.deepEqual(popupPick('large', form), { id: 'p3', label: 'Large', values: { size: 'l' } })
  assert.equal(popupPick('large', { id: 'p4', title: 'x' }), undefined, 'nothing to pick: the keyboard')
})

test('X32: a rule for the night in words; it holds back a whole word of a command until its time, nothing else; never a crash on its characters', async () => {
  const { guardOf, guardHits, guardsLive } = await import('../src/shared/talk.ts')
  const night = new Date(2026, 11, 18, 23, 0).getTime()
  const g = guardOf("Until 09:00, don't push", night)!
  assert.deepEqual([g.pattern, g.note, new Date(g.until).getHours(), g.until > night], ['push', "You said: don't push", 9, true])
  assert.equal(guardOf('Until 9:00, don’t push', night)?.pattern, 'push', 'a curly apostrophe too')
  assert.equal(guardOf('До ранку не пуш', night)?.pattern, 'push')
  assert.equal(guardOf('до утра не мержить', night)?.pattern, 'merge')
  assert.equal(guardOf('until 9am never deploy to prod', night)?.pattern, 'deploy')
  assert.equal(guardOf('push the fix', night), undefined, 'no rule: a message')
  assert.equal(guardOf('until next year don’t push', night), undefined, 'a day at most')
  const gs = [{ id: 'a', ...g }]
  assert.equal(guardHits(gs, 'git push origin main', night).length, 1)
  assert.equal(guardHits(gs, 'git push --force', night)[0].id, 'a')
  assert.equal(guardHits(gs, 'npm test', night).length, 0, 'another command')
  assert.equal(guardHits(gs, 'git pushd x', night).length, 0, 'a whole word only')
  assert.equal(guardHits(gs, 'git push', g.until + 1).length, 0, 'expired')
  assert.deepEqual(guardsLive(gs, g.until + 1), [], 'pruned once past')
  assert.deepEqual(guardHits([{ id: 'b', pattern: 'a(b[c', note: '', until: night + 1000 }], 'x a(b[c y', night).map(x => x.id), ['b'], 'its characters as they are')
})

// M22: the phone's talk answers an agent's waiting window: a short pick of its buttons; a sentence still goes to the tab;
// a form is never answered by voice. Needs you's buttons: its choices or a one-field form's, POPUP_TAPS at most, none secret
test('M22: phoneCall picks a waiting window\'s choice from a short phrase; a long one goes to the tab; popupTaps', async () => {
  const { popupTaps, POPUP_TAPS } = await import('../src/shared/talk.ts')
  const tabs: RouteTab[] = [{ tab: 't1', name: 'shop', status: 'waiting', at: 1, project: 'p' }]
  const popups = [{ id: 'w1', title: 'Which layout?', choices: ['Left layout', 'Right layout'] }]
  const call = (text: string, ps: Parameters<typeof phoneCall>[1]['popups'] = popups) => phoneCall(routeOf(text, { tabs, projects: [{ id: 'p', name: 'shop' }], aiOn: true }), { tabs, popups: ps })
  assert.deepEqual(call('the left one'), { method: 'popupAnswer', params: { id: 'w1', choice: 'Left layout' }, to: 'Picked: Left layout', confirm: 'Which layout?' }, 'S75: an agent waits too: tapped')
  const long = call('make the left one a bit wider and then push it please')
  assert.equal('method' in long && long.method, 'send', 'a sentence: a message to the tab')
  const form = [{ id: 'w2', title: 'Env', pick: { name: 'env', options: [{ value: 'stg', label: 'Staging' }] } }]
  assert.equal('method' in call('staging', form) && (call('staging', form) as { method: string }).method, 'send', 'a form: never by voice')
  assert.deepEqual(popupTaps(popups[0]).map(x => 'choice' in x && x.choice), ['Left layout', 'Right layout'])
  assert.deepEqual(popupTaps(form[0]), [{ id: 'w2', label: 'Staging', values: { env: 'stg' } }])
  assert.deepEqual(popupTaps({ id: 'w3', title: 'x', choices: Array.from({ length: POPUP_TAPS + 1 }, (_, i) => `c${i}`) }), [], 'too many: Answer')
  assert.deepEqual(popupTaps({ id: 'w4', title: 'x', choices: ['ok', 'sk-ant-api03-' + 'k'.repeat(40)] }), [], "a secret's shape: Answer")
})

// M24: the phone's talk button says it can't hear after QUIET_MS of nothing, as the Mac's bar; gone as soon as it hears
test("M24: quietWatch: the input's name after QUIET_MS under FLAT, none once it hears something", async () => {
  const { quietWatch, quietSay, QUIET_MS, FLAT } = await import('../src/shared/talk.ts')
  let t = 0
  const w = quietWatch(() => 'iPhone Microphone', () => t)
  assert.equal(w(0), undefined)
  t = QUIET_MS - 80
  assert.equal(w(FLAT / 2), undefined, 'not yet')
  t = QUIET_MS
  assert.equal(w(0), quietSay('iPhone Microphone'))
  assert.equal(w(FLAT * 5), undefined, 'heard: gone')
  t += QUIET_MS
  assert.equal(w(0), quietSay('iPhone Microphone'), 'quiet again')

  // its clock starts at the first level: a mic that took 5 s to open isn't quiet at once
  let u = 0
  const late = quietWatch(() => undefined, () => u)
  u = 5000
  assert.equal(late(0), undefined)
  u += QUIET_MS
  assert.equal(late(0), quietSay())
})

// B26: laki-speech ending by itself while the pill still records: what it heard is written down, nothing heard closes;
// the writing phase's own final and end as before; another phase ignores it
test('B26: an unsolicited final or end while recording finishes with what was heard, or closes; writing as before', () => {
  assert.deepEqual(talkStopped('rec', 'final', ' open the PR ', 'open'), { act: 'finish', text: 'open the PR' })
  assert.deepEqual(talkStopped('rec', 'end', '', 'open the'), { act: 'finish', text: 'open the' }, 'a partial: kept')
  assert.deepEqual(talkStopped('speak', 'final', '', ''), { act: 'close' }, 'nothing heard: close, never hang')
  assert.deepEqual(talkStopped('rec', 'end', '', '  '), { act: 'close' })
  assert.deepEqual(talkStopped('writing', 'final', 'done text', 'partial'), { act: 'finish', text: 'done text' })
  assert.deepEqual(talkStopped('writing', 'end', '', 'what it had'), { act: 'finish', text: 'what it had' })
  assert.equal(talkStopped('wait', 'end', '', 'x'), undefined)
})

// S75: a spoken short pick answers a window by itself only when it's plain which: one window with choices, no agent
// waiting; else the call says the window's title and waits for Send now
test('S75: phoneCall marks a window pick confirm when an agent waits or two windows have choices; one alone as before', () => {
  const idle: RouteTab[] = [{ tab: 't1', name: 'shop', status: 'idle', at: 1, project: 'p' }]
  const one = [{ id: 'w1', title: 'Which layout?', choices: ['Left layout', 'Right layout'] }]
  const two = [...one, { id: 'w2', title: 'Ship it?', choices: ['Yes', 'No'] }]
  const call = (tabs: RouteTab[], popups: typeof two) => phoneCall(routeOf('the left one', { tabs, projects: [{ id: 'p', name: 'shop' }], aiOn: true }), { tabs, popups })
  assert.deepEqual(call(idle, one), { method: 'popupAnswer', params: { id: 'w1', choice: 'Left layout' }, to: 'Picked: Left layout' }, 'one window, nothing waiting: as before')
  assert.equal((call(idle, two) as { confirm?: string }).confirm, 'Which layout?', 'two windows: tapped')
  assert.equal((call([{ ...idle[0], status: 'waiting' }], one) as { confirm?: string }).confirm, 'Which layout?', 'an agent waiting: tapped')
})

test("M27: Laki AI's answer in the phone's pill: its words, capped; one with none says nothing", () => {
  assert.equal(pillAnswer({ text: '**Two** agents run: [cart](https://x.y) and `api`.\n\n- cart waits' }), 'Two agents run: cart and api. cart waits')
  const long = pillAnswer({ text: 'A sentence of some words here. '.repeat(60) })
  assert.ok(long.length <= PILL_MAX && long.endsWith('.'), long.slice(-40))
  for (const r of [undefined, null, {}, { text: 3 }, { text: '' }]) assert.equal(pillAnswer(r), '')
})

// W38: a reminder said: its time by the Calendar's own parser, at the start or the end; none: asked once
test('W38: "remind me…" and "нагадай…" are a reminderAdd at the time said; no time in it is asked for once; other words are never one', () => {
  const now = new Date(2026, 11, 23, 12, 0).getTime() // a Wednesday
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
  const said = (t: string) => remindCall(t, now)
  assert.deepEqual(said('Remind me to check the build at 5pm.'), { method: 'reminderAdd', params: { text: 'check the build', at: at(23, 17) }, to: 'a reminder Wed 23 Dec, 17:00' })
  for (const [t, text, when] of [
    ['Remind me tomorrow at 9 to call Ann', 'call Ann', at(24, 9)],
    ['Remind me tomorrow to call Ann at 9', 'call Ann', at(24, 9)],
    ['Remind me in twenty minutes to stretch', 'stretch', at(23, 12, 20)],
    ['Remind me in an hour, check prod', 'check prod', at(23, 13)],
    ['Remind me tonight at 8 to deploy', 'deploy', at(23, 20)],
    ['Remind me to fix the 5 tests at 17:30', 'fix the 5 tests', at(23, 17, 30)],
    ['Reminder: dentist on Friday at 10', 'dentist', at(25, 10)],
    ['Нагадай завтра о 9 подзвонити Ані', 'подзвонити Ані', at(24, 9)],
    ['Нагадай мені через 20 хвилин випити води', 'випити води', at(23, 12, 20)],
    ['Нагадай о п’ятій вечора забрати пакунок', 'забрати пакунок', at(23, 17)],
  ] as const) {
    const r = said(t) as { params: { text: string; at: number } }
    assert.deepEqual([r?.params?.text, r?.params?.at], [text, when], t)
  }
  assert.deepEqual((said('Remind me every weekday at 9 am to stand up') as { params: object }).params, { text: 'stand up', at: at(24, 9), every: 'every weekday at 9 am' })
  // no time: asked, a day said kept; then a time, an hour alone, or none
  const ask = said('Remind me to call Ann tomorrow') as RemindAsk
  assert.deepEqual([ask.text, ask.when, /^When\?/.test(ask.ask)], ['call Ann', 'tomorrow', true])
  assert.deepEqual(['at 9pm', '9', 'in ten minutes', 'no idea'].map(t => remindWhen(ask, t, now)?.params.at), [at(24, 21), at(24, 9), at(23, 12, 10), undefined])
  assert.equal(remindWhen(said('Нагадай перевірити білд') as RemindAsk, 'о 17:00', now)?.params.at, at(23, 17))
  for (const t of ['Remind the agent to be brief', 'Reminders page is broken', 'Fix it and remind me at 5pm', 'Remind me', 'Remind me how the auth flow works', 'Remind me what this branch does', 'Remind me again why we picked port 5199', 'Remind me which tests failed today', 'Нагадай мені, як працює вхід']) assert.equal(said(t), undefined, t)
  assert.equal((said('Remind me to ask what broke') as RemindAsk).text, 'ask what broke')
  // a time inside its words is theirs: asked when; a please after the time is none of them
  assert.deepEqual(['Remind me to tell Ann about the 5pm meeting', 'Remind me tomorrow to check the 10:30 deploy'].map(t => (({ text, when }) => [text, when])(said(t) as RemindAsk)), [['tell Ann about the 5pm meeting', ''], ['check the 10:30 deploy', 'tomorrow']])
  assert.deepEqual((said('Remind me to call Ann at 5pm, please') as { params: object }).params, { text: 'call Ann', at: at(23, 17) })
})

// B37: a part of the day has an hour of its own, and Ukrainian's weekly days, noon, midnight and the day after tomorrow
test('B37: "tomorrow morning", "ввечері", "щопонеділка", "опівдні", "післязавтра" are times; an hour said wins; a bare word at the end isn’t one', () => {
  const now = new Date(2026, 11, 23, 12, 0).getTime() // a Wednesday
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
  const said = (t: string) => remindCall(t, now)
  for (const [t, text, when, every] of [
    ['Remind me tomorrow morning to check the build', 'check the build', at(24, 9)],
    ['Remind me to check the build in the morning', 'check the build', at(24, 9)],
    ['Remind me this afternoon to call Ann', 'call Ann', at(23, 14)],
    ['Remind me on Friday evening to deploy', 'deploy', at(25, 18)],
    ['Remind me tonight to deploy', 'deploy', at(23, 20)],
    ['Remind me tomorrow night to back up', 'back up', at(24, 20)],
    ['Remind me to stretch every morning', 'stretch', at(24, 9), 'every day 9am'],
    ['Remind me the day after tomorrow at 9 to call Ann', 'call Ann', at(25, 9)],
    ['Нагадай завтра вранці перевірити білд', 'перевірити білд', at(24, 9)],
    ['Нагадай ввечері подзвонити Ані', 'подзвонити Ані', at(23, 18)],
    ['Нагадай у п’ятницю вдень забрати пакунок', 'забрати пакунок', at(25, 14)],
    ['Нагадай щопонеділка о 9 перевірити білд', 'перевірити білд', at(28, 9), 'every monday at 9'],
    ["Нагадай перевірити білд щоп'ятниці о 17:00", 'перевірити білд', at(25, 17), 'every friday at 17:00'],
    ['Нагадай щонеділі ввечері полити квіти', 'полити квіти', at(27, 18), 'every sunday 6pm'],
    ['Нагадай щоранку випити води', 'випити води', at(24, 9), 'every day 9am'],
    ['Нагадай завтра опівдні пообідати', 'пообідати', at(24, 12)],
    ['Нагадай о півдні пообідати', 'пообідати', at(24, 12)], // it is noon now: the next one
    ['Remind me at midnight to restart', 'restart', at(24, 0)],
    ['Нагадай опівночі перезапустити сервер', 'перезапустити сервер', at(24, 0)],
    ['Нагадай післязавтра перевірити білд', 'перевірити білд', at(25, 12)],
    ['Нагадай післязавтра о 9 перевірити білд', 'перевірити білд', at(25, 9)],
    ['Нагадай післязавтра вранці перевірити білд', 'перевірити білд', at(25, 9)],
    // an hour said wins, wherever it is
    ['Remind me tomorrow at 7 in the morning to run', 'run', at(24, 7)],
    ['Remind me Friday 8 in the evening to deploy', 'deploy', at(25, 20)],
    ['Remind me tomorrow morning to call Ann at 10', 'call Ann', at(24, 10)],
    ['Remind me tonight to deploy at 9', 'deploy', at(23, 21)],
  ] as const) {
    const r = said(t) as { params: { text: string; at: number; every?: string } }
    assert.deepEqual([r?.params?.text, r?.params?.at && new Date(r.params.at).toString(), r?.params?.every], [text, new Date(when).toString(), every], t)
  }
  // the word alone is what it's about, not when; the day by itself still asks; When? takes a part of the day
  for (const t of ['Remind me to plan the evening', 'Remind me about last night', 'Нагадай написати план дня']) assert.match((said(t) as RemindAsk).ask ?? '', /^When\?/, t)
  assert.equal(remindWhen(said('Remind me to call Ann tomorrow') as RemindAsk, 'in the morning', now)?.params.at, at(24, 9))
  assert.equal(remindWhen(said('Remind me to call Ann') as RemindAsk, 'tomorrow evening', now)?.params.at, at(24, 18))
  // a question with one in it goes to the agent, as ever
  for (const t of ['Remind me what we did this morning', 'Remind me how the login works tonight', 'Нагадай як ми це робили сьогодні вранці']) assert.equal(said(t), undefined, t)
  // never guessed: past already today, an hour said that isn't read, a number of the text's, what the text is about
  const late = new Date(2026, 11, 23, 22, 0).getTime()
  for (const [t, text, when, now] of [
    ['Remind me tonight to deploy', 'deploy', 'tonight', late],
    ['Нагадай сьогодні ввечері подзвонити Ані', 'подзвонити Ані', 'сьогодні ввечері', late],
    ['Remind me tomorrow morning at half past nine to call Ann', 'at half past nine to call Ann', 'tomorrow morning'],
    ['Remind me to call Ann around 10 tomorrow morning', 'call Ann around 10', 'tomorrow morning'],
    ['Нагадай завтра вранці о пів на десяту подзвонити Ані', 'о пів на десяту подзвонити Ані', 'завтра вранці'],
    ['Remind me to check PR 12 in the morning', 'check PR 12', 'in the morning'],
    ['Remind me to book a table for Friday night', 'book a table for', 'Friday night'],
    ['Remind me every morning and evening to take pills', 'and evening to take pills', 'every morning'],
    ['Remind me every morning except weekends to stretch', 'except weekends to stretch', 'every morning'],
    ['Нагадай здати звіт до півночі', 'здати звіт до півночі', ''],
    ['Нагадай про конференцію на півдні', 'конференцію на півдні', ''],
  ] as [string, string, string, number?][]) assert.deepEqual((({ text, when }) => [text, when])(remindCall(t, now ?? at(23, 12)) as RemindAsk), [text, when], t)
  // 12 at night is midnight
  assert.deepEqual((({ at, every }) => [at, every])((said('Remind me every night at 12 to back up') as { params: { at: number; every?: string } }).params), [at(24, 0), 'every day at 12am'])
  // When?: the part of the day said last; one inside other words is no answer
  assert.equal(remindWhen(said('Remind me about last night') as RemindAsk, 'tomorrow morning', now)?.params.at, at(24, 9))
  assert.equal(remindWhen(remindCall('Remind me tonight to deploy', late) as RemindAsk, 'tomorrow morning', late)?.params.at, at(24, 9))
  assert.equal(remindWhen(said('Remind me to call Ann') as RemindAsk, 'fix the night mode toggle', now), undefined)
  // the night the clocks go forward (an hour short): still the day after tomorrow
  const was = process.env.TZ
  process.env.TZ = 'Europe/Kyiv'
  try {
    assert.equal((remindCall('Remind me the day after tomorrow at 9 to call Ann', new Date(2026, 2, 27, 23, 30).getTime()) as { params: { at: number } }).params.at, new Date(2026, 2, 29, 9).getTime())
  } finally {
    if (was === undefined) delete process.env.TZ
    else process.env.TZ = was
  }
})

test('B39 routeOf: a bot by its name, exact before near, one name of a bot and a workspace nobody by guess; none passed: as before; the phone’s call the same', () => {
  const bots = [{ id: 'c1', name: 'Coordinator' }, { id: 'n1', name: 'Night Watch' }]
  const tabs: RouteTab[] = [{ tab: 't1', name: 'checkout-flow', status: 'idle' }, { tab: 't2', name: 'night-watch', status: 'idle' }]
  const to = (text: string, o = {}) => routeOf(text, { tabs, projects: [], aiOn: true, bots, ...o })
  assert.deepEqual(to('Coordinator, check the PRs'), { target: { kind: 'bot', bot: 'c1' }, rest: 'check the PRs', how: 'Coordinator' })
  assert.deepEqual(to('hey coordinator: check the PRs').target, { kind: 'bot', bot: 'c1' })
  assert.deepEqual(to('Coordinater, go').target, { kind: 'bot', bot: 'c1' }, 'a letter off, as speech to text has it')
  assert.deepEqual(to('Nightwatch, go', { tabs: tabs.slice(0, 1) }).target, { kind: 'bot', bot: 'n1' }, 'a two-word name heard as one')
  assert.deepEqual(to('Night watch, go').target, { kind: 'default' }, 'a bot and a workspace of one name')
  assert.deepEqual(to('Coordinators, go', { tabs: [{ tab: 't3', name: 'coordinators', status: 'idle' }] }).target, { kind: 'tab', tab: 't3' }, 'exact before near')
  assert.deepEqual(to('Coordinator, go', { bots: undefined }).target, { kind: 'default' })
  assert.equal(to('Coordinator,').rest, '')
  assert.equal(talkName([], `${BOT_TO}c1`, undefined, bots), 'Coordinator')
  assert.deepEqual(phoneCall(to('Coordinator, check the PRs'), { tabs }), { method: 'aiAsk', params: { chat: 'bot:c1', text: 'check the PRs', queue: true }, to: 'Coordinator' })
  assert.ok('none' in phoneCall(to('Coordinator, check the PRs'), { tabs, answerOnly: true }), 'as Laki AI: Full access')
})
