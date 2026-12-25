// The Workflows page's places, as Back and Forward keep them, and a run's Edit this block (renderer's wfNav.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type At, atOf, editBlock, navOf } from '../src/renderer/src/wfNav.ts'
import { parse } from '../src/shared/workflow.ts'

test('U160: navOf and atOf: each place there and back, a workflow with its block or without; a place kept before it had one', () => {
  const places: At[] = [{ kind: 'index' }, { kind: 'draft' }, { kind: 'run', id: 'r1' }, { kind: 'wf', sel: { id: 'ship', source: 'yours' } }, { kind: 'wf', sel: { id: 'ship', source: 'project', project: 'api' }, block: 'tests' }]
  for (const p of places) assert.deepEqual(JSON.parse(JSON.stringify(atOf(navOf(p)))), p)
  assert.equal(navOf(places[3]), 'wf:{"id":"ship","source":"yours"}', 'none: the same string as before')
  assert.deepEqual(atOf('wf:{"id":"ship","source":"yours"}'), places[3])
  assert.deepEqual(atOf('nonsense'), { kind: 'index' })
})

test('U160: editBlock: where a run failed, asks or is paused, while the file still has that block; changed since: said', () => {
  const text = '# Ship\nruns in: main\n\n## start\ninput: none\nnext: q\n\n## q\nask: Which first?\n- Dark → e\n- Light → e\n\n## e\nend: success\n'
  const { workflow } = parse(text, 'ship')
  const [a] = workflow.blocks.filter(b => b.kind === 'ask')
  const item = { ...workflow, source: 'yours' as const, problems: [], text }
  const run = (o: object) => ({ status: 'failed' as const, cur: a.id, flow: workflow, ...o })
  assert.deepEqual(editBlock(run({}), item), { block: a.id, changed: false })
  assert.deepEqual(editBlock(run({ status: 'waiting', cur: `${a.id}/inner` }), item), { block: a.id, changed: false }, 'in a called workflow: its call block')
  assert.deepEqual(editBlock(run({ flow: { ...workflow, name: 'Ship it' } }), item), { block: a.id, changed: true })
  assert.deepEqual([editBlock(run({ status: 'done' }), item), editBlock(run({ cur: 'gone' }), item), editBlock(run({}), undefined), editBlock(run({ cur: undefined }), item)], [undefined, undefined, undefined, undefined])
})
