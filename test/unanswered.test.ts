// unanswered.ts: Needs you › Unanswered, a question an agent moved past kept for a late answer (a project's setting)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test("a question an agent moved past is kept, its late answer goes to it; Dismiss; an Esc of yours keeps none; off: none", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const view = async () => await rig.rpc('state')
  const status = async (id: string) => (await view()).tabs.find((x: { id: string }) => x.id === id)?.status
  const asks = async () => {
    const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'quiz' })
    await until(async () => (await status(tab.id)) === 'waiting', 'it asks a question')
    await sleep(2300) // a tick (2 s) sees it on screen
    return tab
  }
  const movesOn = (tab: string) => rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'something else' } })

  // off (the project's default): nothing kept
  const off = await asks()
  await movesOn(off.id)
  await sleep(2300)
  assert.equal((await view()).unanswered, undefined)

  await assert.rejects(rig.rpc('unanswered', { project: p.id, days: 1.5 }), /whole days/)
  assert.deepEqual(await rig.rpc('unanswered', { project: p.id, days: 14 }), { days: 14 })
  const a = await asks()
  await movesOn(a.id)
  await until(async () => (await view()).unanswered?.length === 1, 'kept')
  const [u] = (await view()).unanswered
  assert.equal(u.question, 'Which color?')
  assert.deepEqual(u.options.slice(0, 3), ['Red', 'Green', 'Blue'])
  assert.equal(u.tab, a.id)
  const r = await rig.rpc('unanswered', { id: u.id, answer: ' Red ' })
  assert.ok(r.queued || r.steered || r.sent, `sent to it: ${JSON.stringify(r)}`)
  assert.equal((await view()).unanswered, undefined, 'answered: gone')
  await assert.rejects(rig.rpc('unanswered', { id: u.id, answer: 'Red' }), /gone/)

  // Dismiss
  const b = await asks()
  await movesOn(b.id)
  await until(async () => (await view()).unanswered?.length === 1, 'kept')
  await rig.rpc('unanswered', { id: (await view()).unanswered[0].id, dismiss: true })
  assert.equal((await view()).unanswered, undefined)

  // an Esc of yours declines it: heard, not moved past
  const c = await asks()
  await rig.rpc('input', { tab: c.id, data: '\x1b' })
  await until(async () => (await status(c.id)) === 'idle', 'declined')
  await sleep(2300)
  assert.equal((await view()).unanswered, undefined)
})
