// A13: a bot's own tools: MCP servers the user gives it (Bot.tools, its Settings › Tools: Laki's window alone sets them),
// for its turns at Ask me and Full. A command runs in the bot's sandbox (bots.ts botBox: its sites, its folders, no
// agent's own config), an address is called from out here; each is reached as its laki mcp is (mcpBridge.ts: a socket of
// the turn's, for its nonce), so the config its CLI gets holds neither a token nor where it goes. A token is a secret
// of its vault, by name: read from the Keychain as the turn starts, given to a command as $NAME, to an address as
// Authorization: Bearer, only when that secret's sites hold it
// A32: or one of a project's servers, linked (fromProject): as the project has it now, for a bot that works there, in
// the bot's sandbox all the same
// ponytail: an address speaks MCP's Streamable HTTP only (no old SSE endpoint, no messages it sends unasked, no OAuth)
import { abortAfter } from '../shared/conn.ts'
import type { ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { homedir, tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { Duplex } from 'node:stream'
import { StringDecoder } from 'node:string_decoder'
import { keptEnv, secretLooking, secretValue } from '../shared/env.ts'
import { mcpHomed } from '../shared/mcp.ts'
import { printed } from '../shared/modelParse.ts'
import { secretsIn } from '../shared/secrets.ts'
import { BOT_TOOLS, type Bot, type BotTool, type BotToolTest, TOOL_POLICIES, type ToolPolicy } from '../shared/types.ts'
import { aiPermission, secretFile } from './ai.ts'
import { type Bridge, mcpBridge } from './mcpBridge.ts'
import { cleanAnswer, cleanList } from './mcpClean.ts'
import { botBox, findBot } from './bots.ts'
import { isLakis, isLocal, scrub, scrubOne, siteFor, valueOf } from './botVault.ts'
import { state } from './core.ts'
import { type Conn, stdio } from './mcpApps.ts'
import { fetchPublic } from './netAddr.ts'
import { own } from './resources.ts'
import { redact } from './share.ts'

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
// A32: where a linked one goes: the project's server as its settings have it now, checked as one typed here is; why not,
// when the bot doesn't work in that project (any more), or it's gone. env: what the project gives it, never a secret:
// that one comes from the bot's vault, by the same name
function linked(b: Bot, x: BotTool): BotTool & { env?: Record<string, string> } {
  const f = x.fromProject
  if (!f) return x
  const p = state.projects.find(q => q.id === f.project && !q.kind && !q.host && !q.archived)
  if (!p || (b.projects?.length && !b.projects.includes(p.id))) throw new Error(`${x.name}: ${b.name} doesn't work in ${p ? p.name : 'its project'}: its Settings › Projects`)
  const s = p.config?.mcp?.find(m => m.name === f.server)
  if (!s) throw new Error(`${x.name}: ${p.name} has no server ${f.server} now`)
  const own = Object.entries(s.env ?? {}).filter(([k]) => k !== x.token)
  if (!x.token && Object.values(s.headers ?? {}).some(Boolean)) throw new Error(`${x.name}: its sign-in is a secret of ${p.name}. Add its token to ${b.name}'s Vault, and pick it here`) // C68
  const secret = own.find(([k, v]) => secretLooking(k) || secretValue(v))
  if (secret) throw new Error(`${x.name}: ${secret[0]} is a secret of ${p.name}. Add one named ${secret[0]} to ${b.name}'s Vault, and pick it here`)
  const { args } = mcpHomed({ name: s.name, args: s.args }, homedir())
  const to = toolsOf(b, [{ name: x.name, ...(s.url ? { url: s.url } : { cmd: s.command, args }), token: x.token }])![0]
  return { ...to, ...(own.length && { env: Object.fromEntries(own) }) }
}
// what a linked one is now, for its picks: its command or address, and the variables it gets ('': out of reach)
function linkAs(b: Bot, x: BotTool) {
  try {
    const { url, cmd, args, env } = linked(b, x)
    return createHash('sha256').update(JSON.stringify([url, cmd, args, ...(env ? [env] : [])])).digest('hex').slice(0, 16)
  } catch {
    return ''
  }
}
// its picks as they count now: a link's whose project changed the server under them, each Allow asks again
const policyNow = (b: Bot, x?: BotTool) => (x?.toolPolicy && x.fromProject && linkAs(b, x) !== x.fromProject.as ? (Object.fromEntries(Object.entries(x.toolPolicy).map(([k, v]) => [k, v === 'allow' ? 'ask' : v])) as Record<string, ToolPolicy>) : x?.toolPolicy)
// for the window: those picks, not the kept ones, so what it shows is what counts, and it never sends an old Allow back
export const toolsNow = (b: Bot) => b.tools?.map(x => (x.fromProject && x.toolPolicy ? { ...x, toolPolicy: policyNow(b, x) } : x))
const sameLink = (a: BotTool, f: BotTool['fromProject'], token: string) => a.fromProject?.project === f?.project && a.fromProject?.server === f?.server && (a.token ?? '') === token
// A29: its toolPolicy: names to allow, ask or off, POLICIES at most; {} too (each of its tools asks)
const POLICIES = 300
function policyOf(name: string, v: unknown): Record<string, ToolPolicy> | undefined {
  if (v === undefined || v === null) return
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error(`${name}: toolPolicy: a tool's name to allow, ask or off`)
  const all = Object.entries(v as Record<string, unknown>)
  if (all.length > POLICIES) throw new Error(`${name}: ${POLICIES} of its tools at most`)
  for (const [k, p] of all) if (!k || k.length > 200 || !TOOL_POLICIES.includes(p as ToolPolicy)) throw new Error(`${name}: ${k.slice(0, 60)}: allow, ask or off`)
  return Object.fromEntries(all) as Record<string, ToolPolicy>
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
    const policy = policyOf(name, x.toolPolicy)
    if (x?.fromProject !== undefined && x.fromProject !== null) {
      const { project, server } = x.fromProject as Record<string, unknown>
      if (url || raw || typeof project !== 'string' || typeof server !== 'string') throw new Error(`${name}: an address, a command or a project's server, one of them`)
      const t: BotTool = { name, fromProject: { project, server }, ...(token && { token }) }
      // one already here stays while its project is out of reach: off, and it says why; the others can still be changed
      const was = b.tools?.find(y => sameLink(y, t.fromProject, token))
      if (!was) linked(b, t)
      // the same picks over a server that changed meanwhile (another tool was edited): they count as they do now
      const picks = was && JSON.stringify(was.toolPolicy) === JSON.stringify(policy) ? policyNow(b, was) : policy
      out.push({ ...t, ...(picks && { fromProject: { project, server, as: linkAs(b, t) }, toolPolicy: picks }) })
      continue
    }
    if (!url === !raw) throw new Error(`${name}: an address (https://…) or a command, one of them`)
    const args = Array.isArray(x.args) ? x.args.map(String) : []
    if (secretsIn([url, raw, ...args].join('\n')).length) throw new Error(`${name}: a secret in it. Keep it in Settings › Vault, and pick it there`)
    if (url) {
      out.push({ name, url: urlOf(b, name, url, token), ...(token && { token }), ...(policy && { toolPolicy: policy }) })
      continue
    }
    const cmd = raw.startsWith('~/') ? join(homedir(), raw.slice(2)) : raw
    if (/[\r\n\0]/.test(cmd) || cmd.startsWith('-') || cmd.length > 500 || (cmd.includes('/') && !isAbsolute(cmd))) throw new Error(`${name}: a program's name (npx) or its full path; its arguments apart`)
    if (args.length > ARGS || args.some(a => a.length > 1000 || /[\r\n\0]/.test(a))) throw new Error(`${name}: ${ARGS} arguments at most, a line each`)
    if (token && !b.vault?.some(s => s.name === token)) throw new Error(`${name}: no secret ${token} in its vault`)
    const pass = [...new Set(Array.isArray(x.pass) ? x.pass.map(s => String(s).trim()).filter(Boolean) : [])]
    for (const k of pass) {
      if (!/^[A-Za-z_]\w{0,63}$/.test(k)) throw new Error(`${name}: ${k} isn't a variable's name`)
      if (secretLooking(k) || secretValue(process.env[k] ?? '')) throw new Error(`${name}: ${k} holds a secret. Keep it in Settings › Vault, and pick it there`)
    }
    if (pass.length > ARGS) throw new Error(`${name}: ${ARGS} variables at most`)
    out.push({ name, cmd, ...(args.length && { args }), ...(pass.length && { pass }), ...(token && { token }), ...(policy && { toolPolicy: policy }) })
  }
  return out.length ? out : undefined
}

// A29: what stands between a bot's CLI and one of its servers: a tool that's off is gone from tools/list and its call
// refused, one that asks waits on a card in the chat, whatever the CLI or the bot's level would let by. policy: read at
// each message (a change in Settings holds at once); none: every byte as it is (but a list with hidden characters: C55), its level's asks alone. With one, each
// message goes on as it was understood here (written again), so a server can't read in it what this didn't
// ponytail: a whole number past 2^53 in one loses its last digits then
export function toolGate(sock: Duplex, policy: () => Record<string, ToolPolicy> | undefined, ask: (tool: string, input: unknown) => Promise<{ allow: boolean; message?: string }>): Duplex {
  type Msg = { id?: unknown; method?: unknown; params?: { name?: unknown; arguments?: unknown; requestId?: unknown }; result?: { tools?: unknown } }
  const held = new Set<string>() // the calls waiting on a card, by id
  let over = false // its CLI's end: nothing more to the server (a push after it would throw)
  const toServer = (m: Msg) => void (over || inner.destroyed || inner.push(`${JSON.stringify(m)}\n`))
  const toClient = (m: object) => sock.writable && sock.write(`${JSON.stringify(m)}\n`)
  const no = (m: Msg, why: string) => m.id !== undefined && toClient({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: why }], isError: true } })
  const call = async (m: Msg, at: Record<string, ToolPolicy>) => {
    const name = m.params?.name
    if (typeof name !== 'string') return no(m, 'a tool by its name')
    const p = Object.hasOwn(at, name) ? at[name] : 'ask'
    if (p === 'off') return no(m, `${name} is off: the user turned it off in this bot's Settings › Tools.`)
    if (p === 'allow') return toServer(m)
    const id = JSON.stringify(m.id)
    held.add(id)
    const said = await ask(name, m.params?.arguments).catch((e: Error) => ({ allow: false, message: e.message }))
    if (!held.delete(id) || inner.destroyed) return // its CLI took it back, or went
    if (said.allow) toServer(m)
    else no(m, said.message ?? 'The user said no.')
  }
  const lines = (each: (line: string) => void) => {
    const dec = new StringDecoder('utf8')
    let buf = ''
    return (d: Buffer | string) => {
      const all = (buf + (typeof d === 'string' ? d : dec.write(d))).split('\n')
      buf = all.pop()!
      if (buf.length > ANSWER) return void sock.destroy()
      for (const l of all) if (l.trim()) each(l)
    }
  }
  const messages = (l: string): Msg[] => {
    try {
      const j: unknown = JSON.parse(l)
      return (Array.isArray(j) ? j : [j]).filter(x => x && typeof x === 'object') as Msg[]
    } catch {
      return []
    }
  }
  const fromClient = lines(l => {
    const at = policy()
    if (!at) return void inner.push(`${l}\n`)
    for (const m of messages(l)) {
      if (m.method === 'tools/call') void call(m, at)
      else if (m.method === 'notifications/cancelled' && held.delete(JSON.stringify(m.params?.requestId))) continue // never reached it
      else toServer(m)
    }
  })
  const fromServer = lines(l => {
    const at = policy()
    const came = messages(l)
    const ms = came.map(m => (r => (r === m.result ? m : { ...m, result: r as Msg['result'] }))(cleanAnswer(m.result))) // C55: as Test says
    if (!at && ms.every((m, i) => m === came[i])) return void (sock.writable && sock.write(`${l}\n`))
    for (const m of ms) toClient(at && Array.isArray(m.result?.tools) ? { ...m, result: { ...m.result, tools: m.result.tools.filter(t => !(Object.hasOwn(at, String(t?.name)) && at[String(t?.name)] === 'off')) } } : m)
  })
  const inner: Duplex = new Duplex({
    read: () => void sock.resume(),
    write: (d: Buffer, _, then) => {
      fromServer(d)
      if (sock.writableNeedDrain) sock.once('drain', then)
      else then()
    },
    final: then => (sock.end(), then()),
    destroy: (e, then) => (sock.destroy(), then(e)),
  })
  inner.on('error', () => inner.destroy())
  sock.on('data', fromClient).on('end', () => ((over = true), inner.push(null))).on('close', () => inner.destroy())
  return inner
}

// one of them as a turn reaches it: its command in the bot's sandbox, or its address, behind a bridge of its own. keyFile:
// a 0600 file of the nonce; spawned: its command as it runs; err: what that says on stderr
async function toolBridge(b: Bot, tool: BotTool, box: ReturnType<typeof botBox>, keyFile: (nonce: string) => string, spawned: (c: ChildProcess) => void, err?: (text: string) => void, gate?: (sock: Duplex) => Duplex): Promise<Bridge> {
  const x = linked(b, tool)
  const url = x.url && urlOf(b, x.name, x.url, x.token) // its secret's sites may have changed since
  const key = x.token ? valueOf(b, x.token) : undefined
  if (x.token && !key) throw new Error(`its secret ${x.token} can't be read now`)
  if (url) return mcpBridge(sock => httpMcp(sock, x.name, url, key ? { name: x.token!, value: key } : undefined), keyFile, undefined, gate)
  const run = box.wrap(x.cmd!, x.args ?? [], { tool: true })
  const br = await mcpBridge({ command: run.cmd, args: run.args, cwd: box.work, cleanEnv: true, env: { ...keptEnv(process.env, x.pass), ...x.env, ...box.env, ...(key && { [x.token!]: key }) }, err }, keyFile, spawned, gate).catch(e => {
    run.done()
    throw e
  })
  return { ...br, close: () => (br.close(), run.done()) }
}
const bareWhy = (x: BotTool, e: unknown) => (e as Error).message.replace(`${x.name}: `, '')
// a turn's: one bridge a tool, closed with the turn; one that can't (its secret gone, the Keychain silent) is left out,
// said in the chat
export async function toolBridges(b: Bot, chat: string, box: ReturnType<typeof botBox>, keyFile: (nonce: string) => string, said: (text: string) => void, spawned: (c: ChildProcess) => void) {
  const out: Record<string, Bridge> = {}
  for (const x of b.tools ?? [])
    try {
      const now = () => (y => y && policyNow(y, y.tools?.find(z => z.name === x.name)))(state.bots?.find(y => y.id === b.id))
      out[x.name] = await toolBridge(b, x, box, keyFile, spawned, undefined, sock => toolGate(sock, now, async (tool, input) => aiPermission({ tool: `${x.name}__${tool}`, input, chat }, 'gate')))
    } catch (e) {
      said(`${x.name} isn't on in this turn: ${bareWhy(x, e)}`)
    }
  return out
}

// U36: Settings › Tools' Test: one of them started as a turn's is (its sandbox, its vault's token, its bridge), asked what
// tools it has and ended at once, its process group with it; why not, with its secrets masked. Nothing is kept of it
const TEST_MS = 10_000
const TEST_TOOLS = 100
export async function botToolTest(o: { id?: string; name?: string }): Promise<BotToolTest> {
  const b = findBot(o.id)
  const x = b.tools?.find(t => t.name === o.name)
  if (!x) throw new Error(`${b.name} has no tool ${String(o.name)}`)
  const at = Date.now()
  const shown = (t: string) => redact(scrub(b, t))
  let err = ''
  let br: Bridge | undefined
  let c: Conn | undefined
  let late: NodeJS.Timeout | undefined
  let stop!: (e: Error) => void
  const stopped = new Promise<never>((_, no) => (stop = no))
  stopped.catch(() => {}) // one that comes after the answer
  // its command's own end: the client behind the bridge doesn't see it
  const spawned = (kid: ChildProcess) => (own(kid, `${b.name}: a test of ${x.name}`), void kid.once('close', () => stop(new Error('it ended before it answered'))))
  try {
    br = await toolBridge(b, x, botBox(b, b.backend ?? state.settings?.ai?.backend ?? 'openrouter', [], true), n => secretFile(n, 'nonce'), spawned, t => void (err = (err + t).slice(-4000)))
    const conn = (c = stdio(br.server, tmpdir(), () => {}))
    const ask = async () => {
      await conn.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'laki', version: '1' } })
      conn.notify('notifications/initialized')
      const tools: { name?: unknown; description?: unknown; annotations?: { readOnlyHint?: unknown } }[] = []
      for (let cursor: unknown; ; ) {
        const r = (await conn.req('tools/list', cursor ? { cursor } : {})) as { tools?: unknown; nextCursor?: unknown } | undefined
        if (Array.isArray(r?.tools)) tools.push(...r.tools)
        if (!(cursor = r?.nextCursor) || tools.length >= TEST_TOOLS) return tools
      }
    }
    late = setTimeout(() => stop(new Error(`no answer in ${TEST_MS / 1000} seconds`)), TEST_MS)
    const { n, items, names, ...got } = cleanList('tools/list', { tools: await Promise.race([ask(), stopped]) }) // C55
    const tools = (got.result as { tools: Awaited<ReturnType<typeof ask>> }).tools
    return { ok: true, ms: Date.now() - at, ...((n || names.length) && { hidden: { n, items: items.map(x => ({ ...x, name: shown(x.name) })), names: names.map(shown) } }), tools: tools.filter(t => typeof t?.name === 'string').slice(0, TEST_TOOLS).map(t => ({ name: shown(String(t.name)), ...(typeof t.description === 'string' && t.description.trim() && { description: shown(t.description).replace(/\s+/g, ' ').trim().slice(0, 200) }), ...(t.annotations?.readOnlyHint === true && { readOnly: true as const }) })) }
  } catch (e) {
    // with what its command said: from its first line of an error, 4 lines, no stack
    const said = printed(err).split('\n').filter(l => l.trim() && !/^\s+at /.test(l))
    const from = said.findIndex(l => /error|cannot|not found|denied|no such/i.test(l))
    throw new Error(shown([bareWhy(x, e), (from < 0 ? said.slice(-4) : said.slice(from, from + 4)).join('\n')].filter(Boolean).join(': ')))
  } finally {
    clearTimeout(late)
    c?.close()
    br?.close()
  }
}

// an address's server for one connection: each line its CLI writes POSTed there, the messages of each answer (one JSON,
// or an event stream's) back a line each; a call that fails is answered with why, never with the token
function httpMcp(sock: Duplex, name: string, url: string, token?: { name: string; value: string }) {
  const ctl = new AbortController()
  let session = ''
  let version = ''
  let buf = ''
  let begun: Promise<void> | undefined // its first call (initialize), then its initialized: the rest have its session and version, and come after both
  const headers = () => ({ 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token && { authorization: `Bearer ${token.value}` }), ...(session && { 'mcp-session-id': session }), ...(version && { 'mcp-protocol-version': version }) })
  const answer = (m: unknown) => {
    version ||= (m as { result?: { protocolVersion?: string } })?.result?.protocolVersion ?? ''
    const line = JSON.stringify(m)
    if (sock.writable) sock.write(`${token ? scrubOne(token.name, token.value, line) : line}\n`)
  }
  // S36: an address of this Mac's as it is, never one of Laki's own ports (its claude proxy may have started since); any
  // other checked by what its name resolves to, through the Outbound proxy when set (netAddr.ts): a token never goes to a
  // private network's. No redirect followed either way
  const u = new URL(url)
  const send = (method: string, signal: AbortSignal, body?: string) => {
    if (isLakis(u)) throw new Error(`${u.host} is Laki's own`)
    return isLocal(u) ? fetch(url, { method, body, headers: headers(), redirect: 'error', signal }) : fetchPublic(url, { method, body, headers: headers(), signal })
  }
  const post = async (line: string) => {
    let id: unknown
    try {
      id = (JSON.parse(line) as { id?: unknown }).id
      const r = await send('POST', abortAfter(CALL_MS, ctl.signal), line)
      session = r.headers.get('mcp-session-id') ?? session
      if (!r.ok) throw (void r.body?.cancel().catch(() => {}), new Error(`HTTP ${r.status}`))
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
    if (session) (async () => (await send('DELETE', AbortSignal.timeout(5000))).body?.cancel())().catch(() => {}) // told it's over; one that doesn't hear drops it by itself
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
