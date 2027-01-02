// U108: the reading place kept over a change of tab or workspace (places.ts); U139: which tabs a page leaves in sight
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { came, inSight, newFrom, pagePlaces, placeKeep, readAt, readKeep, readPlaces, reviewAt, reviewPlaces, seenOf, seenPlaces } from '../src/renderer/src/places.ts'
import { latestSays, leftAt, type ReaderLine } from '../src/renderer/src/text.ts'

const said: ReaderLine[] = [
  { who: 'you', text: 'fix the cart' },
  { who: 'agent', text: 'Fixed.' },
  { who: 'you', text: 'and the total' },
  { who: 'agent', text: 'Done too.' },
]

test('a chat scrolled up keeps its message and offset; one at its end keeps nothing', () => {
  const now = { said, earlier: 10, left: leftAt(said, 14) }
  readKeep('t1', false, { i: 1, off: -12 }, now)
  const p = readPlaces.get('t1')!
  assert.deepEqual([p.n, p.text, p.off], [11, 'Fixed.', -12])
  assert.equal(readAt(p, said, 10), 1)
  assert.equal(readAt(p, said.slice(1), 11), 0, 'more of the chat above it now')
  readKeep('t1', true, { i: 1, off: -12 }, now)
  assert.equal(readPlaces.has('t1'), false)
  assert.equal(readAt(undefined, said, 10), -1)
})

test('U376: left at its end, a chat opens at the agent’s first words since: a new message, or the next block of the one you saw begin', () => {
  const seen = seenOf(said, 10, 1)!
  assert.deepEqual(seen, { n: 13, text: 'Done too.', len: 9, blocks: 1 })
  const from = (now: ReaderLine[], earlier = 10) => newFrom(seen, now, earlier)
  assert.equal(from(said), undefined, 'nothing new')
  assert.equal(from([...said, { who: 'you', text: 'thanks' }, { who: 'tool', text: 'Bash: ls' }]), undefined, 'none of it the agent’s words')
  assert.deepEqual(from([...said, { who: 'you', text: 'why?' }, { who: 'tool', text: 'Bash: ls' }, { who: 'agent', text: 'Because…' }]), { i: 6 })
  assert.deepEqual(from([...said.slice(0, 3), { who: 'agent', text: 'Done too.\n\nAnd more.' }]), { i: 3, block: 1 }, 'the same message went on')
  assert.deepEqual(from([...said.slice(2), { who: 'agent', text: 'Since.' }], 12), { i: 2 }, 'the window of loaded messages slid')
  assert.equal(from([{ who: 'agent', text: 'Another chat.' }], 13), undefined, 'a /clear or another chat: its end')
  assert.equal(newFrom(undefined, said, 10), undefined)
  // kept as the Reader goes, at its end only; a place you stopped at keeps that instead
  const now = { said, earlier: 10, left: null }
  readKeep('t3', true, undefined, now, seen)
  assert.deepEqual(seenPlaces.get('t3'), seen)
  readKeep('t3', false, { i: 1, off: 0 }, now, seen)
  assert.deepEqual([seenPlaces.has('t3'), readPlaces.has('t3')], [false, true])
})

test('a message that is gone: the end; an answer meanwhile: New reply', () => {
  readKeep('t2', false, { i: 1, off: 0 }, { said, earlier: 0, left: leftAt(said, 4) })
  const p = readPlaces.get('t2')!
  assert.equal(readAt(p, [{ who: 'you', text: 'a new chat' }], 0), -1)
  assert.equal(readAt(p, [said[0], { who: 'agent', text: 'Other words' }], 0), -1)
  const more: ReaderLine[] = [...said, { who: 'agent', text: 'One more thing.' }]
  assert.equal(readAt(p, more, 0), 1)
  assert.equal(latestSays(p.left, said, 4), 'Latest')
  assert.equal(latestSays(p.left, more, 5), 'New reply')
})

test("a Review's place: a file asked for goes first", () => {
  reviewPlaces.set('w1', { path: 'b.ts', off: -40 })
  assert.deepEqual(reviewAt('w1', { ws: '', path: '' }), { path: 'b.ts', off: -40 })
  assert.deepEqual(reviewAt('w1', { ws: 'w2', path: 'a.ts' }), { path: 'b.ts', off: -40 })
  assert.equal(reviewAt('w1', { ws: 'w1', path: 'a.ts' }), undefined)
})

test('U139: a page or the phone\'s drawer over them: no tab in sight; neither: the ones on screen', () => {
  const o = { drawer: false, page: false, tab: 'a', tabs: ['a', 'b'] }
  assert.deepEqual(inSight(o), { tab: 'a', tabs: ['a', 'b'] })
  assert.deepEqual(inSight({ ...o, page: true }), { tab: 'a', tabs: [] }, 'the one selected: its workspace')
  assert.deepEqual(inSight({ ...o, drawer: true }), { tab: null, tabs: [] })
})

test('U159: a page is kept as you left it, by its name: one part at a time, each page its own', () => {
  assert.equal(pagePlaces.get('board'), undefined)
  placeKeep('board', { q: 'cart' })
  placeKeep('bird', { show: 'needs' })
  placeKeep('board', { at: [[120, 0], [0, 40]] })
  assert.deepEqual([pagePlaces.get('board'), pagePlaces.get('bird')], [{ q: 'cart', at: [[120, 0], [0, 40]] }, { show: 'needs' }])
  placeKeep('board', { q: '' })
  assert.deepEqual(pagePlaces.get('board'), { q: '', at: [[120, 0], [0, 40]] }, 'its words cleared, its place kept')
  assert.equal(came.back, false)
})
