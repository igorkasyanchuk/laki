// R100: Viewed clicked faster than GitHub answers (renderer ghViewed.ts): a failed call never undoes a newer click; a
// lone failed click is put back. No daemon: in test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { viewedMarks } from '../src/renderer/src/ghViewed.ts'

test('R100: on, off, on with the first call failing ends VIEWED; a single failed click rolls back', () => {
  const m = viewedMarks()
  const shown: Record<string, string> = { a: 'UNVIEWED' }
  const click = (on: boolean) => {
    const was = { a: shown.a }
    const seen = m.mark(['a'])
    shown.a = on ? 'VIEWED' : 'UNVIEWED'
    return { seen, was }
  }
  const one = click(true)
  click(false)
  click(true)
  Object.assign(shown, m.back(['a'], one.seen, one.was)) // the first call fails, late
  assert.equal(shown.a, 'VIEWED', 'the newest click stands')
  const b = viewedMarks()
  const seen = b.mark(['b', 'c'])
  assert.deepEqual(b.back(['b', 'c'], seen, { b: 'UNVIEWED', c: 'VIEWED' }), { b: 'UNVIEWED', c: 'VIEWED' }, 'a lone failed click: put back')
  assert.deepEqual(b.back(['c'], seen, { c: 'VIEWED' }), { c: 'VIEWED' }, 'only the files not sent')
})
