// shared/mdDiff.ts: a Markdown file's diff as it reads (Diff's Rendered): the file before, its blocks, their match
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mdBlocks, mdDiff, oldOf, wordOps } from '../src/shared/mdDiff.ts'

test('md diff: the file before from the new one and its diff; none when the file moved on', () => {
  const now = 'a\nB\nc\nd\nE\nf\n'
  // line 2 b→B, line 5 e→E, with a line between the hunks the diff doesn't show
  const lines = [
    { text: '@@ -1,3 +1,3 @@' },
    { text: ' a', old: 1, new: 1 },
    { text: '-b', old: 2 },
    { text: '+B', new: 2 },
    { text: ' c', old: 3, new: 3 },
    { text: '@@ -5,2 +5,2 @@' },
    { text: '-e', old: 5 },
    { text: '+E', new: 5 },
    { text: ' f', old: 6, new: 6 },
  ]
  assert.equal(oldOf(now, lines), 'a\nb\nc\nd\ne\nf')
  assert.equal(oldOf('x\ny\n', [{ text: '+x', new: 1 }, { text: '+y', new: 2 }]), '', 'added')
  assert.equal(oldOf('', [{ text: '-x', old: 1 }, { text: '-y', old: 2 }]), 'x\ny', 'deleted')
  assert.equal(oldOf('a\nZ\nc\n', lines), undefined, 'the file moved on')
  assert.equal(oldOf('a\r\nB\r\n', [{ text: ' a\r', old: 1, new: 1 }, { text: '-b\r', old: 2 }, { text: '+B\r', new: 2 }]), 'a\nb', 'CRLF')
})

test('md diff: blocks with their lines; a heading, items, a table, a quote and a fence each whole', () => {
  const src = '# Title\nIntro line one\nline two\n\n- one\n- two\n  more\n\n| a | b |\n|---|---|\n| 1 | 2 |\n> said\n> more\n```js\nx\n\ny\n```\nend'
  assert.deepEqual(
    mdBlocks(src).map(b => [b.kind, b.from, b.to]),
    [['h', 1, 1], ['p', 2, 3], ['li', 5, 5], ['li', 6, 7], ['table', 9, 11], ['quote', 12, 13], ['code', 14, 18], ['p', 19, 19]],
  )
  assert.deepEqual(mdBlocks(''), [])
})

test('md diff: blocks matched; a changed one paired with what replaced it, its words diffed in the sentence', () => {
  const before = '# Plan\n\nWe ship on Monday with tests.\n\n- keep this\n- drop this\n\n```\ncode\n```\n'
  const after = '# Plan\n\nWe ship on Friday with tests.\n\n- keep this\n- a new item entirely\n\n```\ncode 2\n```\n'
  const ops = mdDiff(before, after)
  assert.deepEqual(ops.map(o => o.op), ['same', 'chg', 'same', 'del', 'add', 'del', 'add'])
  assert.deepEqual(ops[1].b && [ops[1].b.from, ops[1].a!.from], [3, 3])
  assert.deepEqual(wordOps('We ship on Monday with tests.', 'We ship on Friday with tests.'), [['We ship on ', 0], ['Monday', -1], ['Friday', 1], [' with tests.', 0]])
  assert.deepEqual(mdDiff('same\n', 'same\n').map(o => o.op), ['same'])
  assert.deepEqual(mdDiff('', '# New\n').map(o => o.op), ['add'])
})
