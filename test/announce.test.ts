// screen readers (src/renderer/src/announce.ts): asks and finishes as one line at most every 5 s, what came meanwhile
// merged into the next one
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { announcer, chatSaid, SAY_EVERY, sayLine } from '../src/renderer/src/announce.ts'

test('sayLine: each ask with its workspace and choices, finishes counted', () => {
  assert.equal(sayLine([{ kind: 'ask', ws: 'fix-login', choices: ['Yes', 'No'] }]), 'fix-login needs you: Yes, No')
  assert.equal(sayLine([{ kind: 'ask', ws: 'fix-login' }]), 'fix-login needs you')
  assert.equal(sayLine([{ kind: 'done' }]), '1 agent finished')
  assert.equal(sayLine([{ kind: 'done' }, { kind: 'ask', ws: 'api', choices: [] }, { kind: 'done' }]), 'api needs you. 2 agents finished')
  assert.equal(sayLine([]), '')
})

test('C34: sayLine: one that stopped, its reason when there is one; several counted, beside asks and finishes', () => {
  assert.equal(sayLine([{ kind: 'stopped', ws: 'api-fix', why: 'usage limit' }]), 'api-fix stopped: usage limit')
  assert.equal(sayLine([{ kind: 'stopped', ws: 'api-fix' }]), 'api-fix stopped')
  assert.equal(sayLine([{ kind: 'stopped', ws: 'a', why: 'an error' }, { kind: 'stopped', ws: 'b', why: 'signed out' }]), '2 agents stopped')
  assert.equal(sayLine([{ kind: 'done' }, { kind: 'stopped', ws: 'api-fix', why: 'an error' }, { kind: 'ask', ws: 'web', choices: ['Yes'] }]), 'web needs you: Yes. api-fix stopped: an error. 1 agent finished')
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

test("U149: a chat says one line: its answer, its question, its error; never its history, your own message or a streamed piece", () => {
  type Now = Parameters<typeof chatSaid>[1]
  const you = { role: 'user', text: 'go', at: 1 } as const
  const ai = { role: 'ai', text: 'Done.', at: 2 } as const
  const ask = (picked?: string) => ({ role: 'ai', text: 'Which?', at: 3, ask: { id: 'a1', options: ['Yes', 'No'], ...(picked && { picked }) } }) as Now['chat'][number]
  const said = (was: Now | undefined, now: Now) => (h => h && sayLine([h]))(chatSaid(was, now, 'Reviewer'))
  assert.equal(said(undefined, { chat: [you, ai, ask()], busy: false }), undefined, 'just loaded: its history')
  assert.equal(said({ chat: [], busy: false }, { chat: [you], busy: true }), undefined, 'yours')
  assert.equal(said({ chat: [you], busy: true }, { chat: [you, ai], busy: true }), undefined, 'still at it')
  assert.equal(said({ chat: [you, ai], busy: true }, { chat: [you, ai], busy: false }), 'Reviewer answered')
  assert.equal(said({ chat: [you], busy: true }, { chat: [you, ask()], busy: false }), 'Reviewer needs you: Yes, No')
  assert.equal(said({ chat: [you, ask()], busy: true }, { chat: [you, ask()], busy: true }), undefined, 'the same question: said once')
  assert.equal(said({ chat: [you], busy: true }, { chat: [you, { role: 'error', text: 'no key', at: 2 }], busy: false }), 'Reviewer stopped: an error')
  assert.equal(said({ chat: [you], busy: true }, { chat: [you], busy: false }), undefined, 'stopped by you, nothing said')
  assert.equal(sayLine([{ kind: 'answer', who: 'Laki AI' }, { kind: 'answer', who: 'Laki AI' }, { kind: 'done' }]), 'Laki AI answered. 1 agent finished')
})
