// R6: the pty host. One small process that owns the terminals (node-pty) and the last 2 MB each one printed, so a
// daemon that crashes, stops or is updated finds them still running: it lists them, attaches and replays the buffer.
// No state.json, no git, no hooks: it reads no file and takes only proto.ts' ops, on a socket of the user's alone
// (0600, no TCP). The daemon starts it when settings.ptyHost is on (daemon/ptyHost.ts); it ends with `quit`, or with
// no live terminal and no daemon for 10 minutes, or no daemon at all for 3 days, or (tests) once LAKI_TEST_PARENT is gone. A connection's
// first frame is hello with the secret it wrote to the data folder (ptySecret), else it's closed: any process of the
// user can reach the socket, only one that reads the data folder gets in (a wrapped agent can't: wrap.ts).
// ponytail: a resize isn't kept in the buffer: a replay is drawn at the size the pty has now. One cut at 2 MB starts
// at its first line break or escape in its first 4 KB (never inside a sequence), with a reset before it (pre): the
// daemon then has a full-screen agent draw itself again (session.ts redraw)
import pty from '@lydell/node-pty'
import { execFile } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { chmodSync, rmSync } from 'node:fs'
import { connect, createServer, type Socket } from 'node:net'
import { basename } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { frame, PTY_PROTO, ptySecret, ptySock, reader } from './proto.ts'

const RING = 2 << 20 // characters of output kept per terminal
const CLEAN_IN = 4096 // a cut ring's start: its first line break or escape within this
const RESET = '\x1b[0m\x1b[?25h' // before a cut one: no colors or a hidden cursor left from what was dropped
const IDLE = Number(process.env.LAKI_PTY_IDLE_MS) || 600_000
const ORPHAN = Number(process.env.LAKI_PTY_ORPHAN_MS) || 72 * 3600_000 // no daemon that long: its terminals are ended (Laki not opened again, or removed)
const VERSION = Number(process.env.LAKI_PTY_VERSION) || PTY_PROTO // tests': a host of another version
const SIGNALS = new Set(['SIGHUP', 'SIGKILL', 'SIGINT', 'SIGTERM'])

type P = { id: string; pty: ReturnType<typeof pty.spawn>; cols: number; rows: number; buf: string[]; head: number; size: number; start: number; exit?: number; last: number; subs: Set<Socket> }
const ptys = new Map<string, P>()
const socks = new Set<Socket>()
let quiet = Date.now() // when the last daemon left or the last terminal ended
let alone = Date.now() // when the last daemon left
const path = ptySock()
const secret = Buffer.from(randomBytes(32).toString('hex'))
let wrote = false // the secret's file is this host's: removed as it quits (one that lost the race to listen never wrote it)
const known = (t: unknown) => typeof t === 'string' && t.length === secret.length && timingSafeEqual(Buffer.from(t), secret)
const log = (...a: unknown[]) => console.log(new Date().toISOString(), 'ptyhost', ...a)
// a daemon that stopped reading (a hung one): past SEND_MAX waiting to go out, its connection is dropped, the terminals
// kept; one that dials again attaches from where its output got to (ptyHost.ts' regain), the ring's 2 MB at most
const SEND_MAX = Math.max(Number(process.env.LAKI_PTY_SEND_MAX) || 16 << 20, 3 * RING) // over an attach's reply (the ring); tests' smaller
const send = (s: Socket, m: unknown) => {
  if (s.destroyed) return
  if (s.writableLength > SEND_MAX) return void (log(`a connection not reading: ${s.writableLength} bytes waited, dropped`), s.destroy())
  s.write(frame(m))
}
const live = () => [...ptys.values()].filter(p => p.exit === undefined)
const size = (v: unknown, max: number, d: number) => Math.max(1, Math.min(max, Number(v) | 0 || d))

// the whole job: node-pty makes the child a session leader
function signal(p: P, sig: string) {
  try {
    process.kill(-p.pty.pid, sig)
  } catch {}
  try {
    p.pty.kill(sig)
  } catch {}
}
// told: not the daemon's own ask (a signal): it hears `quitting` first and lets go once it has kept the shells' screens
// and folders (R175, daemon/ptyDied.ts), LEAVE at most; one that knows no such event keeps the connection, and waits it out
const LEAVE = 2000
let leaving: (() => void) | undefined
function quit(why: string, told = false) {
  if (leaving) return
  log(`quitting: ${why}`)
  server.close()
  rmSync(path, { force: true })
  if (wrote) rmSync(ptySecret(), { force: true })
  leaving = () => {
    leaving = () => {}
    for (const p of live()) signal(p, 'SIGHUP')
    setTimeout(() => process.exit(0), 200)
  }
  if (!told || !socks.size || !live().length) return leaving()
  for (const s of socks) send(s, { ev: 'quitting', why })
  setTimeout(() => leaving!(), LEAVE)
}

const ops: Record<string, (s: Socket, m: any) => void> = {
  hello: (s, m) => send(s, { re: m.re, ev: 'hello', version: VERSION, pid: process.pid, ...(!process.env.LAKI_PTY_MUTE && { tells: true }) }),
  list: (s, m) => send(s, { re: m.re, ev: 'list', ptys: [...ptys.values()].map(p => ({ id: p.id, pid: p.pty.pid, cols: p.cols, rows: p.rows, exit: p.exit, start: p.start, end: p.start + p.size, last: p.last })) }),
  spawn(s, m) {
    const id = String(m.id)
    if (ptys.has(id)) return send(s, { ev: 'exit', id, code: 1, error: 'that terminal is there already' })
    const cols = size(m.cols, 1000, 120)
    const rows = size(m.rows, 500, 32)
    let t: P['pty']
    try {
      t = pty.spawn(String(m.file), (Array.isArray(m.args) ? m.args : []).map(String), { name: 'xterm-256color', cols, rows, cwd: String(m.cwd), env: m.env })
    } catch (e) {
      return send(s, { ev: 'exit', id, code: 1, error: (e as Error).message })
    }
    const p: P = { id, pty: t, cols, rows, buf: [], head: 0, size: 0, start: 0, last: Date.now(), subs: new Set([s]) }
    ptys.set(id, p)
    t.onData(d => {
      const at = p.start + p.size
      p.buf.push(d)
      p.size += d.length
      while (p.size > RING && p.buf.length - p.head > 1) {
        const old = p.buf[p.head]
        p.buf[p.head++] = ''
        p.size -= old.length
        p.start += old.length
      }
      if (p.head > 1024 && p.head * 2 >= p.buf.length) {
        p.buf = p.buf.slice(p.head)
        p.head = 0
      }
      p.last = Date.now()
      for (const c of p.subs) send(c, { ev: 'data', id, at, d })
    })
    t.onExit(({ exitCode, signal: sig }) => {
      p.exit = sig ? 128 + sig : exitCode // killed: not a clean exit
      quiet = Date.now()
      for (const c of p.subs) send(c, { ev: 'exit', id, code: p.exit })
    })
    send(s, { ev: 'spawned', id, pid: t.pid })
  },
  // what it printed from an offset on (all that's kept: from 0), then every byte after, in order on this socket
  attach(s, m) {
    const p = ptys.get(String(m.id))
    if (!p) return send(s, { re: m.re, ev: 'attached', id: m.id, gone: true })
    const want = Number(m.from) || 0
    let from = Math.max(p.start, Math.min(want, p.start + p.size))
    let d = (p.head ? p.buf.slice(p.head) : p.buf).join('').slice(from - p.start)
    const cut = want < p.start
    if (cut) {
      const i = d.slice(0, CLEAN_IN).search(/[\n\x1b]/)
      const skip = i < 0 ? 0 : d[i] === '\n' ? i + 1 : i // past the line break, or at the escape: a sequence's start
      ;(from += skip), (d = d.slice(skip))
    }
    p.subs.add(s)
    send(s, { re: m.re, ev: 'attached', id: p.id, at: from, d, cut, ...(cut && { pre: RESET }), trimmed: p.start > 0, pid: p.pty.pid, cols: p.cols, rows: p.rows, exit: p.exit }) // trimmed: its first output is gone (the daemon says so above the replay)
  },
  write(_, m) {
    const p = ptys.get(String(m.id))
    if (p && p.exit === undefined && typeof m.data === 'string') p.pty.write(m.data)
  },
  resize(_, m) {
    const p = ptys.get(String(m.id))
    if (!p || p.exit !== undefined) return
    p.cols = size(m.cols, 1000, p.cols)
    p.rows = size(m.rows, 500, p.rows)
    try {
      p.pty.resize(p.cols, p.rows)
    } catch {}
  },
  kill(_, m) {
    const p = ptys.get(String(m.id))
    if (p && p.exit === undefined) signal(p, SIGNALS.has(m.signal) ? m.signal : 'SIGHUP')
  },
  // one the daemon is done with: ended if it still runs, its buffer let go; R26: one that traps SIGHUP gets SIGKILL 5 s
  // later (LAKI_KILL_MS in the rig), else its process and pty stay for good, out of the list
  forget(_, m) {
    const p = ptys.get(String(m.id))
    if (!p) return
    if (p.exit === undefined) {
      signal(p, 'SIGHUP')
      const t = setTimeout(() => p.exit === undefined && signal(p, 'SIGKILL'), Number(process.env.LAKI_KILL_MS) || 5000).unref()
      p.pty.onExit(() => clearTimeout(t))
    }
    ptys.delete(p.id)
  },
  quit: () => quit('asked to'),
}

// the socket is the user's alone from the moment it's bound (the chmod below is for a umask-less filesystem); only
// around the bind (it's bound in the call): a umask kept would be every terminal's, its files 0600
const listen = () => {
  const was = process.umask(0o077)
  try {
    server.listen(path)
  } finally {
    process.umask(was)
  }
}
const server = createServer(s => {
  // one daemon at a time: while it's connected nothing else gets in (an agent's process could otherwise type into any
  // terminal past the daemon's gates). One not in yet isn't counted (it holds no place): its first frame is hello with
  // the secret, else it's closed before any op runs; 5 s to send it
  if (socks.size) return void s.destroy()
  let ok = false
  let got = 0 // bytes before its hello: a few KB at most
  const t = setTimeout(() => s.destroy(), 5000)
  const feed = reader(m => {
    if (!ok) {
      if (m?.op !== 'hello' || !known(m.token) || socks.size) return void s.destroy()
      ;(ok = true), clearTimeout(t), socks.add(s)
    }
    if (!s.destroyed && typeof m?.op === 'string' && Object.hasOwn(ops, m.op)) ops[m.op](s, m)
  })
  s.on('data', d => {
    if (!ok && (got += d.length) > 65536) return void s.destroy()
    try {
      feed(d)
    } catch (e) {
      log(`dropped a connection: ${(e as Error).message}`)
      s.destroy()
    }
  })
  s.on('error', () => {})
  s.on('close', () => {
    clearTimeout(t)
    if (!socks.delete(s)) return
    quiet = alone = Date.now()
    for (const p of ptys.values()) p.subs.delete(s)
    leaving?.()
  })
})
server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code !== 'EADDRINUSE') return log(e.message), process.exit(1)
  // a socket file there: another host's (it stays, this one goes), or one left by a host that died
  const probe = connect(path)
  probe.once('connect', () => process.exit(0))
  probe.once('error', () => (rmSync(path, { force: true }), listen()))
})
server.on('listening', () => {
  chmodSync(path, 0o600)
  try {
    writeAtomic(ptySecret(), secret, 0o600) // a daemon that dials meanwhile reads an old one, is turned away and tries again (ptyHost.ts' up)
  } catch (e) {
    return quit(`its secret can't be written (${(e as Error).message}): no daemon could get in`)
  }
  wrote = true
  log(`listening on ${path} (protocol ${VERSION}, pid ${process.pid})`)
})
listen()

const parent = Number(process.env.LAKI_TEST_PARENT)
setInterval(() => {
  if (parent) {
    try {
      process.kill(parent, 0)
    } catch {
      return quit('the test is gone')
    }
  }
  if (!socks.size && !live().length && Date.now() - quiet > IDLE) quit('no terminal and no daemon')
  else if (!socks.size && Date.now() - alone > ORPHAN) quit('no daemon for too long')
}, Math.min(IDLE, 2000))
// R176: a stray SIGTERM (25 Dec: one ended 8 terminals, nobody knew whose) with terminals at work isn't taken: logged,
// with who may have sent it; a second within TWICE ends it, as before. The daemon's own stop is `quit`
const TWICE = 10_000
let stray = 0
process.on('SIGTERM', () => {
  if (process.env.LAKI_PTY_MUTE) return quit('SIGTERM') // tests' host from before R175, which says nothing
  const n = live().length
  if (!n) return quit('SIGTERM')
  if (Date.now() - stray < TWICE) return quit('SIGTERM twice', true)
  stray = Date.now()
  log(`SIGTERM: not taken, ${n} terminal${n === 1 ? '' : 's'} at work (laki stop ends them; so does a second one within ${TWICE / 1000} s)`)
  // a signal says no sender: what runs now that sends them, and its parent, by pid and name only (never arguments)
  execFile('ps', ['-axo', 'pid=,ppid=,comm='], { timeout: 1000, maxBuffer: 4 << 20 }, (e, out) => {
    const rows = new Map(String(out).split('\n').flatMap(l => (m => (m ? [[m[1], { ppid: m[2], name: basename(m[3]) }] as const] : []))(/^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(l))))
    const from = [...rows].filter(([, r]) => /^(kill|pkill|killall|launchctl)$/.test(r.name)).map(([pid, r]) => `${r.name} (${pid}) of ${rows.get(r.ppid)?.name ?? '?'} (${r.ppid})`)
    log(e ? `its sender not looked for: ${e.message.split('\n')[0]}` : from.length ? `its sender may be ${from.join(', ')}` : 'its sender not seen: no kill, pkill, killall or launchctl runs now')
  })
})
process.on('uncaughtException', e => log('uncaught', e))
