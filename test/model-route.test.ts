// A19: shared/modelRoute.ts' recommendation for a bot's subtask: size, quota and history
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recommendModel, taskOf } from '../src/shared/modelRoute.ts'

const claude = { preset: 'claude', agent: 'claude', models: ['claude-big-opus', 'claude-mid-sonnet', 'claude-small-haiku'], efforts: ['low', 'medium', 'high', 'xhigh'] }
const codex = { preset: 'codex', agent: 'codex', models: ['gpt-x', 'gpt-x-mini'], efforts: ['minimal', 'low', 'medium', 'high'] }

test('A19: size picks the model tier and the effort; a small code change one effort up', () => {
  const s = recommendModel({ size: 'S', kind: 'docs' }, { agents: [claude] })!
  assert.deepEqual([s.preset, s.model, s.effort], ['claude', 'claude-small-haiku', 'low'])
  assert.equal(recommendModel({ size: 'S', kind: 'code' }, { agents: [claude] })!.effort, 'medium')
  const m = recommendModel({ size: 'M', kind: 'code' }, { agents: [claude] })!
  assert.deepEqual([m.model, m.effort], ['claude-mid-sonnet', 'medium'])
  const l = recommendModel({ size: 'L', kind: 'research' }, { agents: [claude] })!
  assert.deepEqual([l.model, l.effort], ['claude-big-opus', 'high'])
  assert.match(l.reason, /^L-sized research → claude: claude-big-opus\/high$/)
})

test('A19: no models said: the agent default, never a written id; an effort it does not take: none', () => {
  const r = recommendModel({ size: 'L', kind: 'code' }, { agents: [{ preset: 'grok', agent: 'grok' }] })!
  assert.deepEqual([r.preset, r.model, r.effort], ['grok', undefined, 'high'])
  assert.match(r.reason, /grok: default\/high/)
  const none = recommendModel({ size: 'L', kind: 'code' }, { agents: [{ preset: 'pi', agent: 'pi', efforts: ['off', 'low'] }] })!
  assert.equal(none.effort, undefined)
  assert.equal(recommendModel({ size: 'S', kind: 'code' }, { agents: [] }), undefined)
})

test('A19: an agent at 85% or more goes to the back while another has room, and says so', () => {
  const r = recommendModel({ size: 'L', kind: 'code' }, { agents: [claude, codex], used: { claude: 92, codex: 10 } })!
  assert.deepEqual([r.preset, r.model, r.effort], ['codex', 'gpt-x', 'high'])
  assert.equal(r.reason, 'Claude at 92% → codex: gpt-x/high')
  // all hot: the first still
  assert.equal(recommendModel({ size: 'L', kind: 'code' }, { agents: [claude, codex], used: { claude: 92, codex: 90 } })!.preset, 'claude')
  // 84%: room yet
  assert.equal(recommendModel({ size: 'L', kind: 'code' }, { agents: [claude, codex], used: { claude: 84 } })!.preset, 'claude')
})

test("A19: history: the higher first-try share wins (3 checks or more); none: the order given", () => {
  const row = (agent: string, runs: number, first: number) => ({ project: 'p', agent, model: 'm', runs, first, merged: 0 })
  assert.equal(recommendModel({ size: 'M', kind: 'code' }, { agents: [claude, codex], scores: [] })!.preset, 'claude')
  const r = recommendModel({ size: 'M', kind: 'code' }, { agents: [claude, codex], scores: [row('claude', 5, 0.4), row('codex', 4, 0.75)] })!
  assert.equal(r.preset, 'codex')
  assert.match(r.reason, /\(75% first try\)$/)
  // too few checks: an even 50%, the order decides
  assert.equal(recommendModel({ size: 'M', kind: 'code' }, { agents: [claude, codex], scores: [row('codex', 2, 1)] })!.preset, 'claude')
  // quota first, history after: the hot one loses however good
  assert.equal(recommendModel({ size: 'M', kind: 'code' }, { agents: [claude, codex], used: { codex: 95 }, scores: [row('codex', 9, 1)] })!.preset, 'claude')
})

test('A19: a task from its words', () => {
  assert.deepEqual(taskOf('Review the auth module'), { size: 'S', kind: 'review' })
  assert.deepEqual(taskOf('x'.repeat(500)), { size: 'M', kind: 'code' })
  assert.deepEqual(taskOf('Update the README', { size: 'L' }), { size: 'L', kind: 'docs' })
})
