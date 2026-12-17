// U56: agents' windows in turn (shared/showQueue.ts): none that waits is dropped, none comes up under your typing
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CARDS_UP, NO_SHOWS, showAdd, showAside, showCards, showDrop, showGone, showOpen, TYPING_MS, type ShowItem, type Shows } from '../src/shared/showQueue.ts'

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
