// U56: agents' windows in turn (shared/showQueue.ts): none that waits is dropped, none comes up under your typing
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CARDS_UP, fitShowBox, NO_SHOWS, showAdd, showAside, showCards, showDrop, showGone, showHas, showLive, showNow, showPatch, showPick, showOpen, showReply, showSaid, showTouched, TYPING_MS, type ShowItem, type Shows } from '../src/shared/showQueue.ts'

const item = (key: number, o: Partial<ShowItem> = {}): ShowItem => ({ key, id: `p${key}`, run: '', name: `agent ${key % 4}`, title: `Q${key}`, body: '', choices: ['Yes', 'No'], ...o })
const all = (q: Shows) => [q.up, ...q.next, ...q.cards].flatMap(x => (x ? [x.key] : [])).sort((a, b) => a - b)
const calm = { now: 10_000, typedAt: 0 }

test('show queue: 12 questions from 4 agents, windows and cards: none is dropped, each in its turn', () => {
  let q: Shows = NO_SHOWS
  for (let i = 1; i <= 12; i++) q = showAdd(q, item(i), { ...calm, card: i % 3 === 0 })
  assert.deepEqual(all(q), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  assert.deepEqual([q.up?.key, q.next.map(x => x.key), q.cards.map(x => x.key)], [1, [2, 4, 5, 7, 8, 10, 11], [3, 6, 9, 12]])
  const c = showCards(q)
  assert.deepEqual([c.cards.map(x => x.key), c.more, c.from], [[3, 6, 9], 1, ['agent 0']])
  assert.equal(c.cards.length, CARDS_UP)
  const seen: number[] = []
  while (q.up) seen.push(q.up.key), (q = showDrop(q, q.up.key))
  assert.deepEqual(seen, [1, 2, 4, 5, 7, 8, 10, 11])
  assert.equal(q.cards.length, 4, 'the cards wait on')
})

test('show queue: a window that comes while you type, or over another dialog, is a card; Show opens it', () => {
  let q: Shows = showAdd(NO_SHOWS, item(1), { now: 10_000, typedAt: 10_000 - TYPING_MS + 1 })
  assert.deepEqual([q.up, q.cards.map(x => x.key)], [undefined, [1]])
  assert.equal(showAdd(NO_SHOWS, item(1), { now: 10_000, typedAt: 10_000 - TYPING_MS }).up?.key, 1, 'idle long enough')
  q = showAdd(q, item(2), { ...calm, dialog: true })
  assert.deepEqual(q.cards.map(x => x.key), [1, 2])
  q = showOpen(q, 2)
  assert.deepEqual([q.up?.key, q.cards.map(x => x.key)], [2, [1]])
  q = showOpen(q, 1)
  assert.deepEqual([q.up?.key, q.next.map(x => x.key), q.cards], [2, [1], []], 'the second waits for the first')
  assert.equal(showDrop(q, 2).up?.key, 1)
})

test('show queue: answered elsewhere goes from wherever it is; one sent again is not two', () => {
  let q: Shows = NO_SHOWS
  for (const i of [1, 2, 3]) q = showAdd(q, item(i), calm)
  q = showAdd(q, item(4), { card: true })
  assert.equal(showAdd(q, item(99, { id: 'p2' }), calm), q)
  assert.deepEqual(all(showGone(q, 'p2')), [1, 3, 4])
  assert.equal(showGone(q, 'p1').up?.key, 2)
  assert.deepEqual(showGone(q, 'p4').cards, [])
  assert.equal(showGone(q, 'nope'), q)
  assert.deepEqual([showAside(q).up, showAside(q).cards.map(x => x.key)], [undefined, [4, 2, 3]], 'its run opened: those behind it wait as cards')
})

test('show queue: cards that only tell are capped, the oldest first; one that asks never goes for them', () => {
  let q: Shows = showAdd(NO_SHOWS, item(0), { card: true })
  for (let i = 1; i <= 80; i++) q = showAdd(q, item(i, { id: undefined, choices: undefined }), { card: true })
  assert.deepEqual([q.cards.length, q.cards[0].key, q.cards[1].key, q.cards.at(-1)!.key], [51, 0, 31, 80])
  assert.deepEqual(showCards(q).cards.map(x => x.key), [0, 80, 79], 'the one that asks, then the newest')
})

test('R66: gone while you type in its form: it stays, as stale; one you did not touch goes', () => {
  const form = [{ name: 'env', title: 'Where to', type: 'enum' as const, options: [{ value: 'p', label: 'Production' }], required: true }, { name: 'n', title: 'Copies', type: 'integer' as const, required: false }, { name: 'ok', title: 'Notify', type: 'boolean' as const, required: false }]
  let q: Shows = showAdd(showAdd(NO_SHOWS, item(1, { form, choices: undefined, waits: true }), calm), item(2), calm)
  assert.equal(showGone(q, 'p1').up?.key, 2, 'nothing typed: the next one')
  q = showTouched(q, 'p1')
  assert.equal(showTouched(q, 'p1'), q)
  assert.equal(showTouched(q, 'p2'), q, 'only the one up has a form open')
  const s = showGone(q, 'p1')
  assert.deepEqual([s.up?.key, s.up?.stale, s.next.length], [1, true, 1])
  assert.equal(showGone(s, 'p1'), s, 'said twice')
  assert.equal(showGone(q, 'p2').next.length, 0, 'the one behind it goes')
  assert.equal(showGone(q, 'p1', false).up?.key, 2)
  assert.equal(showDrop(s, 1).up?.key, 2, 'closed by you')
  assert.equal(showSaid(s.up!, { values: { env: 'p', n: '', ok: true } }), 'About “Q1”:\n- Where to: Production\n- Notify: yes')
  assert.equal(showSaid(s.up!, { choice: 'Ship' }), 'About “Q1”: Ship')
  assert.equal(showSaid(s.up!, { action: 'plan', value: { days: 3 } }), 'About “Q1”: plan {"days":3}')
})

test('R65: after a restart of the daemon, what it waits for no more is stale wherever it is; what only tells is not', () => {
  let q: Shows = NO_SHOWS
  for (const i of [1, 2]) q = showAdd(q, item(i), calm)
  q = showAdd(showAdd(q, item(3), { card: true }), item(4, { choices: undefined }), { card: true })
  const l = showLive(q, new Set(['p2']))
  assert.deepEqual([l.up?.stale, l.next[0].stale, l.cards.map(x => x.stale)], [true, undefined, [true, undefined]])
  assert.equal(showLive(l, new Set(['p2'])), l, 'nothing new')
})

test('U59: under the pointer the cards stay as they are; those that come wait in the rest', () => {
  let q: Shows = NO_SHOWS
  for (const i of [1, 2]) q = showAdd(q, item(i, { choices: undefined }), { card: true })
  const held = showCards(q).cards.map(x => x.key)
  assert.deepEqual(held, [2, 1])
  q = showAdd(q, item(3), { card: true })
  assert.deepEqual(showCards(q).cards.map(x => x.key), [3, 2, 1], 'it would push them')
  const c = showCards(q, CARDS_UP, held)
  assert.deepEqual([c.cards.map(x => x.key), c.more, c.from], [[2, 1], 1, ['agent 3']])
  assert.deepEqual(showCards(showDrop(q, 2), CARDS_UP, held).cards.map(x => x.key), [1], 'one gone leaves the others')
})

test('U62: the tab that showed it goes with it; a word back names the file; going to the tab leaves what waits as a card', () => {
  const q: Shows = showAdd(NO_SHOWS, item(1, { tab: 't1', ws: 'w1' }), calm)
  assert.deepEqual([q.up?.tab, q.up?.ws], ['t1', 'w1'])
  assert.equal(showReply('Bluer', [{ name: 'a.png', path: 'screenshots/a.png' }]), 'About screenshots/a.png, which you showed me:\nBluer')
  assert.equal(showReply('Bluer', []), 'Bluer')
  assert.deepEqual([showAside(q).cards, showAside(q, true).cards.map(x => x.key)], [[], [1]])
})

test('U57, U60: what you asked to see comes up now, the window that was up after it; asked for twice, once', () => {
  const x = (key: number, id: string): ShowItem => ({ key, id, run: '', name: 'a', title: id, body: '' })
  const q = showNow({ up: x(1, 'a'), next: [x(2, 'b')], cards: [] }, x(3, 'pic'))
  assert.deepEqual([q.up?.id, q.next.map(i => i.id)], ['pic', ['a', 'b']])
  assert.equal(showNow(q, x(4, 'pic')), q)
  assert.equal(showNow(NO_SHOWS, x(1, 'a')).up?.id, 'a')
})

test('V48: a picture’s window: its own size, never blown up, 88% of the window at most, room for its words', () => {
  const v = [1440, 900] as const // 1267 × 642 at most
  assert.deepEqual(fitShowBox(800, 500, ...v), { width: 800, height: 500 })
  assert.deepEqual(fitShowBox(32, 32, ...v), { width: 420, height: 120 }, 'an icon: a small window, not a big icon')
  assert.deepEqual(fitShowBox(2880, 1800, ...v), { width: 1027, height: 642 }, 'a retina screenshot')
  assert.deepEqual(fitShowBox(1170, 2532, ...v), { width: 420, height: 642 }, 'a phone’s, tall')
  assert.deepEqual(fitShowBox(6000, 900, ...v), { width: 1267, height: 190 }, 'a panorama')
  assert.deepEqual(fitShowBox(0, 0, ...v), { width: 420, height: 120 }, 'one with no size (an SVG)')
  assert.deepEqual(fitShowBox(3000, 3000, 500, 300), { width: 420, height: 120 })
})

test('F36: one that waits, picked by its id: up now, what was up next, wherever it was', () => {
  const x = (key: number, id = `p${key}`) => ({ key, id, run: '', name: '', title: '', body: '', choices: ['a'] })
  const q = { up: x(1), next: [x(2), x(3)], cards: [x(4)] }
  const ids = (s: typeof q) => [s.up?.key, s.next.map(y => y.key), s.cards.map(y => y.key)]
  assert.deepEqual(ids(showPick(q, 'p4') as typeof q), [4, [1, 2, 3], []])
  assert.deepEqual(ids(showPick(q, 'p3') as typeof q), [3, [1, 2], [4]])
  assert.equal(showPick(q, 'p1'), q)
  assert.equal(showPick(q, 'gone'), q)
  assert.deepEqual(['p1', 'p2', 'p4', 'gone'].map(id => showHas(q, id)), [true, true, true, false], '⌘J walks only the ones it could bring up')
})

test('A46: one changed by its agent: in its place with what you typed; one not here comes up nowhere', () => {
  const x = (key: number, more: object = {}) => ({ key, id: `p${key}`, run: '', name: 'n', title: 'old', body: 'old', ...more })
  const q = { up: x(1, { dirty: true, choices: ['a'] }), next: [x(2)], cards: [x(3)] }
  const now = { id: 'p1', run: '', name: 'n', title: 'new', body: 'new' }
  assert.deepEqual(showPatch(q, 'p1', now).up, { ...now, key: 1, dirty: true }, 'what it had and has no more is gone')
  assert.deepEqual(showPatch(q, 'p3', { ...now, id: 'p3' }).cards[0], { ...now, id: 'p3', key: 3 })
  assert.equal(showPatch(q, 'p9', { ...now, id: 'p9' }), q)
})
