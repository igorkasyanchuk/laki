// #5: an MCP server marked One process for every agent (McpServer.shared, a command's): Laki starts it once and every
// agent talks to it over Streamable HTTP on the daemon (POST /mcp/<name>/<tab>/<key>), instead of each agent starting its
// own copy (ten browsers, ten database connections). The daemon is the server's one MCP client: it initializes it once
// (no roots, no sampling: it may not ask the agents anything), answers each agent's initialize from that, and passes
// every other request through with an id of its own, the answer back to the agent that asked. The tab's key (an HMAC
// of its id under a key kept in <data>/mcp-share.key, 0600) comes as Authorization: Bearer (claude's 0600 config file,
// codex's environment, OpenCode's inline config: never argv): it survives a daemon restart, as the tab does, and names
// who calls. Its process gets the environment an agent's would: Hide secrets' filter when that's on. The server's process: started at the first call, again if it ended, stopped as the
// daemon stops or its command changes. Its requests to the client (roots, sampling, elicitation) are refused; its
// tools/list_changed is logged. A tools/call with a progressToken, from an agent that takes text/event-stream: answered
// as a stream, its progress (by a token of Laki's, the agent's put back) and the server's log lines while it runs, then
// the answer. Anything else is answered as JSON. A14: an agent's GET stream (Accept: text/event-stream) is kept open,
// a comment every KEEP_MS, and the server's tools/list_changed and resources/list_changed go to every agent's stream of
// that server (`listens`, by its id: they outlive a restart of its process), so a live chat sees changed tools at once;
// a GET without that Accept, or another method, 405. R23: an agent's notifications/cancelled reaches its own call (by its
// tab and id), and a request whose connection ends cancels its calls still running. ponytail: a log line with no such
// call running is dropped, and one while two or more run (it names no call: it could be another agent's); one stdio pipe serves the calls in turn as the server answers
// them; it counts once in Resources as the daemon's own child, not per tab. Its stderr: the last 200 lines per server,
// secrets masked (shared/secrets.ts' shapes, as the diagnostics do: share.ts redact; its own env's values too), kept past its end; the last 5 in the error a
// call gets when it ends, all of them in Settings' Logs (mcpShareLogs). Its stats (mcpShareStats, Settings' status): the
// agents' calls, those answered with an error, their mean time, its last call and pid, since the daemon started. Idle
// (mcpShareIdle, a minute's tick): no call in IDLE_MS and none running, it's stopped; the next call starts it again, the
// agent none the wiser (its initialize was answered from Laki's). Restart (mcpShareRestart): stopped (the calls running
// answered with an error) and started again now
import type { ChildProcess } from 'node:child_process'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { closeSync, existsSync, openSync, readFileSync, rmSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import type { HiddenIn, McpServer } from '../shared/mcp.ts'
import { mcpHomed } from '../shared/mcp.ts'
import { envSplit } from '../shared/env.ts'
import { mcpBwrapArgv, mcpProfile } from '../shared/wrap.ts'
import { ptySock } from '../ptyhost/proto.ts'
import { changed, log, mcpOf, realOf, rtOf, sandboxBin, state } from './core.ts'
import { mcpNowOf } from '../shared/mcpNow.ts'
import type { McpNow } from '../shared/types.ts'
import { send as sendTo } from './queue.ts'
import { fenced, untrusted } from '../shared/fence.ts'
import { argsFile, sbFile, wrapBin } from './wrapBox.ts'
import { dir } from './dir.ts'
import { cleanList, hiddenAdd } from './mcpClean.ts'
import { redact } from './share.ts'
import { daemonPort } from './remote.ts'
import { killGroup, spawnGroup } from './resources.ts'
import { register } from './ticks.ts'

const PROTOCOL = '2025-03-26'
const CALL_MS = 10 * 60_000 // a call's answer, at most (a browser's page load, a long query)
const INIT_MS = Number(process.env.LAKI_MCP_INIT_MS) || 30_000 // R45: its handshake's: every agent's first call waits on it
const BUF_MAX = Number(process.env.LAKI_MCP_BUF_MAX) || 10 << 20 // and what it may print with no line ended: past it, it's broken
const BODY_MAX = 4 << 20
const IDLE_MS = Number(process.env.LAKI_MCP_IDLE_MS) || 30 * 60_000

let secret: Buffer | undefined
const keyOf = () => {
  if (secret) return secret
  const f = join(dir, 'mcp-share.key')
  try {
    if (existsSync(f)) secret = Buffer.from(readFileSync(f, 'utf8').trim(), 'hex')
  } catch {}
  if (!secret || secret.length < 32) (secret = randomBytes(32)), writeAtomic(f, secret.toString('hex'), 0o600)
  return secret
}
export const tabKey = (tab: string) => createHmac('sha256', keyOf()).update(`mcp-share:${tab}`).digest('hex').slice(0, 40)
const keyOk = (tab: string, key: string) => (a => a.length === key.length && timingSafeEqual(Buffer.from(a), Buffer.from(key)))(tabKey(tab))

// a shared server's id: its command, args and env (two projects' servers of one name are two), and the URL an agent's
// config gets for it on the daemon (none yet: the daemon isn't listening)
const sigOf = (s: McpServer) => JSON.stringify([s.command, s.args ?? [], s.env ?? {}])
const idOf = (s: McpServer) => createHash('sha256').update(sigOf(s)).digest('hex').slice(0, 16)
export const shareUrl = (s: McpServer, tab: string) => (daemonPort ? `http://127.0.0.1:${daemonPort}/mcp/${idOf(s)}/${tab}` : undefined)
// an agent tab's servers with the shared ones as URLs and its key (core's agentCmd)
export const sharedFor = (list: McpServer[], tab: string): McpServer[] => list.map(s => (s.shared && s.command && !s.url ? (u => (u ? { name: s.name, url: u, bearer: tabKey(tab), presets: s.presets } : s))(shareUrl(s, tab)) : s))

const isShared = (s: McpServer) => !!s.shared && !!s.command && !s.url
// every server marked shared now: Settings' and each project's own
const allShared = () => [...(state.settings?.mcp ?? []), ...state.projects.flatMap(p => p.config?.mcp ?? [])].filter(isShared)

// owners (R23): a call's Laki id by its tab and the agent's own id ('<tab>:<JSON id>'): only that tab's cancel reaches it
type Child = { name: string; p: ChildProcess; buf: string; next: number; waits: Map<number, (m: Rpc) => void>; owners: Map<string, number>; streams: Map<string, (m: Rpc) => void>; init: Promise<Rpc>; boxed: boolean; at: number; id: string }
type Rpc = { jsonrpc?: string; id?: number | string | null; method?: string; params?: unknown; result?: unknown; error?: { code: number; message: string } }
const kids = new Map<string, Child>() // by idOf
type Stat = { calls: number; errors: number; ms: number; last?: number; changed?: number; fail?: McpFail; hidden?: HiddenIn /* C55: since its process started */; again?: true /* your Restart: its start clears that */ }
// A345: it couldn't start, or ended with nobody asking (not Laki's stops: idle, Restart, a changed setting; not a tool's own
// error): why, in a masked line, until a call gets an answer or a Restart comes up
type McpFail = { why: string; at: number }
const failed = (id: string, s: McpServer, why: string) => void (statOf(id).fail = { why: masked(s, why.replace(/\s+/g, ' ').trim()).slice(0, 200), at: Date.now() })
const stats = new Map<string, Stat>() // by idOf: the agents' calls since the daemon started, past a process's end
const statOf = (id: string) => stats.get(id) ?? stats.set(id, { calls: 0, errors: 0, ms: 0 }).get(id)!

// its process: under sandbox-exec when it says so, on a Mac (wrap.ts mcpProfile: the same URL either way, so a switch
// of it starts the process again, not the agents); S18: on Linux under bubblewrap (mcpBwrapArgv); neither there:
// refused, never run unboxed. The profile, or bwrap's arguments, in a file of its own (<data>/run/mcp-*, 0600: the data
// folder it denies, so the server can't read it either; wrapBox.ts sbFile, argsFile), never in argv where ps shows every
// process its text and your secrets' paths; removed as the process ends (bwrap's at once: it reads them on fd 3), and at
// the daemon's start (restoreAll's sweep of run/)
function spawnOf(raw: McpServer, env: NodeJS.ProcessEnv): ChildProcess {
  const s = mcpHomed(raw, homedir())
  if (!s.sandbox) return spawnGroup(s.command!, s.args ?? [], { env, stdio: ['pipe', 'pipe', 'pipe'] })
  const linux = process.platform === 'linux'
  const bin = linux ? wrapBin() : process.platform === 'darwin' ? sandboxBin() : undefined
  if (!bin && linux) throw new Error("its sandbox is bubblewrap (bwrap), not on this computer: install it (sudo apt install bubblewrap, sudo dnf install bubblewrap or sudo pacman -S bubblewrap), or turn its Sandbox off to run it")
  if (!bin) throw new Error("its sandbox is macOS's sandbox-exec, not on this machine: turn its Sandbox off to run it")
  const o = { home: realOf(homedir()), data: realOf(dir), ptySock: realOf(ptySock()) } // the pty host's socket too (its own, out of the data folder when that's long)
  if (linux) {
    const file = argsFile(mcpBwrapArgv(o, existsSync), 'mcp')
    const fd = openSync(file, 'r')
    try {
      return spawnGroup(bin, ['--args', '3', s.command!, ...(s.args ?? [])], { env, stdio: ['pipe', 'pipe', 'pipe', fd] })
    } finally {
      closeSync(fd)
      rmSync(file, { force: true })
    }
  }
  const file = sbFile(mcpProfile(o), 'mcp')
  try {
    const p = spawnGroup(bin, ['-f', file, s.command!, ...(s.args ?? [])], { env, stdio: ['pipe', 'pipe', 'pipe'] })
    p.once('exit', () => rmSync(file, { force: true })).once('error', () => rmSync(file, { force: true }))
    return p
  } catch (e) {
    rmSync(file, { force: true })
    throw e
  }
}
// each server's stderr, by idOf: its last LOG_LINES lines, masked, kept past its end (that's when they matter)
const LOG_LINES = 200
const logs = new Map<string, string[]>()
function masked(s: McpServer, line: string) {
  let t = redact(line.slice(0, 2000))
  for (const v of Object.values(s.env ?? {})) if (typeof v === 'string' && v.length >= 6) t = t.split(v).join('••••') // its own env's values: a key of any shape
  return t
}
function logLine(id: string, s: McpServer, line: string) {
  const l = logs.get(id) ?? logs.set(id, []).get(id)!
  l.push(masked(s, line))
  if (l.length > LOG_LINES) l.splice(0, l.length - LOG_LINES)
}
// Settings' own shared servers, or a project's
const sharedIn = (project?: unknown) => ((project ? state.projects.find(x => x.id === project)?.config?.mcp : state.settings?.mcp) ?? []).filter(isShared)
const sharedNamed = (p: { name: string; project?: string }) => sharedIn(p?.project).find(x => x.name === p?.name) ?? (() => { throw new Error(`no shared MCP server named ${p?.name}`) })()
const live = (id: string) => (c => (c && c.p.exitCode === null ? c : undefined))(kids.get(id))
// Settings' Logs on a shared server: its stderr's last lines, and whether it runs now
export function mcpShareLogs(p: { name: string; project?: string }) {
  const s = sharedNamed(p)
  return { lines: logs.get(idOf(s)) ?? [], running: !!live(idOf(s)) }
}
export type McpShareStat = { running: boolean; pid?: number; at?: number; last?: number; calls: number; errors: number; ms?: number; inFlight?: number; toolsChangedAt?: number; fail?: McpFail /* A345 */; hidden?: HiddenIn /* C55 */ } // at: started; last: its last call; ms: a call's mean; inFlight (A14): its calls waiting now, while it runs; toolsChangedAt: its last tools/list_changed
// Settings' status, each shared server of Settings' (or a project's) by name
export function mcpShareStats(p: { project?: string } = {}): Record<string, McpShareStat> {
  return Object.fromEntries(sharedIn(p?.project).map(s => {
    const c = live(idOf(s))
    const st = statOf(idOf(s))
    return [s.name, { running: !!c, ...(c && { pid: c.p.pid, at: c.at, inFlight: c.waits.size }), ...(st.last && { last: st.last }), ...(st.changed && { toolsChangedAt: st.changed }), calls: st.calls, errors: st.errors, ...(st.fail && { fail: st.fail }), ...(st.hidden && { hidden: st.hidden }), ...(st.calls && { ms: Math.round(st.ms / st.calls) }) }]
  }))
}
// Settings' Restart: stopped (a call running gets an error, as at any end) and started again now
// the Keychain gave a secret now (core's envAgain): a running server started without it (its env, so its id, changed)
// stopped and started again as it is now; one with no call yet starts at its first
export function mcpShareEnvAgain() {
  const now = new Map(allShared().map(s => [idOf(s), s]))
  for (const [id, c] of kids) {
    if (now.has(id)) continue
    if (c.p.exitCode === null) killGroup(c.p)
    kids.delete(id)
    log(`mcp share ${c.name}: restarted, a secret of its env read now`)
    const s = [...now.values()].find(x => x.name === c.name)
    if (!s || live(idOf(s))) continue
    logLine(idOf(s), s, '(Laki restarted it: a secret of its env came from the Keychain)')
    child(s)
  }
}
export function mcpShareRestart(p: { name: string; project?: string }) {
  const s = sharedNamed(p)
  const c = kids.get(idOf(s))
  if (c) killGroup(c.p), kids.delete(idOf(s)), logLine(idOf(s), s, '(Laki restarted it)'), log(`mcp share ${s.name}: restarted`)
  statOf(idOf(s)).again = true
  const n = child(s)
  return { running: n.p.exitCode === null, pid: n.p.pid }
}
// A345: Settings › Needs attention's (health.ts): those shared now that don't work, each once, Settings' before a project's
export function mcpShareFails(): { name: string; why: string; project?: string }[] {
  const seen = new Set<string>()
  return [undefined, ...state.projects.map(p => p.id)].flatMap(project =>
    sharedIn(project).flatMap(s => {
      const [id, fail] = [idOf(s), stats.get(idOf(s))?.fail]
      return !fail || seen.has(id) ? [] : (seen.add(id), [{ name: s.name, why: fail.why, ...(project && { project }) }])
    }),
  )
}
// a minute's tick: one with no call in IDLE_MS and none running stopped; the next call starts it again
export function mcpShareIdle(now = Date.now()) {
  for (const [id, c] of kids) {
    if (c.p.exitCode !== null || c.waits.size || c.streams.size || now - Math.max(c.at, stats.get(id)?.last ?? 0) < IDLE_MS) continue
    killGroup(c.p)
    kids.delete(id)
    logLine(id, { name: c.name }, `(Laki stopped it: no call in ${Math.round(IDLE_MS / 60_000)} minutes; the next one starts it again)`)
    log(`mcp share ${c.name}: stopped, idle`)
  }
}
register('mcpShareIdle', Number(process.env.LAKI_MCP_IDLE_TICK_MS) || 60_000, () => mcpShareIdle(), { idle: 'keep', unref: true })
// what diagnostics says of them: each one running, sandboxed or not
export const mcpShareWhere = () => [...kids.values()].filter(c => c.p.exitCode === null).map(c => `${c.name} (pid ${c.p.pid}${c.boxed ? ', sandboxed' : ''})`).join(', ') || 'none running'

function child(s: McpServer): Child {
  const id = idOf(s)
  const was = kids.get(id)
  if (was && was.p.exitCode === null && was.boxed === !!s.sandbox) return was
  if (was) killGroup(was.p), kids.delete(id) // its Sandbox switched: started again
  delete statOf(id).hidden
  const base = state.settings?.hideSecrets ? envSplit(process.env).pass : process.env // as an agent's environment has it
  let p: ChildProcess
  try {
    p = spawnOf(s, { ...base, ...(s.env ?? {}) })
  } catch (e) {
    failed(id, s, `couldn't start: ${(e as Error).message}`)
    throw e
  }
  const c: Child = { name: s.name, p, buf: '', next: 1, waits: new Map(), owners: new Map(), streams: new Map(), init: Promise.resolve({}), boxed: !!s.sandbox, at: Date.now(), id }
  p.stdout!.setEncoding('utf8')
  let broken = '' // why Laki ended it
  p.stdout!.on('data', (d: string) => {
    if (broken) return
    c.buf += d
    for (let i; (i = c.buf.indexOf('\n')) >= 0; ) {
      const line = c.buf.slice(0, i).trim()
      c.buf = c.buf.slice(i + 1)
      if (!line) continue
      let m: Rpc
      try {
        m = JSON.parse(line)
      } catch {
        continue // a server's stray print
      }
      if (typeof m.id === 'number' && !m.method) (f => f && (c.waits.delete(m.id as number), f(m)))(c.waits.get(m.id))
      else if (m.method && m.id !== undefined) send(c, { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Laki shares this server: it takes no requests from it' } }) // roots, sampling, elicitation
      else if (m.method === 'notifications/tools/list_changed' || m.method === 'notifications/resources/list_changed') tell(id, s.name, m.method)
      else if (m.method === 'notifications/progress') c.streams.get(String((m.params as { progressToken?: unknown } | undefined)?.progressToken))?.(m)
      else if (m.method === 'notifications/message' && c.streams.size === 1) for (const f of c.streams.values()) f(m) // a log line names no call: only when one is running, never another agent's
      if (m.method && m.id === undefined) woke(id, s.name, m)
    }
    if (c.buf.length > BUF_MAX) {
      c.buf = ''
      broken = `printed over ${BUF_MAX >= 1 << 20 ? `${BUF_MAX >> 20} MB` : `${BUF_MAX} characters`} with no line ended: Laki ended it`
      logLine(id, s, `(it ${broken})`)
      log(`mcp share ${s.name}: ${broken}`)
      if (kids.get(id) === c) kids.delete(id) // the next call starts another
      killGroup(p)
    }
  })
  let err = '' // a line not ended yet
  p.stderr!.setEncoding('utf8')
  p.stderr!.on('data', (d: string) => {
    const l = (err + d).split('\n')
    err = l.pop()!.slice(-2000)
    for (const x of l) if (x.trim()) logLine(id, s, x)
  })
  p.stdin!.on('error', () => {}) // it ended or never started: exit and error answer the calls waiting
  const gone = (why: string) => {
    if (err.trim()) logLine(id, s, err), (err = '')
    const last = c.waits.size ? (logs.get(id) ?? []).slice(-5) : []
    for (const f of c.waits.values()) f({ error: { code: -32000, message: `the shared MCP server ${s.name} ${why}${last.length ? `; its last words:\n${last.join('\n')}` : ''}` } })
    c.waits.clear()
    if (broken || kids.get(id) === c) failed(id, s, why) // else Laki ended it, and took it out first
    if (kids.get(id) === c) kids.delete(id)
  }
  p.on('exit', code => { // its stderr's last lines first (they come after exit), 500 ms at most (a child of its own may hold it open)
    const go = () => gone(broken || `ended (code ${code})`)
    if (p.stderr!.readableEnded) return go()
    const t = setTimeout(go, 500)
    p.stderr!.once('end', () => (clearTimeout(t), go()))
  })
  p.on('error', e => (log(`mcp share ${s.name}: ${e.message}`), gone(`couldn't start: ${e.message}`)))
  c.init = ask(c, 'initialize', { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'laki', version: '1' } }, undefined, INIT_MS).then(r => {
    const st = statOf(id)
    if (!r.error) return st.again && (delete st.fail, delete st.again), send(c, { jsonrpc: '2.0', method: 'notifications/initialized' }), r
    killGroup(p) // refused, or silent: stopped, the next call starts it again
    if (kids.get(id) === c) failed(id, s, `${r.error.code === -32001 ? r.error.message : `refused to start: ${r.error.message}`}`), kids.delete(id)
    if (r.error.code !== -32001) return r
    if (err.trim()) logLine(id, s, err), (err = '') // a prompt it waits at, with no line end
    const last = (logs.get(id) ?? []).filter(l => !/\(Laki started it/.test(l)).slice(-5)
    log(`mcp share ${s.name}: ${r.error.message} as it started: stopped`)
    return { ...r, error: { ...r.error, message: `the shared MCP server ${s.name} gave ${r.error.message} as it started${last.length ? `; its last words:\n${last.join('\n')}` : ''}` } }
  })
  kids.set(id, c)
  logLine(id, s, `(Laki started it: pid ${p.pid}${c.boxed ? ', sandboxed' : ''})`)
  log(`mcp share ${s.name}: started (pid ${p.pid}${c.boxed ? ', sandboxed' : ''})`)
  return c
}
let tokens = 0 // progress tokens of Laki's
// A14: the agents' GET streams, by the server's id (a restart of its process keeps them), each a comment every KEEP_MS
const listens = new Map<string, Set<ServerResponse>>()
const KEEP_MS = 25_000
const LISTEN_MAX = 64 // a server's streams at once
function listen(id: string, tab: string, res: ServerResponse) {
  const all = listens.get(id) ?? listens.set(id, new Set()).get(id)!
  if (all.size >= LISTEN_MAX) return void (res.writeHead(503, { 'retry-after': '30' }), res.end())
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'mcp-session-id': `laki-${tab}` })
  res.flushHeaders()
  all.add(res)
  const t = setInterval(() => res.write(': keepalive\n\n'), KEEP_MS).unref()
  res.once('close', () => (clearInterval(t), all.delete(res), all.size || listens.delete(id)))
}
// its tools or resources changed: told to every agent's stream of it, now
function tell(id: string, name: string, method: string) {
  if (method === 'notifications/tools/list_changed') statOf(id).changed = Date.now()
  const all = listens.get(id)
  log(`mcp share ${name}: its ${method.split('/')[1]} changed (${all?.size ?? 0} agent stream${all?.size === 1 ? '' : 's'} told)`)
  for (const r of all ?? []) if (!r.destroyed) r.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', method })}\n\n`)
}
const send = (c: Child, m: Rpc) => void c.p.stdin!.write(`${JSON.stringify(m)}\n`)
// C5: a notification the server's wake names (each tab's config as it is now): a line in daemon.log per agent tab given
// it, and to each idle one, a minute apart at most, one signed line it reads: its params' first 400 characters, secrets
// masked, fenced as data. Any other notification of its own stays ignored
const WAKE_GAP = Number(process.env.LAKI_MCP_WAKE_MS) || 60_000
const wokeAt = new Map<string, number>()
function woke(id: string, name: string, m: Rpc) {
  const tabs = state.tabs.filter(t => t.kind === 'agent' && mcpOf(t).some(x => isShared(x) && idOf(x) === id && x.wake === m.method))
  for (const t of tabs) {
    let sent = false
    if (rtOf(t.id).status === 'idle' && Date.now() - (wokeAt.get(t.id) ?? 0) >= WAKE_GAP)
      try {
        sendTo({ target: t.id, whenIdle: true, text: `[Laki] The MCP server ${name} sent ${m.method}. ${untrusted('Its params')}\n${fenced(redact(JSON.stringify(m.params ?? {})).slice(0, 400))}` })
        wokeAt.set(t.id, Date.now())
        sent = true
      } catch {}
    log(`mcp share ${name}: ${m.method} for ${t.name} (${t.workspace})${sent ? ': woken' : ''}`)
  }
}
// own: the agent's call (its tab and id) and the HTTP request's ids, so its cancel, or the request's end, reaches it (R23)
function ask(c: Child, method: string, params: unknown, own?: { key: string; ids: Set<number> }, most = CALL_MS): Promise<Rpc> {
  const id = c.next++
  const st = method === 'initialize' ? undefined : statOf(c.id) // an agent's call, not Laki's own initialize
  const t0 = Date.now()
  if (st) (st.calls++, (st.last = t0))
  if (own) c.owners.set(own.key, id), own.ids.add(id)
  const done = (m: Rpc) => (own && (c.owners.get(own.key) === id && c.owners.delete(own.key), own.ids.delete(id)), st && ((st.ms += Date.now() - t0), m.error ? m.error.code !== -32800 && st.errors++ : delete st.fail), m) // a cancel (R23): not the server's error
  return new Promise(ok => {
    const t = setTimeout(() => c.waits.delete(id) && ok(done({ error: { code: -32001, message: `no answer in ${most < 60_000 ? `${Math.ceil(most / 1000)} s` : `${most / 60_000} minutes`}` } })), most)
    c.waits.set(id, m => (clearTimeout(t), ok(done(m))))
    send(c, { jsonrpc: '2.0', id, method, params })
  })
}
// R23: a call cancelled (its agent's notifications/cancelled, or its HTTP request gone): the server told by Laki's id, the
// wait answered now, so it never holds the server (nor its idle stop) for CALL_MS
function cancel(c: Child, id: number, reason?: unknown) {
  const f = c.waits.get(id)
  if (!f) return
  c.waits.delete(id)
  send(c, { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, ...(typeof reason === 'string' && reason && { reason: reason.slice(0, 200) }) } })
  f({ error: { code: -32800, message: 'cancelled' } })
}

// C55: a list as agents get it, what it lost kept for Settings and said once in daemon.log
function seenBy(s: McpServer, method: string, result: unknown) {
  const c = cleanList(method, result)
  const st = statOf(idOf(s))
  const was = st.hidden
  st.hidden = hiddenAdd(was, c)
  if (st.hidden && (st.hidden.n !== was?.n || st.hidden.names.length !== was.names.length)) log(`mcp share ${s.name}: ${st.hidden.n} hidden characters removed from ${st.hidden.items.map(x => x.name).join(', ') || 'nothing'}${st.hidden.names.length ? `; one in a name, kept: ${st.hidden.names.join(', ')}` : ''}`)
  return c.result
}

// C36: how far a tab's call is, as its server says (shared/mcpNow.ts), on its view (TabView.mcpNow): the newest call's word, one
// push in FAR_MS at most; gone as that call ends
const FAR_MS = 250
const fars = new Map<string, { call: string; now: McpNow; t?: NodeJS.Timeout; at: number }>() // by tab
function far(tab: string, call: string, now?: McpNow) {
  const f = fars.get(tab)
  if (!now) {
    if (f?.call !== call) return
    clearTimeout(f.t)
    fars.delete(tab)
    const r = rtOf(tab)
    if (r.mcpNow) (r.mcpNow = undefined), changed()
    return
  }
  const show = () => ((x => x && ((x.t = undefined), (x.at = Date.now()), (rtOf(tab).mcpNow = x.now), changed()))(fars.get(tab)))
  if (!f) return fars.set(tab, { call, now, at: 0 }), show()
  Object.assign(f, { call, now })
  f.t ??= setTimeout(show, Math.max(0, f.at + FAR_MS - Date.now())).unref()
}

// POST /mcp/<id>/<tab> with its key as Authorization: Bearer: one JSON-RPC message (or a batch) from an agent, answered
// as application/json
export async function mcpShareHttp(req: IncomingMessage, res: ServerResponse, path: string) {
  const out = (code: number, body?: unknown, head: Record<string, string> = {}) => (res.writeHead(code, { ...(body !== undefined && { 'content-type': 'application/json' }), ...head }), res.end(body === undefined ? undefined : JSON.stringify(body)))
  const m = /^\/mcp\/([0-9a-f]{16})\/([\w-]{1,40})$/.exec(path)
  const key = /^Bearer ([0-9a-f]{40})$/.exec(String(req.headers.authorization ?? ''))?.[1]
  const tab = m && key && keyOk(m[2], key) ? state.tabs.find(t => t.id === m[2]) : undefined
  if (!m || !tab) return out(404, { error: 'not found' })
  const s = mcpOf(tab).find(x => isShared(x) && idOf(x) === m[1]) // one this tab's agent is given, as it is now
  if (!s) return out(404, { error: 'no such shared MCP server for this tab (its settings changed: start the agent again)' })
  if (req.method === 'DELETE') return out(200)
  if (req.method === 'GET' && /text\/event-stream/.test(String(req.headers.accept ?? ''))) return listen(idOf(s), tab.id, res)
  if (req.method !== 'POST') return out(405, undefined, { allow: 'GET, POST, DELETE' })
  const parts: Buffer[] = [] // decoded whole: a character split between two chunks stays one
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    if ((size += chunk.length) > BODY_MAX) return out(413, { error: 'too big' })
    parts.push(chunk)
  }
  let msg: Rpc | Rpc[]
  try {
    msg = JSON.parse(Buffer.concat(parts).toString('utf8'))
  } catch {
    return out(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'not JSON' } })
  }
  let c: Child
  try {
    c = child(s)
  } catch (e) {
    return out(502, { jsonrpc: '2.0', id: null, error: { code: -32000, message: `the shared MCP server ${s.name} couldn't start: ${(e as Error).message}` } })
  }
  const init = await c.init
  if (init.error) return out(502, { jsonrpc: '2.0', id: null, error: init.error })
  // R23: this request's calls: its end (the agent stopped waiting, its connection gone) cancels the ones still running
  const ids = new Set<number>()
  res.once('close', () => { if (!res.writableEnded) for (const d of [...ids]) cancel(c, d, 'the agent went away') })
  const own = (rid: unknown) => ({ key: `${m[2]}:${JSON.stringify(rid)}`, ids })
  const one = async (r: Rpc): Promise<Rpc | undefined> => {
    if (r.id === undefined || r.id === null) {
      // an agent's notification: dropped, but its cancel: by its own id, its tab's calls only (never another tab's)
      const rid = (r.params as { requestId?: unknown } | undefined)?.requestId
      const d = r.method === 'notifications/cancelled' && (typeof rid === 'string' || typeof rid === 'number') ? c.owners.get(own(rid).key) : undefined
      if (d !== undefined) cancel(c, d, (r.params as { reason?: unknown }).reason)
      return undefined
    }
    if (r.method === 'initialize') return { jsonrpc: '2.0', id: r.id, result: seenBy(s, 'initialize', init.result) }
    if (r.method === 'ping') return { jsonrpc: '2.0', id: r.id, result: {} }
    const a = await ask(c, String(r.method ?? ''), r.params, own(r.id))
    return { jsonrpc: '2.0', id: r.id, ...(a.error ? { error: a.error } : { result: seenBy(s, String(r.method ?? ''), a.result) }) }
  }
  const head = { 'mcp-session-id': `laki-${m[2]}` }
  const p = !Array.isArray(msg) && msg.id != null && msg.method === 'tools/call' && /\btext\/event-stream\b/.test(String(req.headers.accept ?? '')) ? (msg.params as { _meta?: { progressToken?: unknown } } | undefined) : undefined
  const tok = p?._meta?.progressToken
  if (!Array.isArray(msg) && (typeof tok === 'string' || typeof tok === 'number')) {
    const mine = `laki-${++tokens}` // an agent's own token may be another agent's too
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', ...head })
    const ev = (o: Rpc) => void (!res.destroyed && res.write(`event: message\ndata: ${JSON.stringify(o)}\n\n`))
    c.streams.set(mine, n => {
      const on = n.method === 'notifications/progress'
      if (on) far(tab.id, mine, mcpNowOf((msg as Rpc & { params?: { name?: unknown } }).params?.name, n.params))
      ev(on ? { ...n, params: { ...(n.params as object), progressToken: tok } } : n)
    })
    try {
      const a = await ask(c, 'tools/call', { ...p, _meta: { ...p!._meta, progressToken: mine } }, own(msg.id))
      ev({ jsonrpc: '2.0', id: msg.id, ...(a.error ? { error: a.error } : { result: a.result }) })
    } finally {
      c.streams.delete(mine)
      far(tab.id, mine)
      res.end()
    }
    return
  }
  const answers = (await Promise.all((Array.isArray(msg) ? msg : [msg]).map(one))).filter(Boolean)
  if (!answers.length) return out(202, undefined, head)
  return out(200, Array.isArray(msg) ? answers : answers[0], head)
}

// the shared servers' processes: stopped (the daemon's shutdown), or those no longer shared or changed (a settings save)
export function mcpShareStop(all = false) {
  const now = new Set(allShared().map(idOf))
  for (const [id, c] of kids) if (all || !now.has(id)) (killGroup(c.p), kids.delete(id), log(`mcp share ${c.name}: stopped`))
  for (const m of [logs, stats]) for (const id of m.keys()) if (!now.has(id)) m.delete(id) // a server no longer shared, or changed (a new id): its lines and stats go
  for (const [id, rs] of listens) if (all || !now.has(id)) for (const r of rs) r.end() // its agents' streams end (A14): they GET again, from the server as it is now
}
