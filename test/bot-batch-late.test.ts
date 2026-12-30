// R375: a batch's step that failed as its agent didn't start in time, and whose agent then works: the step goes on and is
// done, the batch with it; nothing started twice, no retry; another tab of its workspace takes a closed one's place
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { BotBatch, BotPlanStep } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

test('R375: a step not started in time works after all: its batch ends 3 of 3, no second worker; a new tab takes over a closed one', async t => {
  const rig = await fresh(t, { env: { LAKI_BATCH_SWEEP_MS: '100' } })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'three' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const dir = join(rig.data, 'bots', bot.id, 'batches', 'late1')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const step = (id: string, status: BotPlanStep['status'], more = {}) => ({ id, phase: id === 'r' ? 'reduce' : 'map', title: `Step ${id}`, prompt: 'hush: x', outputPath: join(dir, `${id}.md`), status, ...more })
  for (const id of ['m1', 'm2']) writeFileSync(join(dir, `${id}.md`), 'found\n')
  const steps = [step('m1', 'done'), step('m2', 'done'), step('m3', 'failed', { why: 'not started: its agent tab never started', workspaceId: ws.id, end: Date.now() - 1000 }), step('r', 'waiting')]
  await rig.stop()
  const file = join(rig.data, 'bots', bot.id, 'batches.json')
  writeFileSync(file, JSON.stringify([{ id: 'late1', bot: bot.id, project: p.id, title: 'Late', status: 'held', at: Date.now(), steps }]), { mode: 0o600 })
  await rig.start()
  const saved = () => (JSON.parse(readFileSync(file, 'utf8')) as BotBatch[]).at(-1)!
  const view = async () => (await rig.rpc('state')).bots[0].batches[0]
  const hook = (id: string, state: string, payload: object) => rig.rpc('hook', { tab: id, state, payload })
  const count = async () => (await rig.rpc('state')).workspaces.length as number
  assert.equal((await view()).map.failed, 1)
  const n = await count()
  // its agent begins: the step runs, the batch isn't held; nothing else is started
  await hook(tab.id, 'running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  await until(() => saved().steps[2].status === 'running', 'it runs')
  assert.deepEqual([saved().status, saved().steps[2].tabId, saved().steps[2].late], ['running', tab.id, 'not started: its agent tab never started'])
  const s = (await view()).steps[2]
  assert.deepEqual([s.status, s.tab, s.why], ['running', 'running', undefined])
  await assert.rejects(rig.rpc('botBatchRetry', { id: bot.id, batch: 'late1' }), /isn't held/)
  assert.equal(await count(), n)
  // its tab closed, another agent opened there goes on with it: tied to the step
  const two = await rig.rpc('tabNew', { ws: ws.id, kind: 'agent', preset: 'claude' })
  await rig.rpc('tabClose', { id: tab.id, force: true })
  await until(() => saved().steps[2].tabId === two.id, 'the new one is its agent')
  await hook(two.id, 'running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  await hook(two.id, 'done', { last_assistant_message: 'the third result' })
  await until(() => saved().steps[2].status === 'done', 'done')
  assert.match(readFileSync(join(dir, 'm3.md'), 'utf8'), /the third result/)
  // the reduce: one workspace more, once
  const r = (await until(() => saved().steps.find(x => x.id === 'r' && x.tabId), 'its reduce at work'))!
  assert.equal(await count(), n + 1)
  await hook(r.tabId!, 'running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  await hook(r.tabId!, 'done', { last_assistant_message: 'all three' })
  await until(() => saved().status === 'done', 'the batch done')
  assert.deepEqual([(await view()).map.done, (await view()).map.n, saved().steps[2].tried], [3, 3, undefined])
  assert.equal(await count(), n + 1)
})
