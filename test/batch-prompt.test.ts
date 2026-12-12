import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBatchTasks, quickNew } from '../src/shared/batchPrompt.ts'

test('U6: parseBatchTasks splits a checklist, bullets or a numbered list of 2 to 10 items', () => {
  assert.deepEqual(parseBatchTasks('- [ ] Fix the login bug\n- [x] Add dark mode\n- [ ] Write the docs'), ['Fix the login bug', 'Add dark mode', 'Write the docs'])
  assert.deepEqual(parseBatchTasks('* one\n* two'), ['one', 'two'])
  assert.deepEqual(parseBatchTasks('1. first\n2) second\n\n3. third\n'), ['first', 'second', 'third'])
  assert.deepEqual(parseBatchTasks('- task a\n  with its detail\n- task b'), ['task a\nwith its detail', 'task b'])
  assert.equal(parseBatchTasks(Array.from({ length: 11 }, (_, i) => `- t${i}`).join('\n')), undefined, 'over 10')
  assert.equal(parseBatchTasks('- only one'), undefined)
})

test('U6: parseBatchTasks leaves an ordinary prompt alone', () => {
  assert.equal(parseBatchTasks('Fix the login bug and add a test for it.'), undefined, 'a paragraph')
  assert.equal(parseBatchTasks('Please do these:\n- a\n- b'), undefined, 'a lead line')
  assert.equal(parseBatchTasks('- a\n- b\n\nThen open a PR.'), undefined, 'a closing paragraph')
  assert.equal(parseBatchTasks('- a\n- b\n```\n- c\n```'), undefined, 'a code block')
  assert.equal(parseBatchTasks('- a\n1. b'), undefined, 'mixed markers')
  assert.equal(parseBatchTasks('- [ ] a\n- b'), undefined, 'a checklist and bullets')
  assert.equal(parseBatchTasks('# Plan\n- a\n- b'), undefined, 'a heading')
  assert.equal(parseBatchTasks('- \n- b'), undefined, 'an empty item')
  assert.equal(parseBatchTasks(''), undefined)
})

test("U6: quickNew reads ⌘K's new <project> <prompt>", () => {
  const ps = [
    { id: 'a', name: 'laki' },
    { id: 'b', name: 'laki landing' },
    { id: 'c', name: 'api' },
  ]
  assert.deepEqual(quickNew('new laki fix the bug', ps), { project: ps[0], prompt: 'fix the bug' })
  assert.deepEqual(quickNew('New Laki Landing add a hero', ps), { project: ps[1], prompt: 'add a hero' }, 'the longest whole name, any case')
  assert.deepEqual(quickNew('new ap write docs', ps), { project: ps[2], prompt: 'write docs' }, 'a prefix of one')
  assert.equal(quickNew('new la fix', ps), undefined, 'a prefix of two')
  assert.equal(quickNew('new laki', ps), undefined, 'no prompt')
  assert.equal(quickNew('new zzz do it', ps), undefined, 'no project')
  assert.equal(quickNew('newer laki x', ps), undefined)
})
