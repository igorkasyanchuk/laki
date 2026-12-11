// R2, E1: a turn's end the daemon didn't answer (restarting, or its loop blocked on a slow Keychain) is never lost:
// laki hook keeps it in <data>/hooks-late (src/cli/hook.ts) and the daemon replays it by the tab's key
// (daemon/hookSpool.ts), or took it after all once its loop was free: the turn ends once, either way
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fresh, until } from './helpers.ts'

// claude's Stop hook as its agent runs it: the tab's key from its file, the payload on stdin
const stop = (rig: any, tab: string) =>
  new Promise<{ code: number | null; ms: number }>(done => {
    const t0 = Date.now()
    const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/cli/hook.ts', import.meta.url)), 'hook', 'idle'], { env: { ...rig.env, LAKI_TAB: tab, LAKI_HOOK_FILE: join(rig.data, 'tabkeys', tab, 'hook') } })
    p.on('exit', code => done({ code, ms: Date.now() - t0 }))
    p.stdin.end(JSON.stringify({ hook_event_name: 'Stop', session_id: 's1' }))
  })
const late = (rig: any) => (existsSync(join(rig.data, 'hooks-late')) ? readdirSync(join(rig.data, 'hooks-late')) : [])
async function working(rig: any) {
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (t => t?.status === 'idle' && t)(await rig.tab(ws.id)), 'its first turn done')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit' } })
  assert.equal((await rig.tab(ws.id)).status, 'running')
  return { ws, tab }
}

test('R2: a Stop while the daemon is down (stop --keep, its terminals kept) is kept and replayed as it starts', async t => {
  const rig = await fresh(t)
  const { ws, tab } = await working(rig)
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
  const h = await stop(rig, tab.id)
  assert.deepEqual([h.code, h.ms < 1500], [0, true], `laki hook exits 0 at once (${h.ms} ms)`)
  assert.deepEqual(late(rig), [`${tab.id}.jsonl`], 'kept')
  const row = JSON.parse(readFileSync(join(rig.data, 'hooks-late', `${tab.id}.jsonl`), 'utf8'))
  assert.equal(row.state, 'idle')
  await rig.start()
  await until(async () => (x => x.status === 'idle' && x.done)(await rig.tab(ws.id)), 'its turn ended: replayed')
  await until(() => !late(rig).length, 'the file taken')
  assert.match(rig.out, /hook idle for [\w-]+, \d+ s late .*: taken now/)
  // one kept with another start's key (a forged one): dropped, never taken
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit' } })
  writeFileSync(join(rig.data, 'hooks-late', `${tab.id}.jsonl`), `${JSON.stringify({ tab: tab.id, state: 'idle', payload: {}, key: 'f'.repeat(64), at: Date.now() })}\n`)
  await until(() => !late(rig).length, 'read')
  assert.equal(rig.out.match(/: taken now/g)?.length, 1, 'a wrong key: dropped') // (its quiet screen ends the turn anyway: sweepRunning)
})

test("E1: a Stop while the daemon's loop is blocked on a slow Keychain (2 s) is not lost: its turn ends once", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), readFileSync(new URL('./fakes/keychain-security', import.meta.url), 'utf8'), { mode: 0o755 })
  const { ws, tab } = await working(rig)
  writeFileSync(join(rig.home, 'security-slow'), '2000') // each find from now on: 2 s, the daemon's sync spawn waiting on it
  const key = rig.rpc('aiKey', { key: 'sk-or-v1-fake' }) // a write read back: a blocked loop
  await new Promise(r => setTimeout(r, 150))
  const h = await stop(rig, tab.id)
  assert.equal(h.code, 0)
  assert.ok(h.ms < 1500, `laki hook never waits on it (${h.ms} ms)`)
  await key.catch(() => {})
  assert.match(readFileSync(join(rig.home, 'fake.log'), 'utf8'), /^security found /m, 'the loop did wait on a slow find')
  await until(async () => (x => x.status === 'idle' && x.done)(await rig.tab(ws.id)), 'its turn ended', 15000)
  await until(() => !late(rig).length, 'nothing left kept')
  assert.ok((rig.out.match(/hook idle for .* late/g) ?? []).length <= 1, 'once')
})

// R18: a kept Stop a little before a tool's background hook (PostToolUse, whose time is later) still ends the turn
test('R18: a kept Stop just before a later background PostToolUse still ends its turn', async t => {
  const rig = await fresh(t)
  const { ws, tab } = await working(rig)
  const at = Date.now()
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PostToolUse', tool_name: 'Read' }, at: at + 80 })
  const key = readFileSync(join(rig.data, 'tabkeys', tab.id, 'hook'), 'utf8').trim()
  mkdirSync(join(rig.data, 'hooks-late'), { recursive: true })
  writeFileSync(join(rig.data, 'hooks-late', `${tab.id}.jsonl`), `${JSON.stringify({ tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop' }, key, at })}\n`)
  await until(() => /hook idle for [\w-]+, \d+ s late .*: taken now/.test(rig.out), 'replayed, not dropped')
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'its turn ended')
  assert.deepEqual(late(rig), [], 'its file gone once replayed')
})

// R18: kept hooks replay as the daemon starts, not at its first sweep (here: none for 10 minutes)
test('R18: a Stop kept while the daemon was down is replayed as it starts, before any sweep', async t => {
  const rig = await fresh(t, { env: { LAKI_SWEEP_MS: '600000' } })
  const { ws, tab } = await working(rig)
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
  assert.equal((await stop(rig, tab.id)).code, 0)
  assert.deepEqual(late(rig), [`${tab.id}.jsonl`])
  await rig.start()
  await until(async () => (x => x.status === 'idle' && x.done)(await rig.tab(ws.id)), 'replayed at its start', 5000)
  assert.deepEqual(late(rig), [])
})
