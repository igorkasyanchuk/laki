// closedPages.ts: the last 10 closed Browsers pages; Undo opens its own one, ⇧⌘T the newest, each once
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOSED_MAX, closedPop, closedPush, type ClosedPage } from '../src/renderer/src/closedPages.ts'

test('closed Browsers pages: the last 10 kept; ⇧⌘T pops the newest, an Undo its own, each once', () => {
  let l: ClosedPage[] = []
  for (let i = 0; i < 12; i++) l = closedPush(l, { project: 'browsers', url: `https://e.invalid/${i}`, ...(i === 11 && { name: 'Docs', color: 'blue', group: 'sep-1', pinned: true }) })
  assert.equal(l.length, CLOSED_MAX)
  assert.equal(l[0].url, 'https://e.invalid/2', 'the oldest two dropped')
  const undo = l[4]
  let [c, rest] = closedPop(l)
  assert.deepEqual(c, { project: 'browsers', url: 'https://e.invalid/11', name: 'Docs', color: 'blue', group: 'sep-1', pinned: true })
  ;[c, rest] = closedPop(rest, undo)
  assert.equal(c, undo)
  assert.equal(rest.length, 8)
  assert.deepEqual(closedPop(rest, undo), [undefined, rest], 'an Undo after its page came back: nothing')
  assert.deepEqual(closedPop([]), [undefined, []])
})
