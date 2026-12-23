// A19: shared/modelRoute.ts' recommendation for a bot's subtask: size, quota and history
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recommendModel, taskOf, tier } from '../src/shared/modelRoute.ts'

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

test('A27: a short prompt with a hard part is no small task; a typo, formatting or docs stay small; what the plan said holds', () => {
  const size = (p: string) => taskOf(p).size
  assert.equal(size('Refactor auth across 40 routes and fix race conditions'), 'L')
  assert.equal(size('Refactor the parser across all modules'), 'L')
  for (const p of ['Security audit of RPC gates', 'Redo the architecture of the queue', 'Fix the deadlock in pump()', 'Migrate the users table', 'Rename getFoo in every file and all call sites', 'A multi-file change to the header']) assert.equal(size(p), 'M', p)
  for (const p of ['Fix typo in README', 'Fix a typo in the migration guide', 'Fix typos across 40 files', 'Format all files', 'Document the architecture', 'Update the migration docs', 'Refactor parseLine()', 'Add a button to the page', 'Traces are too long in the log']) assert.equal(size(p), 'S', p)
  assert.equal(taskOf('Fix typo in README').kind, 'docs')
  assert.deepEqual(taskOf('Security audit of RPC gates', { size: 'S', kind: 'docs' }), { size: 'S', kind: 'docs' }, 'the plan said')
  const all = { preset: 'x', agent: 'codex', models: ['gpt-5-mini', 'claude-sonnet-5-5', 'gpt-5.3-codex'] }
  const model = (p: string) => recommendModel(taskOf(p), { agents: [all] })!.model!
  assert.equal(tier(model('Refactor auth across 40 routes and fix race conditions')), 2)
  assert.equal(tier(model('Security audit of RPC gates')), 1)
  assert.equal(tier(model('Fix typo in README')), 0)
})

test('A27: tiers by name', () => {
  for (const m of ['gpt-5.3-codex', 'gpt-5.1-codex-max', 'grok-4', 'grok-4.5', 'grok-5', 'gpt-6.3-astra', 'openai/gpt-6-sol', 'claude-opus-5-5', 'claude-fable-5-2', 'gemini-3.1-pro-preview', 'o3']) assert.equal(tier(m), 2, m)
  for (const m of ['gpt-6.3-astra-mini', 'gpt-5-mini', 'gpt-5-nano', 'grok-4-fast', 'grok-4-1-fast-reasoning', 'claude-haiku-5-5', 'gemini-3.8-flash', 'o3-mini']) assert.equal(tier(m), 0, m)
  for (const m of ['claude-sonnet-5-5', 'gemini-exp-1206', 'gpt-4.1', 'gpt-35-turbo', 'grok-3']) assert.equal(tier(m), 1, m)
})

test('A27: first-try shares within 5%: a small or docs task goes to the cheaper a merge, and says so', () => {
  const row = (agent: string, first: number, cost?: number, runs = 10) => ({ project: 'p', agent, model: 'm', runs, first, merged: 1, ...(cost !== undefined && { cost }) })
  const go = (task: Parameters<typeof recommendModel>[0], scores: ReturnType<typeof row>[]) => recommendModel(task, { agents: [claude, codex], scores })!
  const r = go({ size: 'S', kind: 'code' }, [row('claude', 0.75, 0.4), row('codex', 0.7, 0.12)])
  assert.equal(r.preset, 'codex')
  assert.equal(r.reason, 'S-sized code → codex: gpt-x-mini/medium ($0.12 a merge, not $0.40, 70% first try)')
  assert.equal(go({ size: 'L', kind: 'docs' }, [row('claude', 0.75, 0.4), row('codex', 0.7, 0.12)]).preset, 'codex')
  assert.equal(go({ size: 'M', kind: 'code' }, [row('claude', 0.75, 0.4), row('codex', 0.7, 0.12)]).preset, 'claude', 'not a small one')
  assert.equal(go({ size: 'S', kind: 'code' }, [row('claude', 0.75, 0.4), row('codex', 0.69, 0.12)]).preset, 'claude', 'not close')
  assert.equal(go({ size: 'S', kind: 'code' }, [row('claude', 0.75, 0.4), row('codex', 0.7)]).preset, 'claude', 'no cost known')
  assert.equal(go({ size: 'S', kind: 'code' }, [row('claude', 0.75), row('codex', 0.7, 0.12)]).preset, 'claude', "nor the best one's")
  assert.equal(go({ size: 'S', kind: 'code' }, [row('claude', 0.75, 0.4), row('codex', 0.7, 0.12, 2)]).preset, 'claude', 'too few checks to say')
})
