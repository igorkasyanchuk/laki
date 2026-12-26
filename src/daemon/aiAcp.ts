// Laki AI over ACP (the Agent Client Protocol v1, acp.ts' client): Grok (grok agent stdio), Antigravity (agy acp) and
// OpenCode (opencode acp) on the user's own plan, no API key. One turn (acpTurn): the agent started in its own process
// group, initialize, its chat loaded (session/load) or a new one, the prompt, its answer and usage back, then it's ended.
// Laki's tools are the stdio `laki mcp` server in session/new's mcpServers (its tab token in env there, never argv);
// acpOnce's turns have none.
// The spike (10 Dec 2026: grok 1.0.106, agy 1.5.27, opencode 1.19.6, this Mac):
//   - each lists and calls Laki's tools from a stdio server (grok through its use_tool, `laki__<tool>`; agy as
//     `mcp_laki_<tool>`; opencode `laki_<tool>`): no HTTP endpoint needed, nor agy's --process-per-session
//   - agy 1.5.28 (11 Dec): a tool whose tools/list entry has _meta "antigravity/alwaysLoad" (laki mcp's, shared/tools.ts
//     ALWAYS_LOAD) is loaded up front, `mcp_laki_<tool>`, kind other; the rest lazily: it reads the tool's schema from a
//     file of its own (~/.gemini/antigravity-cli/mcp/laki/<tool>.json, agy's write), then call_mcp_tool (kind execute,
//     rawInput { Arguments, ServerName: 'laki', ToolName }). session/new's _meta.antigravity.eagerMcpServers isn't needed
//   - their own tools run as their own settings say: a user's always-approve sends no session/request_permission at all.
//     grok: an agent profile (--agent-profile, a 0600 file of Laki's) with `tools: search_tool, use_tool` holds it to
//     MCP tools, its body the system prompt (session/new's _meta.rules works too). opencode: OPENCODE_CONFIG_CONTENT's
//     permission (bash, edit, webfetch: ask, or deny for a one-shot) and instructions (a 0600 file). agy:
//     _meta.antigravity.systemPrompt.append works; enabledTools: [] is ignored (with --process-per-session too), and
//     its plan mode plans instead of acting
//   - usage in session/prompt's result: usage (agy, opencode: inputTokens without the cached ones) or _meta.usage
//     (grok: inputTokens with them), cachedReadTokens, outputTokens
// ponytail: agy's own tools (shell, files) run as agy's settings allow (its toolPermission): Laki can't turn them off
// over ACP; its asks, when its settings ask, come to the chat (aiPermission). Laki's wrapper sandbox if it matters
import { type ChildProcess, spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { createInterface } from 'node:readline'
import { ACP_VERSION, acpChoose, acpModels, authNeeded, type Msg, NONE, type Option, type Params, type Result, type ToolCall, TOOLS, type Update } from './acp.ts'
import { killGroup, own } from './resources.ts'

export const ACP_CMD = { grok: 'grok', gemini: 'agy', opencode: 'opencode' } as const
export type AcpBackend = keyof typeof ACP_CMD
// each one's ACP server with no profile or settings of Laki's: accounts.ts' model list (initialize, session/new)
export const ACP_LIST: Record<AcpBackend, string[]> = { grok: ['agent', '--no-leader', 'stdio'], gemini: ['acp', '--disable-telemetry'], opencode: ['acp'] }
export const isAcp = (b?: string): b is AcpBackend => !!b && Object.hasOwn(ACP_CMD, b)
const SIGN_IN: Record<AcpBackend, string> = { grok: 'run `grok login` in a terminal', gemini: 'run `agy` in a terminal and sign in', opencode: 'run `opencode auth login` in a terminal' }
// each backend and profile's last failure (`<backend>:<profile>`), for aiBackends' status; a turn that works clears it
export const acpFailed = new Map<string, string>()

// a Laki tool's call: its name without the server's prefix (grok's laki__, agy's mcp_laki_, opencode's laki_), or
// agy's call_mcp_tool of one on the laki server (a tool it loads lazily); never one of the agent's own (a shell command
// named like one: its kind says execute, and it names no server)
const LAKI = /^(?:Run )?(?:mcp_)?laki_{1,2}(laki_\w+)$/
const rawOf = (tc: ToolCall) => (tc.rawInput && typeof tc.rawInput === 'object' ? (tc.rawInput as Record<string, unknown>) : {})
const lazy = (raw: Record<string, unknown>) => raw.ServerName === 'laki' && typeof raw.ToolName === 'string' && /^laki_\w+$/.test(raw.ToolName)
export function lakiName(tc: ToolCall): string | undefined {
  const raw = rawOf(tc)
  if (lazy(raw)) return raw.ToolName as string
  if (tc.kind && tc.kind !== 'other') return undefined
  return LAKI.exec(String(typeof raw.tool_name === 'string' ? raw.tool_name : (tc.title ?? '')).trim())?.[1]
}
const inputOf = (tc: ToolCall) => {
  const raw = rawOf(tc)
  if (lazy(raw)) return raw.Arguments && typeof raw.Arguments === 'object' ? raw.Arguments : {}
  const { toolSummary: _, tool_name: __, ...rest } = raw
  return raw.tool_input && typeof raw.tool_input === 'object' ? raw.tool_input : rest
}
const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }
type Usage = { inputTokens?: number; outputTokens?: number; cachedReadTokens?: number }
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)

export type AcpTurn = {
  backend: AcpBackend
  key: string // its failures' key: `<backend>:<profile>`
  cwd: string
  env: NodeJS.ProcessEnv
  system: string
  prompt: string
  images?: string[]
  mcp?: { command: string; args: string[]; env: Record<string, string> } // Laki's tools; none: a one-shot (its own tools off where they can be)
  tools?: Record<string, { command: string; args: string[]; env: Record<string, string> }> // a bot's own (botTools.ts), by name
  session?: string // its chat, to go on with
  lost?: string // A133: before the prompt when that one can't be loaded and a new one starts
  model?: string
  effort?: string
  signal?: AbortSignal
  timeout?: number
  file: (data: string, ext: string) => string // a 0600 file of Laki's (ai.ts secretFile), gone as the turn ends
  rm: (path: string) => void
  name: string // Resources' name
  onText?: (text: string) => void
  onSign?: () => void // anything from it: an update, an answer, an ask (A134)
  onTool?: (id: string, name: string, input: unknown) => void
  onToolEnd?: (id: string, failed: boolean, result?: unknown) => void // U167: by its status, a title or not
  permission?: (tool: string, input: unknown) => Promise<boolean> // a tool not Laki's: the chat's ask
  own?: 'ask' | 'full' // a bot at Ask me or Full (bots.ts botBox): its own tools on, asked or not
  wrap?: (cmd: string, args: string[]) => { cmd: string; args: string[]; done?: () => void } // its sandbox around the process (done: its file gone as it ends)
  boxEnv?: Record<string, string> // its proxy, when its network is a list
}
export type AcpDone = { text: string; session: string; in: number; out: number; cached: number; model?: string }

export async function acpTurn(o: AcpTurn): Promise<AcpDone> {
  const name = ACP_CMD[o.backend]
  const files: string[] = []
  const env = { ...o.env }
  let args: string[]
  if (o.backend === 'grok') {
    const f = o.file(`---\nname: laki-ai\ndescription: Laki AI\n${o.own ? '' : 'tools: search_tool, use_tool\n'}---\n${o.system}\n`, 'md') // Ask me, Full: its own tools too
    files.push(f)
    args = ['agent', '--agent-profile', f, '--no-leader', 'stdio']
  } else if (o.backend === 'opencode') {
    const f = o.file(o.system, 'md')
    files.push(f)
    const how = o.own === 'full' ? 'allow' : o.mcp ? 'ask' : 'deny'
    env.OPENCODE_CONFIG_CONTENT = JSON.stringify({ permission: { bash: how, edit: how, webfetch: how }, instructions: [f] })
    args = ['acp']
  } else args = ['acp', '--disable-telemetry']
  try {
    const d = await run(o, name, args, { ...env, ...o.boxEnv })
    acpFailed.delete(o.key)
    return d
  } catch (e) {
    const msg = (e as Error).message
    if (msg !== 'stopped') acpFailed.set(o.key, msg)
    throw e
  } finally {
    for (const f of files) o.rm(f)
  }
}

function run(o: AcpTurn, name: string, args: string[], env: NodeJS.ProcessEnv): Promise<AcpDone> {
  return new Promise<AcpDone>((resolve, reject) => {
    const r = o.wrap ? o.wrap(name, args) : { cmd: name, args }
    const c: ChildProcess = spawn(r.cmd, r.args, { cwd: o.cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true })
    c.once('close', () => r.done?.()).once('error', () => r.done?.())
    own(c, o.name, 'ai')
    let n = 0
    const waits = new Map<number, { ok: (r: Result | undefined) => void; fail: (e: Error) => void }>()
    let err = ''
    let sid = ''
    let text = ''
    let loading = false // its chat replays (session/load): not this turn's
    let asking: number | string | undefined // a permission it waits on
    let over = false
    const end = (e?: Error, d?: AcpDone) => {
      if (over) return
      over = true
      clearTimeout(timer)
      o.signal?.removeEventListener('abort', stop)
      for (const w of waits.values()) w.fail(new Error('ended'))
      waits.clear()
      setTimeout(() => killGroup(c), e?.message === 'stopped' ? 1000 : 0).unref() // a Stop: its session/cancel read first
      if (e) reject(e)
      else resolve(d!)
    }
    const plain = (e: Error & { code?: number }) => (authNeeded(e) ? new Error(`${name}: not signed in: ${SIGN_IN[o.backend]}`) : new Error(`${name}: ${e.message}`))
    const send = (m: Omit<Msg, 'params'> & { params?: unknown }) => void (c.stdin!.writable && c.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`))
    const call = (method: string, params: unknown) => new Promise<Result | undefined>((ok, fail) => (waits.set(++n, { ok, fail }), send({ id: n, method, params })))
    function stop() {
      if (sid) send({ method: 'session/cancel', params: { sessionId: sid } })
      if (asking !== undefined) send({ id: asking, result: { outcome: { outcome: 'cancelled' } } })
      asking = undefined
      end(new Error('stopped'))
    }
    const timer = o.timeout ? setTimeout(() => end(new Error(`${name}: took too long`)), o.timeout) : undefined
    o.signal?.addEventListener('abort', stop, { once: true })
    c.stdin!.on('error', () => {})
    c.stderr!.setEncoding('utf8').on('data', (d: string) => (err = (err + d).slice(-2000)))
    c.on('error', e => end(new Error(`${name}: ${(e as NodeJS.ErrnoException).code === 'ENOENT' ? 'not installed (not on PATH)' : e.message}`)))
    c.on('exit', code => end(plain(new Error(`ended with ${code}: ${err.trim().split('\n').pop() || 'no output'}`))))
    const pick = (id: number | string, options: Option[], want: 'allow' | 'reject') => {
      const o1 = options.find(x => x.kind === `${want}_once`) ?? options.find(x => x.kind?.startsWith(want))
      send({ id, result: { outcome: o1 ? { outcome: 'selected', optionId: o1.optionId } : { outcome: 'cancelled' } } })
    }
    async function permission(id: number | string, p: Params) {
      const options: Option[] = (Array.isArray(p.options) ? p.options : []).flatMap(x => (x && typeof x.optionId === 'string' ? [{ optionId: x.optionId, name: String(x.name ?? x.optionId), kind: x.kind }] : []))
      const tc = p.toolCall ?? {}
      if (lakiName(tc)) return pick(id, options, 'allow') // Laki's tools gate themselves (main.ts)
      if (!o.permission) return pick(id, options, 'reject')
      asking = id
      const yes = await o.permission(TOOLS[tc.kind ?? ''] ?? String(tc.title ?? 'a tool'), tc.rawInput && typeof tc.rawInput === 'object' ? tc.rawInput : { description: tc.title }).catch(() => false)
      if (asking !== id) return // stopped meanwhile: answered cancelled
      asking = undefined
      pick(id, options, yes ? 'allow' : 'reject')
    }
    const update = (u: Update) => {
      if (loading) return
      if (u.sessionUpdate === 'agent_message_chunk' && u.content?.type === 'text') {
        text += String(u.content.text ?? '')
        return o.onText?.(text)
      }
      const over = u.sessionUpdate === 'tool_call_update' && !!u.toolCallId && (u.status === 'completed' || u.status === 'failed')
      if (u.sessionUpdate !== 'tool_call' && !(u.sessionUpdate === 'tool_call_update' && u.title)) return void (over && o.onToolEnd?.(u.toolCallId!, u.status === 'failed', u.rawOutput ?? u.content))
      const tool = lakiName(u) ?? String(u.title ?? u.kind ?? 'a tool')
      if (tool !== 'search_tool' && u.toolCallId) o.onTool?.(u.toolCallId, tool, inputOf(u)) // grok's search for a tool: not one
      if (over) o.onToolEnd?.(u.toolCallId!, u.status === 'failed', u.rawOutput ?? u.content)
    }
    createInterface({ input: c.stdout! }).on('line', l => {
      let m: Msg
      try {
        m = JSON.parse(l)
      } catch {
        return
      }
      if (m.id !== undefined && !m.method) {
        const w = waits.get(Number(m.id))
        waits.delete(Number(m.id))
        if (m.error) w?.fail(Object.assign(new Error(m.error.message), { code: m.error.code }))
        else w?.ok(m.result && typeof m.result === 'object' ? (m.result as Result) : undefined)
        return
      }
      o.onSign?.()
      if (m.method === 'session/update') return update(m.params?.update ?? {})
      if (m.method === 'session/request_permission' && m.id !== undefined) return void permission(m.id, m.params ?? {})
      if (m.id !== undefined) send({ id: m.id, error: { code: -32601, message: `Method not found: ${m.method}` } }) // fs/*, terminal/*: not offered
    })
    void (async () => {
      const init = await call('initialize', { protocolVersion: ACP_VERSION, clientCapabilities: NONE, clientInfo: { name: 'laki', title: 'Laki', version: '1' } })
      if (init?.protocolVersion !== ACP_VERSION) throw new Error(`it speaks ACP ${init?.protocolVersion ?? '?'}; Laki speaks ${ACP_VERSION}`)
      const mcpServers = o.mcp ? Object.entries({ laki: o.mcp, ...o.tools }).map(([name, m]) => ({ name, command: m.command, args: m.args, env: Object.entries(m.env).map(([name, value]) => ({ name, value })) })) : []
      const _meta = o.backend === 'gemini' ? { antigravity: { systemPrompt: { append: o.system } } } : undefined // Laki's key tools: laki mcp's alwaysLoad
      const at = { cwd: o.cwd, mcpServers, ...(_meta && { _meta }) }
      let s: Result | undefined
      if (o.session && init.agentCapabilities?.loadSession) {
        loading = true
        s = await call('session/load', { sessionId: o.session, ...at }).then(
          r => ((sid = o.session!), r),
          (e: Error & { code?: number }) => {
            if (authNeeded(e)) throw e
            return undefined // gone: a new one
          },
        )
        loading = false
      }
      if (!sid) {
        s = await call('session/new', at)
        sid = String(s?.sessionId ?? '')
        if (!sid) throw new Error('no session')
      }
      await acpChoose(call, sid, s, o.model, o.effort).catch((e: Error) => {
        const ids = acpModels(s).map(m => m.id) // what it has, by the ids its model field takes
        throw new Error(`${[o.model, o.effort].filter(Boolean).join(' · ')}: ${e.message}${ids.length ? ` (its models: ${ids.slice(0, 12).join(', ')}${ids.length > 12 ? '…' : ''})` : ''}`)
      })
      const img = !!init.agentCapabilities?.promptCapabilities?.image
      const images = (o.images ?? []).map(p => (img && MIME[extname(p).toLowerCase()] ? { type: 'image', data: readFileSync(p).toString('base64'), mimeType: MIME[extname(p).toLowerCase()] } : undefined))
      const more = (o.images ?? []).filter((_, i) => !images[i])
      const said = (sid !== o.session && o.lost) || o.prompt
      const prompt = [{ type: 'text', text: more.length ? `${said}\n\nImages (read them): ${more.join(' ')}` : said }, ...images.filter(Boolean)]
      const r = (await call('session/prompt', { sessionId: sid, prompt })) as (Result & { usage?: Usage; _meta?: { usage?: Usage } }) | undefined
      if (r?.stopReason === 'cancelled') throw new Error('stopped')
      if (r?.stopReason === 'refusal') throw new Error('it refused')
      const u = r?.usage ?? r?._meta?.usage ?? {}
      const cfg = (Array.isArray(s?.configOptions) ? s.configOptions : []).find(x => x?.category === 'model')?.currentValue
      end(undefined, { text, session: sid, in: num(u.inputTokens) + (o.backend === 'grok' ? 0 : num(u.cachedReadTokens)), out: num(u.outputTokens), cached: num(u.cachedReadTokens), model: o.model || cfg || s?.models?.currentModelId })
    })().catch((e: Error & { code?: number }) => end(e.message === 'stopped' || e.message.startsWith(`${name}: `) ? e : plain(e)))
  })
}
