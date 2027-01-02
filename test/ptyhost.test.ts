// R6: the pty host (src/ptyhost): its protocol over the socket, a host of another version started again only when it
// holds no live terminal, and a daemon killed mid-command that finds its terminals still running when it starts again
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { connect, createServer, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { frame, PTY_PROTO, reader } from '../src/ptyhost/proto.ts'
import { stopDaemon } from '../src/shared/conn.ts'
import { daemonCmd, fresh, seen, sleep, until } from './helpers.ts'

const hostTs = fileURLToPath(new URL('../src/ptyhost/main.ts', import.meta.url))
const running = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}
// a host in a data folder of its own, and a client of it: what it sent, and ask (a reply by its `re`)
function host(home: string, env: Record<string, string> = {}) {
  return spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', hostTs], { env: { ...process.env, LAKI_HOME: home, LAKI_TEST_PARENT: String(process.pid), ...env }, stdio: 'ignore' })
}
// token: the hello it starts with (the host's secret unless given; false: none)
async function client(home: string, token?: string | false) {
  const path = join(home, 'pty.sock')
  await until(() => existsSync(path) && existsSync(join(home, 'pty.secret')), 'the socket and its secret')
  const s = (await until(() => new Promise<Socket | false>(r => (c => (c.once('connect', () => r(c)), c.once('error', () => r(false))))(connect(path))), 'a connection')) as Socket
  const got: any[] = []
  s.on('data', reader(m => got.push(m)))
  let seq = 0
  const post = (m: object) => void s.write(frame(m))
  if (token !== false) post({ op: 'hello', token: token ?? readFileSync(join(home, 'pty.secret'), 'utf8') })
  const ask = async (m: object) => (re => (post({ ...m, re }), until(() => got.find(x => x.re === re), `a reply to ${JSON.stringify(m)}`)))(++seq)
  const text = (id: string) => got.filter(x => x.ev === 'data' && x.id === id).map(x => x.d).join('')
  return { s, got, post, ask, text }
}
// a client once the host takes it: the host may not have seen the last one go yet (it takes one at a time), and a
// connection it closes is tried again at once, not waited on
const own = async (home: string) =>
  (await until(() => client(home).then(c => Promise.race([c.ask({ op: 'hello' }).then(() => c, () => false as const), new Promise<false>(r => c.s.once('close', () => r(false)))])), 'a connection of its own')) as Awaited<ReturnType<typeof client>>

test('the pty host: a socket of the user alone; spawn, write, resize, attach from an offset, kill, list, forget; ops it has no name for are nothing; quit', async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-pty-'))
  const h = host(home, { LAKI_KILL_MS: '300' })
  t.after(() => (h.kill('SIGKILL'), rmSync(home, { recursive: true, force: true })))
  // no hello, or a wrong secret: closed before any op runs (it can't list, spawn or write), and it holds no place
  for (const [token, first] of [[false, { op: 'list', re: 1 }], ['0'.repeat(64), { op: 'list', re: 1 }], [false, { op: 'spawn', id: 'x', file: '/usr/bin/touch', args: [join(home, 'pwned')], cwd: home, env: {} }]] as const) {
    const bad = await client(home, token)
    bad.post(first)
    bad.post({ op: 'write', id: 'x', data: 'echo hi\r' })
    await new Promise(r => bad.s.once('close', r))
    assert.deepEqual(bad.got, [], `nothing answered (${token})`)
  }
  const idle = await client(home, false) // one that never says hello doesn't keep the daemon out
  const a = await client(home)
  assert.equal(statSync(join(home, 'pty.sock')).mode & 0o777, 0o600)
  assert.equal(statSync(join(home, 'pty.secret')).mode & 0o777, 0o600)
  assert.match(readFileSync(join(home, 'pty.secret'), 'utf8'), /^[0-9a-f]{64}$/)
  assert.ok(!existsSync(join(home, 'pwned')))
  idle.s.destroy()
  assert.deepEqual((({ version, pid }) => ({ version, pid }))(await a.ask({ op: 'hello' })), { version: PTY_PROTO, pid: h.pid })
  a.post({ op: 'spawn', id: 'one', file: '/bin/sh', args: ['-c', 'echo hello; echo "mask $(umask)"; read x; echo "got $x"; stty size; sleep 30'], cwd: home, env: { PATH: process.env.PATH ?? '' }, cols: 90, rows: 20 })
  const pid = (await until(() => a.got.find(x => x.ev === 'spawned' && x.id === 'one'), 'spawned')).pid
  assert.ok(running(pid))
  await until(() => a.text('one').includes('mask '), 'its first lines')
  assert.match(a.text('one'), new RegExp(`mask 0*${process.umask().toString(8)}\\b`), "the host's own umask (the socket's 077) isn't its terminals'")
  a.post({ op: 'resize', id: 'one', cols: 100, rows: 30 })
  a.post({ op: 'write', id: 'one', data: 'abc\r' })
  await until(() => a.text('one').includes('30 100'), 'what it read and its new size')
  assert.match(a.text('one'), /got abc/)
  // each data frame says where it starts: together they're the output, gapless
  const frames = a.got.filter(x => x.ev === 'data')
  assert.deepEqual(frames.map(x => x.at), frames.map((_, i) => frames.slice(0, i).reduce((n, x) => n + x.d.length, 0)))
  // one daemon at a time: a second connection is closed at once
  const no = connect(join(home, 'pty.sock'))
  await new Promise(r => no.once('close', r))
  // another connection once that one is gone (a daemon that started again): all of it, or from an offset; then what
  // it prints next
  const was = a.text('one')
  a.s.destroy()
  const b = await own(home)
  const all = await b.ask({ op: 'attach', id: 'one', from: 0 })
  assert.equal(all.d, was)
  assert.deepEqual([all.pid, all.cols, all.rows, all.exit, all.cut, all.trimmed], [pid, 100, 30, undefined, false, false])
  assert.equal((await b.ask({ op: 'attach', id: 'one', from: 5 })).d, was.slice(5))
  assert.equal((await b.ask({ op: 'attach', id: 'none' })).gone, true)
  assert.deepEqual((await b.ask({ op: 'list' })).ptys.map((p: any) => [p.id, p.pid, p.cols, p.rows, p.exit, p.start, p.end]), [['one', pid, 100, 30, undefined, 0, all.d.length]])
  // an id taken, a spawn that can't be, an op with no name: an exit with its why, or nothing
  b.post({ op: 'spawn', id: 'one', file: '/bin/sh', args: [], cwd: home, env: {} })
  assert.match((await until(() => b.got.find(x => x.ev === 'exit' && x.id === 'one'), 'refused')).error, /there already/)
  for (const op of ['constructor', 'toString', 'readFile', undefined]) b.post({ op, id: 'one', path: '/etc/passwd' })
  assert.equal((await b.ask({ op: 'list' })).ptys.length, 1)
  // killed: its whole job, an exit of 128 + the signal; kept in the list until forgotten
  b.post({ op: 'kill', id: 'one', signal: 'SIGKILL' })
  assert.equal((await until(() => b.got.find(x => x.ev === 'exit' && x.id === 'one' && !x.error), 'its exit')).code, 137)
  await until(() => !running(pid), 'the process gone')
  assert.equal((await b.ask({ op: 'list' })).ptys[0].exit, 137)
  b.post({ op: 'forget', id: 'one' })
  assert.deepEqual((await b.ask({ op: 'list' })).ptys, [])
  // R26: forgotten while it runs and traps SIGHUP: SIGKILL LAKI_KILL_MS later, not a process left for good
  b.post({ op: 'spawn', id: 'hup', file: '/bin/sh', args: ['-c', "trap '' HUP; echo ready; sleep 30"], cwd: home, env: { PATH: process.env.PATH ?? '' } })
  const hup = (await until(() => b.got.find(x => x.ev === 'spawned' && x.id === 'hup'), 'spawned')).pid
  await until(() => b.text('hup').includes('ready'), 'HUP trapped')
  b.post({ op: 'forget', id: 'hup' })
  await sleep(100)
  assert.ok(running(hup), 'SIGHUP alone leaves it')
  await until(() => !running(hup), 'SIGKILL ended it')
  // quit ends what still runs, the socket file with it
  b.post({ op: 'spawn', id: 'two', file: '/bin/sleep', args: ['30'], cwd: home, env: {} })
  const two = (await until(() => b.got.find(x => x.ev === 'spawned' && x.id === 'two'), 'spawned')).pid
  b.post({ op: 'quit' })
  await until(() => !running(h.pid!) && !running(two) && !existsSync(join(home, 'pty.sock')) && !existsSync(join(home, 'pty.secret')), 'the host, its terminal and its secret gone')
})

test('the pty host: a buffer cut past 2 MB is attached from a clean start (a line break or an escape, never inside a sequence), a reset before it', async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-pty-'))
  const h = host(home)
  t.after(() => (h.kill('SIGKILL'), rmSync(home, { recursive: true, force: true })))
  const a = await client(home)
  // 2.5 MB of colored lines (CSI sequences all through), then it waits
  a.post({ op: 'spawn', id: 'big', file: '/bin/sh', args: ['-c', `awk 'BEGIN { for (i = 0; i < 60000; i++) printf "\\033[1;3%dmline %d of the colored output\\033[0m\\n", i % 8, i; print "END" }'; sleep 30`], cwd: home, env: { PATH: process.env.PATH ?? '' }, cols: 80, rows: 24 })
  await until(() => a.text('big').includes('END'), 'all of it', 30000)
  const full = a.text('big')
  assert.ok(full.length > 2 << 20)
  const m = await a.ask({ op: 'attach', id: 'big', from: 0 })
  assert.equal(m.cut, true)
  assert.equal(m.trimmed, true, 'its start is gone')
  assert.equal(m.pre, '\x1b[0m\x1b[?25h', 'a reset first')
  // the daemon's replay: a dimmed line saying so, then the reset and the tail (ptyHost.ts replayOf)
  const { replayOf, TRIMMED } = await import('../src/daemon/ptyHost.ts')
  assert.equal(replayOf(m), TRIMMED + m.pre + m.d)
  assert.match(TRIMMED, /^\x1b\[2m--- earlier output trimmed after restart \(2 MB buffer\) ---\x1b\[0m\r\n$/)
  assert.equal(replayOf({ d: 'x', cut: true }), TRIMMED + 'x', "an older host's: its cut")
  assert.equal(replayOf({ d: 'x', trimmed: false }), 'x')
  assert.equal(full.slice(m.at), m.d, 'the rest, whole')
  assert.ok(full[m.at - 1] === '\n' || m.d[0] === '\x1b', `starts clean: ${JSON.stringify(m.d.slice(0, 20))}`)
  assert.ok(m.at - (full.length - (2 << 20)) < 4096 + 256, 'at most 4 KB past the cut')
  // from an offset still kept: as it is, no reset
  const later = await a.ask({ op: 'attach', id: 'big', from: m.at + 10 })
  assert.deepEqual([later.cut, later.pre, later.d, later.trimmed], [false, undefined, full.slice(m.at + 10), true])
})

test("the pty host: a daemon that stops reading is dropped past LAKI_PTY_SEND_MAX, its terminal kept for the next", async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-pty-'))
  const h = host(home, { LAKI_PTY_SEND_MAX: String(6 << 20) })
  t.after(() => (h.kill('SIGKILL'), rmSync(home, { recursive: true, force: true })))
  const a = await own(home)
  a.post({ op: 'spawn', id: 'loud', file: '/bin/sh', args: ['-c', 'while :; do printf "%01000d\\n" 0; done'], cwd: home, env: { PATH: process.env.PATH ?? '' }, cols: 80, rows: 24 })
  const pid = (await until(() => a.got.find(x => x.ev === 'spawned' && x.id === 'loud'), 'spawned')).pid
  a.s.pause() // a hung daemon: nothing read
  const b = await own(home) // one daemon at a time: taken only once the host dropped the one not reading
  a.s.destroy()
  assert.ok(running(pid), 'its terminal still runs')
  assert.deepEqual((await b.ask({ op: 'list' })).ptys.map((p: any) => [p.id, p.exit]), [['loud', undefined]])
  assert.ok((await b.ask({ op: 'attach', id: 'loud', from: 0 })).d.length > 0, 'attached again from the ring')
  b.post({ op: 'kill', id: 'loud', signal: 'SIGKILL' })
})

test('the pty host: with no terminal and no daemon it ends by itself; one of another version is started again only when it holds no live terminal', async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-pty-'))
  process.env.LAKI_HOME = home // the pty host's data folder (proto.ts reads it at each call; ptyHost.ts may be loaded already, by the buffer test)
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const idle = host(home, { LAKI_PTY_IDLE_MS: '300' })
  const c = await client(home)
  c.s.destroy()
  await until(() => !running(idle.pid!), 'the idle host gone')
  // one whose daemon never comes back ends too, whatever it still runs
  const lone = host(home, { LAKI_PTY_ORPHAN_MS: '400' })
  const lc = await client(home)
  lc.post({ op: 'spawn', id: 'left', file: '/bin/sleep', args: ['30'], cwd: home, env: {} })
  const left = (await until(() => lc.got.find(x => x.ev === 'spawned'), 'its terminal')).pid
  assert.ok(running(lone.pid!) && running(left))
  lc.s.destroy()
  await until(() => !running(lone.pid!) && !running(left), 'the orphaned host and its terminal gone')
  const old = host(home, { LAKI_PTY_VERSION: '7' })
  t.after(() => void old.kill('SIGKILL'))
  const raw = await client(home)
  raw.post({ op: 'spawn', id: 'busy', file: '/bin/sleep', args: ['30'], cwd: home, env: {} })
  await until(() => raw.got.find(x => x.ev === 'spawned'), 'its terminal')
  raw.s.destroy()
  const pty = await import('../src/daemon/ptyHost.ts')
  await until(() => pty.ptyUp().then(() => true, () => false), 'the host takes this daemon')
  assert.equal(pty.ptyOn(), true)
  assert.deepEqual((await pty.ptyList()).map(p => p.id), ['busy']) // kept: a turn isn't ended for an update
  assert.ok(running(old.pid!))
  pty.ptyClose()
  await until(() => !pty.ptyOn(), 'the connection closed')
  assert.equal(pty.ptyPid(), old.pid)
  const raw2 = await own(home)
  raw2.post({ op: 'forget', id: 'busy' })
  await raw2.ask({ op: 'list' })
  raw2.s.destroy()
  await until(() => pty.ptyUp().then(() => pty.ptyPid() !== old.pid, () => false), 'none live now: quit, and one of this version started')
  await until(() => !running(old.pid!), 'the old host gone')
  assert.ok(existsSync(join(home, 'ptyhost.log')), "the new host's log in this data folder, never the default one")
  assert.deepEqual(await pty.ptyList(), [])
  const hello = { pid: pty.ptyPid() }
  t.after(() => void (running(hello.pid) && process.kill(hello.pid, 'SIGKILL')))
  // a terminal taken back while it prints (ptyAdopt's attach, then flow): the host's buffer, then what came after, in
  // order, none of it twice
  const noisy = new pty.HostPty('n1', { file: '/bin/sh', args: ['-c', 'i=0; while [ $i -lt 20000 ]; do echo "n$i"; i=$((i+1)); done; sleep 30'], cwd: home, env: {}, cols: 80, rows: 24 })
  let first = ''
  noisy.onData(d => (first += d))
  await until(() => first.includes('n50\r'), 'it prints')
  const back = new pty.HostPty('n1')
  let after = ''
  let gone: number | undefined
  back.onData(d => (after += d))
  back.onExit(e => (gone = e.exitCode))
  const was = await back.attach()
  back.flow()
  await until(() => (was + after).includes('n19999\r'), 'all of it')
  assert.deepEqual((was + after).match(/n\d+/g), Array.from({ length: 20000 }, (_, i) => `n${i}`))
  // the connection lost with the host still there (a bad frame drops it): its terminals kept, attached again from
  // where their output got to, what they printed meanwhile drawn, what was typed meanwhile sent once it's back
  const np = back.pid
  assert.ok(running(np))
  const tick = new pty.HostPty('g1', { file: '/bin/sh', args: ['-c', 'i=0; while [ $i -lt 300 ]; do echo "g$i"; i=$((i+1)); sleep 0.01; done; sleep 30'], cwd: home, env: {}, cols: 80, rows: 24 })
  let ticks = ''
  tick.onData(d => (ticks += d))
  const cat = new pty.HostPty('c1', { file: '/bin/cat', args: [], cwd: home, env: {}, cols: 80, rows: 24 })
  let echoed = ''
  cat.onData(d => (echoed += d))
  await until(() => ticks.includes('g20\r') && cat.pid > 0, 'they run')
  pty.ptyClose(true)
  cat.write('typed-in-the-gap\r')
  await until(() => pty.ptyOn() && ticks.includes('g299\r'), 'attached again, the output whole', 15000)
  assert.deepEqual(ticks.match(/g\d+/g), Array.from({ length: 300 }, (_, i) => `g${i}`), 'every line once, in order')
  await until(() => echoed.includes('typed-in-the-gap'), 'what was typed meanwhile')
  assert.deepEqual([gone, back.pid, running(np), pty.ptyPid()], [undefined, np, true, hello.pid])
  assert.deepEqual((await pty.ptyList()).map(p => p.id).sort(), ['c1', 'g1', 'n1'])
  // one that can't be dialed for longer than the old 3 s (a Mac asleep; its socket moved away here) while the host
  // lives: kept, dialed on, attached again once it answers; never a SIGHUP
  const sockAt = join(home, 'pty.sock')
  pty.ptyClose(true)
  renameSync(sockAt, `${sockAt}.away`)
  await sleep(4000)
  assert.deepEqual([gone, running(np), pty.ptyOn()], [undefined, true, false], 'kept meanwhile')
  renameSync(`${sockAt}.away`, sockAt)
  await until(() => pty.ptyOn(), 'attached again', 15000)
  cat.write('after-the-sleep\r')
  await until(() => echoed.includes('after-the-sleep'), 'the same terminal answers')
  // told gone (the connection closed for good) while a live tab still holds one (core's keep): never ended as an
  // orphan, regained asked to take it back; the rest ended
  pty.ptyClose()
  await until(() => !pty.ptyOn(), 'the connection closed')
  await pty.ptyUp()
  let regained = 0
  pty.ptyHooks({ keep: () => new Set(['c1']), regained: () => void regained++ })
  assert.equal(pty.ptyLost('c1'), true)
  await pty.ptyOrphans()
  await until(async () => (await pty.ptyList()).map(p => p.id).join() === 'c1' && !running(np), 'the rest ended')
  assert.equal(regained, 1)
  pty.ptyHooks({})
  pty.ptyForget('c1')
  await until(async () => (await pty.ptyList()).length === 0, 'let go')
  // a HostPty as Session uses it: output, exit, and a host that goes takes its terminals with a line saying so
  const p = new pty.HostPty('t1', { file: '/bin/sh', args: ['-c', 'echo up; sleep 30'], cwd: home, env: {}, cols: 80, rows: 24 })
  let out = ''
  let exit: number | undefined
  p.onData(d => (out += d))
  p.onExit(e => (exit = e.exitCode))
  assert.equal(p.pid, -1) // never 0 before the host says
  await until(() => out.includes('up') && p.pid > 0, 'its output and pid')
  process.kill(hello.pid, 'SIGKILL')
  await until(() => exit === 1, 'its exit')
  assert.match(out, /the pty host is gone/)
  assert.equal(pty.ptyOn(), false)
  pty.ptyClose() // and no new one started for this test
})

test("a daemon killed mid-command starts again: the terminal still runs, its output whole, its start's token and keys still its own; laki stop ends them, --keep doesn't", async t => {
  const rig = await fresh(t) // R9: a new install's default, on
  assert.equal((await rig.rpc('state')).settings.ptyHost, true)
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the pty host')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const shell = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === w.id), 'its shell')
  const target = `${w.id}/${shell.id}`
  const said = join(rig.home, 'said')
  const aw = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ag' })
  const agent = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === aw.id && x.kind === 'agent'), 'an agent')
  await until(async () => (await rig.screen(`${aw.id}/${agent.id}`)).includes('> '), 'its prompt')
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === shell.id)?.status !== undefined, 'the shell up')
  await rig.rpc('input', { tab: shell.id, data: `echo "$$ $(cat "$LAKI_TAB_TOKEN_FILE")" > ${said}; for i in 1 2 3 4 5 6 7 8; do echo line-$i; sleep 0.4; done\r` })
  await until(async () => (await rig.screen(target)).includes('line-2'), 'its first lines')
  const [pid, token] = readFileSync(said, 'utf8').trim().split(' ')
  const kept = JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))
  assert.equal(kept[shell.id].token, token)
  assert.equal(statSync(join(rig.data, 'pty.json')).mode & 0o777, 0o600)
  const post = async (bearer: string) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${bearer}` }, body: JSON.stringify({ method: 'ping', params: {} }) })).status
  assert.equal(await post(token), 200)
  // the daemon dies as a crash does: no shutdown, nothing saved
  const daemon = rig.info().pid
  process.kill(daemon, 'SIGKILL')
  await until(() => !running(daemon), 'the daemon gone')
  assert.ok(running(Number(pid)), 'its shell lives on')
  await rig.start()
  const tab = (await rig.rpc('state')).tabs.find((x: any) => x.id === shell.id)
  assert.ok(tab && !tab.asleep, 'the tab is there, not waiting to start')
  // every line, the ones printed while no daemon ran too, once each
  const screen = (await until(async () => (s => s.includes('line-8') && s)(await rig.screen(target)), 'the rest of its output')) as string
  for (let i = 1; i <= 8; i++) assert.equal(screen.split(`\nline-${i}`).length - 1, 1, `line-${i} once in:\n${screen}`)
  // the agent too: its screen as it was, and its hooks (this start's key, kept) still its own
  assert.match(await rig.screen(`${aw.id}/${agent.id}`), /> /)
  await rig.rpc('send', { target: `${aw.id}/${agent.id}`, text: 'ask' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === agent.id)?.status === 'waiting', "the agent's hook heard")
  // the same process, typed into as before; its start's token still says who
  await rig.rpc('input', { tab: shell.id, data: 'echo "still $$"\r' })
  await until(async () => (await rig.screen(target)).includes(`still ${pid}`), 'the same shell answers')
  assert.equal(await post(token), 200)
  // stopped with --keep, started again: still there
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
  assert.ok(running(Number(pid)))
  await rig.start()
  await rig.rpc('input', { tab: shell.id, data: 'echo "third $$"\r' })
  await until(async () => (await rig.screen(target)).includes(`third ${pid}`), 'the same shell again')
  // stopped by its pid, as an app it refuses stops it (another copy of Laki: the bar's Restart, freshDaemon): kept too.
  // stopDaemon ends only a built daemon, so not from source (LAKI_TEST_SRC=1)
  const stopKeep = join(rig.data, 'stop-keep')
  if (daemonCmd().at(-1)!.endsWith('daemon.js')) {
    const was = process.env.LAKI_HOME
    process.env.LAKI_HOME = rig.data // conn.ts' folder
    try {
      assert.ok(await stopDaemon(rig.info().pid), 'it stopped')
    } finally {
      if (was === undefined) delete process.env.LAKI_HOME
      else process.env.LAKI_HOME = was
    }
    assert.ok(running(Number(pid)), 'the shell goes on')
    assert.ok(!existsSync(stopKeep), 'its word taken back')
    await rig.start()
    await rig.rpc('input', { tab: shell.id, data: 'echo "fourth $$"\r' })
    await until(async () => (await rig.screen(target)).includes(`fourth ${pid}`), 'the same shell under the next daemon')
  }
  // a plain stop ends the terminals and the host (a word left for another daemon's pid is none of its)
  writeFileSync(stopKeep, '1')
  await rig.stop()
  await until(() => !running(Number(pid)) && !existsSync(join(rig.data, 'pty.sock')), 'the shell and the host gone')
  // the setting turned off, then a crash: the host left behind is ended as the next daemon starts, nothing runs unseen
  await rig.start()
  const again = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === shell.id && !x.asleep), 'the shell started again')
  const out2 = join(rig.home, 'said2')
  await rig.rpc('input', { tab: again.id, data: `echo $$ > ${out2}\r` })
  const pid2 = Number(await until(() => existsSync(out2) && readFileSync(out2, 'utf8').trim(), 'its pid'))
  await rig.rpc('settingsSet', { ptyHost: false })
  const d2 = rig.info().pid
  process.kill(d2, 'SIGKILL')
  await until(() => !running(d2), 'the daemon gone')
  assert.ok(running(pid2))
  await rig.start()
  await until(() => !running(pid2) && !existsSync(join(rig.data, 'pty.sock')), 'the host and its shell ended')
})

// an agent mid-turn as the daemon dies: pty.json keeps its turn, so the adopted tab reads running (not idle) and what
// you send waits for its Stop, as before the crash
test('a daemon killed mid-turn: the adopted agent stays running and holds what you send until its Stop hook', async t => {
  const rig = await fresh(t)
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the pty host')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ag' })
  const agent = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === w.id && x.kind === 'agent'), 'an agent')
  const target = `${w.id}/${agent.id}`
  await until(async () => (await rig.screen(target)).includes('> '), 'its prompt')
  await rig.rpc('hook', { tab: agent.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  const kept = () => JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))[agent.id]
  await until(() => kept()?.status === 'running', 'its turn kept')
  assert.ok(kept().turnAt > 0)
  const daemon = rig.info().pid
  process.kill(daemon, 'SIGKILL')
  await until(() => !running(daemon), 'the daemon gone')
  await rig.start()
  const status = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === agent.id)?.status
  assert.equal(await status(), 'running', 'still mid-turn')
  assert.deepEqual(await rig.rpc('send', { target, text: 'after-the-restart', whenIdle: true }), { tab: agent.id, queued: 1 })
  await sleep(300)
  assert.ok(!(await rig.screen(target)).includes('after-the-restart'), 'held')
  await rig.rpc('hook', { tab: agent.id, state: 'done', payload: { last_assistant_message: 'ok' } })
  await until(async () => (await rig.screen(target)).includes('after-the-restart'), 'sent at its Stop')
  await until(() => kept()?.status === undefined, 'its turn over in pty.json too')
})

// U378: a shell's question isn't a turn: over while the daemon was down, its tab asks nothing afterwards
test('a daemon killed while a shell asks [y/N], the question over before the next one starts: the shell is not left asking', async t => {
  const rig = await fresh(t, { env: { LAKI_QUIET_MS: '600' } })
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the pty host')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const sh = () => rig.tab(w.id, 'shell')
  const shell = await until(sh, 'the shell')
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  const [go, over] = [join(rig.home, 'go'), join(rig.home, 'over')]
  await rig.rpc('input', { tab: shell.id, data: `sh -c 'printf "Publish? [y/N] "; until [ -f ${go} ]; do sleep 0.1; done; echo; touch ${over}'\r` })
  await until(async () => (await sh()).status === 'waiting', 'it asks', 12000)
  await until(() => JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))[shell.id]?.status === 'waiting', 'kept')
  const daemon = rig.info().pid
  process.kill(daemon, 'SIGKILL')
  await until(() => !running(daemon), 'the daemon gone')
  writeFileSync(go, '')
  await until(() => existsSync(over), 'the question over')
  await rig.start()
  await assert.rejects(rig.rpc('answer', { tab: shell.id, n: 1, label: 'Yes' }), /isn't asking anything now/)
})

// a lost connection to a pty host that still runs (a bad frame drops it; the rig's SIGUSR2 does it here): its tabs go
// on, the lines printed meanwhile drawn once each, the same process; a host that dies ends them as before
test('a dropped pty host connection: the tab goes on, its output whole, the same process; a dead host ends that, and the tab comes back', async t => {
  const rig = await fresh(t)
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the pty host')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const aw = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ag', prompt: 'busy' })
  const agent = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === aw.id && x.kind === 'agent'), 'an agent')
  await until(async () => (await rig.screen(`${aw.id}/${agent.id}`)).includes('> '), 'its prompt')
  const shell = await rig.rpc('tabNew', { ws: aw.id, kind: 'shell' })
  const target = `${aw.id}/${shell.id}`
  const said = join(rig.home, 'said')
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === shell.id)?.status !== undefined, 'the shell up')
  await rig.rpc('input', { tab: shell.id, data: `echo $$ > ${said}; for i in $(seq 1 30); do echo tick-$i; sleep 0.1; done\r` })
  await until(async () => (await rig.screen(target)).includes('tick-3'), 'its first lines')
  const pid = Number(readFileSync(said, 'utf8').trim())
  process.kill(rig.info().pid, 'SIGUSR2')
  await until(() => /back: \d+ terminals attached again/.test(rig.out), 'attached again')
  const screen = (await until(async () => (s => s.includes('tick-30') && s)(await rig.screen(target)), 'the rest of its output')) as string
  for (let i = 1; i <= 30; i++) assert.equal(screen.match(new RegExp(`^tick-${i}\\s*$`, 'gm'))?.length, 1, `tick-${i} once in:\n${screen}`)
  assert.ok(running(pid), 'the same shell')
  await rig.rpc('input', { tab: shell.id, data: 'echo "same $$"\r' })
  await until(async () => (await rig.screen(target)).includes(`same ${pid}`), 'it answers as before')
  assert.match(rig.out, /connection lost: \d+ terminals kept/)
  assert.doesNotMatch(await rig.screen(`${aw.id}/${agent.id}`), /the pty host is gone/, 'the agent tab too')
  // the host dies: its terminals with it, their tabs back on another (R175: ptyhost-died.test.ts)
  const host = Number(/## Pty host\non; running, pid (\d+)/.exec(await rig.rpc('diagnostics'))![1])
  process.kill(host, 'SIGKILL')
  await until(() => !running(pid), 'the shell gone with it')
  await until(async () => (await rig.screen(target)).includes('before the restart'), 'its tab back, under its old text')
})

// the host behind a relay of the test's: at a connection's attach, hold says what becomes of it (n: the attaches seen so
// far; 'drop': the connection closed in the middle of it; a number: passed on that many ms later; else at once)
async function relay(t: { after: (f: () => void) => void }, home: string, hold: (n: number) => 'drop' | number | undefined) {
  const at = join(home, 'pty.sock')
  renameSync(at, `${at}.real`)
  const seen: string[] = []
  const srv = createServer(c => {
    const up = connect(`${at}.real`)
    const end = () => (c.destroy(), up.destroy())
    c.on('error', end).on('close', end)
    up.on('error', end).on('close', end).pipe(c)
    c.on('data', reader(m => {
      const how = m.op === 'attach' ? (seen.push(m.id), hold(seen.length)) : undefined
      if (how === 'drop') return end()
      if (how) return void setTimeout(() => up.destroyed || up.write(frame(m)), how)
      up.write(frame(m))
    }))
  })
  await new Promise<void>(r => srv.listen(at, r))
  t.after(() => void srv.close())
  return seen
}
// a shell tab that counts in its terminal, its pid said, and an agent beside it
async function ticking(t: Parameters<typeof fresh>[0], env: Record<string, string>) {
  const rig = await fresh(t, { env })
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the pty host')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'ag' })
  const shell = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })
  const target = `${ws.id}/${shell.id}`
  const said = join(rig.home, 'said')
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === shell.id)?.status !== undefined, 'the shell up')
  await rig.rpc('input', { tab: shell.id, data: `echo $$ > ${said}; for i in $(seq 1 60); do echo tick-$i; sleep 0.05; done\r` })
  await until(async () => (await rig.screen(target)).includes('tick-3'), 'its first lines')
  const pid = Number(readFileSync(said, 'utf8').trim())
  // the same process, on the same tab, its output whole, and it answers
  const whole = async () => {
    const text = (await until(async () => (s => s.includes('tick-60') && s)(await rig.screen(target)), 'the rest of its output', 20000)) as string
    for (let i = 1; i <= 60; i++) assert.equal(text.match(new RegExp(`^tick-${i}\\s*$`, 'gm'))?.length, 1, `tick-${i} once in:\n${text}`)
    assert.ok(running(pid), 'the same shell')
    await rig.rpc('input', { tab: shell.id, data: 'echo "same $$"\r' })
    await until(async () => (await rig.screen(target)).includes(`same ${pid}`), 'it answers as before')
    assert.doesNotMatch(await rig.screen(target), /the pty host is gone/)
  }
  return { rig, pid, whole, target }
}

test('R41: an attach the host answers too late is tried again: no output lost, none drawn twice, the tab goes on', async t => {
  const { rig, whole } = await ticking(t, { LAKI_PTY_ASK_MS: '300' })
  const seen = await relay(t, rig.data, n => (n <= 2 ? 900 : undefined))
  process.kill(rig.info().pid, 'SIGUSR2')
  await until(() => seen.length >= 3, 'tried again')
  await whole()
  assert.match(rig.out, /the pty host didn't answer/)
})

test('R42: the connection dropped again in the middle of an attach: the process runs on, its tab goes on with it', async t => {
  const { rig, whole } = await ticking(t, {})
  const seen = await relay(t, rig.data, n => (n <= 2 ? 'drop' : undefined))
  process.kill(rig.info().pid, 'SIGUSR2')
  await until(() => seen.length >= 3, 'attached again')
  await whole()
})

test('R42: a daemon that starts while the host is slow to attach: the process runs on, its tab has it and then its output', async t => {
  const { rig, pid, whole, target } = await ticking(t, { LAKI_PTY_ASK_MS: '300' })
  const was = rig.info().pid
  process.kill(was, 'SIGKILL')
  await until(() => !running(was), 'the daemon gone')
  const seen = await relay(t, rig.data, n => (n <= 2 ? 1500 : undefined))
  await rig.start()
  assert.ok(running(pid), 'not ended as an orphan')
  assert.ok((await rig.rpc('state')).tabs.some((x: any) => target.endsWith(x.id)), 'its tab is there')
  await until(() => seen.length >= 3, 'tried again', 15000)
  await whole()
})

// R9: on by default for a new install; a host that can't start or speaks another protocol leaves new terminals in the
// daemon, said in the view (ptyHostOff) and the diagnostics; the switch works both ways
test('R9: a fresh world has the pty host on; one that fails to start or speaks another protocol falls back, says why; off and on again', async t => {
  const rig = await fresh(t)
  assert.equal((await rig.rpc('state')).settings.ptyHost, true)
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the pty host')
  assert.match(await rig.rpc('diagnostics'), new RegExp(`## Pty host\non; running, pid \\d+, protocol ${PTY_PROTO}`))
  assert.equal((await rig.rpc('state')).ptyHostOff, undefined)
  // off: the host goes as the next daemon starts, new tabs in the daemon; on again: the host back
  await rig.rpc('settingsSet', { ptyHost: false })
  await rig.stop()
  await rig.start()
  await until(() => !existsSync(join(rig.data, 'pty.sock')), 'no host')
  assert.match(await rig.rpc('diagnostics'), /## Pty host\noff; not running/)
  await rig.rpc('settingsSet', { ptyHost: true })
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the host again')
  await until(async () => /## Pty host\non; running/.test(await rig.rpc('diagnostics')), 'the daemon connected to it')
  // one that can't start (its log can't be opened): new terminals in the daemon, the reason in the view
  await rig.stop()
  await until(() => !existsSync(join(rig.data, 'pty.sock')), 'the host gone with laki stop')
  rmSync(join(rig.data, 'ptyhost.log'), { force: true })
  mkdirSync(join(rig.data, 'ptyhost.log'))
  await rig.start()
  const off = await until(async () => (await rig.rpc('state')).ptyHostOff, 'the reason')
  assert.match(off, /the pty host didn't start \(EISDIR/)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === w.id), 'its shell')
  await rig.rpc('input', { tab: tab.id, data: 'echo in-daemon-ok\r' })
  await until(async () => (await rig.screen(`${w.id}/${tab.id}`)).includes('in-daemon-ok'), 'a terminal all the same')
  assert.match(await rig.rpc('diagnostics'), /## Pty host\non; not running: the pty host didn't start/)
  // R6: what kept it from starting gone, it's up by itself: tried again after a while, not once
  await rig.stop()
  rig.env.LAKI_PTY_RETRY_MS = '100,900,100000'
  await rig.start()
  assert.match(await until(async () => (await rig.rpc('state')).ptyHostOff, 'off again'), /didn't start/)
  await sleep(500) // past two tries that failed
  rmSync(join(rig.data, 'ptyhost.log'), { recursive: true, force: true })
  await until(async () => /## Pty host\non; running/.test(await rig.rpc('diagnostics')), 'up by a later try')
  await until(async () => !(await rig.rpc('state')).ptyHostOff, 'the view told')
  const w1 = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh1' })
  const tab1 = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === w1.id), 'its shell')
  await until(() => JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))[tab1.id], 'a new terminal in the host')
  // one that came up counts from the first wait again as it dies, not from where the failures before it got to
  const hostOf = async () => Number(/## Pty host\non; running, pid (\d+)/.exec(await rig.rpc('diagnostics'))?.[1])
  const died = await hostOf()
  process.kill(died, 'SIGKILL')
  await until(async () => ((h: number) => h && h !== died)(await hostOf()), 'another one soon')
  await rig.stop()
  // another protocol, again after a start anew (its env says so): kept, new terminals in the daemon, said
  rig.env.LAKI_PTY_VERSION = String(PTY_PROTO + 50)
  await rig.start()
  assert.match(await until(async () => (await rig.rpc('state')).ptyHostOff, 'the reason'), new RegExp(`it speaks protocol ${PTY_PROTO + 50}, this Laki ${PTY_PROTO}`))
  const w2 = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh2' })
  const tab2 = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === w2.id), 'its shell')
  await rig.rpc('input', { tab: tab2.id, data: 'echo still-ok\r' })
  await until(async () => (await rig.screen(`${w2.id}/${tab2.id}`)).includes('still-ok'), 'a terminal all the same')
})

// R9: an install from before the default (its state.json without ptyHost) keeps its terminals in the daemon until it
// answers the one notice; a new data folder starts with it on and is never asked
test("R9: an install from before keeps the pty host off until it answers its one notice: Turn on, then never asked again", async t => {
  const rig = await fresh(t)
  const s0 = (await rig.rpc('state')).settings
  assert.deepEqual([s0.ptyHost, s0.ptyHostAsked], [true, true], 'a new data folder: on, nothing to ask')
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  delete st.settings.ptyHost
  delete st.settings.ptyHostAsked
  writeFileSync(file, JSON.stringify(st))
  rig.env.LAKI_TEST_ASK_PTY = '1'
  await rig.start()
  assert.equal((await rig.rpc('state')).settings.ptyHost, undefined, 'off, as it was')
  const app = await rig.connect()
  const n = await seen(app, (e: any) => e.ev === 'notice' && /Keep terminals alive/.test(e.title), 'its notice')
  assert.deepEqual(n.choices, ['Turn on', 'Not now'])
  await rig.rpc('alertAnswer', { id: n.id, choice: 'Turn on' })
  await until(async () => (await rig.rpc('state')).settings.ptyHost === true, 'on')
  assert.equal((await rig.rpc('state')).settings.ptyHostAsked, true)
  app.close()
  // answered: the next start says nothing
  await rig.stop()
  await rig.start()
  const again = await rig.connect()
  await seen(again, (e: any) => e.ev === 'state', 'its first view') // the notices up come as it connects
  await sleep(300)
  assert.ok(!again.events.some((e: any) => e.ev === 'notice' && /Keep terminals alive/.test(e.title)), 'asked once')
  again.close()
  delete rig.env.LAKI_TEST_ASK_PTY
})

test('proto frame/reader: split header, multi-chunk payload, coalesced frames, multibyte utf-8, empty chunk', () => {
  const msgs = [{ op: 'a', text: 'привіт 🚀' }, { op: 'b', big: 'x'.repeat(20000) }, { op: 'c', n: 3 }]
  const wire = Buffer.concat(msgs.map(frame))
  const got: unknown[] = []
  const feed = reader(m => got.push(m))
  feed(Buffer.alloc(0))
  // feed 2 bytes (split header), 3 bytes, then irregular chunks through the large payload and coalesced tail
  let i = 0
  for (const step of [2, 3, 1, 7, 1024, 4096, 8192, wire.length]) {
    if (i >= wire.length) break
    feed(wire.subarray(i, Math.min(wire.length, i + step)))
    i += step
  }
  assert.deepEqual(got, msgs)
})
