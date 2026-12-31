// Second opinion's findings (src/shared/opinion.ts): a reviewer's answer read loosely, and whose opinion by default
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areaList, areasAsk, areasOf, findingsOf, findingsText, opinionAgent } from '../src/shared/opinion.ts'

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

test('U373: areas: a conclusion each, none said is none; junk and numbers nobody asked stay in the reply; parts put together', () => {
  assert.deepEqual(areaList(['  who   may\ndelete ', '', 3, 'a', 'b', 'c', 'd', 'e']), ['who may delete', 'a', 'b', 'c', 'd'])
  assert.deepEqual(areaList('x'), [])
  assert.equal(areasAsk([]), '')
  assert.match(areasAsk(['a', 'b']), /\(1\) a; \(2\) b.*AREA <its number>: not verified/)
  const of = (...notes: string[]) => areasOf(notes, ['access', 'offline'])
  assert.deepEqual(of('LGTM\nAREA 1: fine\n- **Area 2**: повторює спробу'), { notes: ['LGTM'], areas: [{ area: 'access', says: 'fine' }, { area: 'offline', says: 'повторює спробу' }] })
  assert.deepEqual(of('high a.ts:1 x\nAREA 1: ok'), { notes: ['high a.ts:1 x'], areas: [{ area: 'access', says: 'ok' }, { area: 'offline' }] }, 'one missing')
  assert.deepEqual(of('AREA 1: Not verified.\nAREA 2:'), { notes: [''], areas: [{ area: 'access' }, { area: 'offline' }] }, 'said so, or empty')
  assert.deepEqual(of('I looked at areas 1 and 2.\nAREA 7: x\narea code: 1'), { notes: ['I looked at areas 1 and 2.\nAREA 7: x\narea code: 1'], areas: [{ area: 'access' }, { area: 'offline' }] }, 'junk')
  assert.deepEqual(of('AREA 1: not verified', 'AREA 1: only owners', 'AREA 1: only owners').areas[0], { area: 'access', says: 'only owners' }, 'the part that saw it')
})
