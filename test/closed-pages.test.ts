// closedPages.ts: the last 10 closed Browsers pages; Undo opens its own one, ⇧⌘T the newest, each once
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOSED_MAX, closedPop, closedPush, keptLoad, keptName, type ClosedPage } from '../src/renderer/src/closedPages.ts'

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

test('F77 kept across a restart: a page’s own fields only, bad JSON none, the oldest dropped, Forget its own', () => {
  const l: ClosedPage[] = [{ project: 'browsers', url: 'https://a.invalid/x', name: 'Docs', color: 'blue', group: 's', pinned: true }, { project: 'browsers' }]
  assert.deepEqual(keptLoad(JSON.parse(JSON.stringify(l))), l)
  for (const bad of ['{oops', 5, null, {}, [null, 5, 'x', { url: 'https://no.project' }, { project: 7 }]]) assert.deepEqual(keptLoad(bad), [])
  assert.deepEqual(keptLoad([{ project: 'b', url: 5, cookie: 'x', pinned: 'yes' }]), [{ project: 'b' }])
  const many = Array.from({ length: CLOSED_MAX + 1 }, (_, i) => ({ project: 'b', url: `https://e.invalid/${i}` }))
  assert.deepEqual([keptLoad(many).length, keptLoad(many)[0].url], [CLOSED_MAX, 'https://e.invalid/1'])
  assert.deepEqual([keptName(l[0]), keptName({ project: 'b', url: 'http://localhost:3000/a' }), keptName(l[1])], ['Docs', 'localhost:3000', 'An empty page'])
  const back = keptLoad(l)
  const [one, rest] = closedPop(back, back[0])
  assert.deepEqual([one, rest, closedPop(rest, back[0])[0]], [l[0], [l[1]], undefined], 'opened again once')
})
