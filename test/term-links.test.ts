// U126: a click on a terminal shows and focuses the terminal, never a browser (renderer termLinks.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { railPick, urlOpens } from '../src/renderer/src/termLinks.ts'

const w = (id: string, kind: string) => ({ id, kind })
const pick = (kind: string, live: ReturnType<typeof w>[], last?: string) => railPick(kind, live, live, last, x => x.kind)

test('railPick: that kind’s last one, else its first; none of it: none, never another kind’s', () => {
  const page = w('p1', 'browsers')
  assert.equal(pick('shells', [page]), undefined, 'a browser open and no terminal')
  assert.equal(pick('browsers', [w('t1', 'shells')]), undefined, 'and the other way')
  const all = [page, w('t1', 'shells'), w('t2', 'shells'), w('p2', 'browsers')]
  assert.equal(pick('shells', all, 't2'), 't2', 'the last one')
  assert.equal(pick('shells', all, 'closed'), 't1', 'closed since: the first')
  assert.equal(pick('browsers', all, 'p2'), 'p2')
  assert.equal(pick('shells', all, 'p1'), 't1', 'the last id is another kind’s by now')
  assert.equal(pick('shells', []), undefined)
})

test('urlOpens: in the app ⌘-click only, an app with the mouse or not; a tap in a browser elsewhere', () => {
  assert.equal(urlOpens({ metaKey: false }, true), false)
  assert.equal(urlOpens({ metaKey: true }, true), true)
  assert.equal(urlOpens({ metaKey: false }, false), true)
})
