// a workspace made by hand handed to a lead (lead.ts wsLead: its ⋯, laki worker attach) or let go: from and fromTab as
// laki new sets them; its lead told once; refused: a lead under its own worker, one with a lead, a lead in itself, an agent
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, until } from './helpers.ts'

test('wsLead: attached (from, fromTab, its lead told), refused (a second lead, a cycle, itself, an agent), detached', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const mk = async (name: string) => (w => until(() => rig.tab(w.id), 'its agent').then(tab => ({ w, tab })))(await rig.rpc('wsNew', { project: p.id, preset: 'claude', name }))
  const [lead, mine, other] = [await mk('lead'), await mk('mine'), await mk('other')]
  await until(async () => (await rig.rpc('screen', { target: lead.tab.id })).includes('> '), 'its prompt')
  const wsOf = async (id: string) => (await rig.rpc('state')).workspaces.find((x: any) => x.id === id)
  // an agent: never, not even its own lead
  await assert.rejects(rig.rpc('wsLead', { ws: mine.w.id, lead: lead.tab.id, from: { ws: lead.w.id, tab: lead.tab.id } }), /hand a workspace to a lead/)
  assert.deepEqual(await rig.rpc('wsLead', { ws: mine.w.id, lead: lead.tab.id }), { ws: mine.w.id, lead: lead.tab.id })
  const w = await wsOf(mine.w.id)
  assert.equal(w.from, lead.w.id)
  assert.equal(w.fromTab, lead.tab.id)
  await until(async () => (await rig.rpc('screen', { target: lead.tab.id })).includes('joined your workers'), 'the lead told')
  // refused
  await assert.rejects(rig.rpc('wsLead', { ws: mine.w.id, lead: other.tab.id }), /already a worker of/)
  await assert.rejects(rig.rpc('wsLead', { ws: lead.w.id, lead: mine.tab.id }), /its own worker's worker/)
  await assert.rejects(rig.rpc('wsLead', { ws: other.w.id, lead: other.tab.id }), /a lead is in another workspace/)
  // a chain: other under mine (a worker of lead), then lead under other: a cycle two down
  await rig.rpc('wsLead', { ws: other.w.id, lead: mine.tab.id })
  await assert.rejects(rig.rpc('wsLead', { ws: lead.w.id, lead: other.tab.id }), /its own worker's worker/)
  // detached
  await rig.rpc('wsLead', { ws: mine.w.id, lead: null })
  const d = await wsOf(mine.w.id)
  assert.ok(!d.from && !d.fromTab)
  await assert.rejects(rig.rpc('wsLead', { ws: mine.w.id }), /has no lead/)
  // its lead's tab closed: free to join another
  await rig.rpc('tabClose', { id: mine.tab.id })
  await rig.rpc('wsLead', { ws: other.w.id, lead: lead.tab.id })
  assert.equal((await wsOf(other.w.id)).fromTab, lead.tab.id)
})
