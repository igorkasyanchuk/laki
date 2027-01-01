// U72: the Board's filter (a project, words) for its columns, Backlog and the map; an Answer card's choices, none for
// a risky, secret, guarded or multi-step ask (open it)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { boardAddProject, boardKeep, choicesOf, choiceTexts } from '../src/renderer/src/boardFilter.ts'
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
  assert.match(board, /api\.answer\(t\.id, c\[i\]\.n, c\[i\]\.label\)/)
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

// U93: two choices alike for 40 characters are shown whole, so none read the same; each its number first; 4 at most
test('U93: choiceTexts tells two labels with the same 40-character start apart; choicesOf stays at 4', () => {
  const a = 'Yes, and update the migration for the users table'
  const b = 'Yes, and update the migration for the users table too and its seed'
  const t = choiceTexts([{ n: 1, label: a }, { n: 2, label: b }, { n: 3, label: 'No' }, { n: 4, label: 'x'.repeat(60) }])
  assert.notEqual(t[0].text, t[1].text)
  assert.deepEqual(t.map(x => x.whole), [true, true, false, false])
  assert.equal(t[2].text, '3. No')
  assert.equal(t[3].text, `4. ${'x'.repeat(40)}…`)
  const ask = { question: 'q', options: [1, 2, 3, 4, 5, 6].map(n => ({ n, label: `o${n}` })) } as any
  assert.equal(choicesOf(ask).length, 4)
})

test("U159: Bird view's words find a session by its name too, beside its workspace's, branch's and project's", () => {
  const w = { id: 'w1', name: 'fix-cart-total', project: 'p1', branch: 'laki/fix-cart' }
  const keep = (q: string, tab: string) => boardKeep({ project: '', q }, w, 'Shop', tab)
  assert.deepEqual([keep('codex', 'codex 2'), keep('codex', 'claude'), keep('cart codex', 'codex 2'), keep('shop', 'zsh'), keep('codex', '')], [true, false, true, true, false])
  assert.equal(boardKeep({ project: '', q: 'codex' }, w, 'Shop'), false, "the Board's: a workspace's own words")
})
