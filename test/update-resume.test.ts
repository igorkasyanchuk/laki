// An update restarts the daemon (the new app stops the old one: SIGTERM; Update when idle: shutdown), sometimes several
// times in a row: every agent comes back in its own chat each time, never a new one
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

const alive = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

test('updates in a row: claude, codex, grok, opencode and pi resume their own chats after each restart, by SIGTERM or shutdown', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'remember me' })
  for (const preset of ['codex', 'grok', 'opencode', 'pi']) await rig.rpc('tabNew', { ws: ws.id, preset })
  const tabs = (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === ws.id)
  const tabOf = (preset: string) => tabs.find((x: any) => x.preset === preset)
  await rig.rpc('send', { target: tabOf('codex').id, text: 'hi' }) // codex says its thread at its first turn's end
  const ids: Record<string, string> = {}
  for (const x of tabs) ids[x.preset] = (await until(async () => (await rig.rpc('state')).tabs.find((y: any) => y.id === x.id).resumeId, `${x.preset}'s chat id`)) as string
  // how each one's resume reads on its argv
  const BIN: Record<string, string> = { claude: 'claude', codex: 'codex', grok: 'grok', opencode: 'opencode', pi: 'pi' }
  const resumed = (preset: string, args: string[]) =>
    preset === 'codex' ? args[0] === 'resume' && args[1] === ids.codex : preset === 'opencode' || preset === 'pi' ? args[args.indexOf('--session') + 1] === ids[preset] : args[args.indexOf('--resume') + 1] === ids[preset]
  const starts = (preset: string) => rig.fakeLog().filter(l => l.bin === BIN[preset] && l.tab === tabOf(preset).id)
  for (const [round, how] of [[1, 'sigterm'], [2, 'shutdown'], [3, 'sigterm']] as const) {
    const before = Object.fromEntries(Object.keys(BIN).map(a => [a, starts(a).length]))
    if (how === 'shutdown') {
      const pid = rig.info().pid
      await rig.rpc('shutdown')
      await until(() => !alive(pid), 'the daemon gone after shutdown')
    }
    await rig.stop()
    await rig.start()
    for (const a of Object.keys(BIN)) {
      await until(() => starts(a).length === before[a] + 1, `round ${round} (${how}): ${a} started again`)
      assert.ok(resumed(a, starts(a).at(-1).args), `round ${round} (${how}): ${a} resumed ${ids[a]}, ran ${JSON.stringify(starts(a).at(-1).args)}`)
    }
    const v = await rig.rpc('state')
    for (const x of tabs) {
      const now = v.tabs.find((y: any) => y.id === x.id)
      assert.equal(now.resumeId, ids[x.preset], `round ${round}: ${x.preset} kept its chat id`)
      assert.notEqual(now.status, 'exited', `round ${round}: ${x.preset} running`)
    }
    // a turn in between, as you'd use it: claude's chat stays the same one
    await rig.rpc('send', { target: tabOf('claude').id, text: `round ${round}` })
    await until(async () => (await rig.screen(tabOf('claude').id)).includes(`answer: round ${round}`), `round ${round}: claude answered`)
  }
  await sleep(300)
  for (const a of Object.keys(BIN)) assert.equal(starts(a).length, 4, `${a}: once a start, never twice`)
})

// A laptop whose battery ran out: no shutdown, nothing saved at the end, every process gone. An agent you used just
// before comes back at once, in its chat; not left asleep as if unused since its last save
test('a crash (power lost) after a turn: the agent used just before resumes at once in its chat', async t => {
  const rig = await fresh(t, { env: { LAKI_USED_SAVE_MS: '0' } }) // its use saved at once (a minute at most, else)
  await rig.rpc('settingsSet', { ptyHost: false }) // a power loss ends the pty host's terminals too
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hello' })
  const tab = (await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id, 'claude')), 'session id')) as { id: string; resumeId: string }
  // its last save long ago (the state saved hours back, a quiet day since)
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  st.tabs.find((x: any) => x.id === tab.id).usedAt = Date.now() - 9 * 3600_000
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  const claudes = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id).length
  await sleep(500)
  assert.equal(claudes(), 1, 'asleep: unused past 8 hours')
  // you use it now: a message wakes it and it answers
  await rig.rpc('send', { target: tab.id, text: 'fresh work' })
  await until(async () => (await rig.screen(tab.id)).includes('answer: fresh work'), 'answered')
  await until(async () => (await rig.tab(ws.id, 'claude')).status === 'idle', 'its turn over')
  // a second turn, with nothing else changing meanwhile: its use is on disk before the power goes
  const sent = Date.now()
  await rig.rpc('send', { target: tab.id, text: 'more work' })
  await until(async () => (await rig.screen(tab.id)).includes('answer: more work'), 'answered again')
  await until(async () => (await rig.tab(ws.id, 'claude')).status === 'idle', 'that turn over')
  await sleep(300)
  const disk = JSON.parse(readFileSync(file, 'utf8')).tabs.find((x: any) => x.id === tab.id).usedAt
  assert.ok(disk >= sent, `its use saved: ${Math.round((sent - disk) / 1000)} s behind on disk`)
  // the power goes: the daemon and its agents killed, no shutdown
  const pid = rig.info().pid
  process.kill(pid, 'SIGKILL')
  await until(() => !alive(pid), 'the daemon gone')
  spawnSync('pkill', ['-KILL', '-f', rig.data])
  await rig.stop()
  await rig.start()
  await until(() => claudes() === 3, 'resumed at once after the crash, unlooked at')
  assert.equal(rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id).at(-1).args.includes(tab.resumeId), true, 'its own chat')
})
