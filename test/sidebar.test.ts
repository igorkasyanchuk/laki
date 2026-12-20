// U88: the sidebar's Hidden group says when each workspace comes back (renderer text.ts hiddenBadge)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hiddenBadge } from '../src/renderer/src/text.ts'

test('hiddenBadge: its clock time today, a weekday first past today, asks for untilAsk, nothing when not hidden', () => {
  const now = new Date(2026, 11, 20, 10, 0).getTime()
  const at = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const today = new Date(2026, 11, 20, 14, 30)
  assert.equal(hiddenBadge({ till: today.getTime() }, now), at(today))
  const tomorrow = new Date(2026, 11, 21, 2, 0)
  assert.equal(hiddenBadge({ till: tomorrow.getTime() }, now), `${tomorrow.toLocaleDateString([], { weekday: 'short' })} ${at(tomorrow)}`)
  assert.equal(hiddenBadge({ untilAsk: true }, now), 'asks')
  assert.equal(hiddenBadge(undefined, now), '')
  assert.equal(hiddenBadge({}, now), '')
})
