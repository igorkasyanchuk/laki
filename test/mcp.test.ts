// laki mcp, live (src/cli/mcp.ts watch): notifications/tools/list_changed as an extension's tools come or go, and
// resources/subscribe: notifications/resources/updated as a subscribed workspace's plan changes, none after
// unsubscribe; memory can't be subscribed to. Over stdio, a look every LAKI_MCP_WATCH_MS
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

type Rig = Awaited<ReturnType<typeof fresh>>
function client(rig: Rig, t: { after: (f: () => void) => void }) {
  const p = rig.cliProc('mcp')
  t.after(() => p.kill())
  const got: any[] = []
  createInterface({ input: p.stdout }).on('line', l => got.push(JSON.parse(l)))
  const send = (o: object) => p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...o })}\n`)
  const answer = (id: unknown) => until(async () => got.find(m => m.id === id && !m.method), `the answer to ${id}`, 15000)
  const said = (method: string) => got.filter(m => m.method === method)
  return { got, send, answer, said }
}

test('laki mcp tells its client: tools/list_changed as an extension with a tool turns on and off; resources/updated as a subscribed plan changes, none once unsubscribed', async t => {
  const rig = await fresh(t)
  rig.env.LAKI_MCP_WATCH_MS = '300'
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'todo Read;Fix;Test' })
  const agent = async () => (await rig.rpc('state')).tabs.find((x: { workspace: string; kind: string }) => x.workspace === ws.id && x.kind === 'agent')
  await until(async () => (await agent())?.plan?.items.length === 3, 'its plan')
  const c = client(rig, t)
  c.send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
  const init = await c.answer(0)
  assert.deepEqual(init.result.capabilities.tools, { listChanged: true })
  assert.deepEqual(init.result.capabilities.resources, { subscribe: true })
  c.send({ id: 1, method: 'tools/list' })
  assert.ok(!(await c.answer(1)).result.tools.some((x: { name: string }) => x.name.startsWith('ext_')))

  // an extension with a tool, on: the list changed
  mkdirSync(join(rig.data, 'widgets', 'g'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'g', 'widget.json'), JSON.stringify({ name: 'G', actions: { echo: { run: 'echo hi', tool: { description: 'Echo it', ask: 'never' } } } }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'g', on: true })
  await until(async () => c.said('notifications/tools/list_changed').length === 1, 'tools/list_changed', 15000)
  c.send({ id: 2, method: 'tools/list' })
  assert.ok((await c.answer(2)).result.tools.some((x: { name: string }) => x.name === 'ext_g_echo'))
  await rig.rpc('widgetSet', { id: 'g', on: false })
  await until(async () => c.said('notifications/tools/list_changed').length === 2, 'off: changed again', 15000)

  // a workspace's plan, subscribed: its change told; memory can't be
  const uri = `laki://ws/${ws.id}/plan`
  c.send({ id: 3, method: 'resources/subscribe', params: { uri } })
  assert.deepEqual((await c.answer(3)).result, {})
  c.send({ id: 4, method: 'resources/subscribe', params: { uri: `laki://project/${p.id}/memory` } })
  assert.match((await c.answer(4)).error.message, /no updates for/)
  c.send({ id: 41, method: 'resources/subscribe', params: { uri: 'laki://ws/nope/plan' } })
  assert.match((await c.answer(41)).error.message, /no workspace nope/)
  await sleep(700) // a look or two: nothing changed, nothing said
  assert.equal(c.said('notifications/resources/updated').length, 0)
  await rig.rpc('send', { target: (await agent()).id, text: 'todo! Read;Fix' })
  const up = await until(async () => c.said('notifications/resources/updated')[0], 'resources/updated', 15000)
  assert.deepEqual(up.params, { uri })
  c.send({ id: 5, method: 'resources/read', params: { uri } })
  assert.match((await c.answer(5)).result.contents[0].text, /- \[.\] Fix/)
  // unsubscribed: no more
  c.send({ id: 6, method: 'resources/unsubscribe', params: { uri } })
  await c.answer(6)
  const n = c.said('notifications/resources/updated').length
  await rig.rpc('send', { target: (await agent()).id, text: 'todo! One;Two;Three;Four' })
  await until(async () => (await agent())?.plan?.items.length === 4, 'the plan changed again')
  await sleep(700)
  assert.equal(c.said('notifications/resources/updated').length, n)
})
