// U72: the Board's filter (a project, words) for its columns, Backlog and the map; an Answer card's choices, none for
// a risky, secret, guarded or multi-step ask (open it)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { boardAddProject, boardKeep, choicesOf } from '../src/renderer/src/boardFilter.ts'
import type { Ask } from '../src/shared/types.ts'

test('U72: boardKeep keeps the picked project and names with every word; All and no words keep all', () => {
  const shop = { id: 'w1', name: 'fix-cart-total', project: 'p1', branch: 'laki/fix-cart' }
  const blog = { id: 'w2', name: 'dark-mode', project: 'p2' }
  const all = { project: '', q: '' }
  assert.deepEqual([shop, blog].filter(w => boardKeep(all, w)), [shop, blog])
  assert.deepEqual([shop, blog].filter(w => boardKeep({ project: 'p2', q: '' }, w)), [blog], 'its project only')
  assert.deepEqual([shop, blog].filter(w => boardKeep({ project: '', q: 'CART' }, w)), [shop], 'words in any case')
  assert.deepEqual([shop, blog].filter(w => boardKeep({ project: '', q: 'cart dark' }, w)), [], 'every word')
  assert.equal(boardKeep({ project: '', q: 'laki/fix' }, shop), true, 'its branch too')
  assert.equal(boardKeep({ project: '', q: 'shop' }, shop, 'Shop'), true, "its project's name too")
  assert.equal(boardKeep({ project: 'p1', q: 'mode' }, blog), false)
})

test('U72: choicesOf gives a plain choice its first 4 options; a risky, secret, guarded or multi-step ask none', () => {
  const ask = (more: Partial<Ask> = {}) => ({ options: [1, 2, 3, 4, 5].map(n => ({ n, label: `Option ${n}` })), ...more }) as Ask
  assert.deepEqual(choicesOf(ask()).map(o => o.n), [1, 2, 3, 4])
  assert.deepEqual(choicesOf(ask({ what: 'npm test' } as Partial<Ask>)).length, 4)
  assert.deepEqual(choicesOf(ask({ what: 'rm -rf /' } as Partial<Ask>)), [], 'a risky command: open it')
  assert.deepEqual(choicesOf(ask({ secrets: [{ kind: 'token', redacted: 'ghp_…' }] } as Partial<Ask>)), [])
  assert.deepEqual(choicesOf(ask({ steps: true })), [])
  assert.deepEqual(choicesOf(ask({ guard: { id: 'g', note: 'night', until: 1 } } as Partial<Ask>)), [])
  assert.deepEqual(choicesOf(undefined), [])
  // the Answer card renders them for a waiting tab; the map's Needs you shares the guard
  const board = readFileSync(new URL('../src/renderer/src/Board.tsx', import.meta.url), 'utf8')
  assert.match(board, /col === 'answer' &&\s+tabs\.filter\(t => t\.status === 'waiting'\)/)
  assert.match(board, /api\.answer\(t\.id, o\.n, o\.label\)/)
  assert.match(board, /<AgentMap view=\{view\} look=\{look\} api=\{api\} keep=\{shownW\} \/>/)
  assert.match(readFileSync(new URL('../src/renderer/src/AgentMap.tsx', import.meta.url), 'utf8'), /choicesOf\(t\.ask\)\.map/)
})

// U78: the Backlog form adds to the chip's project unless its select picked another; a gone one falls back
test('boardAddProject: the select\'s pick, else the chip that is on, else the first', () => {
  const ps = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.equal(boardAddProject('', 'b', ps), 'b', 'the chip on: its project')
  assert.equal(boardAddProject('c', 'b', ps), 'c', 'picked in the select: that one')
  assert.equal(boardAddProject('', '', ps), 'a', 'All: the first')
  assert.equal(boardAddProject('gone', 'gone', ps), 'a', 'both gone: the first')
  assert.equal(boardAddProject('', '', []), '')
})
