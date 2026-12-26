// R178: a scheduled run always ends when its tab can't finish it, frees its place, and never takes another turn's answer
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, turnKept, until } from './helpers.ts'

async function world(t: any) {
  const rig = await fresh(t, { env: { LAKI_QUIET_MS: '30000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { scheduleAtOnce: 1 })
  const task = (name: string, o = {}) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: `hush: ${name}`, when: 'every day at 2am', name, ...o })
  const state = () => rig.rpc('state')
  const runs = async (s: any) => ((await state()).runs ?? []).filter((r: any) => r.schedule === s.id)
  return { rig, p, task, state, runs }
}

for (const [how, why, st] of [['wsArchive', /its workspace was archived/, 'stopped'], ['wsRm', /its workspace was deleted/, 'stopped'], ['restart', /Laki restarted during its turn/, 'failed'], ['closeTab', /its tab was closed/, 'stopped']] as const)
  test(`${how} while a run works: it ends with why, what follows it starts, and the task in line goes at once`, async t => {
    const { rig, task, state, runs } = await world(t)
    const [one, two] = [await task('One'), await task('Two')]
    const after = await task('After', { when: '', after: { task: one.id, when: 'any' } }).catch(e => assert.fail(e.message))
    await rig.rpc('scheduleTick', { now: one.next })
    const [r] = await until(async () => (l => l[0]?.tab && l)(await runs(one)), 'its run') as any[]
    assert.equal(r.state, 'running')
    await until(async () => (await state()).schedules.find((s: any) => s.id === two.id).queued, 'the other in line')
    if (how === 'restart') await rig.stop(), await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped'), await rig.start()
    else if (how === 'closeTab') await rig.rpc('tabClose', { id: r.tab })
    else await rig.rpc(how, { id: r.ws, force: true })
    const [e] = await until(async () => (l => l[0].state !== 'running' && l)(await runs(one)), 'it ended') as any[]
    assert.deepEqual([e.state, why.test(e.said), e.endedAt > 0], [st, true, true], e.said)
    await until(async () => (await runs(after)).length || (await state()).schedules.find((s: any) => s.id === after.id).queued, 'what follows it')
    await until(async () => (await runs(two)).length || (await runs(after)).length, 'its place given')
  })

test('its agent’s process ends mid-turn: failed, with why', async t => {
  const { rig, task, runs } = await world(t)
  const one = await task('One')
  await rig.rpc('scheduleTick', { now: one.next })
  const [r] = await until(async () => (l => l[0]?.tab && l)(await runs(one)), 'its run') as any[]
  await until(() => rig.fakeLog().some((l: any) => l.bin === 'claude'), 'up')
  await sleep(700)
  await rig.rpc('hook', { tab: r.tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('input', { tab: r.tab, data: 'exit\r' })
  const [e] = await until(async () => (l => l[0].state !== 'running' && l)(await runs(one)), 'it ended') as any[]
  assert.deepEqual([e.state, /its agent ended \(code \d+\)/.test(e.said)], ['failed', true], e.said)
})

test('a prompt queued for a tab at work over a restart that kept its terminal: that turn’s end is not its run’s; its own is', async t => {
  const { rig, p, task, runs } = await world(t)
  await rig.rpc('settingsSet', { ptyHost: true, scheduleAtOnce: 0 })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'long' })
  const tab = await until(() => rig.tab(w.id), 'its agent') as any
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'up')
  const turn = (state: string, payload: object) => rig.rpc('hook', { tab: tab.id, state, payload })
  await turn('running', { hook_event_name: 'UserPromptSubmit', prompt: 'yours' })
  const s = await task('Queued', { ws: w.id, prompt: 'the routine' })
  await rig.rpc('scheduleTick', { now: s.next })
  const run = async () => (await runs(s))[0]
  assert.match((await run()).what, /queued for its tab/)
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped')
  await rig.start()
  assert.equal((await run()).state, 'running')
  await turn('done', { hook_event_name: 'Stop', last_assistant_message: 'your answer' })
  await until(async () => (await rig.screen(tab.id)).includes('answer: the routine'), 'its prompt goes, and is answered')
  const e = await until(async () => (r => r.state === 'done' && r)(await run()), 'done') as any
  assert.match(e.said, /the routine/)
})

test('a run whose finished turn Risk Hold holds, over a restart: not failed; it ends as you keep it', async t => {
  const { rig, p, task, state, runs } = await world(t)
  await rig.rpc('settingsSet', { riskHold: ['DROP TABLE'], scheduleAtOnce: 0 })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'held' })
  const tab = await until(() => rig.tab(w.id), 'its agent') as any
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'up')
  const s = await task('Held', { ws: w.id, prompt: 'hush: migrate' })
  await rig.rpc('scheduleTick', { now: s.next })
  const run = async () => (await runs(s))[0]
  await until(async () => (await run())?.state === 'running', 'its run')
  await sleep(300) // its Enter
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'hush: migrate' } })
  await turnKept(rig, tab.id)
  writeFileSync(join(w.path, 'drop.ts'), "db.run('DROP TABLE users')\n")
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Migrated.' } })
  const held = await until(async () => (await state()).tabs.find((x: any) => x.id === tab.id).riskHeld, 'held') as any
  await rig.stop()
  await rig.start()
  await sleep(1500)
  assert.equal((await run()).state, 'running', (await run()).said)
  await rig.rpc('riskKeep', { tab: tab.id, at: held.at })
  const e = await until(async () => (r => r.state !== 'running' && r)(await run()), 'ended') as any
  assert.deepEqual([e.state, e.said], ['done', 'Migrated.'])
})

test('its turn ends while no daemon runs, its terminal kept: the run ends with it at the start, what follows it goes', async t => {
  const { rig, p, task, runs } = await world(t)
  await rig.rpc('settingsSet', { ptyHost: true, scheduleAtOnce: 0 })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'kept' })
  const tab = await until(() => rig.tab(w.id), 'its agent') as any
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'up')
  const s = await task('Kept', { ws: w.id, prompt: 'hush: long' })
  await rig.rpc('scheduleTick', { now: s.next })
  const run = async () => (await runs(s))[0]
  await until(async () => (await run())?.state === 'running', 'its run')
  await sleep(300) // its Enter
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'hush: long' } })
  await turnKept(rig, tab.id)
  const key = JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))[tab.id].hook
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped')
  mkdirSync(join(rig.data, 'hooks-late', tab.id), { recursive: true })
  writeFileSync(join(rig.data, 'hooks-late', tab.id, 'events.jsonl'), `${JSON.stringify({ tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Finished alone.' }, key, at: Date.now() })}\n`)
  await rig.start()
  const e = await until(async () => (r => r.state !== 'running' && r)(await run()), 'ended') as any
  assert.deepEqual([e.state, e.said], ['done', 'Finished alone.'])
})

test('its agent started again right after its process ended mid-turn: its run fails, never waits for a later turn of yours', async t => {
  const { rig, task, runs } = await world(t)
  const one = await task('One')
  await rig.rpc('scheduleTick', { now: one.next })
  const [r] = await until(async () => (l => l[0]?.tab && l)(await runs(one)), 'its run') as any[]
  await until(() => rig.fakeLog().some((l: any) => l.bin === 'claude'), 'up')
  await sleep(700)
  await rig.rpc('hook', { tab: r.tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('input', { tab: r.tab, data: 'exit\r' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === r.tab)?.status === 'exited', 'ended')
  await rig.rpc('input', { tab: r.tab, data: '\r' }) // Enter, within its 3 s
  const [e] = await until(async () => (l => l[0].state !== 'running' && l)(await runs(one)), 'it ended') as any[]
  assert.deepEqual([e.state, e.said], ['failed', 'its agent was started again during its turn'])
})
