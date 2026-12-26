// R2, E1: a turn's end the daemon didn't answer (restarting, or its loop blocked on a slow Keychain) is never lost:
// laki hook keeps it in <data>/hooks-late (src/cli/hook.ts) and the daemon replays it by the tab's key
// (daemon/hookSpool.ts), or took it after all once its loop was free: the turn ends once, either way
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fresh, until } from './helpers.ts'

// claude's Stop hook as its agent runs it: the tab's key from its file, the payload on stdin
const stop = (rig: any, tab: string, more = {}) =>
  new Promise<{ code: number | null; ms: number }>(done => {
    const t0 = Date.now()
    const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/cli/hook.ts', import.meta.url)), 'hook', 'idle'], { env: { ...rig.env, LAKI_TAB: tab, LAKI_HOOK_FILE: join(rig.data, 'tabkeys', tab, 'hook') } })
    p.on('exit', code => done({ code, ms: Date.now() - t0 }))
    // an odd number of bytes at a time: a letter or an emoji split between two reads (R37)
    const b = Buffer.from(JSON.stringify({ hook_event_name: 'Stop', session_id: 's1', ...more }))
    for (let i = 0; i < b.length; i += 7001) p.stdin.write(b.subarray(i, i + 7001))
    p.stdin.end()
  })
// the files kept: a tab's folder's (R22: <tab>/events.jsonl) and an older laki hook's flat <tab>.jsonl
const late = (rig: any) => (existsSync(join(rig.data, 'hooks-late')) ? (readdirSync(join(rig.data, 'hooks-late'), { recursive: true }) as string[]).filter(f => f.endsWith('.jsonl') || f.endsWith('.taken')) : [])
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
  const say = 'Готово 🎉, '.repeat(13_000) // over 200 KB
  const h = await stop(rig, tab.id, { say })
  assert.deepEqual([h.code, h.ms < 1500], [0, true], `laki hook exits 0 at once (${h.ms} ms)`)
  assert.deepEqual(late(rig), [`${tab.id}/events.jsonl`], 'kept, in its folder')
  const row = JSON.parse(readFileSync(join(rig.data, 'hooks-late', tab.id, 'events.jsonl'), 'utf8'))
  assert.equal(row.state, 'idle')
  assert.ok(row.payload.say === say, `every character whole: ${row.payload.say.match(/\uFFFD/g)?.length ?? 0} broken`)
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
  assert.deepEqual(late(rig), [`${tab.id}/events.jsonl`])
  await rig.start()
  await until(async () => (x => x.status === 'idle' && x.done)(await rig.tab(ws.id)), 'replayed at its start', 5000)
  assert.deepEqual(late(rig), [])
})

// R22: a tab's spool folder stays while it does (a Linux sandbox binds the folder: a rename in it never strands the tab's
// later lines), taken again and again in it; gone with its tab
test('R22: a tab\'s hook spool folder: taken more than once, the folder kept while the tab is, gone with it', async t => {
  const rig = await fresh(t)
  const { ws, tab } = await working(rig)
  const key = readFileSync(join(rig.data, 'tabkeys', tab.id, 'hook'), 'utf8').trim()
  const folder = join(rig.data, 'hooks-late', tab.id)
  for (const n of [1, 2]) {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit' } })
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'events.jsonl'), `${JSON.stringify({ tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop' }, key, at: Date.now() + 50 })}\n`)
    await until(() => (rig.out.match(/: taken now/g)?.length ?? 0) === n, `cycle ${n}: replayed`)
    await until(async () => (await rig.tab(ws.id)).status === 'idle', `cycle ${n}: its turn ended`)
    await until(() => !late(rig).length, `cycle ${n}: its file taken`)
    assert.ok(existsSync(folder), 'its folder kept: a sandbox may bind it')
  }
  await rig.rpc('tabClose', { id: tab.id })
  writeFileSync(join(folder, 'events.jsonl'), '')
  await until(() => !existsSync(folder), 'gone with its tab')
})

// R187: however long the daemon was away, and however busy the Mac
test('R187: a turn that ended hours ago with no daemon ends once as the next one takes its terminal back, with its time; one from before that turn or with a wrong key is dropped', async t => {
  const rig = await fresh(t)
  const { ws, tab } = await working(rig)
  const key = JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))[tab.id].hook
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
  const ago = (h: number) => Date.now() - h * 3600_000
  // its turn began 3 hours ago
  const pty = JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))
  pty[tab.id].turnAt = ago(3)
  writeFileSync(join(rig.data, 'pty.json'), JSON.stringify(pty), { mode: 0o600 })
  const row = (at: number, last: string, k = key) => `${JSON.stringify({ tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: last }, key: k, at })}\n`
  mkdirSync(join(rig.data, 'hooks-late', tab.id), { recursive: true })
  writeFileSync(join(rig.data, 'hooks-late', tab.id, 'events.jsonl'), row(ago(4), 'an earlier turn') + row(ago(2), 'All done.') + row(ago(1), 'not its key', 'x'.repeat(key.length)))
  await rig.start()
  const v = await until(async () => (x => x.status === 'idle' && x)(await rig.tab(ws.id)), 'its turn ended') as any
  assert.equal(v.last, 'All done.')
  assert.equal(v.done, true)
  assert.match(rig.out, /hook idle for \w+, 7\d\d\d s late/)
  assert.ok(!/an earlier turn|not its key/.test(JSON.stringify(v)))
})

test('R187: a plan limit heard hours late counts from when it was said: one that has reset since lets the agent go on, one still ahead keeps its time', async t => {
  for (const [said, ahead] of [['resets in 2 hours', false], ['resets in 6 hours', true]] as const) {
    const rig = await fresh(t)
    const { ws, tab } = await working(rig)
    const key = JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))[tab.id].hook
    assert.equal((await rig.cli('stop', '--keep')).code, 0)
    await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
    const ago = (h: number) => Date.now() - h * 3600_000
    const pty = JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))
    pty[tab.id].turnAt = ago(6)
    writeFileSync(join(rig.data, 'pty.json'), JSON.stringify(pty), { mode: 0o600 })
    mkdirSync(join(rig.data, 'hooks-late', tab.id), { recursive: true })
    writeFileSync(join(rig.data, 'hooks-late', tab.id, 'events.jsonl'), `${JSON.stringify({ tab: tab.id, state: 'failed', payload: { hook_event_name: 'StopFailure', error: 'rate_limit', last_assistant_message: `You've hit your limit · ${said}` }, key, at: ago(5) })}\n`)
    await rig.start()
    const v = await until(async () => (x => x.status === 'idle' && x)(await rig.tab(ws.id)), 'its turn ended') as any
    const min = Math.round((v.limit - Date.now()) / 60_000)
    assert.ok(ahead ? min > 55 && min <= 60 : min <= 0, `${said}: ${min} min from now`)
  }
})

test('R187: laki hook under a daemon that never answers and a slow stdin: gone in about a second, its turn end kept once', async t => {
  const rig = await fresh(t)
  const { tab } = await working(rig)
  const srv = createServer(() => {}) // takes the call, never answers
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const home = join(rig.home, 'busy')
  mkdirSync(home)
  writeFileSync(join(home, 'daemon.json'), JSON.stringify({ ...rig.info(), port: (srv.address() as AddressInfo).port }))
  const t0 = Date.now()
  const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/cli/hook.ts', import.meta.url)), 'hook', 'idle'], { env: { ...rig.env, LAKI_HOME: home, LAKI_TAB: tab.id, LAKI_HOOK: 'k'.repeat(32) }, stdio: ['pipe', 'ignore', 'ignore'] })
  setTimeout(() => p.stdin.on('error', () => {}).end(JSON.stringify({ hook_event_name: 'Stop' })), 600)
  const code = await new Promise(r => p.on('exit', r))
  assert.equal(code, 0)
  assert.ok(Date.now() - t0 < 2500, `${Date.now() - t0} ms`) // 1 s of its own, and node's start under load
  const rows = readFileSync(join(home, 'hooks-late', tab.id, 'events.jsonl'), 'utf8').trim().split('\n')
  assert.equal(rows.length, 1)
  assert.deepEqual([JSON.parse(rows[0]).state, JSON.parse(rows[0]).tab], ['idle', tab.id])
})
