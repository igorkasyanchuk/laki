// C46: a turn that failed holds the words of yours that waited behind it till Resume queue, or a turn that ends clean
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

async function world(t: TestContext, env: Record<string, string> = {}) {
  const rig = await fresh(t, { env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { steer: false }) // what you write at work waits in the queue
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'q' })
  const tab = (await until(() => rig.tab(w.id), 'its agent')).id
  await until(async () => /> $/m.test(await rig.screen(tab)), 'its prompt')
  const hook = (state: string, payload: object = {}) => rig.rpc('hook', { tab, state, payload })
  const run = () => hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  const fail = (error = 'server_error', last = 'API Error: 529 Overloaded') => hook('failed', { hook_event_name: 'StopFailure', error, last_assistant_message: last })
  const mine = (text: string) => rig.rpc('send', { target: tab, text, whenIdle: true, steer: true })
  const at = () => rig.tab(w.id)
  const typed = async (x: string) => (await rig.screen(tab)).includes(`answer: ${x}`)
  return { rig, w, tab, hook, run, fail, mine, at, typed }
}

test('a failed turn: your queued words wait, marked, over a restart; Resume sends the first, the next goes at the next clean end; one you type by hand goes at once', async t => {
  const { rig, run, fail, mine, at, typed, hook, tab } = await world(t)
  await run()
  await mine('first')
  await mine('second')
  await fail()
  await sleep(1200) // past deliver's 0.8 s
  assert.deepEqual((x => [x.queue, x.queueHeld, x.heldWhy])(await at()), [['first', 'second'], true, 'failed'])
  await rig.stop()
  await rig.start()
  await until(async () => (await at())?.status === 'idle', 'back')
  assert.equal((await at()).heldWhy, 'failed', 'kept over a restart')
  await until(async () => /> $/m.test(await rig.screen(tab)), 'its prompt')
  const r = await mine('by hand')
  assert.deepEqual([r.sent, (await at()).queue], [true, ['first', 'second']], 'goes now, the queue stays')
  await until(() => typed('by hand'), 'typed')
  // that turn ended clean (the fake's own Stop): the queue goes on, one a turn
  await until(async () => (await typed('first')) && (await typed('second')), 'both, in turn')
  await until(async () => (await at()).status === 'idle', "its turn over: that end isn't the next one's")
  assert.deepEqual((x => [x.queue, x.queueHeld, x.heldWhy])(await at()), [undefined, undefined, undefined])

  await run()
  await mine('third')
  await fail()
  await until(async () => (await at()).heldWhy === 'failed', 'held again')
  await rig.rpc('queueResume', { tab })
  await until(() => typed('third'), 'Resume sends it')
  await until(async () => (await at()).status === 'idle', 'over too')
  // its Clear lets go of the hold too
  await run()
  await mine('fourth')
  await fail()
  await rig.rpc('queueClear', { target: tab })
  assert.deepEqual((x => [x.queue, x.queueHeld, x.heldWhy])(await at()), [undefined, undefined, undefined])
  void hook
})

test("another's words first in the queue go on after a failed turn; a limit and Stop all as before; Continue by itself goes and the queue waits behind it", async t => {
  const { rig, run, fail, mine, at, typed, tab } = await world(t, { LAKI_CONTINUE_MS: '300' })
  await run()
  await rig.rpc('send', { target: tab, text: 'a fix of Laki', whenIdle: true })
  await fail()
  await until(() => typed('a fix of Laki'), 'typed all the same')
  await until(async () => (await at()).status === 'idle', 'done')
  await run()
  await mine('mine')
  await fail('rate_limit', "You've hit your usage limit. Try again in 2 hours.")
  assert.deepEqual((x => [!!x.limit, x.queueHeld, x.heldWhy])(await at()), [true, undefined, undefined])
  await rig.rpc('queueClear', { target: tab })

  await rig.rpc('settingsSet', { continueOnError: true })
  await run()
  await mine('after it')
  await fail()
  await until(() => typed('continue'), 'its continue goes over the held queue')
  await until(() => typed('after it'), 'and the queue once that ended clean')
  const s = await rig.screen(tab)
  assert.ok(s.lastIndexOf('answer: continue') < s.lastIndexOf('answer: after it'))
})
