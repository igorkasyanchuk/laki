// Q15's push to talk (shared/hold.ts): the flags the watch says and what a hold does
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flagsOf, HOLD_MS, type Hold, type HoldEv, holdStep } from '../src/shared/hold.ts'

const ev = (o: Partial<HoldEv>): HoldEv => ({ down: false, now: 0, pillOpen: false, ready: false, convo: false, ...o })
// a run of events from nothing: what each did
const run = (...evs: Partial<HoldEv>[]) => {
  let s: Hold = {}
  return evs.map(e => ((r => ((s = r.s), r.did))(holdStep(s, ev(e)))))
}

test('a hold: a tap does nothing, a hold opens the pill, letting go sends or closes it; a conversation and an open pill are left alone', () => {
  assert.deepEqual(run({ down: true }, { now: HOLD_MS - 50 }), ['arm', 'none'], 'a tap under HOLD_MS')
  assert.deepEqual(run({ down: true }, { now: HOLD_MS - 50 }, { down: true, timer: true }), ['arm', 'none', 'none'], 'a late timer after the tap')
  assert.deepEqual(run({ down: true }, { down: true, timer: true }), ['arm', 'open'])
  assert.deepEqual(run({ down: true }, { down: true, timer: true }, { pillOpen: true, ready: true }), ['arm', 'open', 'send'], 'let go, the page ready: sent')
  assert.deepEqual(run({ down: true }, { down: true, timer: true }, { pillOpen: true }), ['arm', 'open', 'close'], 'let go before its page took talk: closed')
  assert.deepEqual(run({ down: true }, { down: true, timer: true }, { pillOpen: true, ready: true, convo: true }), ['arm', 'open', 'none'], 'a conversation never sends on release')
  assert.deepEqual(run({ down: true }, { down: true, timer: true }, {}), ['arm', 'open', 'none'], 'its pill gone meanwhile')
  assert.deepEqual(run({ down: true, pillOpen: true }, { down: true, timer: true, pillOpen: true }, { pillOpen: true, ready: true }), ['arm', 'none', 'none'], 'a pill already open is left alone')
})

// B34: the pill is open and records the answer to its own question (a reminder's When?): a hold sends it as it's let go
test('a follow-up: a hold on the pill that asks When? sends the answer; a tap, a chord, or one answered meanwhile does nothing', () => {
  const f = { pillOpen: true, ready: true, followUp: true }
  assert.deepEqual(run({ down: true, ...f }, { down: true, timer: true, ...f }, f), ['arm', 'none', 'send'])
  assert.deepEqual(run({ down: true, ...f }, { now: HOLD_MS - 50, ...f }), ['arm', 'none'], 'a tap')
  assert.deepEqual(run({ down: true, ...f }, { down: true, timer: true, ...f }, { down: true, key: true, ...f }, f), ['arm', 'none', 'none', 'none'], "a chord: nothing sent, the pill isn't this hold's to close")
  assert.deepEqual(run({ down: true, ...f }, { down: true, timer: true, ...f }, { ...f, followUp: false }), ['arm', 'none', 'none'], 'answered meanwhile (⏎)')
  assert.deepEqual(run({ down: true, ...f, convo: true }, { down: true, timer: true, ...f, convo: true }, { ...f, convo: true }), ['arm', 'none', 'none'], "a conversation's own turns")
})

// a key with Right Option held (⌥←, an accent: floater.ts holdKey and the watch's 'k'): a shortcut's, never talk
test('a chord: Right Option with another key (⌥←) never opens or sends; a pill it opened closes unsent', () => {
  assert.deepEqual(run({ down: true }, { down: true, key: true }, { down: true, timer: true }, {}), ['arm', 'none', 'none', 'none'], '⌥← before HOLD_MS: no pill')
  assert.deepEqual(run({ down: true }, { down: true, timer: true }, { down: true, key: true, pillOpen: true, ready: true }, { pillOpen: true, ready: true }), ['arm', 'open', 'close', 'none'], 'held past HOLD_MS, then ⌥←: its pill closed, nothing sent on release')
  assert.deepEqual(run({ down: true }, { down: true, timer: true }, { down: true, key: true, pillOpen: true, ready: true, convo: true }, { pillOpen: true, ready: true, convo: true }), ['arm', 'open', 'none', 'none'], "a conversation's pill is left as it is")
  assert.deepEqual(run({ down: true, key: true }), ['none'], 'a key with no hold: nothing')
  assert.deepEqual(run({ down: true }, { down: true, key: true }, {}, { down: true }, { down: true, timer: true }), ['arm', 'none', 'none', 'arm', 'open'], 'the next hold is talk again')
})

test('flagsOf: 1 Fn, 2 Right Option alone', () => {
  const OPT = 0x80000
  assert.equal(flagsOf(0x800000), 1, 'Fn')
  assert.equal(flagsOf(OPT | 0x40), 2, 'Right Option')
  assert.equal(flagsOf(OPT | 0x20), 0, 'Left Option')
  for (const [k, m] of [['Shift', 0x20000 | 0x2], ['Control', 0x40000 | 0x1], ['Command', 0x100000 | 0x8]] as const) assert.equal(flagsOf(OPT | 0x40 | m), 0, `Right Option with ${k}`)
  assert.equal(flagsOf(0x800000 | OPT | 0x40), 3, 'Fn and Right Option')
  assert.equal(flagsOf(0), 0)
})
