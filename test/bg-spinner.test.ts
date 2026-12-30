// U364: a tab whose turn is over while its background tasks run shows as at work, whatever Settings' Wait for background
// work says and however long they run; none left: idle, or done. Pure
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TabView } from '../src/shared/types.ts'
import { bgNow, ROW_WORDS, rowFact, shownStatus, spins } from '../src/renderer/src/text.ts'

const tab = (o: Partial<TabView>) => ({ id: 't', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude', status: 'idle', ...o }) as TabView
const bg = (n: number) => ({ now: Array.from({ length: n }, (_, i) => ({ id: `b${i}`, kind: 'shell' as const, name: 'npm test' })), done: 0, last: [] })

test('U364: an idle tab with a background task spins and says so, with the setting off and after 30 minutes; none: idle', () => {
  const t = tab({ background: bg(1), needAt: Date.now() - 30 * 60_000 })
  assert.equal(t.bgHold, undefined)
  assert.equal(shownStatus(t), 'running')
  assert.ok(spins(t, Date.now() + 30 * 60_000))
  assert.deepEqual([rowFact({}, [t]).text, rowFact({}, [t]).tone], [ROW_WORDS.background, 'running'])
  assert.equal(rowFact({}, [tab({ background: bg(1), done: true })]).text, ROW_WORDS.background, 'done, and still at work: the work')
  assert.equal(shownStatus(tab({ background: bg(0) })), 'idle')
  assert.match(rowFact({}, [tab({ background: bg(0), done: true })]).text, /^Done/)
  assert.ok(bgNow(tab({ bgHold: 1 })), 'held: as before')
  // asleep or ended, its tasks went with it; its question, a turn of its own: those
  assert.equal(shownStatus(tab({ background: bg(1), asleep: true })), 'idle')
  assert.equal(shownStatus(tab({ background: bg(1), status: 'exited' })), 'exited')
  assert.equal(shownStatus(tab({ background: bg(1), status: 'waiting' })), 'waiting')
})
