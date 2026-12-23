// Pinch to zoom a web page (shared/pinch.ts): what the page says for a pinch, two fingers and a map of its own; the
// element's style, held to its box
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PINCH, PINCH_MAX, pinchPage, type PinchView } from '../src/shared/pinch.ts'
import { pinchSays, pinchStyle } from '../src/renderer/src/pinch.ts'

type Wheel = { deltaX?: number; deltaY?: number; ctrlKey?: boolean; defaultPrevented?: boolean; cancelable?: boolean }
// pinchPage in a page 1000 × 500 of its own: from its source alone, as an artifact gets it
function page() {
  const said: PinchView[] = []
  let on: { f: (e: object) => void; passive: boolean } | undefined
  const add = (_t: string, f: (e: object) => void, o: { passive: boolean }) => void (on = { f, passive: o.passive })
  const remove = (_t: string, f: unknown) => void (on?.f === f && (on = undefined))
  const reset = new Function('addEventListener', 'removeEventListener', 'innerWidth', 'innerHeight', 'say', 'max', `return (${pinchPage})(say, max)`)(add, remove, 1000, 500, (v: PinchView) => said.push(v), PINCH_MAX)
  const wheel = (e: Wheel, x = 500, y = 250) => {
    let stopped = false
    on!.f({ deltaX: 0, deltaY: 0, ctrlKey: false, defaultPrevented: false, cancelable: true, clientX: x, clientY: y, preventDefault: () => (stopped = true), ...e })
    return stopped
  }
  return { said, wheel, reset: reset as () => void, now: () => said.at(-1)!, passive: () => on!.passive }
}
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a}, not ${b}`)

test('a pinch zooms the page around the fingers, up to 3 times; two fingers move it; back at 1 it lets scrolling be', async () => {
  const p = page()
  assert.deepEqual(p.said, [{ z: 1, x: 0, y: 0 }])
  assert.equal(p.passive(), true)
  assert.equal(p.wheel({ deltaY: 100 }), false) // plain scrolling: the page's
  assert.equal(p.said.length, 1)
  p.wheel({ ctrlKey: true, deltaY: -50 }, 250, 100)
  const { z, x, y } = p.now()
  near(z, Math.exp(0.5))
  near(0.25 * z + x, 0.25), near(0.2 * z + y, 0.2) // what was under the fingers still is
  assert.equal(p.passive(), false)
  assert.equal(p.wheel({ deltaX: 40, deltaY: 25 }), true) // moved, not scrolled
  assert.equal(p.wheel({ ctrlKey: true, cancelable: false }), false) // one it can't stop: not tried
  near(p.now().x, x - 0.04), near(p.now().y, y - 0.05)
  for (let i = 0; i < 9; i++) p.wheel({ ctrlKey: true, deltaY: -50 })
  assert.equal(p.now().z, PINCH_MAX)
  for (let i = 0; i < 9; i++) p.wheel({ deltaX: -900, deltaY: -900 })
  assert.deepEqual([p.now().x, p.now().y], [0, 0])
  assert.equal(p.wheel({ deltaY: -30 }), false) // at its edge: the page scrolls on
  for (let i = 0; i < 9; i++) p.wheel({ ctrlKey: true, deltaY: 50 })
  assert.deepEqual(p.now(), { z: 1, x: 0, y: 0 })
  assert.equal(p.passive(), true)
})

test("V82: Reset puts the page's own zoom back at 1, so the next pinch starts there; the capsule's words", () => {
  const p = page()
  for (let i = 0; i < 2; i++) p.wheel({ ctrlKey: true, deltaY: -40 })
  assert.ok(p.now().z > 2)
  p.reset()
  assert.deepEqual([p.now(), p.passive()], [{ z: 1, x: 0, y: 0 }, true])
  p.wheel({ ctrlKey: true, deltaY: -20 })
  near(p.now().z, Math.exp(0.2)) // not from where it was
  assert.deepEqual([1, 1.002, 1.26, 2.14, 3].map(pinchSays), ['', '', '1.3×', '2.1×', '3.0×'])
  // an artifact's frame: only its own window's message does it
  assert.match(PINCH, /e\.source === parent && e\.data && e\.data\.laki === 'artPinchReset' && r\(\)/)
})

test('a page that takes the pinch itself (a map) keeps it; a hair over 1 settles back', async () => {
  const p = page()
  p.wheel({ ctrlKey: true, deltaY: -50, defaultPrevented: true })
  assert.equal(p.said.length, 1)
  p.wheel({ ctrlKey: true, deltaY: -4 })
  assert.ok(p.now().z > 1)
  await new Promise(r => setTimeout(r, 300))
  assert.deepEqual(p.now(), { z: 1, x: 0, y: 0 })
})

test("the script an artifact gets: ASCII, one script; the app takes only numbers, and the page can't leave its box", () => {
  assert.match(PINCH, /^<script>[\x20-\x7e\n]*<\/script>$/)
  assert.equal(PINCH.match(/<\/script/g)!.length, 1)
  assert.deepEqual(pinchStyle({ z: 2, x: -0.5, y: -0.25 }), { scale: '2', translate: '-50% -25%' })
  assert.deepEqual(pinchStyle({ z: 9, x: 5, y: -40 }), { scale: '3', translate: '0% -200%' })
  assert.deepEqual(pinchStyle({ z: 0.1, x: 0, y: 0 }), { scale: '', translate: '' })
  for (const bad of [null, undefined, {}, { z: '2', x: 0, y: 0 }, { z: NaN, x: 0, y: 0 }, { z: 2, x: 0 }]) assert.equal(pinchStyle(bad), undefined)
})
