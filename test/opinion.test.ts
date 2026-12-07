// Second opinion's findings (src/shared/opinion.ts): a reviewer's answer read loosely, and whose opinion by default
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findingsOf, findingsText, opinionAgent } from '../src/shared/opinion.ts'

test("findingsOf: a line per problem, its severity and place when it says them; LGTM and blank lines aren't", () => {
  const note = ['LGTM', '', '1. HIGH src/a.ts:12 — off by one', '* **low** `lib/x.py:4-9`: slow on big lists', '- web/Makefile:3 a tab gone', 'it never closes the file', '- medium'].join('\n')
  assert.deepEqual(findingsOf(note), [
    { severity: 'high', file: 'src/a.ts', line: 12, text: 'off by one' },
    { severity: 'low', file: 'lib/x.py', line: 4, text: 'slow on big lists' },
    { severity: 'medium', file: 'web/Makefile', line: 3, text: 'a tab gone' },
    { severity: 'medium', text: 'it never closes the file' },
  ])
  assert.deepEqual(findingsOf('LGTM.'), [])
  assert.match(findingsText('Codex', [{ severity: 'high', file: 'a.ts', line: 2, text: 'boom' }, { severity: 'low', text: 'meh' }]), /Codex, read-only[^\n]*\n- high a\.ts:2: boom\n- low: meh\n/)
})

test('opinionAgent: an installed one the workspace runs no tab of, else any installed', () => {
  const presets = [{ name: 'claude', agent: 'claude' }, { name: 'codex', agent: 'codex' }, { name: 'fast', agent: 'claude' }]
  const tabs = [{ workspace: 'w1', kind: 'agent', preset: 'fast' }, { workspace: 'w2', kind: 'agent', preset: 'codex' }, { workspace: 'w3', kind: 'shell', preset: 'codex' }]
  assert.equal(opinionAgent(presets, tabs, 'w1'), 'codex') // a profile of claude's: claude
  assert.equal(opinionAgent(presets, tabs, 'w2'), 'claude')
  assert.equal(opinionAgent(presets, tabs, 'w3'), 'claude') // a shell isn't an agent
  assert.equal(opinionAgent([{ name: 'claude', agent: 'claude' }, { name: 'codex', agent: 'codex', off: true }], tabs, 'w1'), 'claude') // codex off: claude after all
  assert.equal(opinionAgent([], [], 'w1'), 'codex')
})
