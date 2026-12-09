// laki mcp's elicitation (src/cli/mcp.ts elicit): a tool that deletes or overwrites, called outside a Laki tab by a client
// that declared elicitation, is put to the user in that client first; the daemon is called only on accept (decline and
// no answer: nothing done). A client without it, a call that only adds, and a tab's agent: as before, no question
import assert from 'node:assert/strict'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

type Rig = Awaited<ReturnType<typeof fresh>>
// a fake MCP client over stdio: what it got, in order; its questions (elicitation/create) by their turn
function client(rig: Rig, t: { after: (f: () => void) => void }, caps: object = { elicitation: {} }) {
  const p = rig.cliProc('mcp', '--all') // laki_reminder: the schedule group's, listed
  t.after(() => p.kill()) // a failed step leaves none running
  const got: any[] = []
  createInterface({ input: p.stdout }).on('line', l => got.push(JSON.parse(l)))
  const send = (o: object) => p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...o })}\n`)
  const answer = (id: unknown) => until(async () => got.find(m => m.id === id && !m.method), `the answer to ${id}`, 15000)
  const asked = (n: number) => until(async () => got.filter(m => m.method === 'elicitation/create')[n], `elicitation ${n + 1}`, 15000)
  send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: caps } })
  return { got, send, answer, asked, end: () => p.stdin.end() }
}
const reminders = async (rig: Rig) => ((await rig.rpc('state')).reminders ?? []).map((r: any) => r.id)
const rm = (id: number, reminder: string) => ({ id, method: 'tools/call', params: { name: 'laki_reminder', arguments: { act: 'rm', id: reminder } } })
const add = (id: number) => ({ id, method: 'tools/call', params: { name: 'laki_reminder', arguments: { act: 'add', text: 'later', at: 'in 2h' } } })

test('mcp elicitation: a delete outside a tab asks the client first; the daemon only on accept; decline and no answer do nothing', async t => {
  const rig = await fresh(t)
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  rig.env.LAKI_ELICIT_MS = '800'
  const [r1, r2] = [(await rig.rpc('reminderAdd', { at: 'in 2h', text: 'one' })).id, (await rig.rpc('reminderAdd', { at: 'in 3h', text: 'two' })).id]
  const c = client(rig, t)
  await c.answer(0)

  // decline: nothing
  c.send(rm(1, r1))
  const e1 = await c.asked(0)
  assert.equal(e1.params.message, `Reminders (rm ${r1}) deletes or overwrites what's there: allow it?`)
  assert.deepEqual(e1.params.requestedSchema.required, ['allow'])
  c.send({ id: e1.id, result: { action: 'decline' } })
  const a1 = (await c.answer(1)).result
  assert.equal(a1.isError, true)
  assert.match(a1.content[0].text, /the user said no: nothing was done/)
  assert.deepEqual(await reminders(rig), [r1, r2])

  // the client couldn't ask (an error reply): said so, nothing done
  c.send(rm(11, r1))
  const e0 = await c.asked(1)
  c.send({ id: e0.id, error: { code: -32601, message: 'no form here' } })
  assert.match((await c.answer(11)).result.content[0].text, /the client couldn't ask the user: nothing was done/)
  assert.deepEqual(await reminders(rig), [r1, r2])

  // never answered: a no once ELICIT_MS passes, the client told its question is over; a late yes changes nothing
  c.send(rm(2, r1))
  const e2 = await c.asked(2)
  assert.match((await c.answer(2)).result.content[0].text, /no answer from the user: nothing was done/)
  assert.ok(c.got.some(m => m.method === 'notifications/cancelled' && m.params.requestId === e2.id))
  c.send({ id: e2.id, result: { action: 'accept', content: { allow: true } } })
  assert.deepEqual(await reminders(rig), [r1, r2])

  // accept: removed, only now
  c.send(rm(3, r1))
  const e3 = await c.asked(3)
  assert.deepEqual(await reminders(rig), [r1, r2], 'nothing removed while it asks')
  c.send({ id: e3.id, result: { action: 'accept', content: { allow: true } } })
  assert.ok(!(await c.answer(3)).result.isError)
  assert.deepEqual(await reminders(rig), [r2])

  // only adding: no question
  c.send(add(4))
  assert.ok(!(await c.answer(4)).result.isError)
  assert.equal((await reminders(rig)).length, 2)
  assert.equal(c.got.filter(m => m.method === 'elicitation/create').length, 4)
  c.end()

  // a client that didn't declare elicitation: as before, no question
  const d = client(rig, t, {})
  await d.answer(0)
  d.send(rm(1, r2))
  assert.ok(!(await d.answer(1)).result.isError)
  assert.equal((await reminders(rig)).includes(r2), false)
  assert.ok(!d.got.some(m => m.method === 'elicitation/create'))
  d.end()

  // a Laki tab's agent: never asked here (Laki's own gates and asks)
  const r3 = (await rig.rpc('reminderAdd', { at: 'in 4h', text: 'three' })).id
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'agent' })
  rig.env.LAKI_TAB = (await rig.tab(ws.id, 'shell')).id
  rig.env.LAKI_WORKSPACE = ws.id
  const a = client(rig, t)
  await a.answer(0)
  a.send(rm(1, r3))
  await a.answer(1)
  assert.ok(!a.got.some(m => m.method === 'elicitation/create'))
  a.end()
})
