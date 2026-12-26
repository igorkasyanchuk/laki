// R6: the daemon's side of the pty host (src/ptyhost/main.ts): its connection, started when missing, and a HostPty per
// terminal that Session uses as it uses node-pty's. Only with settings.ptyHost on (core's spawnTab, ptyAdopt).
// No core import: nothing here reads the model
import { spawn } from 'node:child_process'
import { existsSync, openSync, readFileSync } from 'node:fs'
import { connect, type Socket } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { frame, PTY_PROTO, ptySecret, ptySock, reader } from '../ptyhost/proto.ts'
import type { Attached } from '../ptyhost/proto.ts'
import { rotateLog } from '../shared/conn.ts'

// a terminal's buffer as the host kept it, for the mirror after a restart: a dimmed line first when its start is gone
// (trimmed, else an older host's cut), so the tail isn't taken for the whole; pre: the host's reset (not in its offsets)
export const TRIMMED = '\x1b[2m--- earlier output trimmed after restart (2 MB buffer) ---\x1b[0m\r\n'
export const replayOf = (m: Pick<Attached, 'd' | 'pre' | 'cut' | 'trimmed'>) => ((m.trimmed ?? m.cut) ? TRIMMED : '') + (m.pre ?? '') + m.d
export type PtyInfo = { id: string; pid: number; cols: number; rows: number; exit?: number; start: number; end: number; last: number }
export type PtySpawn = { file: string; args: string[]; cwd: string; env: Record<string, string>; cols: number; rows: number }
type Exit = { exitCode: number; signal?: number }

let sock: Socket | undefined
let wanted = false // asked for (ptyUp): one that goes, or doesn't start, is tried again (not after ptyQuit or ptyClose, nor with the setting off: hooks.on)
// R6: tried again after RETRY's waits, the last one for good, until it's up; a new terminal meanwhile tries at once (ptyWake)
const RETRY = (process.env.LAKI_PTY_RETRY_MS?.split(',').map(Number)) ?? [1000, 5000, 15000, 60000]
let tries = 0 // in a row without one up
let again: ReturnType<typeof setTimeout> | undefined
let hostPid = 0
let seq = 0
const waits = new Map<number, { ok: (m: any) => void; no: (e: Error) => void }>()
const open = new Map<string, HostPty>()
// a connection lost with terminals open (a bad frame, a refused one: the host likely still runs them): since when it's
// dialed again, its terminals kept (regain); 0: up, or given up
let down = 0
// dialed again for GRACE (15 s: a Mac waking from sleep), on past it while the host's process lives (capped at LONG: one
// that lives but won't take this daemon back)
const GRACE = Number(process.env.LAKI_PTY_GRACE_MS) || 15000
const LONG = 5 * 60e3
const alive = (pid: number) => {
  try {
    return pid > 0 && process.kill(pid, 0)
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}
// core's (no import of it here): keep, the pty ids a live tab still holds, never ended as orphans (a terminal told gone
// for a lost connection, its process still in the host); regained, called once the host lists one of those: core takes
// it back (core.ts ptyBack). lostIds: the ones told gone for a lost connection, not their own exit
// R175: quitting: the host says it's about to end (not asked to): what the shells need kept while they still run;
// died: the host's process is gone with these terminals: true, their tabs come back by themselves, else they stay ended
let hooks: { on?: () => boolean; keep?: () => Set<string>; regained?: () => void; changed?: () => void; quitting?: () => Promise<unknown>; died?: (why: string, ps: HostPty[]) => boolean } = {} // on: the setting, now
export const ptyHooks = (h: typeof hooks) => void (hooks = h)
const lostIds = new Set<string>()
export const ptyLost = (id: string) => lostIds.has(id)
const goneNow = (p: HostPty) => (lostIds.add(p.id), p.gone())
const raise = (e: unknown) => {
  throw e
}
const HOLD_MAX = 64 << 10 // what's typed into one terminal meanwhile, held: past this dropped
const log = (...a: unknown[]) => console.log(new Date().toISOString(), 'pty host:', ...a)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
// the host's secret, read anew at each hello (a new host writes a new one); none yet: '' (turned away, tried again)
const token = () => {
  try {
    return readFileSync(ptySecret(), 'utf8').trim()
  } catch {
    return ''
  }
}
const hello = () => ({ op: 'hello', version: PTY_PROTO, token: token() })
const post = (m: object) => void sock?.write(frame(m))
// R41, R42: no answer: the connection dropped, or the host too slow (asleep, swapped out). It says nothing of a terminal:
// only the host's own answer (attach's gone) says one isn't there
class Lost extends Error {}
const ask = <T>(m: object) =>
  new Promise<T>((res, rej) => {
    if (!sock) return rej(new Lost('no pty host'))
    const re = ++seq
    const t = setTimeout(() => (waits.delete(re), rej(new Lost("the pty host didn't answer"))), Number(process.env.LAKI_PTY_ASK_MS) || 5000)
    waits.set(re, { ok: x => (clearTimeout(t), res(x)), no: e => (clearTimeout(t), rej(e)) })
    post({ ...m, re })
  })

export const ptyOn = () => !!sock
// R9: new terminals go to the host only when it speaks this daemon's protocol; another's keeps serving the terminals it
// has (an update never ends a turn), the new ones run in the daemon. why: what keeps them out (it didn't start, another
// protocol), for the view's ptyHostOff and the diagnostics
let hostVersion = 0
let why: string | undefined
export const ptyTakes = () => !!sock && hostVersion === PTY_PROTO
export const ptyWhy = () => why
export const ptyVersion = () => hostVersion
export const ptyList = async () => (await ask<{ ptys: PtyInfo[] }>({ op: 'list' })).ptys
export const ptyForget = (id: string) => (open.delete(id), lostIds.delete(id), post({ op: 'forget', id }))
export const ptyQuit = () => (unwant(), post({ op: 'quit' }))
export const ptyClose = (back = false) => (back ? (wanted = true) : unwant(), void sock?.destroy()) // tests': the connection dropped, the host left as it is; again: as one lost (it's dialed again)
export const ptyPid = () => hostPid

// a terminal in the host, as node-pty's IPty to Session: its pid is -1 until the host says (never 0: a kill of -0 is
// this process's own group, and every process's line of parents ends at 0)
export class HostPty {
  pid = -1
  readonly id: string
  died?: 'back' | 'stays' // R175: it ended with its host, not by itself (gone): its tab comes back, or stays ended
  private data: ((d: string) => void)[] = []
  private exits: ((e: Exit) => void)[] = []
  // o: a new one; none: one that's there already (attach)
  constructor(id: string, o?: PtySpawn) {
    this.id = id
    open.set(id, this)
    lostIds.delete(id) // taken back (ptyBack)
    if (o) post({ op: 'spawn', id, ...o })
  }
  onData(f: (d: string) => void) {
    this.data.push(f)
  }
  onExit(f: (e: Exit) => void) {
    this.exits.push(f)
  }
  // false: dropped
  write(d: string): boolean {
    if (!lost() && !this.waiting) return post({ op: 'write', id: this.id, data: d }), true
    if (this.cut || this.typedBytes + d.length > HOLD_MAX) return this.cut || ((this.cut = true), log(`${this.id}: over 64 KB typed while the connection was down: the rest dropped`)), false // once cut, all after it too: never a later key without what came before
    this.typed.push(d)
    this.typedBytes += d.length
    return true
  }
  unsent = () => this.typed.length > 0 // what's typed waits for the connection (R177)
  resize(cols: number, rows: number) {
    if (lost() || this.waiting) return void (this.size = [cols, rows]) // the last one, sent once it's back
    post({ op: 'resize', id: this.id, cols, rows })
  }
  kill(signal = 'SIGHUP') {
    this.ours = true
    if (lost() || this.waiting) return void (this.killed = signal) // a tab closed meanwhile: sent once it's back
    post({ op: 'kill', id: this.id, signal })
  }
  group = (signal: string) => this.kill(signal) // the host signals the whole job
  private held?: any[] // attach: what the host says of it meanwhile, until flow
  private end = 0 // attach: where its buffer ends: a data frame from before that is in it
  private offset = 0 // where its output got to here: a re-attach after a lost connection starts there (regain)
  private typed: string[] = [] // what was typed while the connection was down, in order (HOLD_MAX), and its size
  private typedBytes = 0
  private cut = false // some of it dropped (said once)
  private size?: [number, number]
  private killed?: string
  private ours = false // ended from here (kill)
  waiting = false // to be attached again (takeBack): what the host says of it held, and what's typed, a size and a kill too
  private late = false // attach itself not answered yet: its whole buffer goes to onLate when it is
  onLate: (d: string, cut: boolean) => void = () => {}
  private told = false // its screen says the host doesn't answer (wait)
  wait() {
    this.waiting = true
    this.held ??= []
  }
  // everything the host kept of its output. What it says meanwhile is held (frames read with the reply are handled
  // before the caller has drawn the buffer) until flow(): then onData, in order after it
  async attach() {
    this.held = []
    // one the host is slow for already (a daemon's start with many): this one waits with it, not its own 5 s after
    const m = [...open.values()].some(p => p.waiting) ? undefined : await ask<Attached>({ op: 'attach', id: this.id, from: 0 }).catch(e => void (e instanceof Lost || raise(e)))
    if (!m) return (this.late = true), this.wait(), void takeBack(), '' // its process runs on (R42): its buffer comes once the host answers (onLate)
    if (m.gone) throw new Error('that terminal is gone')
    this.pid = m.pid
    this.end = this.offset = m.at + m.d.length
    this.cutOff = !!m.cut
    return replayOf(m)
  }
  cutOff = false // attach's buffer began past what the host dropped: core has it draw again (session.ts redraw)
  // after a lost connection, on the same host: attached again from where its output got to here, what it printed
  // meanwhile drawn in order, then what was typed and the last size sent; one the host no longer has ends. No answer:
  // throws, still waiting (takeBack tries again from the same offset)
  async again() {
    const m = await ask<Attached>({ op: 'attach', id: this.id, from: this.offset })
    this.waiting = false
    if (m.gone) return (this.held = undefined), this.got({ ev: 'exit', code: 1, error: 'the pty host is gone' })
    this.pid = m.pid
    if (m.at > this.offset) log(`${this.id}: ${m.at - this.offset} bytes of its output gone from the host's buffer meanwhile`)
    this.end = this.offset = m.at + m.d.length
    const d = (m.pre ?? '') + m.d
    if (this.late) (this.late = false), this.onLate(replayOf(m), !!m.cut)
    else if (d) for (const f of this.data) f(d)
    this.flow()
    if (this.told && m.cols && m.rows) (this.size ??= [m.cols, m.rows]), post({ op: 'resize', id: this.id, cols: Math.max(2, m.cols - 1), rows: m.rows }) // a column narrower and back: a full-screen agent draws over that line
    this.told = false
    for (const d of this.typed.splice(0)) post({ op: 'write', id: this.id, data: d })
    this.typedBytes = 0
    this.cut = false
    if (this.size) post({ op: 'resize', id: this.id, cols: this.size[0], rows: this.size[1] }), (this.size = undefined)
    if (this.killed) post({ op: 'kill', id: this.id, signal: this.killed }), (this.killed = undefined)
    if (m.exit !== undefined) this.got({ ev: 'exit', code: m.exit })
  }
  // the host still doesn't answer after a few tries: said once, in its terminal; its process is left as it is
  slow() {
    if (this.told || !this.waiting) return
    this.told = true
    for (const f of this.data) f("\r\n\x1b[90m[the pty host doesn't answer: trying again]\x1b[0m\r\n")
  }
  // told gone for a lost connection: what it said last, then its end
  gone() {
    this.waiting = false
    this.flow()
    this.got({ ev: 'exit', code: 1, error: 'the pty host is gone' })
  }
  flow() {
    if (this.waiting) return
    const h = this.held ?? []
    this.held = undefined
    for (const m of h) if (m.ev !== 'data' || m.at >= this.end) this.got(m)
  }
  got(m: any) {
    if (this.held) return void this.held.push(m)
    if (m.ev === 'spawned') this.pid = m.pid
    else if (m.ev === 'data') {
      if (typeof m.at === 'number') this.offset = m.at + m.d.length
      for (const f of this.data) f(m.d)
    } else if (m.ev === 'exit') {
      if (dying) return // R175: with its host: gone tells it
      // an older host says nothing before it ends its terminals: a SIGHUP that isn't ours may be that, known in a moment
      if (m.code === 129 && !tells && !this.ours && !m.sure) return void setTimeout(() => open.get(this.id) === this && !down && this.got({ ...m, sure: true }), 500)
      if (!open.delete(this.id)) return
      if (m.error) for (const f of this.data) f(`\r\n\x1b[90m[${m.error}]\x1b[0m\r\n`)
      for (const f of this.exits) f({ exitCode: Number(m.code) || 0 })
      if (!lostIds.has(this.id)) post({ op: 'forget', id: this.id }) // told gone for a lost connection: it may run on there, taken back later (orphans)
      if (hostVersion !== PTY_PROTO) void upgrade() // an older host's last live terminal gone: started again on this one's
    }
  }
}

// R175: the host was told to end by something else (a SIGTERM), its terminals next: what they need is kept (LEAVE 2 s,
// ptyhost/main.ts), then its connection let go, which it waits for
let dying = ''
let tells = false // it says so (hello): one from before doesn't
const QUITTING = 1500
async function quitting(why: string) {
  const s = sock
  if (!wanted || dying || !s) return // asked to (ptyQuit)
  dying = why
  await Promise.race([hooks.quitting?.(), sleep(QUITTING)]).catch(e => log(`what the shells run, not kept: ${(e as Error).message}`))
  s.destroy() // its close: gone
}
function wire(s: Socket) {
  sock = s
  const feed = reader(m => {
    if (m.ev === 'quitting') return void quitting(String(m.why))
    const w = m.re ? waits.get(m.re) : undefined
    if (w) return waits.delete(m.re), w.ok(m)
    try {
      open.get(m.id)?.got(m)
    } catch (e) {
      log(`${m.id}: ${(e as Error).message}`) // a terminal's own handler's: not a bad frame, the others go on
    }
  })
  s.on('data', d => {
    try {
      feed(d)
    } catch (e) {
      log(`a bad frame: ${(e as Error).message}`)
      s.destroy()
    }
  })
  s.on('error', () => {})
  s.on('close', () => {
    if (sock !== s) return
    sock = undefined
    for (const [re, w] of waits) (waits.delete(re), w.no(new Lost('the pty host let go of this daemon')))
    if (dying) return gone(dying)
    if (wanted && open.size && !down) return void regain(hostPid) // the host likely still runs them: kept while it's dialed again
    gone()
  })
}
// the connection lost for good (the host gone, or another one now): its terminals told so (the tabs say it, an Enter
// starts them again); a host that's there gets new terminals, and ends what it still runs that this daemon doesn't hold
// dead: why, once the host's process is known gone: its terminals are too (R175)
function gone(dead = '') {
  down = 0
  dying = ''
  const ps = [...open.values()]
  if (ps.length) log(`gone${dead && ` (${dead})`}, ${ps.length} terminals with it`)
  if (dead && ps.length && hooks.died) {
    const died = hooks.died(dead, ps) ? 'back' : 'stays'
    for (const p of ps) (p.died = died), p.gone()
  } else for (const p of ps) goneNow(p)
  if (!sock) retry() // new terminals go to a new one
}
function unwant() {
  wanted = false
  clearTimeout(again)
  again = undefined
  tries = 0
}
// ponytail: after the last wait, every 60 s for as long as the setting is on: a spawn and 5 s of dials each, no more
function retry() {
  if (!wanted || sock || again || hooks.on?.() === false) return
  again = setTimeout(back, RETRY[Math.min(tries++, RETRY.length - 1)])
  again.unref()
}
function back() {
  clearTimeout(again)
  again = undefined
  if (!wanted || sock || down || hooks.on?.() === false) return // down: regain dials it itself
  const was = why
  void ptyUp().then(() => (hooks.changed?.(), orphans())).catch(e => why !== was && (log((e as Error).message), hooks.changed?.())) // a failure said once, not every minute
}
// a terminal starts and no host is up: one is tried now, not at the next wait (that terminal runs in the daemon)
export const ptyWake = () => void (wanted && !sock && again && back())
const lost = () => !!down || !!sock?.destroyed // typed meanwhile: held (HostPty.write)
// a connection lost with terminals open: dialed again at 0.1, 0.4, 1.2, 2.2 s, then every 2 s for GRACE, and on while
// the host's process lives (LONG at most), never a host started. The same host (its pid): each terminal attached again
// from where its output got to (HostPty.again), so its tab goes on with no gap; its process gone (refused, its socket
// gone), another, or none in time: as before (gone)
async function regain(pid: number) {
  down = Date.now()
  for (const p of open.values()) p.wait()
  log(`connection lost: ${open.size} terminals kept while it's dialed again`)
  for (let i = 0; ; i++) {
    await sleep([100, 300, 800, 1000][i] ?? 2000)
    const past = Date.now() - down
    if (!down || past > LONG || (past > GRACE && !alive(pid))) break
    const no = await up(true, 0, false).then(() => undefined, (e: NodeJS.ErrnoException) => e)
    if (!sock && (no?.code === 'ENOENT' || no?.code === 'ECONNREFUSED') && !alive(pid)) break // no host there: it died, not one to wait for
    if (!sock) continue
    if (hostPid !== pid) break
    down = 0
    log(`back: ${open.size} terminals attached again`)
    const s = sock
    await takeBack()
    return void (sock === s && orphans().catch(() => {}))
  }
  gone(alive(pid) ? '' : 'it crashed or was killed') // another host (connected now: not dialed again), or none
  if (sock) void orphans().catch(() => {})
}
// each terminal that waits, attached again, one at a time. One the host doesn't answer for (R41) is tried again after
// AGAIN's waits, the last one for good, and says so on its screen at the third: never told gone, its process runs on.
// The connection dropped meanwhile (R42): the regain its close started, or the next ptyUp, has them
const AGAIN = [500, 1000, 2000, 5000, 15000]
let taking: Socket | undefined
let takeT: ReturnType<typeof setTimeout> | undefined
async function takeBack(n = 0): Promise<void> {
  const s = sock
  if (!s || taking === s) return
  taking = s
  clearTimeout(takeT)
  for (const p of [...open.values()]) {
    if (p.waiting) await p.again().catch(e => (log(`${p.id}: ${(e as Error).message}`), n >= 2 && p.slow()))
    if (sock !== s) break
  }
  if (taking === s) taking = undefined
  if (sock === s && [...open.values()].some(p => p.waiting)) takeT = setTimeout(() => void takeBack(n + 1), AGAIN[Math.min(n, AGAIN.length - 1)]).unref()
}
// what the host runs that this daemon doesn't hold (told gone here, or closed meanwhile) is ended there: nothing runs
// unseen. One a live tab still holds (hooks.keep: told gone for a lost connection) is taken back instead (regained)
const orphans = async () => {
  const keep = hooks.keep?.() ?? new Set<string>()
  let back = 0
  for (const p of await ptyList()) if (!open.has(p.id)) keep.has(p.id) && p.exit === undefined ? (lostIds.add(p.id), back++) : (lostIds.delete(p.id), post({ op: 'forget', id: p.id }))
  if (back) hooks.regained?.()
}
export const ptyOrphans = orphans // tests'
const dial = () =>
  new Promise<Socket>((res, rej) => {
    const s = connect(ptySock())
    s.once('connect', () => (s.removeAllListeners('error'), res(s)))
    s.once('error', rej)
  })
// next to this bundle (out/main/ptyhost.js), or the TS source when run from src/
function script() {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const p of [join(here, 'ptyhost.js'), join(here, '../ptyhost.js'), join(here, '../ptyhost/main.ts')]) if (existsSync(p)) return p
  throw new Error('pty host script not found')
}
// start: one started when none answers (regain's doesn't: a host that died isn't one to wait for)
// ptyEarly.ts started this daemon's host as it loaded: its first up dials it, starting none of its own
let early = false
export const ptyEarly = (on: boolean) => void (early = on)
async function up(anew = true, turned = 0, start = true): Promise<void> {
  if (sock) return
  const own = !early // the early one is waited for once: after it was up and died, or was told to quit, one is started here
  early = false
  let dialed: unknown
  let s = await dial().catch(e => void (dialed = e))
  if (!s && !start) throw dialed
  if (!s) {
    let out: number
    try {
      const log = join(dirname(ptySecret()), 'ptyhost.log')
      rotateLog(log, true) // live: a host on its way out may still write to it
      out = openSync(log, 'a') // beside the host's socket and secret: the data folder as it is now (a test sets LAKI_HOME after this module loads)
    } catch (e) {
      throw new Error(`the pty host didn't start (${(e as Error).message})`)
    }
    if (own) spawn(process.execPath, [...process.execArgv.filter(a => a.startsWith('--experimental') || a === '--no-warnings'), script()], { detached: true, stdio: ['ignore', out, out] }).unref()
    // its socket every 10 ms for the first 200 (a host is up in about 50: a daemon's start waits on it), then every 100; 5 s in all
    for (let i = 0; i < 70 && !s; i++) (await sleep(i < 20 ? 10 : 100), (s = await dial().catch(() => undefined)))
  }
  if (!s) throw new Error("the pty host didn't start: see ptyhost.log")
  wire(s)
  const h = await ask<{ version?: number; pid?: number; tells?: boolean }>(hello()).catch(e => {
    if (sock !== s) return {} as { version?: number; pid?: number; tells?: boolean } // closed: turned away
    sock = undefined // no answer in time: dialed again later, never taken for a connection
    s.destroy()
    throw e
  })
  if (h.version === undefined) {
    // another daemon still connected: the one before this, on its way out (laki stop --keep, an update, a crash), whose
    // connection ends a moment after its daemon.json goes; two never live at once (the data folder's lock), so 3 s of
    // tries. Or a host that just started and hasn't written its secret yet: the next try reads it
    sock = undefined // turned away: never taken for a connection (regain would think it back)
    s.destroy()
    if (turned < 40 && start) return sleep(turned < 10 ? 10 : 100).then(() => up(anew, turned + 1, start)) // regain's (start false): not its 3 s, GRACE's own tries go on; a host's secret not written yet: read again in 10 ms
    throw new Error('the pty host turned this daemon away (another one is connected)')
  }
  hostPid = h.pid ?? 0
  hostVersion = h.version
  tells = !!h.tells
  wanted = true
  tries = 0
  clearTimeout(again) // a wait a turned-away try began (its close: gone's retry): left, the next death would wait for it, not RETRY's first
  again = undefined
  if (h.version === PTY_PROTO) return
  // another version's: started again only when it holds no live terminal (an update never ends a turn); until then it
  // serves this daemon as it is (the protocol's ops are only ever added to)
  if (!anew || (await ptyList()).some(p => p.exit === undefined)) return log(`protocol ${h.version}, this daemon's is ${PTY_PROTO}: kept for the terminals it has, new ones run in Laki`) // !anew: one started anew speaks it too (it never will: in-daemon terminals)
  log(`protocol ${h.version}, this daemon's is ${PTY_PROTO}: starting it again`)
  const closed = new Promise(r => s.once('close', r))
  ptyQuit()
  wanted = true
  await closed
  await sleep(300)
  return up(false)
}
// an older protocol's host, kept for its live terminals (up): once none is left, quit and started again on PTY_PROTO,
// so new terminals outlive a restart again. Never while one lives (an update never ends a turn)
let upgrading = false
async function upgrade() {
  if (upgrading || !sock || hostVersion === PTY_PROTO || open.size) return
  upgrading = true
  try {
    if ((await ptyList()).some(p => p.exit === undefined)) return
    log(`protocol ${hostVersion}: its last terminal ended, starting it again on ${PTY_PROTO}`)
    const s = sock
    const closed = new Promise(r => s.once('close', r))
    ptyQuit()
    await closed
    await sleep(300)
    await ptyUp()
    hooks.changed?.()
  } catch (e) {
    log(`upgrade: ${(e as Error).message}`)
  } finally {
    upgrading = false
  }
}
export const ptyUpgrade = upgrade // tests'
// the setting off: a host left from when it was on is ended, its terminals with it (their tabs start again as any)
export async function ptyGone() {
  why = undefined
  unwant() // none started again by a wait still running
  if (sock) return ptyQuit(), ptySent()
  const s = existsSync(ptySock()) ? await dial().catch(() => undefined) : undefined
  if (s) await new Promise<void>(r => s.on('error', () => r()).end(Buffer.concat([frame(hello()), frame({ op: 'quit' })]), () => r()))
}
// every frame posted so far handed to the kernel: a daemon that exits next loses none (main.ts shutdown)
export const ptySent = () => new Promise<void>(r => (sock && !sock.destroyed ? sock.write(Buffer.alloc(0), () => r()) : r()))
let upping: Promise<void> | undefined
export const ptyUp = () => (
  (wanted = true),
  (upping ??= up()
    .then(
      () => {
        why = hostVersion === PTY_PROTO ? undefined : `it speaks protocol ${hostVersion}, this Laki ${PTY_PROTO}: new terminals run in Laki`
        if (!down) void takeBack()
      },
      e => {
        why = (e as Error).message
        retry()
        throw e
      },
    )
    .finally(() => (upping = undefined)))
)
