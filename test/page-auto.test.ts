// U128: which page previews run by themselves (renderer pageAuto.ts): in sight, AUTO at most, the nearest first
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AUTO, autoLive, type AutoCard, TOUCHED } from '../src/renderer/src/pageAuto.ts'

const c = (k: string, far: number, o: Partial<AutoCard> = {}): AutoCard => ({ k, far, seen: true, ...o })

test('autoLive: what’s in sight runs, no more than AUTO, the nearest the middle', () => {
  assert.equal(AUTO, 3)
  assert.deepEqual(autoLive([c('a', 10)]), ['a'], 'in sight as the tab opens')
  assert.deepEqual(autoLive([c('a', 10, { seen: false }), c('b', 5, { seen: false })]), [], 'a hidden tab, or far above')
  assert.deepEqual(autoLive([c('a', 400), c('b', 10), c('d', 300), c('e', 20)]), ['b', 'e', 'd'])
  assert.deepEqual(autoLive([c('a', 400), c('b', 10)], 1), ['b'])
})
test('autoLive: one you touched stays out of sight too and takes no room; one you stopped doesn’t come back by itself', () => {
  const cards = [c('mine', 9000, { seen: false, touched: 1 }), c('a', 1), c('b', 2), c('d', 3), c('e', 4)]
  assert.deepEqual(autoLive(cards), ['mine', 'a', 'b', 'd'])
  assert.deepEqual(autoLive([c('a', 1, { stopped: true }), c('b', 2)]), ['b'])
  assert.deepEqual(autoLive([c('a', 1, { stopped: true, touched: 1 })]), [])
  assert.deepEqual([autoLive([c('a', 1, { seen: false })]), autoLive([c('a', 1)])], [[], ['a']], 'scrolled back: it runs again')
})
test('R158: of the ones you touched the three newest run on; the oldest is as the rest again', () => {
  assert.equal(TOUCHED, 3)
  const cards = [c('new', 900, { seen: false, touched: 9 }), c('old', 900, { seen: false, touched: 1 }), c('mid', 900, { seen: false, touched: 5 }), c('late', 900, { seen: false, touched: 7 }), c('a', 1)]
  assert.deepEqual(autoLive(cards), ['mid', 'late', 'new', 'a'])
  assert.deepEqual(autoLive(cards.map(x => (x.k === 'old' ? { ...x, seen: true } : x))), ['mid', 'late', 'new', 'a', 'old'], 'in sight: it runs as any other')
})
