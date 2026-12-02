// screen readers (src/renderer/src/announce.ts): asks and finishes as one line at most every 5 s, what came meanwhile
// merged into the next one
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { announcer, SAY_EVERY, sayLine } from '../src/renderer/src/announce.ts'

test('sayLine: each ask with its workspace and choices, finishes counted', () => {
  assert.equal(sayLine([{ kind: 'ask', ws: 'fix-login', choices: ['Yes', 'No'] }]), 'fix-login needs you: Yes, No')
  assert.equal(sayLine([{ kind: 'ask', ws: 'fix-login' }]), 'fix-login needs you')
  assert.equal(sayLine([{ kind: 'done' }]), '1 agent finished')
  assert.equal(sayLine([{ kind: 'done' }, { kind: 'ask', ws: 'api', choices: [] }, { kind: 'done' }]), 'api needs you. 2 agents finished')
  assert.equal(sayLine([]), '')
})

test('announcer: the first at once, then one line per 5 s with what came meanwhile', () => {
  let now = 0
  const timers: { at: number; f: () => void }[] = []
  const said: string[] = []
  const push = announcer(l => said.push(l), { now: () => now, after: (f, ms) => void timers.push({ at: now + ms, f }) })
  const tick = (to: number) => {
    now = to
    for (let t; (t = timers.sort((a, b) => a.at - b.at)[0]) && t.at <= now; ) timers.shift(), t.f()
  }
  push({ kind: 'done' })
  tick(0)
  assert.deepEqual(said, ['1 agent finished'], 'at once')
  push({ kind: 'done' })
  push({ kind: 'ask', ws: 'api', choices: ['Allow', 'Deny'] })
  push({ kind: 'done' })
  tick(SAY_EVERY - 1)
  assert.equal(said.length, 1, 'not within 5 s')
  tick(SAY_EVERY)
  assert.deepEqual(said, ['1 agent finished', 'api needs you: Allow, Deny. 2 agents finished'], 'merged')
  assert.equal(timers.length, 0)
  // quiet for a while: the next one at once again
  tick(SAY_EVERY * 3)
  push({ kind: 'ask', ws: 'web' })
  tick(SAY_EVERY * 3)
  assert.equal(said.at(-1), 'web needs you')
})
