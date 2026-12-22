// an emulator's typed text (device.ts sim type, shared/types.ts droidTexts): adb's input text reads %s as a space, so a
// literal %s goes in calls of its own; quotes and spaces as the device's sh and input text take them
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { droidTexts, handStrokes } from '../src/shared/types.ts'

// what input text types for each call: %s a space, the rest as it is (its sh unquotes the single quotes)
const typed = (calls: string[]) => calls.map(c => c.slice(1, -1).replace(/'\\''/g, "'").replace(/%s/g, ' ')).join('')

test('droidTexts: plain text one call; a literal %s cut between calls; 100% and quotes as they are', () => {
  assert.deepEqual(droidTexts('hello world'), ["'hello%sworld'"])
  assert.deepEqual(droidTexts('100%'), ["'100%'"])
  assert.deepEqual(droidTexts('a %s b'), ["'a%s%'", "'s%sb'"])
  assert.deepEqual(droidTexts('%s'), ["'%'", "'s'"])
  for (const t of ['a %s b', '%s', '100%', 'plain', "it's 50% off", '%s%s', 'x%%s', '%ss %s'])
    assert.equal(typed(droidTexts(t)), t, t)
})

test('R133: handStrokes: a character is one key event, an emoji whole; a newline and a tab are their keys', () => {
  const s = handStrokes('a🚀ї\n')
  assert.deepEqual(s, ['a', '🚀', 'ї', 36])
  assert.deepEqual(s.map(x => (typeof x === 'string' ? x.length : 'key')), [1, 2, 1, 'key'])
  assert.deepEqual(handStrokes('x\ty'), ['x', 48, 'y'])
  assert.deepEqual(handStrokes(''), [])
})
