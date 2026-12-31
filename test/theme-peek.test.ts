// C65: ⌥ held over a theme in Settings: the one in use is painted, nothing saved (renderer themePeek.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Peek, peekOf } from '../src/renderer/src/themePeek.ts'

test('C65: hold, let go, another app, the grid left while held, the button: what is painted (undefined: the one in use)', () => {
  let p: Peek = { held: false }
  const on = (x: Partial<Peek>) => peekOf((p = { ...p, ...x }))
  assert.equal(on({}), undefined, 'nothing looked at')
  assert.equal(on({ seen: 'dracula', last: 'dracula' }), 'dracula', 'under the pointer, or in focus')
  for (let i = 0; i < 3; i++) {
    assert.equal(on({ held: true }), undefined, 'held: the one in use')
    assert.equal(on({ held: false }), 'dracula', 'let go, or the window left')
  }
  assert.equal(on({ held: true }), undefined)
  assert.equal(on({ seen: 'nord', last: 'nord' }), undefined, 'another card while held: still the one in use')
  assert.equal(on({ held: false }), 'nord')
  assert.equal(on({ seen: undefined }), undefined, 'the grid left')
  assert.equal(on({ held: true }), 'nord', "the button, the pointer on it: the last one looked at")
  assert.equal(on({ held: false }), undefined)
})
