// A64: a family (a lead and the workers it started) messages within it without a card; another lead's workspace still
// asks the user (no window open: refused); the project's switch makes a family ask too
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('a worker messages its lead and a sibling unasked; another family is refused with no window; teamMessages ask', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const lead = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lead' })
  const w1 = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'w1', from: lead.id })
  const w2 = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'w2', from: lead.id })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'other' })
  const [tl, t1, t2] = [await until(() => rig.tab(lead.id), 'lead'), await until(() => rig.tab(w1.id), 'w1'), await until(() => rig.tab(w2.id), 'w2')]
  await until(() => rig.tab(other.id), 'other')
  const from = { ws: w1.id, tab: t1.id }
  await rig.rpc('send', { target: lead.id, text: 'done with the parser', from })
  await rig.rpc('send', { target: w2.id, text: 'the parser is in', from })
  await rig.rpc('send', { target: w1.id, text: 'thanks', from: { ws: w2.id, tab: t2.id } })
  await rig.rpc('send', { target: w2.id, text: 'go on', from: { ws: lead.id, tab: tl.id } })
  await assert.rejects(rig.rpc('send', { target: other.id, text: 'hello', from }), /other is another workspace: the user allows that in Laki's window, and it isn't open/)
  // the project's switch off: the family asks too
  await rig.rpc('projectSet', { id: p.id, teamMessages: 'ask' })
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === p.id).teamMessages, 'ask')
  await assert.rejects(rig.rpc('send', { target: w2.id, text: 'again', from }), /w2 is another workspace/)
  await rig.rpc('send', { target: w1.id, text: 'a lead to its worker: never asked', from: { ws: lead.id, tab: tl.id } })
  await rig.rpc('projectSet', { id: p.id, teamMessages: 'family' })
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === p.id).teamMessages, undefined)
  await rig.rpc('send', { target: w2.id, text: 'again', from })
})
