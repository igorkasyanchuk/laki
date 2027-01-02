// Finding, starting and calling the daemon from Node (CLI, Electron main, tests).
import type { Method, Out, ParamsOf, StatePick } from './api.ts'
import type { View } from './types.ts'
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, chmodSync, closeSync, copyFileSync, existsSync, fchmodSync, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync, readSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync, writeSync } from 'node:fs'
import { homedir } from 'node:os'
import { randomBytes } from 'node:crypto'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { oldName } from './caps.ts'
import { helperBin } from './helper.ts'

// F269: not an import: that one reads every export of node:http, and its lazy ones (WebSocket…) load undici, some 90
// modules more at each start of the hook and the CLI. test/conn-start.test.ts
const { request } = process.getBuiltinModule('node:http')

// ~/.laki; a Mac that ran Laki as "Laki Electron" keeps its ~/.laki-electron: workspaces' worktrees are in it, and
// agents find their conversations by those paths
const homeDir = (home: string) => (!existsSync(join(home, '.laki')) && existsSync(join(home, '.laki-electron')) ? join(home, '.laki-electron') : join(home, '.laki'))
export const dataDir = (home = homedir()) => process.env.LAKI_HOME || homeDir(home)
// S91: the data of the Laki opened with no LAKI_HOME, when this one's is another: the app's own folder (the browser's sign-ins)
// is one for both, LAKI_HOME or not (docs/dev/in-laki.md), so Uninstall of this one leaves it
export const otherData = (mine = dataDir(), home = homedir()) => (d => (resolve(mine) !== d && existsSync(join(d, 'state.json')) ? d : undefined))(homeDir(home))

export type DaemonInfo = { port: number; token: string; pid: number }

// S4: in a Laki tab ($LAKI_TAB or $LAKI_TAB_TOKEN, set at all: an empty one too): the CLI only talks to a daemon that
// runs, never starts one (ensureDaemon, laki daemon, laki serve): a sandboxed claude runs laki outside its sandbox, and
// a LAKI_HOME of its own with a state.json it wrote would start a second daemon there, outside it. The launcher on PATH
// pins LAKI_HOME to its daemon's; one pointed elsewhere finds no daemon there and fails
export const inTab = () => 'LAKI_TAB' in process.env || 'LAKI_TAB_TOKEN' in process.env || 'LAKI_TAB_TOKEN_FILE' in process.env
// S12, P0: this tab's token: its file's (LAKI_TAB_TOKEN_FILE, 0600 in Laki's data folder: an environment is any process's of
// yours to read, sysctl's KERN_PROCARGS2, and no Seatbelt rule stops it), else its env's (a tab an older Laki started).
// Read as asked, never as this loads: the daemon and the app drop both from their env first
const tokenRead = new Map<string, string>()
export function tabToken(): string {
  if (process.env.LAKI_TAB_TOKEN) return process.env.LAKI_TAB_TOKEN
  const f = process.env.LAKI_TAB_TOKEN_FILE
  if (!f) return ''
  if (!tokenRead.has(f))
    try {
      tokenRead.set(f, readFileSync(f, 'utf8').trim())
    } catch {
      return '' // gone (its tab closed): as none
    }
  return tokenRead.get(f)!
}
export const NO_EXT = "Laki can't be reached from this extension: its sandbox keeps it out (turn Sandbox off on its page if it needs laki)"
export const NO_START = "Laki's daemon isn't running, and laki in a Laki tab never starts one: open Laki"

let infoCache: { path: string; ino: number; mtime: number; size: number; info: DaemonInfo } | undefined
export function daemonInfo(): DaemonInfo | null {
  try {
    const p = join(dataDir(), 'daemon.json')
    const st = statSync(p)
    if (infoCache && infoCache.path === p && infoCache.ino === st.ino && infoCache.mtime === st.mtimeMs && infoCache.size === st.size) return infoCache.info
    const info = JSON.parse(readFileSync(p, 'utf8')) as DaemonInfo
    infoCache = { path: p, ino: st.ino, mtime: st.mtimeMs, size: st.size, info }
    return info
  } catch {
    infoCache = undefined
    // a tab in the macOS wrapper sandbox (shared/wrap.ts) can't read daemon.json (the daemon's own token): its port is
    // in its env, its tab's token is its key (post's LAKI_TAB_TOKEN). Never outside a tab
    const port = Number(process.env.LAKI_DAEMON_PORT)
    return inTab() && tabToken() && Number.isInteger(port) && port > 0 ? { port, token: '', pid: 0 } : null
  }
}

// a namespaced name (note.list): an older daemon refuses it as unknown, so it's sent once more by its old name (caps.ts),
// and by that one from then on in this process
const oldOnly = new Set<string>()
// T14: the name is checked (shared/api.ts Method), a typed handler's params too; rpcAny for a name made at run time
// signal: the caller's own end (laki mcp's notifications/cancelled): the request is aborted, its socket closed, and the
// daemon's handler hears it gone (an alert's card goes with it)
export const rpcAny = <T = any>(method: string, params: any = {}, timeoutMs = 30000, signal?: AbortSignal): Promise<T> => rpc<T>(method as Method, params, timeoutMs, signal)
export function rpc<K extends keyof View>(method: 'state', params: StatePick<K>, timeoutMs?: number, signal?: AbortSignal): Promise<Pick<View, K>>
export function rpc<K extends Method>(method: K, params?: ParamsOf<K>, timeoutMs?: number, signal?: AbortSignal): Promise<Out<K>>
export function rpc<T, K extends Method = Method>(method: K, params?: ParamsOf<K>, timeoutMs?: number, signal?: AbortSignal): Promise<T>
export async function rpc(method: Method, params: unknown = {}, timeoutMs = 30000, signal?: AbortSignal): Promise<any> {
  const old = oldName(method)
  if (old === method || oldOnly.has(method)) return post(old, params, timeoutMs, signal)
  try {
    return await post(method, params, timeoutMs, signal)
  } catch (e) {
    if ((e as Error).message !== `unknown method ${method}`) throw e
    oldOnly.add(method)
    return post(old, params, timeoutMs, signal)
  }
}

// S1: the app's own token (main.ts' appToken: the user's), for the daemon whose pid it's of: read on fd 3 from a daemon
// the app started, else asked for (appPair). Never on disk or in a child's env: LAKI_APP_TOKEN (a test's CLI, the UI
// smoke's app) is taken out of this process's env as it's read
let app = process.env.LAKI_APP_TOKEN ? { token: process.env.LAKI_APP_TOKEN, pid: 0 } : undefined
delete process.env.LAKI_APP_TOKEN
let appMode = false // the app's main (ensureDaemon's app): a daemon started again is paired with again
export const appToken = () => app?.token
async function pair(info: DaemonInfo) {
  appMode = true
  if (app && (!app.pid || app.pid === info.pid)) return
  app = undefined
  const r = await fetch(`http://127.0.0.1:${info.port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${info.token}` }, body: '{"method":"appPair"}', signal: AbortSignal.timeout(10000) }).then(r => r.json())
  if (r.error) throw new Error(r.error)
  app = { token: r.result.token, pid: info.pid }
}

// T1: a trusted client's token (daemon/clients.ts), LAKI_CLIENT_TOKEN_FILE's (a 0600 file: the docs' way; it wins) or
// LAKI_CLIENT_TOKEN's, read once and taken out of this process's env, so nothing it starts (a daemon, its agents and
// shells) gets it. In a Laki tab the tab's own token wins (S12: the CLI in a tab is that tab's; the daemon says so too).
// One the daemon doesn't know (revoked, rotated) or a file that can't be read fails loudly: never daemon.json's instead
export const CLIENT_GONE = "this client's token was revoked or isn't known"
const clientFile = process.env.LAKI_CLIENT_TOKEN_FILE
let client: string | Error | undefined = process.env.LAKI_CLIENT_TOKEN?.trim() || undefined
if (clientFile)
  try {
    client = readFileSync(clientFile, 'utf8').trim() || new Error(`LAKI_CLIENT_TOKEN_FILE: ${clientFile} is empty`)
  } catch {
    client = new Error(`LAKI_CLIENT_TOKEN_FILE: can't read ${clientFile}`)
  }
delete process.env.LAKI_CLIENT_TOKEN
delete process.env.LAKI_CLIENT_TOKEN_FILE
let clientSaid = false
// a client's calls, outside a tab and not the app's (its main, opened with one in its env, is the app): its token, or why it can't be used
export const asClient = () => (client && !tabToken() && !appMode ? client : undefined)

// R61: one POST to the daemon's /rpc, over node:http: fetch (undici) gives up 300 s after it asked with no answer begun
// (its headersTimeout: "fetch failed"), and a consult may take 10 minutes. signal alone ends it (the caller's, or the
// time it gave), the socket closed with it: the daemon's handler hears it gone
const post1 = (port: number, token: string, body: string, signal: AbortSignal) =>
  new Promise<{ status: number; text: string }>((ok, no) => {
    const q = request({ host: '127.0.0.1', port, path: '/rpc', method: 'POST', agent: false, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, r => {
      const got: Buffer[] = []
      r.on('data', (d: Buffer) => got.push(d))
      r.on('end', () => (over(), ok({ status: r.statusCode ?? 0, text: Buffer.concat(got).toString('utf8') })))
      r.on('error', e => (over(), no(e)))
    })
    const end = () => (no(signal.reason), q.destroy())
    const over = () => signal.removeEventListener('abort', end)
    q.on('error', e => (over(), no(e))) // after an abort: already said why
    if (signal.aborted) return end()
    signal.addEventListener('abort', end, { once: true })
    q.end(body)
  })
const tookTooLong = (method: string, ms: number) => new Error(`timed out after ${ms < 10_000 ? ms / 1000 : Math.round(ms / 1000)} s: Laki's daemon hadn't answered ${method} yet`)

async function post(method: string, params: any, timeoutMs: number, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const info = daemonInfo()
  if (!info) throw new Error('daemon not running')
  const own = asClient()
  if (own instanceof Error) throw own
  if (client && tabToken() && !clientSaid) (clientSaid = true), process.stderr.write("laki: in a Laki tab its own token is used, not the client's\n")
  // S1: a terminal Laki hasn't seen before: the daemon holds the call until you allow it in the window; say so here, and
  // wait as long as it does (a minute)
  const stop = new AbortController()
  let limit = setTimeout(() => stop.abort(tookTooLong(method, timeoutMs)), timeoutMs)
  const end = () => stop.abort(signal!.reason) // not AbortSignal.any: abortAfter's note
  signal?.addEventListener('abort', end, { once: true })
  const hint = !process.stderr.isTTY || inTab() ? undefined : setTimeout(() => void fetch(`http://127.0.0.1:${info.port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${info.token}` }, body: '{"method":"termHeld"}', signal: AbortSignal.timeout(5000) }).then(r => r.json()).then(r => { if (r.result === true && !stop.signal.aborted) (process.stderr.write("Approve this terminal in Laki's window…\n"), clearTimeout(limit), (limit = setTimeout(() => stop.abort(tookTooLong(method, Math.max(timeoutMs, 70000))), Math.max(timeoutMs, 70000)))) }, () => {}), Number(process.env.LAKI_HINT_MS) || 1000) // tests' shorter
  const said = JSON.stringify({ method, params })
  const send = (token: string) => post1(info.port, token, said, stop.signal)
  // S12: in a Laki tab, with that tab's token (LAKI_TAB_TOKEN, this start's): the daemon knows the caller by it. One
  // of a start that ended (its tab restarted under a process that lives on, another Laki's): the daemon's own, as before
  if (appMode && app?.pid && app.pid !== info.pid) await pair(info).catch(() => {}) // the app's daemon started again
  const mine = tabToken() || own || app?.token // a tab's first: a CLI in a tab is that tab's, whatever else it has
  try {
    let res = await send(mine || info.token)
    if (own && res.status === 401) throw new Error((() => { try { return JSON.parse(res.text).error } catch {} })() || CLIENT_GONE) // T1: never daemon.json's instead
    if (mine && res.status === 401) res = await send(info.token)
    var body = JSON.parse(res.text)
  } finally {
    clearTimeout(limit)
    clearTimeout(hint)
    signal?.removeEventListener('abort', end)
  }
  if (body.error) throw Object.assign(new Error(body.error), { answered: true as const }) // the daemon's own no (laki hook keeps only what it never heard: R2)
  return body.result
}

export async function alive(): Promise<boolean> {
  try {
    return (await rpc('ping', {}, 1500)) === 'pong'
  } catch (e) {
    return (e as Error).message === CLIENT_GONE // T1: it runs, and refuses this client: the call itself says so (no second daemon started)
  }
}

// The daemon script next to this bundle (out/main/daemon.js), or the TS source when run from src/.
export function daemonScript(): string {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const p of [join(here, 'daemon.js'), join(here, '../daemon.js'), join(here, '../daemon/main.ts')]) if (existsSync(p)) return p
  throw new Error('daemon script not found')
}

// a log past max: what it holds goes to <log>.1 (one kept) and it starts over. live: a process holds it open to append
// (the daemon's stdout, opened by whoever started it): a rename would take its writes along into .1, so it's copied and
// cut to nothing instead, and O_APPEND's next write lands at the new end. ponytail: a line written between the copy and
// the cut is lost
export const LOG_MAX = 10e6
export function rotateLog(path: string, live = false, max = LOG_MAX) {
  try {
    if (statSync(path).size <= max) return false
    if (live) copyFileSync(path, `${path}.1`), truncateSync(path, 0)
    else renameSync(path, `${path}.1`)
    try {
      chmodSync(`${path}.1`, 0o600) // a log from before 0600 (or a copy, which takes its mode): only you read it
    } catch {}
    return true
  } catch {
    return false
  }
}

// a log just rotated (under 80 lines): the end of its .1 first, so what happened before the cut is still there; n lines
// in all, as before
export function logTail(path: string, n: number) {
  const now = tailOf(path, n)
  const k = /^\((none|empty)\)$/.test(now) ? 0 : now.split('\n').length
  if (k >= Math.min(80, n)) return now // n lines already (a slice(-0) of .1 would be all of it)
  const before = tailOf(`${path}.1`, n - k)
  return /^\((none|empty)\)$/.test(before) ? now : `${before}\n(${basename(path)} starts again here)${k ? `\n${now}` : ''}`
}
export function tailOf(path: string, n: number) {
  try {
    const fd = openSync(path, 'r')
    try {
      const size = fstatSync(fd).size
      const buf = Buffer.allocUnsafe(Math.min(size, 512 << 10))
      const got = readSync(fd, buf, 0, buf.length, size - buf.length)
      return buf.subarray(0, got).toString('utf8').trimEnd().split('\n').slice(-n).join('\n') || '(empty)'
    } finally {
      closeSync(fd)
    }
  } catch {
    return '(none)'
  }
}
// R2: a dated line in a log of the app's own (main's <data>/app.log), rotated as daemon.log is; it never throws
export function logLine(path: string, ...a: unknown[]) {
  try {
    rotateLog(path)
    appendFileSync(path, `${new Date().toISOString()} ${a.map(x => (x instanceof Error ? (x.stack ?? x.message) : typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}\n`, { mode: 0o600 })
  } catch {}
}

// ensureDaemon starts the daemon detached (it outlives the caller) unless one answers already, on the bundle's helper
// when it has one (the app's binary doesn't run as node: docs/dev/helper.md). app (the app's main, the
// demo world): the app's token too (S1), on fd 3 from the one it starts, else asked for
// the app's pairing refused: why (another Laki's daemon: "only Laki's app gets its token"), for the window's splash
let pairWhy = ''
export const pairRefused = () => pairWhy
export async function ensureDaemon(env: Record<string, string> = {}, asApp = false): Promise<DaemonInfo> {
  const paired = async (info: DaemonInfo) => (asApp && (await pair(info).then(() => void (pairWhy = ''), e => void console.error(`laki: no app token: ${(pairWhy = (e as Error).message)}`))), info)
  if (asApp) appMode = true // T1: before its first call: the app's own, never a client's (asClient)
  else if (asClient() instanceof Error) throw asClient() // T1: its file unreadable: said, not a daemon started
  if (await alive()) return paired(daemonInfo()!)
  if (inTab()) throw new Error(NO_START)
  if (process.env.LAKI_WIDGET) {
    // the daemon runs (it started this), so never a second one: on Linux the sandbox's data folder is empty, and one there would answer with
    // nothing in it. One outside a sandbox reads daemon.json: the daemon is busy a moment, waited for
    for (const till = Date.now() + 10_000; daemonInfo() && Date.now() < till; ) {
      await new Promise(r => setTimeout(r, 100))
      if (await alive()) return paired(daemonInfo()!)
    }
    throw new Error(daemonInfo() ? "Laki's daemon doesn't answer: try again in a moment" : NO_EXT)
  }
  mkdirSync(dataDir(), { recursive: true, mode: 0o700 })
  const logPath = join(dataDir(), 'daemon.log')
  rotateLog(logPath) // and each hour as it runs (main.ts' logTick)
  const log = openSync(logPath, 'a', 0o600)
  try {
    fchmodSync(log, 0o600) // one made before 0600 too
  } catch {} // a disk that takes no modes: as it is
  const args = [...process.execArgv.filter(a => a.startsWith('--experimental') || a === '--no-warnings'), daemonScript()]
  const child = spawn(helperBin(process.execPath, existsSync), args, { detached: true, stdio: ['ignore', log, log, ...(asApp ? (['pipe'] as const) : [])], env: { ...process.env, ...env, LAKI_START_PID: String(process.pid), ...(asApp && { LAKI_APP_PIPE: '3' }) } }) // LAKI_START_PID: S1, this terminal is the daemon's own (core.termStart)
  child.unref()
  let said = ''
  const pipe = asApp ? (child.stdio[3] as import('node:net').Socket) : undefined
  pipe?.on('data', d => (said += d)).on('error', () => {}).unref()
  for (let i = 0; i < 100; i++) {
    await new Promise(r => setTimeout(r, 100))
    if (await alive()) {
      const info = daemonInfo()!
      for (let j = 0; asApp && !said.includes('\n') && j < 20 && !pipe!.readableEnded; j++) await new Promise(r => setTimeout(r, 50)) // written after daemon.json
      pipe?.destroy()
      if (/^[0-9a-f]{64}\n/.test(said)) ((app = { token: said.slice(0, 64), pid: info.pid }), (appMode = true))
      return paired(info) // another start's daemon won the lock: asked for
    }
  }
  pipe?.destroy()
  throw new Error(`daemon didn't start; see ${logPath}`)
}

// S9: the app's start (main's daemon()): a daemon from before app://laki (an API under minApi, still running after an
// update) refuses the window's Origin, so the window never sees it's stale; it's restarted once, as the window would
// (keep: the pty host's terminals go on). One the app before the update started refuses that shutdown (who's calling:
// this app's token isn't the one it was given), so it's stopped as the Restart button does (stopDaemon). Without that
// the window stayed on the splash (0.48 to 0.49). test/upgrade.test.ts, with a fake old daemon
// the first API whose daemon runs on Laki Node (docs/dev/helper.md): one under it, as a build with Laki Node opens (after
// an update from 0.50.0 or earlier), is restarted at once by main, as freshDaemon does. Left running, its hooks would go
// to Laki Hook.app (gone) and what it starts as node (the pty host, extensions' scripts, the laki launcher) to the
// app's binary, which no longer runs as node: its agents' turns untracked until a Restart
export const NODE_API = 182
export const daemonStale = (ping: unknown, minApi: number) => ping !== undefined && !(typeof ping === 'object' && ping !== null && Number((ping as { api?: unknown }).api ?? 0) >= minApi) // pure: none (no answer) isn't stale, it's gone
export const isDaemonCmd = (command: string) => /\bout\/main\/daemon\.js\b/.test(command) // a Laki daemon's command line (built), never another process on a reused pid
export const pidRunning = (pid: number) => {
  try {
    return process.kill(pid, 0), true
  } catch {
    return false
  }
}
// a Laki daemon (its command line runs out/main/daemon.js) stopped by SIGTERM, its own whole shutdown; false: not one,
// or still there 15 s on. The Restart button's, a daemon from before an update, Quit Laki Completely's
// hung: it doesn't answer (its event loop blocked: its SIGTERM handler never runs), so SIGKILL after 5 s.
// keep: the pty host's terminals go on, as with shutdown { keep: true } (all but Quit Laki Completely). A signal can't
// say which: R176: a plain SIGTERM keeps them (a stray one ends no agent), <data>/stop-all with the daemon's pid
// (stopAllMark) says end them too, read once (allAsked, main.ts' SIGTERM). stop-keep: for a daemon from before, which
// ends them unless it's there
const keepFile = () => join(dataDir(), 'stop-keep')
const allFile = (data: string) => join(data, 'stop-all')
export const stopAllMark = (pid: number, data = dataDir()) => writeFileSync(allFile(data), String(pid), { mode: 0o600 })
export const allAsked = (pid = process.pid) => asked(allFile(dataDir()), pid)
// R384: the same for Go back (stop-back): its daemon didn't answer the shutdown call, so the signal alone would drop the data
// picked for it. Good for a minute: one left behind says nothing to a later daemon
const backFile = (data: string) => join(data, 'stop-back')
export const stopBackMark = (pid: number, data = dataDir()) => writeFileSync(backFile(data), String(pid), { mode: 0o600 })
export const backAsked = (pid = process.pid) => asked(backFile(dataDir()), pid, 60_000)
function asked(file: string, pid: number, ms = Infinity) {
  try {
    const mine = readFileSync(file, 'utf8') === String(pid) && Date.now() - statSync(file).mtimeMs < ms
    rmSync(file, { force: true })
    return mine
  } catch {
    return false
  }
}
export async function stopDaemon(pid: number, hung = false, keep = true) {
  if (!pidRunning(pid) || !isDaemonCmd(spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).stdout ?? '')) return false
  logLine(join(dataDir(), 'daemon.log'), hung ? `the app stops the daemon (pid ${pid}): it didn't answer (the window's Restart)` : `the app stops the daemon (pid ${pid}): it refused this app's shutdown (another Laki, or the one before an update, started it)`)
  rmSync(keepFile(), { force: true })
  try {
    if (keep) writeFileSync(keepFile(), String(pid), { mode: 0o600 })
    else stopAllMark(pid)
  } catch {} // a full disk: a plain signal
  process.kill(pid, 'SIGTERM')
  for (let i = 0; i < (hung ? 20 : 60) && pidRunning(pid); i++) await new Promise(r => setTimeout(r, 250))
  if (hung && pidRunning(pid)) process.kill(pid, 'SIGKILL')
  for (let i = 0; hung && i < 20 && pidRunning(pid); i++) await new Promise(r => setTimeout(r, 100))
  rmSync(keepFile(), { force: true })
  return !pidRunning(pid)
}
// a hung daemon (main pings it every 5 s while a window is open): this many misses in a row is hung, the next answer
// clears it
export const HUNG_MISSES = 3
export const pingStep = (misses: number, answered: boolean) => (m => ({ misses: m, hung: m >= HUNG_MISSES }))(answered ? 0 : misses + 1)
export async function freshDaemon(start: () => Promise<DaemonInfo>, minApi: number, log: (line: string) => void = () => {}) {
  const info = await start()
  const r = await rpc<unknown>('ping', { caps: true }).catch(() => undefined)
  if (!daemonStale(r, minApi)) return info
  log(`the daemon (pid ${info.pid}) is older than this app's window: restarted`)
  const asked = await rpc('shutdown', { keep: true }).then(() => true, () => false)
  for (let i = 0; asked && i < 60 && pidRunning(info.pid); i++) await new Promise(r => setTimeout(r, 250))
  if (pidRunning(info.pid) && !(await stopDaemon(info.pid))) log(`the daemon (pid ${info.pid}) didn't stop: kill ${info.pid}, then open Laki again`)
  return start()
}

// a signal that aborts after ms, or with any of the signals given. Not AbortSignal.any([..., AbortSignal.timeout(ms)])
// alone: Node holds any()'s sources weakly, so a timeout nothing else holds goes at the next GC and never fires (a Laki AI
// call to a server that never answers waited past its 5 minutes, forever). Held here as long as the signal it feeds
export const abortAfter = (ms: number, ...signals: (AbortSignal | undefined)[]): AbortSignal => abortAny(...signals, AbortSignal.timeout(ms))
// any of them, each held as long as the signal they feed: one given may be a timeout nobody else holds (toolStop.ts)
const sourcesHeld = new WeakMap<AbortSignal, AbortSignal[]>()
export function abortAny(...signals: (AbortSignal | undefined)[]): AbortSignal {
  const of = signals.filter(x => x !== undefined)
  const s = AbortSignal.any(of)
  sourcesHeld.set(s, of)
  return s
}

// a response's text (and bytes), at most max bytes read: past it the rest is let go (body.cancel()), the connection
// with it. cut: it had more
export async function readCapped(r: { body: AsyncIterable<Uint8Array> | null }, max: number): Promise<{ text: string; buf: Buffer; cut: boolean }> {
  const parts: Buffer[] = []
  let size = 0
  for await (const b of r.body ?? []) {
    parts.push(Buffer.from(b))
    if ((size += b.length) > max) break // for await's break cancels the stream
  }
  const buf = Buffer.concat(parts).subarray(0, max)
  return { text: buf.toString('utf8'), buf, cut: size > max }
}

// a JSON file's value, or undefined when it's missing or doesn't parse
// a Write's file as it is now, for its ask's diff (permDiff): '' a new one; null one not shown (out of its workspace,
// ~/.ssh's, even by a link: its lines never on a card; a host's, read on this Mac it'd look new; one Laki can't read;
// not a plain file, a FIFO's read never ends; over 256 KB)
export function priorOf(pl: any, ws?: { path: string; host?: string }): string | null | undefined {
  const f = pl?.tool_name === 'Write' ? pl.tool_input?.file_path : undefined
  if (typeof f !== 'string') return
  if (!ws || ws.host || !f.startsWith('/')) return null
  let real: string
  try {
    real = realpathSync(f)
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT' ? '' : null // not there yet: new
  }
  try {
    const st = statSync(real)
    return real.startsWith(`${realpathSync(ws.path)}/`) && st.isFile() && st.size <= 256 * 1024 ? readFileSync(real, 'utf8') : null
  } catch {
    return null
  }
}

// R7: one of Laki's own stores that won't parse (the data folder's JSON files, notes', AI chats', extensions' data, kept
// turns': what writeAtomic writes, the daemon alone) is set aside as <name>.broken-<time>, logged once, instead of read
// as nothing and then written over. Any other file (an agent's own config, a repo's .laki.json, an account's folder) is
// only read, as it is
const OWN = /^(?:[^/]+|(?:notes|ai-chats|widget-data|turns|review-notes|consults)\/.+|bots\/[^/]+\/(?:threads\/)?[^/]+)\.json$/ // a bot's: its chats, events, asks and batches, never its work folder's
const setAside = new Set<string>()
const ownFile = (p: string) => (rel => OWN.test(rel) && !rel.startsWith('..') && !isAbsolute(rel))(relative(dataDir(), p))
const realOf = (p: string) => {
  try {
    return realpathSync(p)
  } catch {
    return p // not there yet
  }
}
// R148: own stores that are there but couldn't be read (no permission, too many open files, a disk error): read as none,
// so the next write of one keeps what's there as <name>.unread-<time> first
const unread = new Set<string>()
export function readJson<T = any>(p: string): T | undefined {
  let text: string
  try {
    text = readFileSync(p, 'utf8')
  } catch (e) {
    if (!['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '') && ownFile(p)) unread.add(realOf(p))
    return undefined
  }
  if (unread.size) unread.delete(realOf(p))
  try {
    return JSON.parse(text)
  } catch (e) {
    if (!text.trim() || !ownFile(p)) return undefined
    const broken = `${p}.broken-${Date.now()}`
    try {
      renameSync(p, broken)
      if (!setAside.has(p)) setAside.add(p), console.log(new Date().toISOString(), `${p} unreadable (${(e as Error).message}): kept as ${broken}`)
    } catch {}
    return undefined
  }
}

// written whole or not at all: a temp file of its own (this process's, a random name: two writers never share one),
// flushed to disk, renamed over, then the folder flushed (the rename on disk too). A crash leaves the last good one.
// mode: the file's, 0600 unless said (Laki's own data: the data folder is 0700, its files no wider); SHARED: a file the
// user owns and shares outside Laki keeps its own mode (an editor's save of a script stays executable), a new one 0644
// under the umask.
// A link is followed, as writeFileSync does: its file is written, the link stays. S72: noFollow (a workspace's storage
// folder, its agent's to write, a sandboxed one's too): the path as given, no realpath, the temp file and the rename
// beside it, so a link (or a hard link) there is replaced, never written through; its folder's real path must stay under
// the root given, else nothing is written
export const SHARED = { fresh: 0o644 } as const
export function writeAtomic(path: string, data: string | Buffer, mode: number | typeof SHARED = 0o600, o: { noFollow?: string } = {}) {
  const p = o.noFollow !== undefined ? path : realOf(path)
  const d = dirname(p)
  mkdirSync(d, { recursive: true })
  if (o.noFollow !== undefined) (([top, at]) => { if (at !== top && !at.startsWith(top + sep)) throw new Error(`${path}: outside its folder: not written`) })([realpathSync(o.noFollow), realpathSync(d)])
  const keep = typeof mode === 'number' ? mode : (st => (st?.isFile() ? st.mode & 0o7777 : undefined))((o.noFollow !== undefined ? lstatSync : statSync)(p, { throwIfNoEntry: false }))
  const tmp = `${p}.${process.pid}-${randomBytes(4).toString('hex')}.tmp`
  try {
    const fd = openSync(tmp, 'wx', keep ?? SHARED.fresh)
    try {
      if (keep !== undefined) fchmodSync(fd, keep) // past the umask; a new SHARED one: 0644 under it, as writeFileSync's
      writeFileSync(fd, data)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    if (unread.has(p)) {
      const kept = `${p}.unread-${Date.now()}`
      if (existsSync(p)) renameSync(p, kept), console.log(new Date().toISOString(), `${p} couldn't be read: kept as ${kept}`) // it throws: nothing written over
      unread.delete(p)
    }
    renameSync(tmp, p)
  } catch (e) {
    rmSync(tmp, { force: true })
    throw e
  }
  syncDir(d)
}
export function syncDir(d: string) {
  try {
    const fd = openSync(d, 'r')
    try {
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
  } catch {} // a file system that can't: the rename stands all the same
}

// a file or folder renamed, or copied then removed across volumes (EXDEV)
export function move(from: string, to: string) {
  try {
    renameSync(from, to)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e
    const had = existsSync(to)
    try {
      copyTree(from, to)
    } catch (x) {
      if (!had) rmSync(to, { recursive: true, force: true }) // cut short (a full disk): never taken for the whole
      throw x
    }
    rmSync(from, { recursive: true, force: true }) // throws: the copy is whole, what's left of the old one stays
  }
}

// cpSync's recursive copy (links as they are, modes kept, over what's there), each file read in chunks until it ends:
// node's copyfile spins for ever on a file that shrinks while it's copied (libuv's sendfile counts on the size it saw),
// and an extension's folder or a workspace is written to as it's copied. filter: false leaves a path and what's under it
export function copyTree(from: string, to: string, filter: (path: string) => boolean = () => true) {
  if (!filter(from)) return
  const st = lstatSync(from)
  if (st.isSymbolicLink()) return void (rmSync(to, { force: true }), symlinkSync(readlinkSync(from), to))
  if (st.isDirectory()) {
    mkdirSync(to, { recursive: true })
    for (const n of readdirSync(from)) copyTree(join(from, n), join(to, n), filter)
    return void chmodSync(to, st.mode & 0o7777)
  }
  if (!st.isFile()) return // a socket or a pipe: nothing to copy
  const i = openSync(from, 'r')
  try {
    const o = openSync(to, 'w')
    try {
      const buf = Buffer.allocUnsafe(1 << 20)
      for (let n; (n = readSync(i, buf, 0, buf.length, null)) > 0; ) writeSync(o, buf, 0, n)
    } finally {
      closeSync(o)
    }
  } finally {
    closeSync(i)
  }
  chmodSync(to, st.mode & 0o7777)
}
