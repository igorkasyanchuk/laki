// R373: this Mac offline (the rig's: while its file is there): a prompt waits and goes as the network is back; a turn that
// failed with nothing reachable gets one "continue" then, three in a row at most; a batch's step goes on, never failed
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { BotBatch, Tab } from '../src/shared/types.ts'
import { netFail, offlineSaid } from '../src/shared/netFail.ts'
import { tmp } from './tmp.ts'
import { fresh, sleep, until } from './helpers.ts'

test('R373: one test for a network failure: nothing reachable, or a connection that broke; a lock or a refusal by the server is neither', () => {
  for (const s of ['getaddrinfo ENOTFOUND api.anthropic.com', 'fatal: Could not resolve host: github.com', 'API Error: Unable to connect to API (EAI_AGAIN)', 'connect ENETUNREACH 1.2.3.4:443']) assert.ok(offlineSaid(s) && netFail(s), s)
  for (const s of ['read ECONNRESET', 'connect ECONNREFUSED 127.0.0.1:3000', 'fetch failed', 'Request timed out']) assert.ok(!offlineSaid(s) && netFail(s), s)
  for (const s of ['API Error: 529 Overloaded', "index.lock': File exists", 'HTTP 401']) assert.ok(!offlineSaid(s) && !netFail(s), s)
})

test("R373: three network failures in a row go on by themselves, the fourth is yours; a turn that ends well counts anew; an agent on this Mac's own model isn't held", async () => {
  const home = tmp({ after: (f?: unknown) => void process.on('exit', f as () => void) } as Parameters<typeof tmp>[0], 'offline-state') // till the end: the state is saved later
  mkdirSync(join(home, 'data'))
  Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data'), LAKI_TEST_PARENT: String(process.pid) }) // core reads them as it loads: never yours; a rig: no real network asked
  const core = await import('../src/daemon/core.ts')
  core.load()
  const { state } = core
  const { netFailed, netOk } = await import('../src/daemon/offline.ts')
  const tab = { id: 't1', workspace: 'w1', kind: 'agent', preset: 'claude', name: 'claude' } as Tab
  Object.assign(state, { settings: {}, tabs: [tab] })
  const fails = () => netFailed(tab, 'getaddrinfo ENOTFOUND api.anthropic.com', 'line')
  assert.deepEqual([fails(), fails(), fails(), fails()], [true, true, true, false])
  netOk('t1')
  assert.equal(fails(), true)
  assert.equal(netFailed({ ...tab, id: 't2' }, 'API Error: 529 Overloaded', 'line'), false)
  state.tabs = []
  state.settings = { env: { ANTHROPIC_BASE_URL: 'http://localhost:11434' } }
  assert.equal(netFailed({ ...tab, id: 't3' }, 'ENOTFOUND', 'line'), false)
})

const ONE = `# One

runs in: worktree · session: new

## start
input: task
next: build

## build
agent: claude
timeout: 1
> build it
next: done

## done
end: success
`

test('R373: offline: a prompt waits, a failed turn gets one continue as the network is back, and its batch step goes on', async t => {
  const file = join(tmp(t, 'offline'), 'off')
  const rig = await fresh(t, { env: { LAKI_OFFLINE_FILE: file, LAKI_OFFLINE_MS: '200', LAKI_BATCH_SWEEP_MS: '100', LAKI_BATCH_GOES_ON_MS: '500' } })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const open = async (name: string) => {
    const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    const tab = (await until(() => rig.tab(w.id), 'its agent')).id as string
    await until(async () => /> $/m.test(await rig.screen(tab)), 'its prompt')
    return { ws: w.id as string, tab }
  }
  const [a, b] = [await open('step'), await open('other')]
  const dir = join(rig.data, 'bots', bot.id, 'batches', 'net1')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const at = join(rig.data, 'bots', bot.id, 'batches.json')
  await rig.stop()
  writeFileSync(at, JSON.stringify([{ id: 'net1', bot: bot.id, project: p.id, title: 'Net', status: 'running', at: Date.now(), steps: [{ id: 'm1', phase: 'map', title: 'One', prompt: 'hush: x', outputPath: join(dir, 'm1.md'), status: 'running', began: true, at: Date.now(), workspaceId: a.ws, tabId: a.tab }, { id: 'r', phase: 'reduce', title: 'Sum', prompt: 'hush: r', outputPath: join(dir, 'r.md'), status: 'waiting' }] }]), { mode: 0o600 })
  await rig.start()
  const step = () => (JSON.parse(readFileSync(at, 'utf8')) as BotBatch[])[0].steps[0]
  const hook = (tab: string, state: string, payload: object) => rig.rpc('hook', { tab, state, payload })
  const fail = async (tab: string) => (await hook(tab, 'running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' }), await hook(tab, 'failed', { hook_event_name: 'StopFailure', error: 'unknown', last_assistant_message: 'API Error: Unable to connect to API (ENOTFOUND)' }))
  const said = async (tab: string) => (await rig.screen(tab)).split('answer: continue').length - 1
  await until(async () => (await rig.tab(a.ws))?.status === 'idle' && /> $/m.test(await rig.screen(a.tab)), 'back')

  writeFileSync(file, '')
  await fail(a.tab)
  await until(async () => (await rig.tab(a.ws)).offline, 'offline, said on its tab')
  await sleep(1500) // past the step's own GOES_ON: a network failure isn't its failure
  assert.deepEqual([step().status, await said(a.tab)], ['running', 0])
  const r = await rig.rpc('send', { target: b.tab, text: 'hello there' })
  assert.deepEqual([r.offline, r.queued], [true, 1])
  await sleep(500)
  assert.ok(!(await rig.screen(b.tab)).includes('answer: hello there'), 'it waits')
  // a workflow's new agent: its prompt waits too, and its minutes don't count meanwhile
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'one', text: ONE })
  const run = await rig.rpc('flowStart', { workflow: 'one', project: p.id, task: 'x' })
  await until(async () => (await rig.rpc('flowGet', { id: run.id })).wait?.queued, 'its prompt waits')
  await rig.rpc('flowTick', { now: Date.now() + 61_000 })
  assert.equal((await rig.rpc('flowGet', { id: run.id })).status, 'running')
  rmSync(file)
  await until(async () => (await rig.screen(b.tab)).includes('answer: hello there'), 'it goes by itself')
  await until(async () => (await said(a.tab)) === 1, 'one continue')
  await sleep(1000)
  assert.equal(await said(a.tab), 1)
  await until(() => step().status === 'done', 'its turn ended well: the step is done')
  assert.equal((await rig.tab(a.ws)).offline, undefined)
})
