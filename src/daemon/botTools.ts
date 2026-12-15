// A13: a bot's own tools: MCP servers the user gives it (Bot.tools, its Settings › Tools: Laki's window alone sets them),
// for its turns at Ask me and Full. A command runs in the bot's sandbox (bots.ts botBox: its sites, its folders, no
// agent's own config), an address is called from out here; each is reached as its laki mcp is (mcpBridge.ts: a socket of
// the turn's, for its nonce), so the config its CLI gets holds neither a token nor where it goes. A token is a secret
// of its vault, by name: read from the Keychain as the turn starts, given to a command as $NAME, to an address as
// Authorization: Bearer, only when that secret's sites hold it
// ponytail: an address speaks MCP's Streamable HTTP only (no old SSE endpoint, no messages it sends unasked, no OAuth)
import type { ChildProcess } from 'node:child_process'
import type { Socket } from 'node:net'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { secretLooking } from '../shared/env.ts'
import { secretsIn } from '../shared/secrets.ts'
import { BOT_TOOLS, type Bot, type BotTool } from '../shared/types.ts'
import { type Bridge, mcpBridge } from './mcpBridge.ts'
import type { botBox } from './bots.ts'
import { isLakis, isLocal, siteFor, valueOf } from './botVault.ts'

const NAME = /^(?!laki)[a-z0-9][a-z0-9-]{0,31}$/ // laki…: its tools are Laki's own, never asked about
const ARGS = 40
const CALL_MS = 300e3 // as its CLI's MCP_TOOL_TIMEOUT
const ANSWER = 10 << 20

function urlOf(b: Bot, name: string, raw: string, token?: string) {
  if (!URL.canParse(raw)) throw new Error(`${name}: not an address: ${raw}`)
  const u = new URL(raw)
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && isLocal(u))) throw new Error(`${name}: https only (http for this Mac)`)
  if (u.username || u.password) throw new Error(`${name}: no password in its address: keep it in its Vault`)
  if (isLakis(u)) throw new Error(`${name}: ${u.host} is Laki's own`)
  const v = token ? b.vault?.find(x => x.name === token) : undefined
  if (token && !v) throw new Error(`${name}: no secret ${token} in its vault`)
  if (v && !siteFor(v, u)) throw new Error(`${name}: ${token} is not for ${u.host}: its sites are ${v.sites.join(', ')}`)
  return u.toString()
}
// botSet's tools, each checked whole: BOT_TOOLS at most, a name of its own, an address or a command, no secret in it
export function toolsOf(b: Bot, v: unknown): BotTool[] | undefined {
  if (v === null) return undefined
  if (!Array.isArray(v)) throw new Error('tools: a list')
  if (v.length > BOT_TOOLS) throw new Error(`${BOT_TOOLS} tools at most`)
  const out: BotTool[] = []
  for (const x of v as Partial<Record<keyof BotTool, unknown>>[]) {
    const [name, url, raw, token] = [x?.name, x?.url, x?.cmd, x?.token].map(s => (typeof s === 'string' ? s.trim() : ''))
    if (!NAME.test(name)) throw new Error("a tool's name: small letters, digits and -, 32 at most, not laki…")
    if (out.some(y => y.name === name)) throw new Error(`two tools named ${name}`)
    if (!url === !raw) throw new Error(`${name}: an address (https://…) or a command, one of them`)
    const args = Array.isArray(x.args) ? x.args.map(String) : []
    if (secretsIn([url, raw, ...args].join('\n')).length) throw new Error(`${name}: a secret in it. Keep it in Settings › Vault, and pick it there`)
    if (url) {
      out.push({ name, url: urlOf(b, name, url, token), ...(token && { token }) })
      continue
    }
    const cmd = raw.startsWith('~/') ? join(homedir(), raw.slice(2)) : raw
    if (/[\r\n\0]/.test(cmd) || cmd.startsWith('-') || cmd.length > 500 || (cmd.includes('/') && !isAbsolute(cmd))) throw new Error(`${name}: a program's name (npx) or its full path; its arguments apart`)
    if (args.length > ARGS || args.some(a => a.length > 1000 || /[\r\n\0]/.test(a))) throw new Error(`${name}: ${ARGS} arguments at most, a line each`)
    if (token && !b.vault?.some(s => s.name === token)) throw new Error(`${name}: no secret ${token} in its vault`)
    out.push({ name, cmd, ...(args.length && { args }), ...(token && { token }) })
  }
  return out.length ? out : undefined
}

// a turn's: one bridge a tool, closed with the turn; one that can't (its secret gone, the Keychain silent) is left out,
// said in the chat. keyFile: a 0600 file of the nonce; spawned: each command as it runs
export async function toolBridges(b: Bot, box: ReturnType<typeof botBox>, keyFile: (nonce: string) => string, said: (text: string) => void, spawned: (c: ChildProcess) => void) {
  const out: Record<string, Bridge> = {}
  for (const x of b.tools ?? [])
    try {
      const url = x.url && urlOf(b, x.name, x.url, x.token) // its secret's sites may have changed since
      const key = x.token ? valueOf(b, x.token) : undefined
      if (x.token && !key) throw new Error(`its secret ${x.token} can't be read now`)
      if (url) {
        out[x.name] = await mcpBridge(sock => httpMcp(sock, x.name, url, key ? { name: x.token!, value: key } : undefined), keyFile)
        continue
      }
      const run = box.wrap(x.cmd!, x.args ?? [], { tool: true })
      const none = Object.fromEntries(Object.keys(process.env).filter(secretLooking).map(k => [k, undefined])) // this Mac's own tokens: not for someone's server
      const br = await mcpBridge({ command: run.cmd, args: run.args, cwd: box.work, env: { ...none, ...box.env, ...(key && { [x.token!]: key }) } }, keyFile, spawned).catch(e => {
        run.done()
        throw e
      })
      out[x.name] = { ...br, close: () => (br.close(), run.done()) }
    } catch (e) {
      said(`${x.name} isn't on in this turn: ${(e as Error).message.replace(`${x.name}: `, '')}`)
    }
  return out
}

// an address's server for one connection: each line its CLI writes POSTed there, the messages of each answer (one JSON,
// or an event stream's) back a line each; a call that fails is answered with why, never with the token
function httpMcp(sock: Socket, name: string, url: string, token?: { name: string; value: string }) {
  const ctl = new AbortController()
  let session = ''
  let version = ''
  let buf = ''
  let begun: Promise<void> | undefined // its first call (initialize), then its initialized: the rest have its session and version, and come after both
  const headers = () => ({ 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token && { authorization: `Bearer ${token.value}` }), ...(session && { 'mcp-session-id': session }), ...(version && { 'mcp-protocol-version': version }) })
  const answer = (m: unknown) => {
    version ||= (m as { result?: { protocolVersion?: string } })?.result?.protocolVersion ?? ''
    const line = JSON.stringify(m)
    if (sock.writable) sock.write(`${token ? line.split(token.value).join(`[vault:${token.name}]`) : line}\n`)
  }
  const post = async (line: string) => {
    let id: unknown
    try {
      id = (JSON.parse(line) as { id?: unknown }).id
      const r = await fetch(url, { method: 'POST', body: line, headers: headers(), redirect: 'error', signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(CALL_MS)]) })
      session = r.headers.get('mcp-session-id') ?? session
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      for await (const m of messages(r)) answer(m)
    } catch (e) {
      const why = ((e as Error).cause as Error | undefined)?.message || (e as Error).message
      if (id !== undefined && !ctl.signal.aborted) answer({ jsonrpc: '2.0', id, error: { code: -32000, message: `${name}: ${why}` } })
    }
  }
  sock.setEncoding('utf8').on('data', d => {
    const lines = (buf + String(d)).split('\n')
    buf = lines.pop()!
    if (buf.length > ANSWER) return void sock.destroy()
    for (const l of lines) {
      if (!l.trim()) continue
      const p = begun ? begun.then(() => post(l)) : post(l)
      if (!begun || l.includes('"notifications/initialized"')) begun = p
    }
  })
  return () => {
    ctl.abort()
    if (session) fetch(url, { method: 'DELETE', headers: headers(), redirect: 'error', signal: AbortSignal.timeout(5000) }).catch(() => {}) // told it's over; one that doesn't hear drops it by itself
  }
}
async function* messages(r: Response): AsyncGenerator<unknown> {
  const events = /event-stream/i.test(r.headers.get('content-type') ?? '')
  const dataOf = (ev: string) => ev.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n')
  const dec = new TextDecoder()
  let text = ''
  for await (const part of r.body ?? []) {
    text += dec.decode(part, { stream: true })
    if (text.length > ANSWER) throw new Error('an answer past 10 MB')
    if (!events) continue
    const evs = text.split(/\r?\n\r?\n/)
    text = evs.pop()!
    for (const d of evs.map(dataOf)) if (d) yield JSON.parse(d)
  }
  const left = events ? dataOf(text) : text.trim() // a notification's 202 has none
  if (left) yield JSON.parse(left)
}
