// U87: Settings' Find shows its first matches and says how many more it hides
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FIND_MAX, findCut } from '../src/renderer/src/listFilter.ts'

test('findCut: the first 12 shown, the rest counted; under it, none more', () => {
  const all = Array.from({ length: 15 }, (_, i) => i)
  assert.deepEqual(findCut(all), { shown: all.slice(0, FIND_MAX), more: 3 })
  assert.deepEqual(findCut(all.slice(0, 12)), { shown: all.slice(0, 12), more: 0 })
  assert.deepEqual(findCut([]), { shown: [], more: 0 })
  assert.deepEqual(findCut([1, 2, 3], 2), { shown: [1, 2], more: 1 })
})
