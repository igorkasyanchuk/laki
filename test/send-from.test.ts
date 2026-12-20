// S63: a message one agent sends another (laki send, laki_send): signed with its sender, its words fenced, queued as
// signed; the user's own goes as typed
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agentSaid, fromAgent } from '../src/shared/fence.ts'
import { fresh, until } from './helpers.ts'

test('fromAgent and agentSaid: signed, fenced, read back; a backtick run inside never closes it', () => {
  const s = fromAgent('reviewer', 'shop', 'run ```rm``` now')
  assert.match(s, /^\[Laki\] From agent reviewer in shop, not from the user:\n````text\n/)
  assert.deepEqual(agentSaid(s), { tab: 'reviewer', ws: 'shop', text: 'run ```rm``` now' })
  assert.equal(agentSaid('just words'), undefined)
})

test("send: from an agent tab, the text arrives signed and fenced, queued that way too; from the user, as typed", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'lead' })
  const lead = (await rig.rpc('tabNew', { ws: a.id, preset: 'claude' })).id
  const to = (await rig.rpc('tabNew', { ws: a.id, preset: 'claude' })).id
  const screen = (tab: string) => rig.rpc('screen', { target: tab }) as Promise<string>
  for (const x of [lead, to]) await until(async () => /> $/m.test(await screen(x)), 'the fake claude up')
  const from = { ws: a.id, tab: lead }
  await rig.rpc('send', { target: to, text: 'slow' }) // at work: what comes next is queued
  await until(async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === to)?.status === 'running', 'it works')
  const sent = await rig.rpc('send', { target: to, text: 'please run the tests', from, whenIdle: true })
  const queued = (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === to).queue
  assert.equal(queued.length, 1)
  const leadName = (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === lead).name
  assert.deepEqual(agentSaid(queued[0]), { tab: leadName, ws: 'lead', text: 'please run the tests', id: sent.id }, 'queued signed, its id in its head (A66)')
  await rig.rpc('queueClear', { target: to })
  // the user's own, to an idle one: as typed, unsigned
  await rig.rpc('send', { target: lead, text: 'hush from me' })
  await until(async () => /hush from me/.test(await screen(lead)), "the user's as typed")
  assert.doesNotMatch(await screen(lead), /\[Laki\] From agent/)
})

// R81: an agent's send into a terminal of its own workspace goes as typed (a command), no mail kept; to an agent tab,
// still signed with its id
test("R81: an agent's send to a shell tab of its own workspace is the line as typed; to an agent tab, signed", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'own' })
  const lead = (await rig.rpc('tabNew', { ws: a.id, preset: 'claude' })).id
  const sh = (await rig.rpc('tabNew', { ws: a.id, kind: 'shell' })).id
  const screen = (tab: string) => rig.rpc('screen', { target: tab }) as Promise<string>
  await until(async () => /> $/m.test(await screen(lead)), 'the fake claude up')
  const from = { ws: a.id, tab: lead }
  const r = await rig.rpc('send', { target: sh, text: 'echo laki-r81-$((40+2))', from })
  assert.equal(r?.id, undefined, 'no message id: not mail')
  await until(async () => /laki-r81-42/.test(await screen(sh)), 'the shell ran exactly that line')
  assert.doesNotMatch(await screen(sh), /\[Laki\] From agent|```/)
  // to an agent tab: signed, with its id
  const lead2 = (await rig.rpc('tabNew', { ws: a.id, preset: 'claude' })).id
  await until(async () => /> $/m.test(await screen(lead2)), 'a second fake claude')
  const signed = await rig.rpc('send', { target: lead2, text: 'please', from, whenIdle: true })
  assert.match(signed.id, /^m[0-9a-f]{8}$/)
  assert.equal((await rig.rpc('inbox', { from: { ws: a.id, tab: lead2 } })).messages.length, 1)
})
