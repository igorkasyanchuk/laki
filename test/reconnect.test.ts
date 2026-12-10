// renderer/src/reconnect.ts: the socket's backoff and what a page coming back does (test:fast: no daemon)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backoffMs, GIVE_UP, nextTry, onResume } from '../src/renderer/src/reconnect.ts'

test('backoffMs: the remote page 1, 2, 4, 8, then 10 s; the Mac window 1, 2, 4… up to 60 s (R8); a reset count starts over', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(n => backoffMs(n, true)), [1000, 1000, 2000, 4000, 8000, 10000, 10000])
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => backoffMs(n, false)), [1000, 1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000])
  assert.equal(backoffMs(0, false), 1000, 'open, then closed (fails reset on open, focus, a resume): a second')
})

test('nextTry (R8): the Mac window stops after GIVE_UP connects in a row that never opened; the remote page never does', () => {
  assert.equal(GIVE_UP, 10)
  assert.deepEqual([1, 9].map(n => nextTry(n, false)), [1000, 60000])
  assert.equal(nextTry(GIVE_UP, false), undefined, 'stopped: the splash says so, with Retry')
  assert.equal(nextTry(50, true), 10000)
  assert.equal(nextTry(0, false), 1000, 'Retry or a focus: the count back to 0, it goes again')
})

test('onResume: closed, closing, never made or connecting: connect now; open and sealed: probe; open mid-handshake: leave it', () => {
  assert.equal(onResume(undefined, false), 'connect')
  assert.equal(onResume(3, false), 'connect')
  assert.equal(onResume(2, true), 'connect')
  assert.equal(onResume(0, false), 'connect')
  assert.equal(onResume(1, true), 'probe')
  assert.equal(onResume(1, false), 'none', 'E2E salt or a passkey lock under way')
})
