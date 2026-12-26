// R177: a message in a tab's queue is typed exactly once, whatever restarts in between
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

const env = { LAKI_QUIET_MS: '2000', LAKI_SWEEP_MS: '150' }
async function world(t: any) {
  const rig = await fresh(t, { env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'q' })
  const id = ((await until(() => rig.tab(w.id), 'its agent')) as any).id
  await until(async () => /> $/m.test(await rig.screen(id)), 'its prompt')
  const hook = (state: string, payload: object) => rig.rpc('hook', { tab: id, state, payload })
  const tab = () => rig.tab(w.id) as Promise<any>
  return { rig, id, tab, begin: () => hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' }), send: (text: string) => rig.rpc('send', { target: id, text, whenIdle: true }) }
}
const answers = async (rig: any, id: string, x: string) => (await rig.rpc('screen', { target: id, lines: 200 })).split(`answer: ${x}`).length - 1

test('A: queued behind a running turn, the daemon stopped and started with no pty host: at its prompt it goes, once; held by Stop all it stays', async t => {
  const { rig, id, begin, send, tab } = await world(t)
  await begin()
  await send('first after the restart')
  await send('second after it')
  await rig.stop()
  await rig.start()
  await until(async () => (await answers(rig, id, 'first after the restart')) === 1 && (await answers(rig, id, 'second after it')) === 1, 'each gone')
  await sleep(600)
  assert.deepEqual([await answers(rig, id, 'first after the restart'), await answers(rig, id, 'second after it'), (await tab()).queue], [1, 1, undefined])

  await until(async () => (await tab()).status === 'idle', 'idle')
  await begin()
  await send('held one')
  await rig.rpc('stopAll', {})
  assert.equal((await tab()).queueHeld, true)
  await rig.stop()
  await rig.start()
  await until(async () => /> $/m.test(await rig.screen(id)), 'its prompt again')
  await sleep(1200)
  assert.deepEqual([(await tab()).queue, (await tab()).queueHeld], [['held one'], true])
})

for (const [how, keep] of [['with no pty host', false], ['its terminal kept', true]] as const)
  test(`B: stopped between a queued message's paste and its Enter, ${how}: it goes once, whole, under the next daemon`, async t => {
    const { rig, id, tab } = await world(t)
    if (keep) await rig.rpc('settingsSet', { ptyHost: true })
    const at = keep ? await rig.rpc('tabNew', { ws: (await tab()).workspace, preset: 'claude' }) : { id }
    const its = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === at.id)
    if (keep) await until(async () => /> $/m.test(await rig.screen(at.id)), 'its prompt')
    await rig.rpc('hook', { tab: at.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('send', { target: at.id, text: 'exactly once', whenIdle: true })
    void rig.rpc('hook', { tab: at.id, state: 'done', payload: { last_assistant_message: 'ok' } }).catch(() => {})
    await until(async () => !(await its()).queue, 'shifted')
    if (keep) await rig.cli('stop', '--keep')
    else process.kill(rig.info().pid, 'SIGTERM')
    await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped')
    await rig.start()
    await until(async () => (await answers(rig, at.id, 'exactly once')) === 1, 'delivered')
    await sleep(800)
    assert.equal(await answers(rig, at.id, 'exactly once'), 1)
    assert.ok(!(await rig.screen(at.id)).includes('exactly onceexactly'), 'not typed twice into its box')
    assert.equal((await its()).queue, undefined)
    assert.equal((await its()).flying, undefined)
  })

test('its terminal kept, your line half typed in its box: what is queued still waits after the restart, then goes alone', async t => {
  const { rig, id, tab, send } = await world(t)
  await rig.rpc('input', { tab: id, data: 'half a li' })
  await until(async () => (await rig.screen(id)).includes('half a li'), 'typed')
  await send('queued one')
  await sleep(500)
  process.kill(rig.info().pid, 'SIGTERM')
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped')
  await rig.start()
  await until(async () => (await tab()).typing > 0, 'seen in its box')
  assert.deepEqual((await tab()).queue, ['queued one'])
  await rig.rpc('input', { tab: id, data: 'ne\r' })
  await until(async () => (await answers(rig, id, 'half a line')) === 1 && (await answers(rig, id, 'queued one')) === 1, 'each alone')
})
