// V8: spring.ts' damped spring with a start velocity: its frames end where they're going, a push ahead goes further
// at first, a still one settles in its time, and its velocity at t is what it began with at 0
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SPRING, SPRING_MAX, SPRING_SOFT, springAt, springKeyframes } from '../src/renderer/src/spring.ts'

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
