// V5: the Ship sheet's grabber drag (Ship.tsx grabMove, grabEnd; text.ts): its height on a rubber band past Peek and
// Full, the detent nearest a height, and where a let-go heads (a flick down goes down a short drag)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dragHeight, flickTo, nearestOf } from '../src/renderer/src/text.ts'

const hs = { peek: 130, half: 450, full: 800 }
test('sheet drag: a rubber band past either end; the nearest detent; a flick picks by where it heads', () => {
  assert.equal(dragHeight(500, 130, 800), 500, 'between: the pointer')
  assert.equal(dragHeight(900, 130, 800), 825, 'past Full: a quarter')
  assert.equal(dragHeight(30, 130, 800), 105, 'past Peek: a quarter')
  assert.equal(nearestOf(300, hs), 'half')
  assert.equal(nearestOf(200, hs), 'peek')
  assert.equal(nearestOf(700, hs), 'full')
  assert.equal(flickTo(430, 0, hs), 'half', 'let go still: the nearest')
  assert.equal(flickTo(430, 1.5, hs), 'peek', 'a quick flick down: a detent down though the drag was short')
  assert.equal(flickTo(470, -1.8, hs), 'full', 'a flick up: up')
})
