// U76: LockCard's order (shared/lockDiff.ts lockOrder): the risky ones (an install script, a swapped version, another
// package's tarball, another registry) first, then majors, then the rest, so none hides past the first 12
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type LockChange, lockOdd, lockOrder } from '../src/shared/lockDiff.ts'

test('lockOrder: 20 direct updates and an install-script package last in the file: it comes first, majors next', () => {
  const plain: LockChange[] = Array.from({ length: 20 }, (_, i) => ({ name: `pkg-${i}`, from: '1.0.0', to: '1.0.1', direct: true }))
  const major: LockChange = { name: 'big', from: '1.0.0', to: '2.0.0', direct: true, major: true }
  const script: LockChange = { name: 'evil', to: '1.0.0', script: true }
  const deep: LockChange = { name: 'deep', from: '1.0.0', to: '1.0.1' } // transitive, quiet: not on the card's list
  const order = lockOrder([...plain.slice(0, 10), major, ...plain.slice(10), deep, script])
  assert.deepEqual(order.slice(0, 2).map(c => c.name), ['evil', 'big'])
  assert.equal(order.length, 22, 'the quiet transitive one left out')
  assert.deepEqual(order.slice(2, 4).map(c => c.name), ['pkg-0', 'pkg-1'], 'the rest in the file order')
  assert.deepEqual([lockOdd(script), lockOdd({ name: 'x', swapped: true }), lockOdd({ name: 'x', tarball: 'y' }), lockOdd({ name: 'x', source: 'git' }), lockOdd(major)], [true, true, true, true, false])
})
