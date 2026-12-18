// C8: Hide a workspace for some hours or until it asks (daemon/wsHide.ts, shared/nextStep.ts hiddenNow): out of the
// sidebar and its counts, back once its time passed or one of its tabs asks; the user's alone
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hiddenNow } from '../src/shared/nextStep.ts'
import { AGENT_NO } from '../src/daemon/gates.ts'
import { fresh, until } from './helpers.ts'

test('hiddenNow: until its time; until it asks; both, whichever first', () => {
  const now = 1_000_000
  assert.equal(hiddenNow({}, false, now), false)
  assert.equal(hiddenNow({ hidden: { till: now + 1 } }, true, now), true, 'timed: an ask does not bring it back')
  assert.equal(hiddenNow({ hidden: { till: now } }, false, now), false, 'its time passed')
  assert.equal(hiddenNow({ hidden: { untilAsk: true } }, false, now), true)
  assert.equal(hiddenNow({ hidden: { untilAsk: true } }, true, now), false, 'it asks: back')
  assert.equal(hiddenNow({ hidden: { untilAsk: true, till: now + 1 } }, true, now), false)
  assert.equal(hiddenNow({ hidden: { untilAsk: true, till: now - 1 } }, false, now), false)
})

test('wsHide: hidden until it asks comes back as its agent asks; a 1-hour hide clears once the clock passes it; the user only', async t => {
  for (const m of ['wsHide', 'wsShow']) assert.ok(Object.hasOwn(AGENT_NO, m), `${m}: never an agent's`)
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'quiet' })
  const tab = (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).id
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  await assert.rejects(rig.rpc('wsHide', { ws: ws.id }), /for some hours, or until it asks/)
  await assert.rejects(rig.rpc('wsHide', { ws: ws.id, hours: 0 }), /hours: more than 0/)
  assert.deepEqual((await rig.rpc('wsHide', { ws: ws.id, untilAsk: true })).hidden, { untilAsk: true })
  assert.deepEqual((await view()).hidden, { untilAsk: true })
  assert.equal((await view()).archived, undefined, 'never archived')
  await until(async () => /> $/m.test(await rig.rpc('screen', { target: tab })), 'the fake claude up')
  await rig.rpc('send', { target: tab, text: 'menu' }) // it asks
  await until(async () => (await view()).hidden === undefined, 'back as it asks', 10000)
  // an hour: still hidden now, gone once the clock passes it
  const r = await rig.rpc('wsHide', { ws: ws.id, hours: 1 })
  assert.ok(r.hidden.till > Date.now() + 59 * 60e3)
  await rig.rpc('hookTick', { now: Date.now() + 30 * 60e3 })
  assert.ok((await view()).hidden, 'half an hour on: still hidden')
  await rig.rpc('hookTick', { now: Date.now() + 61 * 60e3 })
  assert.equal((await view()).hidden, undefined, 'its hour passed')
  await rig.rpc('wsHide', { ws: ws.id, hours: 4 })
  await rig.rpc('wsShow', { ws: ws.id })
  assert.equal((await view()).hidden, undefined, 'Show brings it back')
})
