// A354: past a spend cap a turn at work ends first; what's sent next waits, and goes by itself as the 10 minutes pass or as
// you raise the cap; the tab says which cap. A turn begun past it is stopped; so is any with Stop a turn at its cap on
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TabHold, TabView } from '../src/shared/types.ts'
import { world } from './capWorld.ts'
import { BOT_KEY, openrouter, reply, until } from './helpers.ts'

test('A354: over a cap during a turn: no stop, the next message waits, Raise the limit sends it; the 10 minutes pass: it goes; a turn begun past the cap is stopped', async t => {
  const { rig, agent } = await world(t)
  const a = await agent('checkout')
  const hold = async (what: string) => (await until(async () => (await a.now()).capHold, what)) as TabHold
  const queued = async () => (await a.now()).queue ?? []
  const quiet = () => new Promise(r => setTimeout(r, 1000)) // five meter ticks
  const end = async () => (await rig.rpc('input', { tab: a.tab, data: '\x1b' }), await until(async () => (await a.now()).status === 'idle', 'its turn over'))
  // its workspace's own cap
  await a.work()
  await rig.rpc('wsSet', { id: a.ws, cap: '$1' })
  a.spend(5)
  const h = await hold('held')
  assert.deepEqual([h.why, h.cap.of, h.cap.max], ["this workspace's spend cap", 'ws', '$1'])
  await quiet()
  assert.deepEqual([(await a.now()).status, (await a.now()).stopped], ['running', undefined], 'its turn goes on')
  await rig.rpc('send', { target: a.tab, text: 'and the next', whenIdle: true })
  await end()
  await quiet()
  assert.deepEqual(await queued(), ['and the next'], 'the next waits')
  await assert.rejects(rig.rpc('stopGo', { tab: a.tab, go: true, from: { ws: a.ws, tab: a.tab } }), /an agent can't answer/)
  await rig.rpc('stopGo', { tab: a.tab, go: true })
  await until(async () => /answer: and the next/.test(await rig.screen(a.tab)), 'sent at once')
  assert.equal((await a.now()).capHold, undefined)
  await rig.rpc('wsSet', { id: a.ws, cap: null })

  // the 10 minutes': by itself as they pass (the cap raised past it stands for the time here), nothing typed
  await until(async () => (await a.now()).status === 'idle', 'idle')
  await a.work()
  await rig.rpc('settingsSet', { burnCap: 3 })
  a.spend(20)
  assert.equal((await hold('held by the 10 minutes')).cap.of, '10min')
  assert.equal((await a.now()).status, 'running')
  await rig.rpc('send', { target: a.tab, text: 'after the pause', whenIdle: true })
  await end()
  await quiet()
  assert.deepEqual(await queued(), ['after the pause'])
  await rig.rpc('settingsSet', { burnCap: 1000 })
  await until(async () => /answer: after the pause/.test(await rig.screen(a.tab)), 'it goes by itself')
  await rig.rpc('settingsSet', { burnCap: null })

  // typed in its terminal past the cap: that turn is the next one
  await until(async () => (await a.now()).status === 'idle', 'idle')
  await rig.rpc('wsSet', { id: a.ws, cap: '$1' })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === a.ws).capOver, 'over it, at rest')
  assert.equal((await a.now()).capHold, undefined, 'nothing at work, nothing waits: no strip')
  await rig.rpc('input', { tab: a.tab, data: 'slow work\r' })
  assert.equal((await a.stopped('stopped: it began past the cap')).cap?.of, 'ws')
  assert.equal((await a.now() as TabView).capHold, undefined, 'its stopped strip instead')
})

test('A354: a restart leaves a turn at work past its cap alone; a goal past its cap is stopped as its next turn begins', async t => {
  const { rig, agent } = await world(t)
  await rig.rpc('settingsSet', { ptyHost: true })
  const a = await agent('checkout')
  await a.work()
  await rig.rpc('wsSet', { id: a.ws, cap: '$1' })
  a.spend(5)
  await until(async () => (await a.now()).capHold, 'held')
  process.kill(rig.info().pid, 'SIGKILL') // its terminals live on in the pty host (rig.stop ends them too)
  await rig.start()
  await until(async () => (await a.now())?.capHold, 'held after the restart')
  await new Promise(r => setTimeout(r, 1500)) // some meter ticks
  assert.deepEqual([(await a.now()).status, (await a.now()).stopped], ['running', undefined], 'its turn goes on')
  a.say({ type: 'attachment', timestamp: new Date().toISOString(), attachment: { type: 'goal_status', met: false, sentinel: true, condition: 'all tests pass' } })
  await until(async () => (await a.now()).goal?.state === 'working', 'its goal')
  await rig.rpc('hook', { tab: a.tab, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'one fixed' } })
  assert.equal((await a.stopped('its goal stopped')).cap?.of, 'ws')
})

test('R390: a workspace given to a bot is its spend from then on, and its Spend a day holds it; given on with a task, the next one’s; taken back, yours', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'ok' }))
  const { rig, agent } = await world(t, { LAKI_AI_API: or.url })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const [a, b] = [await rig.rpc('botAdd', { name: 'Alpha' }), await rig.rpc('botAdd', { name: 'Beta' })]
  for (const x of [a, b]) await rig.rpc('botSet', { id: x.id, cap: 5 })
  const ws = async (id: string) => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === id)
  const spent = async () => Promise.all([a, b].map(async x => (await rig.rpc('botCost', { id: x.id })).today.ws.usd as number))
  const spends = (want: number[], what: string) => until(async () => JSON.stringify(await spent()) === JSON.stringify(want), what)
  const quiet = () => new Promise(r => setTimeout(r, 1000)) // five meter ticks
  // yours: $20 before it was given is nobody's
  const mine = await agent('mine')
  mine.spend(20)
  await until(async () => ((await ws(mine.ws)).cost?.usd ?? 0) > 20, 'priced')
  await rig.rpc('botKeepWs', { id: a.id, ws: mine.ws })
  mine.spend(3)
  await spends([3, 0], "Alpha's from here on")
  assert.equal((await ws(mine.ws)).capOver, undefined)
  mine.spend(4)
  await until(async () => (await ws(mine.ws)).capBot === a.id, 'held: Alpha is over its $5')
  assert.deepEqual(await spent(), [7, 0])
  // taken back: let go, and its next spend is yours
  await rig.rpc('botKeepOff', { ws: mine.ws })
  await until(async () => (w => !w.capOver && !w.capBot)(await ws(mine.ws)), 'let go')
  mine.spend(2)
  await quiet()
  assert.deepEqual(await spent(), [7, 0])
  // one Alpha started, given on to Beta with its task: Beta's spend and Beta's limit, Alpha's no more
  await rig.rpc('botSet', { id: a.id, cap: 50 })
  const its = await agent('its', { bot: a.id, botKey: BOT_KEY })
  await spends([7.1, 0], 'what it began with')
  const { task } = await rig.rpc('botTasks', { op: 'add', text: 'the cart', ws: [its.ws], bot: a.id, botKey: BOT_KEY })
  await rig.rpc('botTaskGive', { id: a.id, task: task.id, to: b.id })
  assert.deepEqual((w => [w.fromBot.id, w.keptBy.id])(await ws(its.ws)), [a.id, b.id])
  its.spend(6)
  await until(async () => (await ws(its.ws)).capBot === b.id, 'held by Beta’s')
  assert.deepEqual(await spent(), [7.1, 6])
  await rig.rpc('botSet', { id: a.id, cap: 1 })
  await rig.rpc('wsCapRaise', { ws: its.ws, usd: 5, go: true })
  await quiet()
  assert.equal((await ws(its.ws)).capOver, undefined, 'Alpha over its own holds it no more')
  // read again from its transcripts after a restart: nothing counted twice, each day's dollars where they were
  await rig.stop()
  await rig.start()
  await quiet()
  assert.deepEqual(await spent(), [7.1, 6])
  const rows = (await rig.rpc('usageDays')).rows as { ws: string; bot?: string; cost: number }[]
  const of = (id: string, bot?: string) => Math.round(rows.filter(r => r.ws === id && r.bot === bot).reduce((n, r) => n + r.cost, 0) * 100) / 100
  assert.deepEqual([of(mine.ws), of(mine.ws, a.id), of(its.ws, a.id), of(its.ws, b.id)], [22.1, 7, 0.1, 6])
})
