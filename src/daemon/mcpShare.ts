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
// the answer. ponytail: anything else is answered as JSON and an agent's GET stream is refused (405, as the spec allows),
// so a log line with no such call running is dropped (an agent sees changed tools as its next chat lists them), and one
// while two or more run (it names no call: it could be another agent's); one stdio pipe serves the calls in turn as the server answers
// them; it counts once in Resources as the daemon's own child, not per tab. Its stderr: the last 200 lines per server,
// secrets masked (shared/secrets.ts' shapes, as the diagnostics do: share.ts redact; its own env's values too), kept past its end; the last 5 in the error a
// call gets when it ends, all of them in Settings' Logs (mcpShareLogs). Its stats (mcpShareStats, Settings' status): the
// agents' calls, those answered with an error, their mean time, its last call and pid, since the daemon started. Idle
// (mcpShareIdle, a minute's tick): no call in IDLE_MS and none running, it's stopped; the next call starts it again, the
// agent none the wiser (its initialize was answered from Laki's). Restart (mcpShareRestart): stopped (the calls running
// answered with an error) and started again now
import { type ChildProcess, spawn } from 'node:child_process'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import type { McpServer } from '../shared/mcp.ts'
import { envSplit } from '../shared/env.ts'
import { mcpProfile } from '../shared/wrap.ts'
import { ptySock } from '../ptyhost/proto.ts'
import { log, mcpOf, realOf, runDir, sandboxBin, state } from './core.ts'
import { dir } from './dir.ts'
import { redact } from './share.ts'
import { daemonPort } from './remote.ts'
import { register } from './ticks.ts'

const PROTOCOL = '2025-03-26'
const CALL_MS = 10 * 60_000 // a call's answer, at most (a browser's page load, a long query)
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

type Child = { name: string; p: ChildProcess; buf: string; next: number; waits: Map<number, (m: Rpc) => void>; streams: Map<string, (m: Rpc) => void>; init: Promise<Rpc>; boxed: boolean; at: number; id: string }
type Rpc = { jsonrpc?: string; id?: number | string | null; method?: string; params?: unknown; result?: unknown; error?: { code: number; message: string } }
const kids = new Map<string, Child>() // by idOf
type Stat = { calls: number; errors: number; ms: number; last?: number }
const stats = new Map<string, Stat>() // by idOf: the agents' calls since the daemon started, past a process's end
const statOf = (id: string) => stats.get(id) ?? stats.set(id, { calls: 0, errors: 0, ms: 0 }).get(id)!

// its process: under sandbox-exec when it says so, on a Mac (wrap.ts mcpProfile: the same URL either way, so a switch
// of it starts the process again, not the agents); off a Mac, or sandbox-exec gone: refused, never run unboxed
// The profile goes in a file of its own (<data>/run/mcp-*.sb, 0600: the data folder it denies, so the server can't read
// it either), its paths written in, never in argv where ps shows every process its text and your secrets' paths;
// removed as the process ends, and at the daemon's start (restoreAll's sweep of run/)
function spawnOf(s: McpServer, env: NodeJS.ProcessEnv): ChildProcess {
  if (!s.sandbox) return spawn(s.command!, s.args ?? [], { env, stdio: ['pipe', 'pipe', 'pipe'] })
  const bin = process.platform === 'darwin' ? sandboxBin() : undefined
  if (!bin) throw new Error("its sandbox is macOS's sandbox-exec, not on this machine: turn its Sandbox off to run it")
  const { text, params } = mcpProfile({ home: realOf(homedir()), data: realOf(dir), ptySock: realOf(ptySock()) }) // the pty host's socket too (its own, out of the data folder when that's long)
  const vals = new Map<string, string>()
  for (let i = 0; i + 1 < params.length; i += 2) (([k, ...v]) => vals.set(k, v.join('=')))(params[i + 1].split('='))
  const file = join(runDir, `mcp-${randomBytes(8).toString('hex')}.sb`)
  writeAtomic(file, text.replace(/\(param "(P\d+)"\)/g, (_, k: string) => JSON.stringify(vals.get(k) ?? '')), 0o600) // SBPL's strings escape as JSON's do: \" and \\
  try {
    const p = spawn(bin, ['-f', file, s.command!, ...(s.args ?? [])], { env, stdio: ['pipe', 'pipe', 'pipe'] })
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
function logLine(id: string, s: McpServer, line: string) {
  let t = redact(line.slice(0, 2000))
  for (const v of Object.values(s.env ?? {})) if (typeof v === 'string' && v.length >= 6) t = t.split(v).join('••••') // its own env's values: a key of any shape
  const l = logs.get(id) ?? logs.set(id, []).get(id)!
  l.push(t)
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
export type McpShareStat = { running: boolean; pid?: number; at?: number; last?: number; calls: number; errors: number; ms?: number } // at: started; last: its last call; ms: a call's mean
// Settings' status, each shared server of Settings' (or a project's) by name
export function mcpShareStats(p: { project?: string } = {}): Record<string, McpShareStat> {
  return Object.fromEntries(sharedIn(p?.project).map(s => {
    const c = live(idOf(s))
    const st = statOf(idOf(s))
    return [s.name, { running: !!c, ...(c && { pid: c.p.pid, at: c.at }), ...(st.last && { last: st.last }), calls: st.calls, errors: st.errors, ...(st.calls && { ms: Math.round(st.ms / st.calls) }) }]
  }))
}
// Settings' Restart: stopped (a call running gets an error, as at any end) and started again now
// the Keychain gave a secret now (core's envAgain): a running server started without it (its env, so its id, changed)
// stopped and started again as it is now; one with no call yet starts at its first
export function mcpShareEnvAgain() {
  const now = new Map(allShared().map(s => [idOf(s), s]))
  for (const [id, c] of kids) {
    if (now.has(id)) continue
    if (c.p.exitCode === null) c.p.kill()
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
  if (c) c.p.kill(), kids.delete(idOf(s)), logLine(idOf(s), s, '(Laki restarted it)'), log(`mcp share ${s.name}: restarted`)
  const n = child(s)
  return { running: n.p.exitCode === null, pid: n.p.pid }
}
// a minute's tick: one with no call in IDLE_MS and none running stopped; the next call starts it again
export function mcpShareIdle(now = Date.now()) {
  for (const [id, c] of kids) {
    if (c.p.exitCode !== null || c.waits.size || c.streams.size || now - Math.max(c.at, stats.get(id)?.last ?? 0) < IDLE_MS) continue
    c.p.kill()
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
  if (was && was.p.exitCode === null && !was.p.killed && was.boxed === !!s.sandbox) return was
  if (was) was.p.kill(), kids.delete(id) // its Sandbox switched: started again
  const base = state.settings?.hideSecrets ? envSplit(process.env).pass : process.env // as an agent's environment has it
  const p = spawnOf(s, { ...base, ...(s.env ?? {}) })
  const c: Child = { name: s.name, p, buf: '', next: 1, waits: new Map(), streams: new Map(), init: Promise.resolve({}), boxed: !!s.sandbox, at: Date.now(), id }
  p.stdout!.setEncoding('utf8')
  p.stdout!.on('data', (d: string) => {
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
      else if (m.method === 'notifications/tools/list_changed') log(`mcp share ${s.name}: its tools changed (an agent's next chat lists them)`)
      else if (m.method === 'notifications/progress') c.streams.get(String((m.params as { progressToken?: unknown } | undefined)?.progressToken))?.(m)
      else if (m.method === 'notifications/message' && c.streams.size === 1) for (const f of c.streams.values()) f(m) // a log line names no call: only when one is running, never another agent's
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
    if (kids.get(id) === c) kids.delete(id)
  }
  p.on('exit', code => { // its stderr's last lines first (they come after exit), 500 ms at most (a child of its own may hold it open)
    const go = () => gone(`ended (code ${code})`)
    if (p.stderr!.readableEnded) return go()
    const t = setTimeout(go, 500)
    p.stderr!.once('end', () => (clearTimeout(t), go()))
  })
  p.on('error', e => (log(`mcp share ${s.name}: ${e.message}`), gone(`couldn't start: ${e.message}`)))
  c.init = ask(c, 'initialize', { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'laki', version: '1' } }).then(r => (r.error ? p.kill() : send(c, { jsonrpc: '2.0', method: 'notifications/initialized' }), r)) // refused: stopped, the next call starts it again
  kids.set(id, c)
  logLine(id, s, `(Laki started it: pid ${p.pid}${c.boxed ? ', sandboxed' : ''})`)
  log(`mcp share ${s.name}: started (pid ${p.pid}${c.boxed ? ', sandboxed' : ''})`)
  return c
}
let tokens = 0 // progress tokens of Laki's
const send = (c: Child, m: Rpc) => void c.p.stdin!.write(`${JSON.stringify(m)}\n`)
function ask(c: Child, method: string, params: unknown): Promise<Rpc> {
  const id = c.next++
  const st = method === 'initialize' ? undefined : statOf(c.id) // an agent's call, not Laki's own initialize
  const t0 = Date.now()
  if (st) (st.calls++, (st.last = t0))
  const done = (m: Rpc) => (st && ((st.ms += Date.now() - t0), m.error && st.errors++), m)
  return new Promise(ok => {
    const t = setTimeout(() => c.waits.delete(id) && ok(done({ error: { code: -32001, message: `no answer in ${CALL_MS / 60000} minutes` } })), CALL_MS)
    c.waits.set(id, m => (clearTimeout(t), ok(done(m))))
    send(c, { jsonrpc: '2.0', id, method, params })
  })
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
  if (req.method !== 'POST') return out(405, undefined, { allow: 'POST, DELETE' })
  let body = ''
  for await (const chunk of req) {
    body += chunk
    if (body.length > BODY_MAX) return out(413, { error: 'too big' })
  }
  let msg: Rpc | Rpc[]
  try {
    msg = JSON.parse(body)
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
  const one = async (r: Rpc): Promise<Rpc | undefined> => {
    if (r.id === undefined || r.id === null) return undefined // an agent's notification: dropped (a cancel names its own ids, another agent's to the server)
    if (r.method === 'initialize') return { jsonrpc: '2.0', id: r.id, result: init.result }
    if (r.method === 'ping') return { jsonrpc: '2.0', id: r.id, result: {} }
    const a = await ask(c, String(r.method ?? ''), r.params)
    return { jsonrpc: '2.0', id: r.id, ...(a.error ? { error: a.error } : { result: a.result }) }
  }
  const head = { 'mcp-session-id': `laki-${m[2]}` }
  const p = !Array.isArray(msg) && msg.id != null && msg.method === 'tools/call' && /\btext\/event-stream\b/.test(String(req.headers.accept ?? '')) ? (msg.params as { _meta?: { progressToken?: unknown } } | undefined) : undefined
  const tok = p?._meta?.progressToken
  if (!Array.isArray(msg) && (typeof tok === 'string' || typeof tok === 'number')) {
    const mine = `laki-${++tokens}` // an agent's own token may be another agent's too
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', ...head })
    const ev = (o: Rpc) => void (!res.destroyed && res.write(`event: message\ndata: ${JSON.stringify(o)}\n\n`))
    c.streams.set(mine, n => ev(n.method === 'notifications/progress' ? { ...n, params: { ...(n.params as object), progressToken: tok } } : n))
    try {
      const a = await ask(c, 'tools/call', { ...p, _meta: { ...p!._meta, progressToken: mine } })
      ev({ jsonrpc: '2.0', id: msg.id, ...(a.error ? { error: a.error } : { result: a.result }) })
    } finally {
      c.streams.delete(mine)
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
  for (const [id, c] of kids) if (all || !now.has(id)) (c.p.kill(), kids.delete(id), log(`mcp share ${c.name}: stopped`))
  for (const m of [logs, stats]) for (const id of m.keys()) if (!now.has(id)) m.delete(id) // a server no longer shared, or changed (a new id): its lines and stats go
}
