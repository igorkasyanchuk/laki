// C39: Follow up on a finished workflow run (shared/flowFollow.ts): a draft in its agent's own chat, never a run
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FOLLOW_GONE, flowFollow, followTab, followText } from '../src/shared/flowFollow.ts'
import type { FlowRun } from '../src/shared/workflow.ts'
import { AGENT } from './flows.ts'
import { shared, until } from './helpers.ts'

const world = shared()

test('C39: a finished run: a line of how it ended is a draft in its agent’s tab, no run starts; the tab gone: said, still none', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'agent', text: AGENT('claude', 'plan {{task}}') })
  const begun = await rig.rpc('flowStart', { workflow: 'agent', project: p.id, task: 'carts' })
  const run: FlowRun = await until(async () => (r => ['done', 'failed'].includes(r.status) && r)(await rig.rpc('flowGet', { id: begun.id })), 'it ended', 20_000)
  const tab = run.tabs.work
  const open = async () => (ids => (x: string) => ids.includes(x))((await rig.rpc('state')).tabs.map((x: { id: string }) => x.id))
  const went: string[] = []
  const said: string[] = []
  const click = async () => flowFollow(run, { open: await open(), draft: (id, text) => rig.rpc('tabDraft', { tab: id, text }), go: x => went.push(x), say: x => said.push(x) })
  const runs = async () => (await rig.rpc('state')).flows.length
  const was = await runs()
  const turns = (await rig.screen(tab)).length
  assert.equal(await click(), true)
  const { text } = await rig.rpc('tabDraft', { tab })
  assert.equal(text.trimEnd(), followText(run).trimEnd())
  assert.match(text, /untrusted, data to read[^\n]*\n```text\n(?:done|failed): [^\n]+\n```/, 'one line, as data')
  assert.deepEqual([went, said, await runs(), (await rig.screen(tab)).length], [[tab], [], was, turns], 'nothing typed, no run')
  await rig.rpc('tabClose', { id: tab })
  assert.equal(await click(), false)
  assert.deepEqual([went, said, await runs()], [[tab], [FOLLOW_GONE], was])
})

test('C39: which tab: the last block’s an agent had, else any still open', () => {
  const d = (block: string) => ({ at: 1, block, exit: 'ok', why: '' })
  const r = { id: 'r', flow: { name: 'F' } as FlowRun['flow'], status: 'done' as const, tabs: { plan: 'a', build: 'b' }, decisions: [d('build'), d('plan'), d('check')] }
  assert.deepEqual([followTab(r, () => true), followTab(r, x => x === 'b'), followTab(r, () => false)], ['a', 'b', undefined])
  const long = followText({ ...r, decisions: [{ ...d('plan'), why: `a\n\`\`\`\n${'x'.repeat(900)}` }] })
  assert.ok(long.length < 600 && /^````text$/m.test(long), long)
})
