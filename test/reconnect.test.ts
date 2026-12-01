// renderer/src/reconnect.ts: the socket's backoff and what a page coming back does (test:fast: no daemon)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backoffMs, onResume } from '../src/renderer/src/reconnect.ts'

test('backoffMs: the remote page 1, 2, 4, 8, then 10 s; the Mac window a second; a reset count starts over', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(n => backoffMs(n, true)), [1000, 1000, 2000, 4000, 8000, 10000, 10000])
  assert.deepEqual([0, 5].map(n => backoffMs(n, false)), [1000, 1000])
})

test('onResume: closed, closing, never made or connecting: connect now; open and sealed: probe; open mid-handshake: leave it', () => {
  assert.equal(onResume(undefined, false), 'connect')
  assert.equal(onResume(3, false), 'connect')
  assert.equal(onResume(2, true), 'connect')
  assert.equal(onResume(0, false), 'connect')
  assert.equal(onResume(1, true), 'probe')
  assert.equal(onResume(1, false), 'none', 'E2E salt or a passkey lock under way')
})
