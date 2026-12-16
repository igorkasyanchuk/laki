// V8: spring.ts' damped spring with a start velocity: its frames end where they're going, a push ahead goes further
// at first, a still one settles in its time, and its velocity at t is what it began with at 0
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { animateSpring, popFit, SPRING, SPRING_MAX, SPRING_SOFT, springAt, springKeyframes } from '../src/renderer/src/spring.ts'

test('springKeyframes: from to to, a start velocity carries it further at first, bounded in time', () => {
  for (const s of [SPRING, SPRING_SOFT, { stiffness: 100, damping: 40, mass: 1 } /* overdamped */]) {
    const k = springKeyframes({ ...s, from: 0, to: 100 })
    assert.equal(k.frames[0], 0)
    assert.equal(k.frames.at(-1), 100)
    assert.ok(k.duration > 0 && k.duration <= SPRING_MAX, `${k.duration} ms`)
    const pushed = springKeyframes({ ...s, from: 0, to: 100, velocity: 2000 })
    assert.ok(pushed.frames[1] > k.frames[1], 'a push goes further in its first frame')
    assert.ok(pushed.duration <= SPRING_MAX)
    for (const v0 of [0, 1500, -800]) assert.ok(Math.abs(springAt(0, 100, v0, s, 0)[1] - v0) < 1e-9, 'its velocity at 0 is the one it was given')
  }
  assert.deepEqual(springKeyframes({ from: 5, to: 5 }).frames, [5, 5], 'nowhere to go: done at once')
  assert.ok(Math.max(...springKeyframes({ ...SPRING, from: 0, to: 100 }).frames) > 100, '--spring overshoots')
  assert.ok(Math.max(...springKeyframes({ ...SPRING_SOFT, from: 0, to: 100 }).frames) <= 100, '--spring-soft never does')
})

// V17: an interrupted spring goes on from where its animation is by its own clock (currentTime), not the wall's
test("animateSpring: a retarget starts from the running animation's currentTime, not performance.now()", t => {
  const g = globalThis as Record<string, unknown>
  const had = { document: g.document, matchMedia: g.matchMedia }
  g.document = { documentElement: { dataset: {} } }
  g.matchMedia = () => ({ matches: false })
  t.after(() => Object.assign(g, had))
  let wall = 1000
  t.mock.method(performance, 'now', () => wall)
  const made: { frames: Record<string, string>[]; a: { playState: string; currentTime: number; cancel: () => void; onfinish?: unknown; oncancel?: unknown } }[] = []
  const el = { animate: (frames: Record<string, string>[]) => (a => (made.push({ frames, a }), a))({ playState: 'running', currentTime: 0, cancel() {} }) } as unknown as Element
  animateSpring(el, 'translate', { from: [0], to: [100] })
  made[0].a.currentTime = 40 // the animation 40 ms in
  wall += 500 // the wall clock far ahead (a busy main thread, a late start)
  animateSpring(el, 'translate', { from: [0], to: [50] })
  assert.equal(made.length, 2)
  assert.equal(made[1].frames[0].translate, `${springAt(0, 100, 0, SPRING, 0.04)[0]}px`)
  assert.notEqual(made[1].frames[0].translate, `${springAt(0, 100, 0, SPRING, 0.5)[0]}px`)
})

test('V36: popFit: where an element over the window is drawn to look as it did in its place', () => {
  const big = { left: 64, top: 40, width: 1152, height: 720 }
  assert.deepEqual(popFit({ left: 400, top: 300, width: 288, height: 360 }, big), { at: [336, 260], k: [0.25, 0.5] })
  assert.deepEqual(popFit(big, big), { at: [0, 0], k: [1, 1] })
  assert.deepEqual(popFit({ left: 164, top: 40, width: 0, height: 0 }, { ...big, width: 0, height: 0 }, 2), { at: [50, 0], k: [0, 0] }, 'a zoomed page, an empty box')
})
