// A354: past a spend cap a turn at work ends first; what's sent next waits, and goes by itself as the 10 minutes pass or as
// you raise the cap; the tab says which cap. A turn begun past it is stopped; so is any with Stop a turn at its cap on
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TabHold, TabView } from '../src/shared/types.ts'
import { world } from './capWorld.ts'
import { until } from './helpers.ts'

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
