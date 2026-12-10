// A row's swipe (renderer swipe.ts), its state machine with made-up deltas: below the first threshold nothing, past it
// the first action, past the second the second (left only), an up-and-down move ignored, a drag cancelling it
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detentKick, settleMs, type Swipe, swipeAct, swipeMove, swipeShown, SWIPE_ARM, SWIPE_ARM2 } from '../src/renderer/src/swipe.ts'
import { slideMs } from '../src/renderer/src/slide.ts'

const all = { left: () => {}, left2: () => {}, right: () => {} }
const go = (...d: [number, number][]) => d.reduce<Swipe>((s, [x, y]) => swipeMove(s, x, y), { dx: 0, dy: 0 })

test('swipe: below, first and second threshold', () => {
  assert.equal(swipeAct(go([-30, 0], [-30, 0]), all), undefined, '60px: short of the first')
  assert.equal(swipeAct(go([-30, 0], [-40, 0]), all), 'left', `${SWIPE_ARM}px left: Snooze`)
  assert.equal(swipeAct(go([-100, 0], [-70, 0]), all), 'left2', `${SWIPE_ARM2}px left: Archive`)
  assert.equal(swipeAct(go([40, 0], [40, 0]), all), 'right', 'right: Seen')
  assert.equal(swipeAct(go([100, 0], [100, 0]), all), 'right', 'no second on the right')
  assert.equal(swipeAct(go([-200, 0]), { left2: all.left2 }), 'left2', 'only Archive: past the second')
  assert.equal(swipeAct(go([-100, 0]), { left2: all.left2 }), undefined, 'only Archive: the first arms nothing')
  assert.equal(swipeAct(go([-100, 0]), { right: all.right }), undefined, 'no left action: nothing')
})

test('swipe: an up-and-down move is ignored', () => {
  const s = go([2, 8], [3, 12])
  assert.equal(s.lock, 'y')
  assert.equal(swipeAct(go([2, 8], [3, 12], [-200, 0]), all), undefined, 'settled as a scroll: no swipe after')
  assert.equal(go([4, 3]).lock, undefined, 'under 10px: not settled yet')
})

test('swipe: a drag in progress cancels it', () => {
  assert.equal(swipeAct(go([-100, 0]), all, true), undefined)
})

test('swipe: drawn with the finger to its last threshold, then a rubber band', () => {
  assert.equal(swipeShown(-30, all), -30)
  assert.equal(swipeShown(-SWIPE_ARM2, all), -SWIPE_ARM2)
  assert.equal(swipeShown(-(SWIPE_ARM2 + 100), all), -(SWIPE_ARM2 + 24), 'a quarter past it')
  assert.equal(swipeShown(-5000, all), -(SWIPE_ARM2 + 48), '48px at most')
  assert.equal(swipeShown(-500, { left: all.left }), -(SWIPE_ARM + 48))
  assert.equal(swipeShown(500, { left: all.left }), 0, 'no action that way: not drawn')
  assert.equal(swipeShown(SWIPE_ARM + 40, all), SWIPE_ARM + 9.6)
  let was = 0
  for (let dx = 0; dx <= 600; dx += 7) {
    const x = -swipeShown(-dx, all)
    assert.ok(x >= was, `monotonic at ${dx}`)
    was = x
  }
})

test('swipe: a detent once per threshold crossing, out and back', async () => {
  const { swipeDetent } = await import('../src/renderer/src/swipe.ts')
  const acts = { left: () => {}, left2: () => {}, right: () => {} }
  let s: Swipe = { dx: 0, dy: 0, lock: 'x' }
  let was = swipeAct(s, acts)
  const ticks: (string | undefined)[] = []
  for (const dx of [-10, -30, -30, -10, -10, -80, -10, 100, 40, -40, -40]) {
    s = { ...s, dx: s.dx + dx }
    const now = swipeAct(s, acts)
    if (swipeDetent(was, now)) ticks.push(now), (was = now)
  }
  // -10 -40 -70 (Snooze) -80 -90 -170 (Archive) -180 -80 (Snooze) -40 (none) -80 (Snooze) -120
  assert.deepEqual(ticks, ['left', 'left2', 'left', undefined, 'left'])
})

test("#26: a detent's kick: out as an action arms or a second passes, back a little as one lets go, none without a crossing", () => {
  assert.equal(detentKick(undefined, 'left', -70), -6, 'Snooze arms: out to the left')
  assert.equal(detentKick('left', 'left2', -170), -6, 'Archive passes Snooze: out again')
  assert.equal(detentKick('left2', 'left', -150), 3, 'back short of Archive: a smaller kick back')
  assert.equal(detentKick('right', undefined, 40), -3, 'Seen let go of')
  assert.equal(detentKick(undefined, 'right', 70), 6)
  assert.equal(detentKick('left', 'left', -90), 0, 'no crossing: still')
})

test("#26: a slide's time by how far it goes in items: 190 ms to the next, 340 ms from 6 away, between by distance", () => {
  assert.equal(slideMs(60, 60), 190)
  assert.equal(slideMs(20, 60), 190, 'less than one: never quicker')
  assert.equal(slideMs(180, 60), 250)
  assert.equal(slideMs(360, 60), 340)
  assert.equal(slideMs(2000, 60), 340, 'far: never slower')
  assert.equal(slideMs(100, 0), 340, 'no size: by px, clamped')
})

test("a let-go's spring back: a quick flick settles at once (140 ms), a slow one softly (320 ms at rest), either way", () => {
  assert.equal(settleMs(0), 320)
  assert.equal(settleMs(3), 140)
  assert.equal(settleMs(-3), 140, 'to the left as fast')
  assert.equal(settleMs(0.5), 260)
  assert.ok(settleMs(0.2) > settleMs(1))
})
