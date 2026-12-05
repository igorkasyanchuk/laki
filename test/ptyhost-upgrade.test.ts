// ptyHost.ts' upgrade (no daemon: test:fast): a host of an older protocol is kept while it holds a live terminal (an
// update never ends a turn); once that one ends it's quit and started again on PTY_PROTO, and the next terminal runs there
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { connect, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { frame, PTY_PROTO, reader } from '../src/ptyhost/proto.ts'
import { until } from './helpers.ts'

const hostTs = fileURLToPath(new URL('../src/ptyhost/main.ts', import.meta.url))
const running = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

test("the pty host: an older protocol's, kept for its live terminal, is started again on this one as that terminal ends; the next runs there", async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-ptyup-'))
  Object.assign(process.env, { LAKI_HOME: home, LAKI_TEST_PARENT: String(process.pid) }) // ptyHost.ts' data folder, read as it loads
  const kids: number[] = []
  t.after(() => {
    for (const p of kids) if (running(p)) process.kill(p, 'SIGKILL')
    rmSync(home, { recursive: true, force: true })
  })
  const old = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', hostTs], { env: { ...process.env, LAKI_PTY_VERSION: '7' }, stdio: 'ignore' })
  kids.push(old.pid!)
  // its terminal, started by an earlier daemon (a client of its own), waiting on a line
  await until(() => existsSync(join(home, 'pty.sock')) && existsSync(join(home, 'pty.secret')), 'its socket')
  const s = (await until(() => new Promise<Socket | false>(r => (c => (c.once('connect', () => r(c)), c.once('error', () => r(false))))(connect(join(home, 'pty.sock')))), 'a connection')) as Socket
  const got: { ev?: string }[] = []
  s.on('data', reader(m => got.push(m)))
  s.write(frame({ op: 'hello', token: readFileSync(join(home, 'pty.secret'), 'utf8') }))
  s.write(frame({ op: 'spawn', id: 'busy', file: '/bin/sh', args: ['-c', 'read x'], cwd: home, env: {}, cols: 80, rows: 24 }))
  await until(() => got.some(m => m.ev === 'spawned'), 'its terminal')
  s.destroy()
  const pty = await import('../src/daemon/ptyHost.ts')
  await until(() => pty.ptyUp().then(() => true, () => false), 'the host takes this daemon')
  assert.deepEqual([pty.ptyVersion(), pty.ptyTakes()], [7, false], 'kept for its terminal: new ones in the daemon')
  const busy = new pty.HostPty('busy')
  await busy.attach()
  busy.flow()
  busy.write('done\r') // its read returns: the terminal ends
  await until(() => pty.ptyVersion() === PTY_PROTO && pty.ptyPid() !== old.pid!, 'started again on this protocol', 15000)
  kids.push(pty.ptyPid())
  await until(() => !running(old.pid!), 'the old host gone')
  assert.equal(pty.ptyTakes(), true)
  const next = new pty.HostPty('next', { file: '/bin/sh', args: ['-c', 'echo on-the-new-host; sleep 5'], cwd: home, env: {}, cols: 80, rows: 24 })
  let out = ''
  next.onData(d => (out += d))
  await until(() => out.includes('on-the-new-host'), 'it runs')
  assert.deepEqual((await pty.ptyList()).map(p => p.id), ['next'])
  pty.ptyQuit()
})
