// U9: the Bots Board's columns (text.ts boardColumn): Needs you, Working, Waiting, off apart. No daemon: test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardColumn, faceOf } from '../src/renderer/src/text.ts'

test('bots board: a bot that asks, failed or is over its spend needs you; working; the rest wait; off apart', () => {
  assert.equal(boardColumn({ state: 'asks' }), 'needs')
  assert.equal(boardColumn({ state: 'idle', failed: true }), 'needs')
  assert.equal(boardColumn({ state: 'idle', over: true }), 'needs')
  assert.equal(boardColumn({ state: 'working' }), 'working')
  assert.equal(boardColumn({ state: 'idle' }), 'waiting')
  assert.equal(boardColumn({ state: 'asks', off: true }), 'off')
})

// U12: While you were away's line a bot
test('bots digest: a row says what it did, failures and dollars; nothing done says so', async () => {
  const { digestLine } = await import('../src/renderer/src/text.ts')
  assert.equal(digestLine({ merged: 2, shipped: 1, archived: 0, other: 3, failed: 1, spend: 0.4 }), 'merged 2 · shipped 1 · 3 more · 1 failed · $0.40')
  assert.equal(digestLine({ merged: 0, shipped: 0, archived: 1, other: 0, failed: 0, spend: 0 }), 'archived 1')
  assert.equal(digestLine({ merged: 0, shipped: 0, archived: 0, other: 0, failed: 0, spend: 0 }), 'nothing on its own')
  assert.equal(digestLine({ merged: 0, shipped: 0, archived: 0, other: 0, failed: 0, spend: 0.02, done: ['Done: x'] }), '$0.02', 'its Done: lines say what it did')
})

test("V16: a bot's face: failed or over its Spend a day is failed before unread's smile; off stays idle; at work or asking win", () => {
  assert.equal(faceOf({ failed: true, unread: true }), 'failed')
  assert.equal(faceOf({ over: true, unread: true }), 'failed')
  assert.equal(faceOf({ off: true, failed: true }), 'idle')
  assert.equal(faceOf({ state: 'working', failed: true }), 'working')
  assert.equal(faceOf({ state: 'asks', over: true }), 'asks')
  assert.equal(faceOf({ unread: true }), 'done')
  assert.equal(faceOf({}), 'idle')
})
