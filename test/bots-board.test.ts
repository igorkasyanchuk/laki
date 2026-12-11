// U9: the Bots Board's columns (text.ts boardColumn): Needs you, Working, Waiting, off apart. No daemon: test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardColumn } from '../src/renderer/src/text.ts'

test('bots board: a bot that asks, failed or is over its spend needs you; working; the rest wait; off apart', () => {
  assert.equal(boardColumn({ state: 'asks' }), 'needs')
  assert.equal(boardColumn({ state: 'idle', failed: true }), 'needs')
  assert.equal(boardColumn({ state: 'idle', over: true }), 'needs')
  assert.equal(boardColumn({ state: 'working' }), 'working')
  assert.equal(boardColumn({ state: 'idle' }), 'waiting')
  assert.equal(boardColumn({ state: 'asks', off: true }), 'off')
})
