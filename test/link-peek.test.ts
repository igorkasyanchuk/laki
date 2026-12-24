// U165: a file's hover card, its pure part (renderer peek.ts): where it goes, which files have one, how much of a text
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PEEK_TEXT, partTo, peekOf, peekPlace, peekText, textShown } from '../src/renderer/src/peek.ts'

const win = { w: 1000, h: 800 }
test('U165: a card goes on the side with more room, inside the window', () => {
  const low = peekPlace({ x: 300, y: 100 }, win, 696)
  assert.deepEqual(low, { left: 288, maxHeight: 672, top: 112 }, 'below')
  assert.ok(low.top! + low.maxHeight <= win.h - 8)
  const up = peekPlace({ x: 300, y: 700 }, win, 696)
  assert.deepEqual(up, { left: 288, maxHeight: 674, bottom: 110 }, 'above')
  assert.ok(win.h - up.bottom! - up.maxHeight >= 8)
  assert.equal(peekPlace({ x: 980, y: 100 }, win, 696).left, 296, 'at the right edge: 8 px in')
  assert.equal(peekPlace({ x: 2, y: 100 }, win, 696).left, 8)
  const small = peekPlace({ x: 200, y: 160 }, { w: 390, h: 300 }, 696)
  assert.deepEqual([small.left, 'bottom' in small, small.maxHeight], [8, true, 134], 'a short, narrow window')
})

test("U165: a text's card up to 500 KB whole, a bigger one's start; no card for .env and what has none", () => {
  assert.equal(peekText('abc', 3), 'abc')
  assert.equal(peekText('x', PEEK_TEXT), 'x')
  const big = peekText('x'.repeat(PEEK_TEXT + 9), 3 << 20)
  assert.ok(typeof big === 'object' && big.start.length === PEEK_TEXT && big.size === 3 << 20)
  assert.equal(peekText(undefined, 3 << 20), undefined, 'binary')
  assert.deepEqual(['docs/a.md', 'a/b.log', 'x.png', '.env', '.env.local', 'id_rsa', 'a.pem', 'src/app.ts', 'https://x.dev/a.md'].map(peekOf), ['md', 'text', 'img', undefined, undefined, undefined, undefined, undefined, undefined])
})

test('U165: a text drawn a part at a time ends at a line; JSON reads pretty', () => {
  assert.equal(partTo('one\ntwo\nthree', 9), 'one\ntwo')
  assert.equal(partTo('one', 9), 'one')
  assert.equal(partTo('x'.repeat(20), 9), 'x'.repeat(9))
  assert.equal(textShown('{"a":1}', 'a.json'), '{\n  "a": 1\n}')
  assert.equal(textShown('{"a":', 'a.json'), '{"a":')
})
