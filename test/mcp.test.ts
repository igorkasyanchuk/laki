// laki mcp, live (src/cli/mcp.ts watch): notifications/tools/list_changed as an extension's tools come or go, and
// resources/subscribe: notifications/resources/updated as a subscribed workspace's plan changes, none after
// unsubscribe; memory can't be subscribed to. Over stdio: the extensions' tools by a look every LAKI_MCP_WATCH_MS, the
// resources by the daemon's viewTick (told within 500 ms with no looks at all)
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { sleep, until, fresh, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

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
  const rig = await world(t)
  rig.env.LAKI_MCP_WATCH_MS = '300'
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { todoNudge: false }) // its open to-dos: no turn of Laki's beside these (nudge.test.ts)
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
  await rig.rpc('send', { target: (await agent()).id, text: 'todo One;Two;Three;Four' }) // not todo!: a list all done goes as its turn ends, 0.3 s on, before a busy Mac looks
  await until(async () => (await agent())?.plan?.items.length === 4, 'the plan changed again')
  await sleep(700)
  assert.equal(c.said('notifications/resources/updated').length, n)
})

test('laki mcp: a subscribed plan is told as it changes, by the daemon (viewTick), not by a look every few seconds', async t => {
  const rig = await world(t)
  rig.env.LAKI_MCP_WATCH_MS = '600000' // no looks: only viewTick can tell it
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { todoNudge: false }) // its open to-dos: no turn of Laki's beside these (nudge.test.ts)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'todo Read;Fix;Test' })
  const agent = async () => (await rig.rpc('state')).tabs.find((x: { workspace: string; kind: string }) => x.workspace === ws.id && x.kind === 'agent')
  await until(async () => (await agent())?.plan?.items.length === 3, 'its plan')
  assert.equal(typeof (await rig.rpc('viewTick', { after: -1, wait: 20 })).seq, 'number') // an after that isn't now's: answered at once
  const c = client(rig, t)
  c.send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
  await c.answer(0)
  const uri = `laki://ws/${ws.id}/plan`
  c.send({ id: 1, method: 'resources/subscribe', params: { uri } })
  await c.answer(1)
  await sleep(500) // its first viewTick answered, the next one waiting
  await rig.rpc('send', { target: (await agent()).id, text: 'todo! Read;Fix' })
  await until(async () => (await agent())?.plan?.items.length === 2, 'the plan changed', 15000)
  const at = Date.now()
  await until(async () => c.said('notifications/resources/updated')[0], 'resources/updated', 5000)
  assert.ok(Date.now() - at < 500, `told in ${Date.now() - at} ms`)
})

test("laki mcp: a subscribed diff is told of an edit that keeps its numbers (the stat's fp), not only of one that moves them", async t => {
  const rig = await fresh(t)
  rig.env.LAKI_MCP_WATCH_MS = '300'
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await rig.rpc('settingsSet', { diffStat: true }) // every workspace's stat kept, no window needed
  const stat = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)?.stat
  assert.equal((await rig.rpc('wsStat', { ws: ws.id, fresh: true })).fp, undefined, 'a clean one has none')
  writeFileSync(join(ws.path, 'a.txt'), 'one\n')
  const was = await until(async () => (await stat())?.fp, 'its stat, with a mark')
  const c = client(rig, t)
  c.send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
  await c.answer(0)
  c.send({ id: 1, method: 'resources/subscribe', params: { uri: `laki://ws/${ws.id}/diff` } })
  await c.answer(1)
  await sleep(800) // its first look taken: what the diff was
  assert.equal(c.said('notifications/resources/updated').length, 0)
  writeFileSync(join(ws.path, 'a.txt'), 'two\n') // the same lines, files and size
  await until(async () => c.said('notifications/resources/updated')[0], 'resources/updated', 15000)
  const now = await stat()
  assert.notEqual(now.fp, was)
  assert.deepEqual([now.add, now.del, now.files], [1, 0, 1])
})

// A72: laki://ws/<id>/shared is listed, and told as its board changes (a set moves the daemon's viewTick), never as its diff does
test('laki mcp: a subscribed shared board is told after a set, not after a file edit alone', async t => {
  const rig = await fresh(t)
  rig.env.LAKI_MCP_WATCH_MS = '600000' // no looks: only viewTick can tell it
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await rig.rpc('settingsSet', { diffStat: true })
  const c = client(rig, t)
  c.send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
  await c.answer(0)
  c.send({ id: 1, method: 'resources/list' })
  const uri = `laki://ws/${ws.id}/shared`
  assert.ok((await c.answer(1)).result.resources.some((r: { uri: string }) => r.uri === uri), 'listed')
  c.send({ id: 2, method: 'resources/subscribe', params: { uri } })
  assert.deepEqual((await c.answer(2)).result, {})
  await sleep(500) // its first viewTick answered, the next one waiting
  writeFileSync(join(ws.path, 'a.txt'), 'one\n') // the diff moves, the board doesn't
  await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)?.stat?.add === 1, 'its diff changed')
  await sleep(800)
  assert.equal(c.said('notifications/resources/updated').length, 0, 'a file edit alone: nothing')
  await rig.rpc('shared', { ws: ws.id, op: 'set', key: 'api', value: 'v2' })
  const up = await until(async () => c.said('notifications/resources/updated')[0], 'resources/updated', 5000)
  assert.deepEqual(up.params, { uri })
})

// A74: a tool that waits on the user (laki_show here) hears notifications/progress while it waits, as laki_wait does
test('laki mcp: laki_show with a progressToken hears progress while its window waits, none after its answer', async t => {
  const rig = await fresh(t)
  rig.env.LAKI_MCP_PROGRESS_MS = '200'
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const app = await rig.connect()
  t.after(() => app.close())
  const c = client(rig, t)
  c.send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
  await c.answer(0)
  c.send({ id: 9, method: 'tools/call', params: { name: 'laki_more', arguments: { group: 'sessions' } } })
  await c.answer(9)
  c.send({ id: 1, method: 'tools/call', params: { name: 'laki_show', arguments: { title: 'Which one?', body: 'Pick the layout.', choices: ['A', 'B'] }, _meta: { progressToken: 's1' } } })
  const shown = await until(() => app.events.find((e: any) => e.ev === 'popup' && e.title === 'Which one?'), 'its window')
  await until(async () => c.said('notifications/progress').length >= 1, 'progress while it waits', 5000)
  assert.ok(c.said('notifications/progress').every((m: any) => m.params.progressToken === 's1'))
  await rig.rpc('alertAnswer', { id: shown.id, choice: 'B' })
  assert.match(JSON.stringify((await c.answer(1)).result), /B/)
  const n = c.said('notifications/progress').length
  await sleep(500)
  assert.equal(c.said('notifications/progress').length, n, 'none after its answer')
})

// tools/call: a read tool's object is structuredContent beside its text (laki_state, laki_wait); a slow tool called with a
// progressToken hears notifications/progress until it answers, none after; without one, none
test('laki mcp: structuredContent for a read; notifications/progress for a slow call with a progressToken, none without', async t => {
  const rig = await world(t)
  rig.env.LAKI_MCP_PROGRESS_MS = '200'
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'work' } })
  const c = client(rig, t)
  c.send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
  await c.answer(0)
  c.send({ id: 1, method: 'tools/call', params: { name: 'laki_state', arguments: {} } })
  const st = (await c.answer(1)).result
  assert.ok(st.structuredContent && !Array.isArray(st.structuredContent), 'an object')
  assert.deepEqual(JSON.parse(st.content[0].text), st.structuredContent, 'the same as its text')
  c.send({ id: 2, method: 'tools/call', params: { name: 'laki_wait', arguments: { targets: [ws.id], minutes: 0.02 }, _meta: { progressToken: 'w1' } } })
  const w = (await c.answer(2)).result
  assert.equal(w.structuredContent.timedOut, true)
  const heard = c.said('notifications/progress')
  assert.ok(heard.length >= 2, `${heard.length} progress notes`)
  assert.ok(heard.every((m: any, i: number) => m.params.progressToken === 'w1' && m.params.progress === i + 1), 'its token, rising')
  const n = heard.length
  c.send({ id: 3, method: 'tools/call', params: { name: 'laki_wait', arguments: { targets: [ws.id], minutes: 0.02 } } })
  await c.answer(3)
  await sleep(400)
  assert.equal(c.said('notifications/progress').length, n, 'none without a progressToken, none after an answer')
  c.send({ id: 4, method: 'tools/call', params: { name: 'laki_diff', arguments: { ws: ws.id } } })
  assert.equal((await c.answer(4)).result.structuredContent, undefined, 'a text answer: text only')

  // A35, A38: its table, one file's, a big one's start, and the added lines no test ran; as the CLI's
  let id = 10
  const diff = async (args: object) => (c.send({ id: ++id, method: 'tools/call', params: { name: 'laki_diff', arguments: { ws: ws.id, ...args } } }), (await c.answer(id)).result.content[0].text as string)
  mkdirSync(join(ws.path, 'src'), { recursive: true })
  writeFileSync(join(ws.path, 'src/cart.ts'), 'a\nb\nc\nd\n')
  writeFileSync(join(ws.path, 'big.txt'), 'a line of it\n'.repeat(9000))
  assert.match(await diff({ stat: true }), /^A  src\/cart\.ts  \+4 −0$/m)
  const all = await diff({})
  assert.match(all, /files? changed, .*\n\nShowing 60 KB of 1\d\d KB — call laki_diff with path to inspect a specific file\.\n\ndiff --git /)
  const one = await diff({ path: 'src/cart.ts' })
  assert.ok(/\+d$/m.test(one) && !one.includes('big.txt'), one)
  assert.match(await diff({ path: '../x' }), /a file of the workspace/)
  assert.match(await diff({ untested: true }), /^No coverage report here/)
  mkdirSync(join(ws.path, 'coverage'), { recursive: true })
  writeFileSync(join(ws.path, 'coverage/lcov.info'), 'SF:src/cart.ts\nDA:1,1\nDA:2,1\nDA:3,0\nDA:4,0\nend_of_record\n')
  assert.match(await diff({ untested: true }), /^src\/cart\.ts: 2\/4 covered, untested 3-4$/m)
  assert.match((await rig.cli('diff', ws.id, '--untested')).out, /^src\/cart\.ts: 2\/4 covered, untested 3-4$/m)
  assert.match((await rig.cli('diff', ws.id, '--stat')).out, /files? changed/)
  const cli = (await rig.cli('diff', ws.id, '--', 'src/cart.ts')).out
  assert.ok(/\+d$/m.test(cli) && !cli.includes('big.txt'))
  utimesSync(join(ws.path, 'src/cart.ts'), new Date(), new Date(Date.now() + 5000))
  assert.match(await diff({ untested: true }), /^coverage\/lcov\.info is older than the latest edit of src\/cart\.ts/)
})

test('A5: laki mcp tells tools/list_changed by the daemon (viewTick on tools), with no look between; completion/complete fills a template\'s {id} and a prompt\'s arguments', async t => {
  const rig = await world(t)
  rig.env.LAKI_MCP_WATCH_MS = '600000' // no looks: only the daemon's tick can tell it
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await rig.rpc('settingsSet', { templates: [{ name: 'Fix', text: 'Fix {{prompt}} in {{project}} on {{branch}}' }] })
  const c = client(rig, t)
  c.send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
  assert.deepEqual((await c.answer(0)).result.capabilities.completions, {})
  c.send({ id: 1, method: 'tools/list' })
  await c.answer(1)
  await sleep(500) // its first tick answered, the next one waiting
  mkdirSync(join(rig.data, 'widgets', 'h'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'h', 'widget.json'), JSON.stringify({ name: 'H', actions: { echo: { run: 'echo hi', tool: { description: 'Echo it', ask: 'never' } } } }))
  await rig.rpc('widgetReload')
  const at = Date.now()
  await rig.rpc('widgetSet', { id: 'h', on: true })
  await until(async () => c.said('notifications/tools/list_changed').length === 1, 'tools/list_changed', 5000)
  assert.ok(Date.now() - at < 2000, `told in ${Date.now() - at} ms`)
  await rig.rpc('widgetSet', { id: 'h', on: false })

  c.send({ id: 2, method: 'completion/complete', params: { ref: { type: 'ref/resource', uri: 'laki://ws/{id}/diff' }, argument: { name: 'id', value: ws.id.slice(0, 3) } } })
  assert.ok((await c.answer(2)).result.completion.values.includes(ws.id))
  c.send({ id: 3, method: 'completion/complete', params: { ref: { type: 'ref/resource', uri: 'laki://project/{id}/memory' }, argument: { name: 'id', value: '' } } })
  assert.ok((await c.answer(3)).result.completion.values.includes(p.id))
  c.send({ id: 4, method: 'completion/complete', params: { ref: { type: 'ref/prompt', name: 'Fix' }, argument: { name: 'branch', value: '' } } })
  assert.ok((await c.answer(4)).result.completion.values.includes(ws.branch))
  c.send({ id: 5, method: 'completion/complete', params: { ref: { type: 'ref/resource', uri: 'laki://ws/{id}/plan' }, argument: { name: 'id', value: 'zzz-none' } } })
  assert.deepEqual((await c.answer(5)).result.completion, { values: [], total: 0, hasMore: false })
})

// A28: specs and text artifacts as resources: listed, completed, read through their own gates, and told once as they change
test('laki mcp: a spec and an artifact as resources: read, subscribed to (one update for an edit), refused outside, binary or too big', async t => {
  const rig = await world(t)
  rig.env.LAKI_MCP_WATCH_MS = '300'
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  await rig.rpc('settingsSet', { specs: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'arts' })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'others' })
  const plan = await rig.rpc('planNew', { project: p.id, kind: 'spec', title: 'Login page', text: 'Make it blue' })
  await rig.rpc('planNew', { project: p.id, kind: 'brainstorm', title: 'Login page', text: 'Ideas' }) // the same slug: the spec is the one read
  const dir = (w: { id: string }): Promise<string> => until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).storage, 'its storage folder')
  const at = await dir(ws)
  mkdirSync(join(at, 'reports'), { recursive: true })
  mkdirSync(join(at, '.laki-secrets'), { recursive: true })
  writeFileSync(join(at, 'reports', 'my report.md'), '# One\n')
  writeFileSync(join(at, 'pic.png'), Buffer.from([0x89, 0x50, 0, 1]))
  writeFileSync(join(at, 'big.txt'), 'x'.repeat((256 << 10) + 1))
  writeFileSync(join(at, '.laki-secrets', 'key.txt'), 'fake-secret')
  symlinkSync(rig.repo, join(at, 'out'))
  mkdirSync(await dir(other), { recursive: true })
  writeFileSync(join(await dir(other), 'mine.md'), 'not yours')
  await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id).artifacts > 0, 'its artifacts counted', 20000)

  const c = client(rig, t)
  let n = 0
  const ask = async (method: string, params: object) => (c.send({ id: ++n, method, params }), c.answer(n))
  await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {} })
  const spec = `laki://project/${p.id}/spec/${plan.slug}`
  const art = `laki://ws/${ws.id}/artifact/reports%2Fmy%20report.md`
  const uris = (await ask('resources/list', {})).result.resources.map((r: any) => r.uri)
  assert.ok(uris.includes(spec) && uris.includes(art), uris.join(' '))
  assert.ok(!uris.some((u: string) => /pic\.png|big\.txt|secrets|key\.txt/.test(u)), uris.join(' '))
  assert.equal(uris.filter((u: string) => u === spec).length, 1)
  assert.match((await ask('resources/read', { uri: spec })).result.contents[0].text, /Make it blue/)
  assert.deepEqual((await ask('resources/read', { uri: art })).result.contents, [{ uri: art, mimeType: 'text/markdown', text: '# One\n' }])
  const no = async (uri: string, why: RegExp) => assert.match((await ask('resources/read', { uri })).error.message, why, uri)
  await no(`laki://ws/${ws.id}/artifact/pic.png`, /not text/)
  await no(`laki://ws/${ws.id}/artifact/big.txt`, /over 256 KB/)
  for (const bad of ['..%2F..%2Fsettings.json', 'reports%2F..%2F..%2F..%2Fstate.json', '.laki-secrets%2Fkey.txt', 'out%2FREADME.md', '..']) await no(`laki://ws/${ws.id}/artifact/${bad}`, /not one of its artifacts|a link/)
  for (const bad of ['..', '..%2F..', 'nope']) await no(`laki://project/${p.id}/spec/${bad}`, /no spec/)
  await no(`laki://ws/${ws.id}/artifact/%E0%A4%A`, /no resource/)

  // completions: its slugs, its artifacts of the workspace filled in before
  const done = async (uri: string, name: string, value: string, args?: object) => (await ask('completion/complete', { ref: { type: 'ref/resource', uri }, argument: { name, value }, ...(args && { context: { arguments: args } }) })).result.completion.values
  assert.deepEqual(await done('laki://project/{id}/spec/{slug}', 'slug', 'log'), [plan.slug])
  assert.deepEqual(await done('laki://ws/{id}/artifact/{name}', 'name', 'rep', { id: ws.id }), ['reports/my report.md'])
  assert.deepEqual(await done('laki://ws/{id}/artifact/{name}', 'name', 'rep', { id: other.id }), [])

  // subscribed: a burst of saves is one update, each its own; then none once let go
  for (const uri of [spec, art]) assert.deepEqual((await ask('resources/subscribe', { uri })).result, {})
  assert.match((await ask('resources/subscribe', { uri: `laki://ws/${ws.id}/artifact/nope.md` })).error.message, /not one of its artifacts/)
  for (const x of ['Two', 'Three is longer']) writeFileSync(join(at, 'reports', 'my report.md'), `# ${x}\n`)
  const told = () => c.said('notifications/resources/updated').map(m => m.params.uri)
  await until(async () => told().length, 'resources/updated', 15000)
  await sleep(900)
  assert.deepEqual(told(), [art])
  writeFileSync(join(plan.path, 'README.md'), '# Login page\n\nMake it green\n')
  await until(async () => told().length === 2, "the spec's", 15000)
  assert.equal(told()[1], spec)
  // one of a workspace that's gone since: the others still told
  const third = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'third' })
  mkdirSync(await dir(third), { recursive: true })
  writeFileSync(join(await dir(third), 'x.md'), 'x')
  const lost = `laki://ws/${third.id}/artifact/x.md`
  assert.deepEqual((await ask('resources/subscribe', { uri: lost })).result, {})
  await rig.rpc('wsRm', { id: third.id, allowLose: true })
  await sleep(700)
  writeFileSync(join(at, 'reports', 'my report.md'), '# Again, with more\n')
  await until(async () => told().filter(u => u === art).length === 2, 'told past the gone one', 15000)
  for (const uri of [spec, art, lost]) await ask('resources/unsubscribe', { uri })
  const seen = told().length
  writeFileSync(join(at, 'reports', 'my report.md'), '# Four\n')
  await sleep(900)
  assert.equal(told().length, seen)

  // an agent's: its own workspace's artifacts only, its own project's specs
  rig.env.LAKI_WORKSPACE = other.id
  const a = client(rig, t)
  a.send({ id: 1, method: 'resources/read', params: { uri: art } })
  a.send({ id: 2, method: 'resources/list' })
  const mine = (await a.answer(2)).result.resources.map((r: any) => r.uri)
  assert.ok(!mine.some((u: string) => u.startsWith(`laki://ws/${ws.id}/`)), mine.join(' '))
  assert.ok(mine.includes(spec))
})

// a daemon too busy to answer the ping in 1.5 s (a loaded Mac) just as it says something changed: the look that found nobody
// home is taken again, not the change lost till the next one
test('laki mcp: a change told while the daemon is slow to answer is still told: the tools, and a subscribed plan', async t => {
  const rig = await world(t)
  const info = JSON.parse(readFileSync(join(rig.data, 'daemon.json'), 'utf8'))
  let stall = 0 // pings still to hold past their limit
  const relay = createServer((q, r) => {
    const got: Buffer[] = []
    q.on('data', d => got.push(d)).on('end', () => {
      const body = Buffer.concat(got)
      if (JSON.parse(String(body)).method === 'ping' && stall > 0) return void (stall--, setTimeout(() => r.destroy(), 2000))
      request({ host: '127.0.0.1', port: info.port, path: q.url, method: q.method, headers: { ...q.headers, host: `127.0.0.1:${info.port}` } }, a => (r.writeHead(a.statusCode!, a.headers), a.pipe(r))).on('error', () => r.destroy()).end(body)
    })
  })
  await new Promise<void>(ok => relay.listen(0, '127.0.0.1', ok))
  t.after(() => (relay.closeAllConnections(), relay.close()))
  const home = mkdtempSync(join(tmpdir(), 'laki-mcp-'))
  writeFileSync(join(home, 'daemon.json'), JSON.stringify({ ...info, port: (relay.address() as AddressInfo).port }), { mode: 0o600 })
  Object.assign(rig.env, { LAKI_MCP_WATCH_MS: '300', LAKI_HOME: home })
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { todoNudge: false })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'todo Read;Fix;Test' })
  const agent = async () => (await rig.rpc('state')).tabs.find((x: { workspace: string; kind: string }) => x.workspace === ws.id && x.kind === 'agent')
  await until(async () => (await agent())?.plan?.items.length === 3, 'its plan')
  const c = client(rig, t)
  c.send({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
  await c.answer(0)
  await sleep(1000) // its first tick answered, the next one waiting
  mkdirSync(join(rig.data, 'widgets', 'slow'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'slow', 'widget.json'), JSON.stringify({ name: 'S', actions: { echo: { run: 'echo hi', tool: { description: 'Echo it', ask: 'never' } } } }))
  await rig.rpc('widgetReload')
  stall = 1
  await rig.rpc('widgetSet', { id: 'slow', on: true })
  await until(async () => c.said('notifications/tools/list_changed').length === 1, 'the tools told', 8000)
  await rig.rpc('widgetSet', { id: 'slow', on: false })
  await until(async () => c.said('notifications/tools/list_changed').length === 2, 'and off', 8000)

  const uri = `laki://ws/${ws.id}/plan`
  c.send({ id: 1, method: 'resources/subscribe', params: { uri } })
  await c.answer(1)
  await sleep(1500) // settled: the view's next move is the plan's
  stall = 2 // the look's, then the next wait's own
  await rig.rpc('send', { target: (await agent()).id, text: 'todo! Read;Fix' })
  assert.deepEqual((await until(async () => c.said('notifications/resources/updated')[0], 'the plan told', 8000)).params, { uri })
})
