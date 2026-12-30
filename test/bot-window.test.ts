// B40: a detached bot's window: hidden only while an app window in front shows that bot's chat; where it opens
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOT_WIN, botHides, botPlace } from '../src/shared/botWindow.ts'

test('B40: it hides while an app window in front shows its chat, and only then', () => {
  assert.equal(botHides('a', [{ focused: true, bot: 'a' }]), true)
  assert.equal(botHides('a', [{ focused: false, bot: 'a' }]), false, 'you left Laki')
  assert.equal(botHides('a', [{ focused: true, bot: 'b' }]), false, 'another bot there')
  assert.equal(botHides('a', [{ focused: true }]), false, 'another page')
  assert.equal(botHides('a', [{ focused: false, bot: 'a' }, { focused: true }]), false, 'a second window in front, on something else')
  assert.equal(botHides('a', []), false)
})

test('B40: it opens as it was left, or under the pointer that dropped it, always on a screen there now', () => {
  const one = [{ x: 0, y: 25, width: 1440, height: 875 }]
  const was = { x: 900, y: 100, width: 420, height: 560 }
  assert.deepEqual(botPlace(one, was), was)
  assert.equal(botPlace(one), undefined, 'the first time: the middle')
  assert.equal(botPlace(one, { ...was, x: 2000 }), undefined, 'its screen is gone')
  assert.deepEqual(botPlace(one, { ...was, x: 1300 }), { ...was, x: 1020 }, 'half off: back on')
  assert.deepEqual(botPlace(one, { ...was, width: 3000, height: 3000, x: 0, y: 25 }), one[0], 'no bigger than the screen')
  assert.deepEqual(botPlace(one, was, { x: 500, y: 300 }), { x: 290, y: 286, width: 420, height: 560 })
  assert.deepEqual(botPlace([one[0], { x: 1440, y: 0, width: 1000, height: 800 }], undefined, { x: 1900, y: 40 }), { x: 1690, y: 26, width: BOT_WIN.width, height: BOT_WIN.height }, 'on the second screen')
  assert.equal(botPlace(one, { x: NaN, y: 1, width: 1, height: 1 }), undefined, 'a broken file')
})
