// R174: an agent's ask is told once a state shows it waiting, however late that state comes; one made while no window was
// connected is told by the first that connects
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ASK_MS, ASK_OVER_MS, dueAsks } from '../src/shared/askHold.ts'
import { connect, fresh, sleep, until } from './helpers.ts'

const wait = [{ id: 't', status: 'waiting' }]
const busy = [{ id: 't', status: 'running' }]

test('dueAsks: told once, 0.8 s after it at the earliest, whenever the state comes; over: never', () => {
  // the state's time after the ask, then each look: at 0.81 s (the timer) and as the state comes
  for (const state of [40, 2000, 8000]) {
    const held = new Map([['t', { at: 0 }]])
    const told = [810, state, state + 50].sort((a, b) => a - b).flatMap(now => dueAsks(held, now >= state ? wait : busy, now).map(() => now))
    assert.deepEqual(told, [Math.max(810, state)], `the state ${state} ms after`)
    assert.equal(held.size, 0)
  }
  const early = new Map([['t', { at: 0 }]])
  assert.deepEqual([dueAsks(early, wait, ASK_MS - 1), early.size], [[], 1], 'its menu may still come')
  const answered = new Map([['t', { at: 0 }]])
  assert.deepEqual([dueAsks(answered, busy, 2000), dueAsks(answered, busy, ASK_OVER_MS + 1), answered.size], [[], [], 0], 'answered before the state')
  // answered within the 0.8 s: a later wait of its tab (one a rule allows: no event of its own) isn't it
  const quick = new Map([['t', { at: 0 }]])
  assert.deepEqual([dueAsks(quick, wait, 100), dueAsks(quick, busy, 500), quick.size, dueAsks(quick, wait, 9000)], [[], [], 0, []], 'answered at once')
  // the state is still on the ask before it as it comes: not taken for its own
  const next = new Map([['t', { at: 0, old: true }]])
  assert.deepEqual([dueAsks(next, wait, 100), dueAsks(next, busy, 900), next.size, dueAsks(next, wait, 3000).length], [[], [], 1, 1], 'the one before it answered')
  const none = new Map([['t', { at: 0 }]])
  assert.deepEqual([dueAsks(none, [], 2000), none.size, dueAsks(none, undefined, 3000), dueAsks(none, wait, 4000).length], [[], 1, [], 1], 'its tab not in the state yet')
  const newer = new Map([['t', { at: 0, text: 'a' }]]).set('t', { at: 5000, text: 'b' })
  assert.deepEqual([dueAsks(newer, wait, 5100), dueAsks(newer, wait, 5900).map(a => a.text)], [[], ['b']], 'the newer one alone')
})

test('an ask with no window connected: the first window that connects gets it, a second not, nor one answered meanwhile', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const hook = (state: string, payload: object) => rig.rpc('hook', { tab: tab.id, state, payload })
  const asks = (w: { events: any[] }) => w.events.filter(e => e.ev === 'turn' && e.kind === 'waiting').map(e => [e.tab, e.text])
  const ask = () => hook('waiting', { hook_event_name: 'Notification', message: 'Claude needs your permission' })
  await hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  await ask()
  const a = await connect(rig)
  await until(() => asks(a).length === 1, 'told as it connects')
  assert.equal(asks(a)[0][0], tab.id)
  const b = await connect(rig)
  await sleep(300)
  assert.deepEqual([asks(a).length, asks(b).length], [1, 0])
  // one with a window there is told as it comes, never again; with none, and answered before one connects: nothing
  a.close(), b.close()
  await sleep(200)
  await hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'y' })
  await ask()
  await hook('done', { hook_event_name: 'Stop', last_assistant_message: 'ok' })
  const c = await connect(rig)
  await sleep(300)
  assert.deepEqual(asks(c), [])
})
