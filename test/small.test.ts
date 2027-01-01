// E150: src/shared/small.ts, the small helpers every file shares
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isObj, reEsc, sizeText } from '../src/shared/small.ts'

test('sizeText, reEsc, isObj', () => {
  assert.deepEqual([0, 340, 1023, 1024, 1536, 1048576, 1572864].map(sizeText), ['0 B', '340 B', '1023 B', '1 KB', '2 KB', '1.0 MB', '1.5 MB'])
  const re = new RegExp(`^${reEsc('a.b*c')}$`)
  assert.deepEqual(['a.b*c', 'axbbc', 'a.bc'].map(x => re.test(x)), [true, false, false])
  assert.deepEqual([null, [], {}, 'x', undefined].map(isObj), [false, false, true, false, false])
})
