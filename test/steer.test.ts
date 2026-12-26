import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sleep, until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

test("send into the running turn: the user's own follow-up types in now, Laki's own and a queue's wait; a profile turns it off", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'slow one', noSetup: true })
  const tab = await until(async () => ((x: any) => x?.status === 'running' && x)(await rig.tab(w.id, 'claude')), 'at work')
  // steer (the app's Send later, Reader, reply): typed into the running turn, no queue
  assert.deepEqual(await rig.rpc('send', { target: tab.id, text: 'also check the footer', whenIdle: true, steer: true }), { tab: tab.id, sent: true, steered: true })
  await until(async () => (await rig.screen(tab.id)).includes('also check the footer'), 'typed in')
  // without it (PR fixes, workflows, laki ask): queued, as before; R165: that one holds none of yours back
  assert.deepEqual(await rig.rpc('send', { target: tab.id, text: 'next task', whenIdle: true }), { tab: tab.id, queued: 1 })
  assert.deepEqual(await rig.rpc('send', { target: tab.id, text: 'and this', whenIdle: true, steer: true }), { tab: tab.id, sent: true, steered: true })
  // five at once: each typed once, in order, the turn never stopped
  const five = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'].map(x => `also say ${x}.`)
  assert.deepEqual((await Promise.all(five.map(text => rig.rpc('send', { target: tab.id, text, whenIdle: true, steer: true })))).map((r: any) => r.steered), five.map(() => true))
  await until(async () => (await rig.screen(tab.id)).includes('say FIVE.'), 'all typed in', 15000)
  const said = await rig.screen(tab.id)
  assert.deepEqual([...said.matchAll(/also say (\w+)\./g)].map(m => m[1]), ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'])
  assert.ok(!said.includes('Interrupted'))
  assert.deepEqual((await rig.tab(w.id, 'claude')).queue, ['next task'])
  await rig.rpc('queueClear', { target: tab.id })
  // another agent's steer: queued all the same (an Enter typed into a turn could answer a menu it just drew)
  const other = await rig.rpc('tabNew', { ws: w.id, preset: 'claude' })
  const { id, ...sent } = await rig.rpc('send', { target: tab.id, text: 'from an agent', whenIdle: true, steer: true, from: { tab: other.id } })
  assert.deepEqual([sent, /^m[0-9a-f]{8}$/.test(id)], [{ tab: tab.id, queued: 1 }, true]) // A66: an agent's message has an id
  await rig.rpc('queueClear', { target: tab.id })
  // the profile's switch off: queued
  const presets = (await rig.rpc('state')).settings.presets ?? [{ name: 'claude', agent: 'claude' }, { name: 'codex', agent: 'codex' }]
  await rig.rpc('settingsSet', { presets: presets.map((x: any) => (x.name === 'claude' ? { ...x, steer: false } : x)) })
  assert.deepEqual(await rig.rpc('send', { target: tab.id, text: 'later', whenIdle: true, steer: true }), { tab: tab.id, queued: 1, why: 'it goes as this turn ends' })
  await rig.rpc('queueClear', { target: tab.id })
  // R165, Settings' Send at once off: queued; the profile's own switch wins, both ways
  const mine = (steer?: boolean) => rig.rpc('settingsSet', { presets: presets.map((x: any) => (x.name === 'claude' ? { ...x, ...(steer !== undefined && { steer }) } : x)) })
  const goes = async (text: string) => (r => (rig.rpc('queueClear', { target: tab.id }), r.steered ?? false))(await rig.rpc('send', { target: tab.id, text, whenIdle: true, steer: true }))
  await rig.rpc('settingsSet', { steer: false })
  await mine()
  assert.equal(await goes('off for all'), false)
  await mine(true)
  assert.equal(await goes('on for this profile'), true)
  await rig.rpc('settingsSet', { steer: null })
  await mine(false)
  assert.equal(await goes('off for this profile'), false)
})

test("R165: another agent's message (laki_send with no mode) and what Laki writes on your click go into the running turn, in order, never as yours; queue waits; an agent that takes none is not stopped", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'slow one', noSetup: true })
  const tab = await until(async () => ((x: any) => x?.status === 'running' && x)(await rig.tab(w.id, 'claude')), 'at work')
  const other = await rig.rpc('tabNew', { ws: w.id, preset: 'claude' })
  const from = { tab: other.id }
  const says = async (text: string, mode?: string, o = {}) => (({ id: _, ...r }) => r)(await rig.rpc('send', { target: tab.id, text, mode: mode ?? 'soon', from, ...o }))
  for (const x of ['one', 'two', 'three']) assert.deepEqual(await says(`part ${x}.`), { tab: tab.id, sent: true, steered: true })
  assert.deepEqual(await rig.rpc('send', { target: tab.id, text: 'the CI log', whenIdle: true, soon: true }), { tab: tab.id, sent: true, steered: true }, "Laki's words on your click")
  await until(async () => (await rig.screen(tab.id)).includes('the CI log'), 'all typed in', 15000)
  assert.deepEqual([...(await rig.screen(tab.id)).matchAll(/part (\w+)\./g)].map(m => m[1]), ['one', 'two', 'three'])
  assert.deepEqual(await says('later', 'queue'), { tab: tab.id, queued: 1 }, 'queue waits')
  assert.equal((await rig.tab(w.id, 'claude')).queueSoon, undefined)
  await sleep(500) // the CI log's Enter, 150 ms after its paste
  // an ask: it waits, and goes in once that's answered; one of yours that waited first stays first
  await rig.rpc('hook', { tab: tab.id, state: 'waiting', payload: { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } } })
  assert.equal((await rig.rpc('send', { target: tab.id, text: 'mine first', whenIdle: true, steer: true })).queued, 2)
  assert.deepEqual(await says('then the agent'), { tab: tab.id, queued: 3, why: 'it asks you something' })
  const q = await rig.tab(w.id, 'claude')
  assert.deepEqual([q.queueMine, q.queueSoon.map((x: string) => x.includes('then the agent'))], [['mine first'], [true]])
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } } })
  await until(async () => (await rig.tab(w.id, 'claude')).queue?.length === 1, 'both in')
  const s = await until(async () => (x => x.includes('then the agent') && x)(await rig.screen(tab.id)), 'typed') as string
  assert.ok(s.lastIndexOf('mine first') < s.lastIndexOf('then the agent'), s)
  await rig.rpc('queueClear', { target: tab.id })
  // the switch off: queued, and says why
  await rig.rpc('settingsSet', { steer: false })
  assert.deepEqual(await says('off'), { tab: tab.id, queued: 1, why: 'it goes as this turn ends' })
  await rig.rpc('settingsSet', { steer: null })
  await rig.rpc('queueClear', { target: tab.id })
  assert.ok(!(await rig.screen(tab.id)).includes('Interrupted'))
})

test('Applicable for Workflows: a project setting the app keeps, off unless true', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.equal((await rig.rpc('projectSet', { id: p.id, config: { workflows: true } })).config.workflows, true)
  assert.equal((await rig.rpc('projectSet', { id: p.id, config: { workflows: 'yes' } })).config.workflows, undefined, 'only true')
  assert.equal((await rig.rpc('projectSet', { id: p.id, config: {} })).config.workflows, undefined)
})

test('R165: a queue you held (Stop, Stop all) holds none of what you write since: it goes now, idle or at work; the held one stays till Resume queue', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'slow one', noSetup: true })
  const tab = () => rig.tab(w.id, 'claude')
  const { id } = (await until(async () => ((x: any) => x?.status === 'running' && x)(await tab()), 'at work'))!
  await rig.rpc('send', { target: id, text: 'held words', whenIdle: true })
  await rig.rpc('stopAll', { tab: id })
  await until(async () => (x => x.queueHeld && x.status === 'idle')(await tab()), 'stopped, its queue held')
  assert.deepEqual(await rig.rpc('send', { target: id, text: 'slow two', whenIdle: true, steer: true }), { tab: id, sent: true })
  await until(async () => (await tab()).status === 'running', 'at work on it')
  await until(async () => (await rig.screen(id)).includes('slow two'), 'typed in')
  assert.deepEqual(await rig.rpc('send', { target: id, text: 'and mind the footer', whenIdle: true, steer: true }), { tab: id, sent: true, steered: true })
  await until(async () => (await rig.screen(id)).includes('mind the footer'), 'typed into the turn')
  assert.deepEqual((x => [x.queue, x.queueHeld])(await tab()), [['held words'], true])
  assert.equal((await rig.rpc('send', { target: id, text: 'a fix', whenIdle: true })).queued, 2, "Laki's own still waits behind it")
})
