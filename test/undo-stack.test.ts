// U74: the Workflows editor's undo and redo (renderer undoStack.ts): a push clears what was undone, undo and redo walk
// between the states, the oldest go past the most kept
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { undoBack, undoNew, undoPush, undoRedo } from '../src/renderer/src/undoStack.ts'

test('U74: push a, b; undo; redo gives b back; a push after an undo clears redo', () => {
  let u = undoNew<string>()
  assert.equal(undoBack(u, 'a'), undefined, 'nothing to undo')
  u = undoPush(u, 'a') // a → b
  u = undoPush(u, 'b') // b → c
  let now = 'c'
  const back = undoBack(u, now)!
  ;[u, now] = back
  assert.equal(now, 'b')
  const again = undoRedo(u, now)!
  ;[u, now] = again
  assert.equal(now, 'c', 'redo: the one undone')
  assert.equal(undoRedo(u, now), undefined, 'nothing more to redo')
  ;[u, now] = undoBack(u, now)!
  ;[u, now] = undoBack(u, now)!
  assert.equal(now, 'a')
  u = undoPush(u, now) // a new change: what was undone is gone
  now = 'd'
  assert.equal(undoRedo(u, now), undefined, 'a push after an undo clears redo')
  assert.equal(undoBack(u, now)![1], 'a')
  let big = undoNew<number>()
  for (let i = 0; i < 60; i++) big = undoPush(big, i)
  assert.deepEqual([big.past.length, big.past[0]], [50, 10], 'the last 50')
})

test('U74: ⌘Z undoes, ⌘⇧Z redoes outside a text box; the bar has both', () => {
  const src = readFileSync(new URL('../src/renderer/src/Workflows.tsx', import.meta.url), 'utf8')
  assert.match(src, /e\.metaKey && e\.key\.toLowerCase\(\) === 'z' && !field\) e\.preventDefault\(\), undoRef\.current\(e\.shiftKey\)/)
  assert.match(src, /title="Undo \(⌘Z\)"/)
  assert.match(src, /title="Redo \(⌘⇧Z\)"/)
})
