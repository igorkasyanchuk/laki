// U362: which archived workspaces the Archived list shows (renderer archivedFilter.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { archivedPr, filterArchived } from '../src/renderer/src/archivedFilter.ts'
import type { WorkspaceView } from '../src/shared/types.ts'

const ws = (id: string, o: object = {}) => ({ id, name: id, project: 'p1', branch: `laki/${id}`, kind: 'worktree', path: '/x', archived: true, ...o }) as unknown as WorkspaceView
const projects = [{ id: 'p1', name: 'shop' }, { id: 'p2', name: 'Mobile' }]
const list = [
  ws('live', { archived: undefined }),
  ws('term', { term: true }),
  ws('old', { archivedAt: 100, merged: true, prUrl: 'https://github.com/acme/shop/pull/412' }),
  ws('new', { archivedAt: 300, project: 'p2', soon: { at: 1, what: [] } }),
  ws('mid', { archivedAt: 200, pr: { number: 77, state: 'MERGED' }, branch: 'feat/cart' }),
  ws('b-none'),
  ws('a-none', { csSoon: true }),
]
const ids = (q = '', f = {}) => filterArchived(list, projects, q, f).map(w => w.id)

test('U362: archived ones only, no terminal, the newest first, one with no time last by its name', () => {
  assert.deepEqual(ids(), ['new', 'mid', 'old', 'a-none', 'b-none'])
})
test('U362: a search finds a name, a branch, a project and #number, any case, each word', () => {
  assert.deepEqual(ids('OLD'), ['old'])
  assert.deepEqual(ids('feat/ca'), ['mid'])
  assert.deepEqual(ids('mobile'), ['new'])
  assert.deepEqual(ids('#412'), ['old'], "kept from its link: an archived one's PR isn't scanned")
  assert.deepEqual(ids('#77 shop'), ['mid'])
  assert.deepEqual(ids('nothing'), [])
  assert.equal(archivedPr(ws('x', { autoArchived: 9 })), 9)
})
test('U362: the project and Merged or Expiring soon go together', () => {
  assert.deepEqual(ids('', { kind: 'merged' }), ['mid', 'old'])
  assert.deepEqual(ids('', { kind: 'soon' }), ['new', 'a-none'])
  assert.deepEqual(ids('', { kind: 'soon', project: 'p1' }), ['a-none'])
  assert.deepEqual(ids('old', { kind: 'soon' }), [])
})
