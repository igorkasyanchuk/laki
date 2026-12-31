// `laki mcp`: Laki as an MCP server over stdio (JSON-RPC 2.0, a message per line), for Claude Code, Codex or
// any MCP client. Its tools go through the daemon's API like the CLI's commands; none deletes, archives or ships.
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { alive, asClient, ensureDaemon, rpcAny as byName } from '../shared/conn.ts' // T14: tools call by name
import { aiOnly, tabOnly, aiRpc, ALWAYS_LOAD, ASKS_ITSELF, botOnly, extCall, GROUPS, mcpHints, obj, type Rpc, skillTools, str, toolGroup, toolArgs, toolNow, type Tool, tools } from '../shared/tools.ts'
import { AGENT_VARS, API, type Template, templated, templatesFor, type View } from '../shared/types.ts'
import { stamp } from '../shared/when.ts'
import type { TabPlan } from '../shared/todos.ts'

// a request's end (notifications/cancelled, mcp below): every daemon call made while answering it carries its signal, so
// a cancelled laki_alert's call is aborted and its card goes (the tools are made once: the signal reaches them here)
const asked = new AsyncLocalStorage<AbortSignal>()
const conn: Rpc = (method, params, ms) => byName(method, params, ms, asked.getStore())

// MCP's ext_<id>_<action>: each tool as one of its own, while a daemon runs (tools/list never starts one: stdout is the
// protocol's)
type ExtTool = { tool: string; id: string; action: string; name: string; description: string; input: object; agents?: string }
// each one's name: ext_<id>_<action>, made safe; one cut at 64 or the same as another's ends in 6 hex of its id.action.
// The list changing (one on or off, a collision renaming one): tools/list_changed (watch, below)
export function extNames<T extends { id: string; action: string }>(ts: T[]): Map<string, T> {
  const base = (t: T) => `ext_${t.id}_${t.action}`.replace(/[^a-zA-Z0-9_-]/g, '_')
  const n = new Map<string, number>()
  for (const t of ts) n.set(base(t), (n.get(base(t)) ?? 0) + 1)
  return new Map(ts.map(t => [base(t).length > 64 || n.get(base(t))! > 1 ? `${base(t).slice(0, 57)}_${createHash('sha256').update(`${t.id}.${t.action}`).digest('hex').slice(0, 6)}` : base(t), t]))
}
const extTools = async (up = alive()): Promise<ExtTool[]> => (!process.env.LAKI_PERM_EXT && (await up) ? conn<ExtTool[]>('widgetTools', { ws: process.env.LAKI_WORKSPACE }).catch(() => []) : []) // an extension's permission server: none

// S13: Laki AI's codex gives a tab's token as a 0600 file's path (its -c flags show in ps); unreadable, none of yours either
if (process.env.LAKI_TAB_TOKEN_FILE && !process.env.LAKI_TAB_TOKEN) {
  try {
    process.env.LAKI_TAB_TOKEN = readFileSync(process.env.LAKI_TAB_TOKEN_FILE, 'utf8').trim()
  } catch {
    process.stderr.write("laki mcp: the agent's token file is gone\n")
    process.exit(1)
  }
}
if (process.env.LAKI_AI_KEY_FILE && !process.env.LAKI_AI_KEY) {
  try {
    process.env.LAKI_AI_KEY = readFileSync(process.env.LAKI_AI_KEY_FILE, 'utf8').trim() // a bot's key, as the token above
  } catch {}
}
let daemon: Promise<unknown> | undefined
// a bot's chat's: each call shows its key (LAKI_AI_KEY): the daemon takes its bot only with it (botWork.ts botOfCall)
const keyed: Rpc = (method, params, ms) => conn(method, process.env.LAKI_AI_KEY && params && typeof params === 'object' && 'bot' in params ? { ...params, botKey: process.env.LAKI_AI_KEY } : params, ms)
const own = process.env.LAKI_AI === '1' ? aiRpc(keyed, process.env.LAKI_AI_CHAT) : conn // Laki AI's claude or codex runs this laki mcp, for that chat
// Laki AI's claude -p (LAKI_AI_PERM) asks through it (--permission-prompt-tool) before a tool it may not use unasked: the user's pick in
// the chat, as claude wants it back. An extension's (LAKI_PERM_EXT, its id): the app's dialog, and only this tool here
const permission: Tool = {
  name: 'laki_permission',
  title: 'Permission',
  does: 'read',
  description: "Laki's own: Claude Code asks the user through it before a tool it may not use unasked. Never call it yourself.",
  inputSchema: obj({ tool_name: str('the tool'), input: { type: 'object', description: 'its input' } }, ['tool_name']),
  run: async a => {
    const r: { allow: boolean; message?: string } = await own('aiPermission', { tool: a.tool_name, input: a.input, ext: process.env.LAKI_PERM_EXT || undefined }, 300000)
    return JSON.stringify(r.allow ? { behavior: 'allow', updatedInput: a.input ?? {} } : { behavior: 'deny', message: r.message ?? 'The user said no.' })
  },
}
// the bot group: a bot's chat's own (LAKI_AI_CHAT bot:<id>); laki_pr_merge and laki_ship: Laki AI's (a bot's too)
const TOOLS = process.env.LAKI_PERM_EXT ? [permission] : [...tools(own, process.env.LAKI_WORKSPACE || undefined, process.env.LAKI_AI === '1' ? 'Laki AI' : undefined).filter(t => (!botOnly(t.name) || process.env.LAKI_AI_CHAT?.startsWith('bot:')) && (!aiOnly(t.name) || process.env.LAKI_AI === '1') && (!tabOnly(t.name) || (!!process.env.LAKI_TAB && process.env.LAKI_AI !== '1'))), ...(process.env.LAKI_AI_SKILL === '1' ? skillTools(own) : []), ...(process.env.LAKI_AI_PERM === '1' ? [permission] : [])]
// what tools/list shows and tools/call runs (available, both): every tool with --all, LAKI_MCP_ALL=1, Laki AI's backends
// and an extension's permission server; else the core group and laki_more, which opens a group for this connection
// (tools/list_changed). A tool of a group not opened is refused by its name, saying which group to open: a client that
// never lists again still runs it once laki_more named it. A trusted client's: its scopes decide (clientMay), no groups
let all = process.env.LAKI_MCP_ALL === '1' || process.env.LAKI_AI === '1' || !!process.env.LAKI_PERM_EXT
const opened = new Set(['core'])
let changed = () => {}
const more: Tool = {
  name: 'laki_more',
  title: 'More tools',
  does: 'read',
  description: `More of Laki's tools, a group at a time: call it before a laki_* tool you don't have yet, and that group's tools are listed from then on. Groups:\n${Object.entries(GROUPS)
    .filter(([g]) => g !== 'core' && TOOLS.some(t => toolGroup(t.name) === g)) // L1: a group with none of this caller's (Laki AI's own) not offered
    .map(([g, x]) => `- ${g}: ${x.words}`)
    .join('\n')}`,
  inputSchema: obj({ group: { type: 'string', enum: Object.keys(GROUPS).filter(g => g !== 'core' && TOOLS.some(t => toolGroup(t.name) === g)), description: 'the group' } }, ['group']),
  run: async a => {
    const g = GROUPS[a.group as string]
    if (!g || a.group === 'core') throw new Error(`no group ${a.group}: ${Object.keys(GROUPS).join(', ')}`)
    const was = opened.size
    opened.add(a.group)
    if (opened.size > was) changed()
    return `${a.group}: ${TOOLS.filter(t => toolGroup(t.name) === a.group).map(t => t.name).join(', ') || 'none here'}`
  },
}
// T1: a trusted client's laki mcp (conn.ts' asClient: its token outside a tab): only the tools its scopes allow, listed
// and run; the rest refused here by name, as the daemon refuses their calls (main.ts' clientNo). Each one: the scope it
// takes, then every daemon method its run calls (test/client-gates.test.ts holds them to gates.ts' CLIENT_READ and
// CLIENT_SCOPE, and to its run in shared/tools.ts). No extension tools
export const CLIENT_TOOLS: Record<string, [scope: string, ...methods: string[]]> = {
  laki_state: ['read', 'state'], laki_screen: ['read', 'screen'], laki_wait: ['read', 'state'], laki_diff: ['read', 'diff', 'overlapCheck', 'state', 'coverage'],
  laki_memory: ['read', 'state'], laki_schedules: ['read', 'state'],
  laki_new_workspace: ['create', 'wsNew', 'wsFan', 'state'], laki_new_tab: ['create', 'state', 'tabNew'],
  laki_send: ['send', 'state', 'send'], laki_ask_agent: ['send', 'state', 'clientWho', 'send', 'viewTick', 'askNow'],
}
// its scopes (clientWho; none: create and send), kept ttl ms, asked again sooner after a refusal by scope (drop);
// changed: told when an answer differs from the one before (tools/list_changed). Asked outside any one request
// (asked.exit), so a cancelled call can't keep the fallback
export function scopesCache(ask: () => Promise<string[]>, ttl: number, changed: () => void, now = Date.now) {
  let kept: { at: number; p: Promise<string[]> } | undefined
  let was: string | undefined
  return {
    get() {
      if (kept && now() - kept.at < ttl) return kept.p
      const p = ask()
      kept = { at: now(), p }
      void p.then(s => ((k => (was !== undefined && k !== was && changed(), (was = k)))([...s].sort().join(' '))))
      return p
    },
    drop: () => void (kept = undefined),
  }
}
const client = !!asClient()
const SCOPES_MS = Number(process.env.LAKI_SCOPES_MS) || 30_000
const scopes = scopesCache(() => asked.exit(() => alive().then(up => (up ? conn<{ scopes: string[] } | null>('clientWho') : null)).then(c => c?.scopes ?? ['create', 'send'], () => ['create', 'send'])), SCOPES_MS, () => changed())
const clientMay = async (name: string) => {
  const need = CLIENT_TOOLS[name]?.[0]
  return need === 'read' || (!!need && (await scopes.get()).includes(need))
}
const available = (name: string) => all || client || opened.has(toolGroup(name) ?? 'core')
const listed = async () => (client ? (await Promise.all(TOOLS.map(async t => ((await clientMay(t.name)) ? [t] : [])))).flat() : all ? TOOLS : [...TOOLS.filter(t => available(t.name)), more])

// MCP elicitation: a tool that deletes or overwrites (does 'delete', narrowed by its asks) called outside a Laki tab, by a
// client that said it can (initialize's capabilities.elicitation), is put to the user in that client first: the daemon
// is called only on Allow; no answer in ELICIT_MS (or the call cancelled) is a no. A convenience in the client, not a
// gate: the daemon's own gates and asks stay as they are (an elicited yes skips none). A tab's agent, Laki AI's and an
// extension's permission server never ask here (Laki asks in the app)
let elicits = false
let out: (o: object) => void = () => {}
type Said = { result?: { action?: string; content?: Record<string, unknown> } } // its answer (an error's: no result)
const answers = new Map<string, (m?: Said) => void>()
let asks = 0
const ELICIT_MS = Number(process.env.LAKI_ELICIT_MS) || 120_000
const elicitHere = (t: Tool, a: Record<string, unknown>) => elicits && t.does === 'delete' && (t.asks?.(a) ?? true) && !process.env.LAKI_TAB && process.env.LAKI_AI !== '1' && !process.env.LAKI_PERM_EXT
// the thing it acts on, as its arguments name it: an id, a tab, a project…, cut short
export const elicitWhat = (a: Record<string, unknown>) =>
  (v => [typeof a.act === 'string' && a.act, v !== undefined && String(Array.isArray(v) ? v.join(', ') : v).slice(0, 80)].filter(Boolean).join(' '))(['id', 'ids', 'tab', 'tabs', 'slug', 'name', 'project', 'ws', 'path'].map(k => a[k]).find(v => (typeof v === 'string' && v) || (Array.isArray(v) && v.length)))
async function elicit(t: Tool, a: Record<string, unknown>) {
  const id = `laki-ask-${++asks}`
  const what = elicitWhat(a)
  const stop = asked.getStore()
  if (stop?.aborted) throw new Error(`${t.name}: cancelled by the client: nothing was done`) // its cancel came first: never asked
  const m = await new Promise<Said | undefined>(ok => {
    const done = (x?: Said) => (clearTimeout(timer), answers.delete(id), stop?.removeEventListener('abort', gone), ok(x))
    const gone = () => (out({ method: 'notifications/cancelled', params: { requestId: id, reason: 'no answer' } }), done())
    const timer = setTimeout(gone, ELICIT_MS)
    stop?.addEventListener('abort', gone)
    answers.set(id, done)
    out({ id, method: 'elicitation/create', params: { message: `${t.title}${what ? ` (${what})` : ''} deletes or overwrites what's there: allow it?`, requestedSchema: { type: 'object', properties: { allow: { type: 'boolean', title: 'Allow', default: true } }, required: ['allow'] } } })
  })
  if (!m) throw new Error(`${t.name}: no answer from the user: nothing was done`)
  if (!m.result) throw new Error(`${t.name}: the client couldn't ask the user: nothing was done`) // an error reply
  if (m.result?.action !== 'accept' || m.result.content?.allow === false) throw new Error(`${t.name}: the user said no: nothing was done`)
}

async function call(asked: string, args: unknown) {
  const name = toolNow(asked)
  if (client && !(await clientMay(name)) && (scopes.drop(), !(await clientMay(name)))) throw new Error(`${name} isn't one of this client's tools: its scopes don't allow it (laki client ls, then laki client rotate <name> --scopes …)`)
  if (name === 'laki_more' && !all) return String(await more.run(args ?? {})) // no daemon; its group's open before the next line is read
  const tool = TOOLS.find(t => t.name === name)
  if (!tool && name.startsWith('ext_')) {
    const t = extNames(await extTools()).get(name)
    if (!t) throw new Error(`no tool ${name}: its extension is off, or Laki isn't running`)
    return extCall(own, t.tool, args ?? {}, process.env.LAKI_WORKSPACE || undefined, process.env.LAKI_AI === '1' ? 'Laki AI' : undefined)
  }
  args = toolArgs(asked, args) // A70: laki_notice's call is laki_alert's where window
  if (!tool) throw new Error(`no tool ${name}`)
  if (!available(name)) throw new Error(`${name} is in the ${toolGroup(name)} group: call laki_more with group "${toolGroup(name)}" first, then ${name}`)
  if (elicitHere(tool, (args ?? {}) as Record<string, unknown>)) await elicit(tool, (args ?? {}) as Record<string, unknown>)
  await (daemon ??= ensureDaemon().catch(e => ((daemon = undefined), Promise.reject(e))))
  const r = await tool.run(args ?? {}).catch(e => Promise.reject(client && /takes the \w+ scope/.test(String((e as Error)?.message)) ? (scopes.drop(), e) : e)) // refused by its scopes: asked again
  if (typeof r === 'string') return r
  const data = tool.does === 'read' && r && typeof r === 'object' && !Array.isArray(r) ? (r as object) : undefined // a read's object: structuredContent too
  return { text: JSON.stringify(r, null, 2), data }
}
// tools/call: its text, a read tool's object as structuredContent too (MCP 2025-06-18; the text stays for older
// clients); a slow tool's call with a progressToken hears notifications/progress every PROGRESS_MS until it answers
const SLOW = new Set(['laki_wait', 'laki_browser', 'laki_ask', 'laki_ask_agent', 'laki_ask_bot', 'laki_consult', 'laki_alert', 'laki_show', 'laki_secret']) // A74: each can wait minutes; an old name by its new one (toolNow)
const PROGRESS_MS = () => Number(process.env.LAKI_MCP_PROGRESS_MS) || 5000 // tests' knob
async function toolCall(params?: { name?: unknown; arguments?: unknown; _meta?: { progressToken?: unknown } } | null) {
  const p = params ?? {}
  const token = p._meta?.progressToken
  let n = 0
  const tick = (typeof token === 'string' || typeof token === 'number') && SLOW.has(toolNow(String(p.name))) ? setInterval(() => out({ method: 'notifications/progress', params: { progressToken: token, progress: ++n, message: `${String(p.name)}: still working (${Math.round((n * PROGRESS_MS()) / 1000)} s)` } }), PROGRESS_MS()) : undefined
  try {
    const r = await call(String(p.name), p.arguments)
    return typeof r === 'string' ? { content: [{ type: 'text', text: r }] } : { content: [{ type: 'text', text: r.text }], ...(r.data && { structuredContent: r.data }) }
  } catch (e) {
    return { content: [{ type: 'text', text: (e as Error).message }], isError: true }
  } finally {
    clearInterval(tick) // before its answer goes: no progress after it
  }
}

// ---------- resources and prompts. Resources: a workspace's diff and live plan, a project's memory, read through the
// same daemon methods as laki_diff, laki_state and laki_memory (every gate as the tools have it: Recording mode, a trusted
// client's projects); listed for the caller's own workspace in a Laki tab, every live one for your own client (no tab).
// Prompts: the user's prompt templates (Settings' and the caller's project's), each {{variable}} an argument, filled as the
// new-workspace page fills them (templated); read-only. A workspace's diff and plan can be subscribed to (watch, below).
// A28: a spec's or a brainstorm's README (by its slug, a spec's first) and a workspace's text artifacts, through
// planFile's and artifactRead's own gates; those can be subscribed to too (pollFiles), and are never a trusted client's
const DIFF_MAX = 200 * 1024
const live = () => !process.env.LAKI_PERM_EXT && alive()
const viewOf = () => own<View>('state')
const RES = /^laki:\/\/(ws|project)\/([\w.-]+)\/(diff|plan|shared|memory)$/
const RES_FILE = /^laki:\/\/(?:project\/([\w.-]+)\/(spec)|ws\/([\w.-]+)\/(artifact))\/([^/?#]+)$/
const RES_MAX = 100 // of each kind in resources/list, the newest; any other is read by its uri
type FileRes = { id: string; what: 'spec' | 'artifact'; name: string }
function fileRes(uri: string): FileRes | undefined {
  const m = RES_FILE.exec(uri)
  if (!m) return
  try {
    return { id: m[1] ?? m[3], what: (m[2] ?? m[4]) as FileRes['what'], name: decodeURIComponent(m[5]) }
  } catch {} // a % that says no character
}
const uriOf = (r: FileRes) => `laki://${r.what === 'spec' ? 'project' : 'ws'}/${r.id}/${r.what}/${encodeURIComponent(r.name)}`
// not one of a trusted client's scopes (gates.ts): said before the daemon refuses it
const fileMay = async (what: FileRes['what']) => !client || (await clientMay(what === 'spec' ? 'laki_plan_read' : 'laki_artifacts'))
// a workspace's own reads, laki://ws/<id>/…: the board of facts by the tool that reads it (no client's today), the rest by laki_diff (A290)
const wsMay = async (what: string) => !client || (await clientMay(what === 'shared' ? 'laki_shared' : 'laki_diff'))
const NOT_ITS = "not one of this client's reads"
type Spec = { project: string; kind: string; slug: string; title: string; at: number }
// one of each slug: the spec over a brainstorm of that name
const specsOf = async (project: string) => [...(await own<Spec[]>('planList', { project }).catch(() => [])).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'spec' ? 1 : -1)).reduce((m, s) => m.set(s.slug, s), new Map<string, Spec>()).values()]
const TEXT = /\.(md|markdown|txt|log|csv|tsv|json|jsonl|ya?ml|toml|xml|html?|svg|css|[cm]?[jt]sx?|py|rb|go|rs|java|kt|swift|sh|sql|diff|patch)$/i
type Art = { path: string; size: number; at: number }
const artsOf = async (ws: string) => (await own<{ files: Art[] }>('artifactsFor', { ws }).catch(() => ({ files: [] }))).files
const toolRun = (name: string, a: Record<string, unknown>) => {
  const t = TOOLS.find(x => x.name === name)
  if (!t) throw new Error(`no ${name} here`)
  return t.run(a)
}
// a workspace's tabs' plans (the agents' to-do lists, shared/todos.ts) as a Markdown checklist, a tab's under its name
export function planMd(tabs: { name: string; plan?: TabPlan }[]) {
  const withPlan = tabs.filter(t => t.plan?.items.length)
  if (!withPlan.length) return 'No plan yet: its agents keep none right now.'
  return withPlan.map(t => [`## ${t.name}`, ...t.plan!.items.map(i => `- [${i.state === 'done' ? 'x' : ' '}] ${i.state === 'now' ? `**${i.text}** (now)` : i.text}`)].join('\n')).join('\n\n')
}
// a template's arguments: prompt (what you'd type), then each {{name}} in it but a date ({{YYYY-MM-DD}}: stamped)
export function promptArgs(t: Template) {
  const names = [...new Set([...t.text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map(m => m[1]))].filter(k => k !== 'prompt' && stamp(`{{${k}}}`, 0) === `{{${k}}}`)
  const said = new Map(AGENT_VARS.map(([k, w]) => [k.slice(2, -2), w]))
  return [{ name: 'prompt', description: 'what you would type in the box: the task', required: false }, ...names.map(name => ({ name, description: said.get(name) ?? `{{${name}}} in the template`, required: false }))]
}
async function templates() {
  const v = await viewOf()
  const proj = v.projects.find(p => p.id === v.workspaces.find(w => w.id === process.env.LAKI_WORKSPACE)?.project)
  return templatesFor(v.settings?.templates ?? [], proj?.config?.templates ?? [], proj?.repoTemplates ?? []).filter(t => t.name?.trim() && typeof t.text === 'string')
}
async function resources() {
  if (!(await live())) return []
  const v = await viewOf()
  const me = process.env.LAKI_WORKSPACE
  const list = v.workspaces.filter(w => !w.archived && (me ? w.id === me : true))
  const projects = [...new Set(list.map(w => w.project))]
  const newest = <T extends { at: number }>(all: T[][]) => all.flat().sort((a, b) => b.at - a.at).slice(0, RES_MAX)
  const specs = (await fileMay('spec')) ? newest(await Promise.all(projects.map(specsOf))) : []
  const arts = (await fileMay('artifact')) ? newest(await Promise.all(list.filter(w => w.artifacts).map(async w => (await artsOf(w.id)).filter(a => TEXT.test(a.path) && a.size <= READ_MAX).map(a => ({ ...a, w }))))) : []
  const facts = await wsMay('shared')
  return [
    ...list.flatMap(w => [
      { uri: `laki://ws/${w.id}/diff`, name: `${w.name ?? w.id}: diff`, description: `Workspace ${w.id}'s changes against its base branch (unified diff, cut at 200 KB)`, mimeType: 'text/x-diff' },
      { uri: `laki://ws/${w.id}/plan`, name: `${w.name ?? w.id}: plan`, description: `What workspace ${w.id}'s agents plan to do, live: their to-do lists as a checklist`, mimeType: 'text/markdown' },
      ...(!facts || w.host || v.projects.find(p => p.id === w.project)?.kind ? [] : [{ uri: `laki://ws/${w.id}/shared`, name: `${w.name ?? w.id}: shared facts`, description: `Workspace ${w.id}'s agents' board of facts (laki_shared), live`, mimeType: 'text/markdown' }]), // a board only where storageOf has one: not an SSH host's, Terminals or Browsers
    ]),
    ...projects.map(id => ({ uri: `laki://project/${id}/memory`, name: `${v.projects.find(p => p.id === id)?.name ?? id}: memory`, description: `Project ${id}'s memory: the user's items and what agents learned`, mimeType: 'text/markdown' })),
    ...specs.map(s => ({ uri: uriOf({ id: s.project, what: 'spec', name: s.slug }), name: `${s.title} (${s.kind})`, description: `A ${s.kind} of project ${s.project}: its README.md`, mimeType: 'text/markdown' })),
    ...arts.map(a => ({ uri: uriOf({ id: a.w.id, what: 'artifact', name: a.path }), name: `${a.w.name ?? a.w.id}: ${a.path}`, description: `An artifact of workspace ${a.w.id}`, mimeType: mimeOf(a.path) })),
  ]
}
const READ_MAX = 256 << 10 // artifactRead's own
const mimeOf = (path: string) => (/\.(md|markdown|doc[xm]|xls[xm]|pptx)$/i.test(path) ? 'text/markdown' : /\.html?$/i.test(path) ? 'text/html' : /\.json$/i.test(path) ? 'application/json' : 'text/plain')
// its text, whole: a binary, or one past READ_MAX, isn't a resource
async function readFileRes(r: FileRes) {
  if (!(await fileMay(r.what))) throw new Error(NOT_ITS)
  if (r.what === 'artifact') {
    const f = await own<{ text?: string; cut?: string }>('artifactRead', { ws: r.id, path: r.name })
    if (f.text === undefined) throw new Error(`${r.name}: not text`)
    if (f.cut) throw new Error(`${r.name}: over ${READ_MAX >> 10} KB`)
    return f.text
  }
  const s = (await own<Spec[]>('planList', { project: r.id })).filter(x => x.slug === r.name).sort((a, b) => (a.kind < b.kind ? 1 : -1))[0] // a spec over a brainstorm
  if (!s) throw new Error(`no spec ${r.name} in ${r.id}`)
  const f = await own<{ size: number; text?: string }>('planFile', { project: r.id, kind: s.kind, slug: s.slug, path: 'README.md' })
  if (f.text === undefined) throw new Error(`${r.name}: not text`)
  if (f.size > READ_MAX) throw new Error(`${r.name}: over ${READ_MAX >> 10} KB`)
  return f.text
}
async function readResource(uri: unknown) {
  const file = fileRes(String(uri ?? ''))
  if (file) {
    await (daemon ??= ensureDaemon().catch(e => ((daemon = undefined), Promise.reject(e))))
    return { contents: [{ uri: String(uri), mimeType: file.what === 'spec' ? 'text/markdown' : mimeOf(file.name), text: await readFileRes(file) }] }
  }
  const m = RES.exec(String(uri ?? ''))
  if (!m || (m[1] === 'ws') !== (m[3] !== 'memory')) throw new Error(`no resource ${String(uri)}: laki://ws/<id>/diff, laki://ws/<id>/plan, laki://ws/<id>/shared, laki://ws/<id>/artifact/<name>, laki://project/<id>/memory, laki://project/<id>/spec/<slug>`)
  if (!(await wsMay(m[3]))) throw new Error(NOT_ITS)
  await (daemon ??= ensureDaemon().catch(e => ((daemon = undefined), Promise.reject(e))))
  const [, , id, what] = m
  let text: string
  if (what === 'diff') {
    const d = String(await toolRun('laki_diff', { ws: id, whole: true }))
    const bytes = Buffer.byteLength(d)
    text = bytes > DIFF_MAX ? `${Buffer.from(d).subarray(0, DIFF_MAX).toString('utf8').replace(/\uFFFD$/, '')}\n… cut at 200 KB of ${Math.round(bytes / 1024)} KB: laki diff ${id} has all of it` : d
  } else if (what === 'shared') { // A66: its board of facts
    const b = (await toolRun('laki_shared', { ws: id, op: 'list' })) as { version: number; keys: { key: string; value: string; by: string; at: number }[] }
    text = `# Shared facts of ${id} (version ${b.version})\n\n${b.keys.map(k => `- **${k.key}** (${k.by}, ${new Date(k.at).toISOString().slice(0, 16)}):\n${k.value}`).join('\n') || '- none'}` // its value fenced (laki_shared's)
  } else if (what === 'plan') {
    const v = await viewOf()
    if (!v.workspaces.some(w => w.id === id)) throw new Error(`no workspace ${id}`)
    text = planMd(v.tabs.filter(t => t.workspace === id))
  } else {
    const r = (await toolRun('laki_memory', { project: id })) as { yours: { text: string; added: string }[]; learned: { text: string; added: string }[] }
    const items = (l: { text: string; added: string }[], fenced = false) => (l.length ? l.map(x => (fenced ? `- ${x.added}:\n${x.text}` : `- ${x.text} (${x.added})`)).join('\n') : '- none') // fenced: laki_memory's learned (S67)
    text = `# Memory of ${id}\n\n## Yours (follow these)\n${items(r.yours)}\n\n## Learned by agents\n${items(r.learned, true)}`
  }
  return { contents: [{ uri: String(uri), mimeType: what === 'diff' ? 'text/x-diff' : 'text/markdown', text }] }
}

// ---------- live: tools/list_changed as the extensions' tools change, notifications/resources/updated as a subscribed
// workspace's plan or diff does. Subscribed: the daemon's viewTick, long-polled (a number that moves as the view may have:
// core.ts viewWait), then the view, 250 ms at least between looks; laki mcp has no event socket of its own (one would
// count as a window's: asks, sleep and Done decide by them). A5: the extensions' tools by viewTick on 'tools' (watch: a
// number that moves only as they do), so no look in between; a trusted client's scopes when the wait ends (20 s). On a
// daemon without viewTick, and while none runs (never one started for it): a look every WATCH_MS.
// A diff by its stat (lines, files, dirty, ahead) and the stat's fp, a mark of its content (files.ts statOf): an edit that
// keeps every number is told too. ponytail: a diff only of a workspace the daemon keeps a stat for (one on screen, or all
// with Settings' diff sizes), as often as its scan (10 s)
const WATCH_MS = Number(process.env.LAKI_MCP_WATCH_MS) || 5000
const subs = new Map<string, string | undefined>() // a subscribed uri → what it was at the last look
let extWas: string | undefined
const extKey = async () => [...extNames(client ? [] : await extTools(Promise.resolve(true))).keys()].sort().join(' ') // look's: it has just answered (a second ping too slow would say no tools)
// A72: the shared board by its version (a set moves the view's tick), never the diff's numbers
const markOf = async (v: View, id: string, what: string) => what === 'shared' ? String(((await toolRun('laki_shared', { ws: id, op: 'list' })) as { version: number }).version) : (what === 'plan' ? planMd(v.tabs.filter(t => t.workspace === id)) : JSON.stringify((({ conflicts: _, ...s }) => s)(v.workspaces.find(w => w.id === id)?.stat ?? ({} as never))))
let looking = false
let ticks: boolean | undefined // the daemon answers viewTick: true while follow() runs on it, false on one without it
// true: it looked. One that couldn't (the daemon too busy to answer the ping in its 1.5 s, gone) is taken again by who
// asked: the tick that said something changed comes once
async function look(send: (o: object) => void, ext = true): Promise<boolean> {
  if (looking || !(await live())) return false
  looking = true
  try {
    if (client) await scopes.get() // its scopes, once ttl's gone: tools/list_changed when they moved
    if (ext) {
      const k = await extKey()
      if (extWas !== undefined && k !== extWas) changed()
      extWas = k
    }
    if (!subs.size || (ext && ticks)) return true
    const v = await viewOf()
    for (const [uri, was] of subs) {
      const [, , id, what] = RES.exec(uri)!
      const now = await markOf(v, id, what).catch(() => was)
      if (was !== undefined && now !== was) send({ method: 'notifications/resources/updated', params: { uri } })
      subs.set(uri, now)
    }
    return true
  } catch {
    return false // the daemon gone meanwhile
  } finally {
    looking = false
  }
}
const nap = (ms: number) => new Promise(ok => setTimeout(ok, ms).unref())
let following = false
async function follow() {
  if (following || ticks === false) return
  following = true
  let seq = -1 // none yet, or lost: the first answer is looked at too (what changed while the daemon didn't answer)
  try {
    while (subs.size) {
      let r: { seq: number }
      try {
        if (!(await live())) throw new Error('no daemon')
        r = await own<{ seq: number }>('viewTick', { after: seq, wait: 20 }, 30000)
        ticks = true
      } catch (e) {
        ticks = (e as Error).message === 'unknown method viewTick' ? false : undefined // an older daemon: the looks every WATCH_MS
        if (ticks === false) return
        seq = -1
        await nap(WATCH_MS)
        continue
      }
      if (r.seq === seq) continue
      while (looking) await nap(50)
      const ok = await look(out, false)
      if (ok) seq = r.seq // else asked from the old one: it answers at once, and is looked at again
      await nap(ok ? 250 : WATCH_MS) // 4 looks a second at most while agents work
    }
  } finally {
    following = false
    if (ticks) ticks = undefined
  }
}
async function watch(send: (o: object) => void) {
  let seq = -1
  for (;;) {
    let r: { seq: number } | undefined
    try {
      if (await live()) r = await own<{ seq: number }>('viewTick', { after: seq, wait: 20, on: 'tools' }, 30000)
    } catch (e) {
      if ((e as Error).message === 'unknown method viewTick') return void setInterval(() => void look(send), WATCH_MS).unref() // an older daemon
    }
    if (!r) {
      seq = -1 // none running, or it restarted: its numbers start again
      await look(send)
      await nap(WATCH_MS)
    } else if (r.seq !== seq) {
      while (looking) await nap(50)
      const ok = await look(send) // the first: what it has now (tools/list's may be older)
      if (ok) seq = r.seq // else again, as in follow
      await nap(ok ? 250 : WATCH_MS)
    } else if (client) await scopes.get().catch(() => {}) // the wait ended: its scopes, once their ttl's gone
  }
}
// A28: the subscribed specs and artifacts: files the view says nothing of, so their times by a look every WATCH_MS while
// one is subscribed to; several saves between two looks are one update. A look that fails (its workspace gone) says
// nothing, and the others go on
const files = new Map<string, { r: FileRes; was?: string }>()
let polling = false
async function marksOf(all: FileRes[]) {
  const by = new Map<string, Map<string, string> | undefined>()
  for (const { what, id } of all) {
    const k = `${what}/${id}`
    if (!by.has(k)) by.set(k, await (async () => new Map(what === 'spec' ? (await own<Spec[]>('planList', { project: id })).sort((a, b) => (a.kind > b.kind ? 1 : -1)).map(s => [s.slug, `${s.at}`]) : (await own<{ files: Art[] }>('artifactsFor', { ws: id })).files.map(a => [a.path, `${a.at}:${a.size}`])))().catch(() => undefined))
  }
  return (r: FileRes) => (m => m && (m.get(r.name) ?? 'gone'))(by.get(`${r.what}/${r.id}`))
}
async function pollFiles() {
  if (polling) return
  polling = true
  try {
    while (files.size) {
      await nap(WATCH_MS)
      const at = [...files]
      const mark = await (async () => ((await live()) && at.length ? marksOf(at.map(([, f]) => f.r)) : undefined))().catch(() => undefined)
      if (!mark) continue
      for (const [uri, f] of at) {
        const now = mark(f.r)
        if (now === undefined || files.get(uri) !== f) continue // not read, or let go of meanwhile
        if (f.was !== undefined && f.was !== now) out({ method: 'notifications/resources/updated', params: { uri } })
        f.was = now
      }
    }
  } finally {
    polling = false
  }
}
// A5: completion/complete: a template's {id} (the workspaces and projects resources/list has), a prompt template's
// arguments from the view ({{project}}, {{workspace}}, {{branch}}, {{base}}: the caller's first), 100 at most
async function complete(p: { ref?: { type?: string; uri?: string; name?: string }; argument?: { name?: string; value?: string }; context?: { arguments?: Record<string, string> } } = {}) {
  const typed = String(p.argument?.value ?? '').toLowerCase()
  const out = (all: (string | undefined)[]) => (l => ({ completion: { values: l.slice(0, 100), total: l.length, hasMore: l.length > 100 } }))([...new Set(all.filter((x): x is string => !!x && x.toLowerCase().startsWith(typed)))])
  if (!(await live())) return out([])
  const v = await viewOf()
  const me = process.env.LAKI_WORKSPACE
  const mine = v.workspaces.find(w => w.id === me)
  const list = v.workspaces.filter(w => !w.archived && (me ? w.id === me : true))
  const name = p.argument?.name
  if (p.ref?.type === 'ref/resource') {
    const id = p.context?.arguments?.id // what the client filled in before (MCP 2025-06-18)
    if (name === 'slug' && (await fileMay('spec'))) return out((await Promise.all([...new Set(list.map(w => w.project))].filter(x => !id || x === id).map(specsOf))).flat().map(s => s.slug))
    if (name === 'name' && (await fileMay('artifact'))) return out((await Promise.all(list.filter(w => w.artifacts && (!id || w.id === id)).map(w => artsOf(w.id)))).flat().filter(a => TEXT.test(a.path)).map(a => a.path))
    if (name !== 'id') return out([])
    if (/^laki:\/\/project\//.test(String(p.ref.uri))) return out([...new Set(list.map(w => w.project))])
    return out(list.map(w => w.id))
  }
  if (p.ref?.type !== 'ref/prompt') throw new Error('ref: ref/resource or ref/prompt')
  const ws = mine ? [mine, ...list.filter(w => w !== mine)] : list
  const proj = (id: string) => v.projects.find(x => x.id === id)
  return out(name === 'project' ? ws.map(w => proj(w.project)?.name) : name === 'workspace' ? ws.map(w => w.name ?? w.id) : name === 'branch' ? ws.map(w => w.branch) : name === 'base' ? ws.map(w => w.base) : [])
}
async function subscribe(uri: unknown, on: boolean) {
  const u = String(uri ?? '')
  const r = fileRes(u)
  if (r) {
    if (!on) return void files.delete(u)
    if (files.has(u)) return
    if (await live()) await readFileRes(r) // one it can't read: refused, as the read is
    files.set(u, { r, ...((await live()) && { was: (await marksOf([r]))(r) }) })
    return void pollFiles()
  }
  const m = RES.exec(u)
  if (!m || m[1] !== 'ws' || m[3] === 'memory') throw new Error(`no updates for ${u}: laki://ws/<id>/diff, laki://ws/<id>/plan, laki://ws/<id>/artifact/<name> or laki://project/<id>/spec/<slug>`)
  if (!on) return void subs.delete(u)
  if (subs.has(u)) return
  if (!(await wsMay(m[3]))) throw new Error(NOT_ITS)
  const v = (await live()) ? await viewOf() : undefined
  if (v && !v.workspaces.some(w => w.id === m[2])) throw new Error(`no workspace ${m[2]}`) // one it can't see either
  subs.set(u, v && (await markOf(v, m[2], m[3]))) // as it is now: a change from here on
  void follow()
}

async function answer(m: any): Promise<object | undefined> {
  switch (m.method) {
    case 'initialize':
      elicits = !!m.params?.capabilities?.elicitation
      return {
        protocolVersion: typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : '2025-06-18',
        capabilities: { tools: client ? {} : { listChanged: true }, ...(!process.env.LAKI_PERM_EXT && { resources: { subscribe: true }, prompts: {}, completions: {} }) },
        serverInfo: { name: 'laki', version: `api ${API}` },
        instructions: 'Laki runs coding agents side by side, each task in its own git worktree. Ask the user before scheduling tasks.',
      }
    case 'ping':
      return {}
    case 'tools/list': {
      // an extension's tool runs a command of the user's: not read only, maybe destructive (MCP's default), outside Laki
      const shown = listed() // the groups open now, before any wait: a laki_more read after this line opens its group after it
      const ext = extNames(client ? [] : await extTools())
      extWas = [...ext.keys()].sort().join(' ') // what this client has now: watch's next change from here
      return { tools: [...(await shown).map(({ run, max, title, does, world, asks, ...t }) => ({ ...t, ...mcpHints({ title, does: process.env.LAKI_AI === '1' && ASKS_ITSELF.has(t.name) ? 'write' : does, world }), ...(ALWAYS_LOAD.has(t.name) && { _meta: { 'antigravity/alwaysLoad': true } }) })), ...[...ext].map(([name, t]) => ({ name, description: `${t.name}: ${t.description}${t.agents ? `\n\n${t.agents}` : ''}`, inputSchema: t.input, ...mcpHints({ title: t.name, does: 'delete', world: true }) }))] }
    }
    case 'resources/list':
      return { resources: await resources() }
    case 'resources/templates/list':
      return {
        resourceTemplates: process.env.LAKI_PERM_EXT
          ? []
          : [
              { uriTemplate: 'laki://ws/{id}/diff', name: "a workspace's diff", description: 'Its changes against its base branch, cut at 200 KB', mimeType: 'text/x-diff' },
              { uriTemplate: 'laki://ws/{id}/plan', name: "a workspace's plan", description: "Its agents' to-do lists, live", mimeType: 'text/markdown' },
              ...((await wsMay('shared')) ? [{ uriTemplate: 'laki://ws/{id}/shared', name: "a workspace's shared facts", description: 'Its agents\' board (laki_shared)', mimeType: 'text/markdown' }] : []),
              { uriTemplate: 'laki://project/{id}/memory', name: "a project's memory", description: "The user's items and what agents learned", mimeType: 'text/markdown' },
              { uriTemplate: 'laki://project/{id}/spec/{slug}', name: 'a spec or brainstorm', description: 'Its README.md', mimeType: 'text/markdown' },
              { uriTemplate: 'laki://ws/{id}/artifact/{name}', name: "a workspace's artifact", description: 'A text file of its storage folder, by its path there (escaped), 256 KB at most' },
            ],
      }
    case 'resources/read':
      return readResource(m.params?.uri)
    case 'resources/subscribe':
    case 'resources/unsubscribe':
      if (process.env.LAKI_PERM_EXT) return undefined
      return subscribe(m.params?.uri, m.method === 'resources/subscribe').then(() => ({}))
    case 'prompts/list':
      return { prompts: (await live()) ? (await templates()).map(t => ({ name: t.name.trim(), description: `Prompt template: ${t.text.split('\n')[0].slice(0, 120)}`, arguments: promptArgs(t) })) : [] }
    case 'prompts/get': {
      await (daemon ??= ensureDaemon().catch(e => ((daemon = undefined), Promise.reject(e))))
      const t = (await templates()).find(x => x.name.trim() === String(m.params?.name ?? '').trim())
      if (!t) throw new Error(`no prompt template ${String(m.params?.name ?? '')}`)
      const args = (m.params?.arguments && typeof m.params.arguments === 'object' ? m.params.arguments : {}) as Record<string, unknown>
      const vars = Object.fromEntries(Object.entries(args).filter(([k, v]) => k !== 'prompt' && typeof v === 'string')) as Record<string, string>
      return { description: t.name.trim(), messages: [{ role: 'user', content: { type: 'text', text: templated(t, typeof args.prompt === 'string' ? args.prompt : '', vars) } }] }
    }
    case 'completion/complete':
      return process.env.LAKI_PERM_EXT ? undefined : complete(m.params)
    case 'tools/call':
      return toolCall(m.params)
  }
}

export function mcp(every = false) {
  all ||= every
  const send = (o: object) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n')
  out = send
  changed = () => send({ method: 'notifications/tools/list_changed' })
  if (!process.env.LAKI_PERM_EXT) void watch(send) // the extensions' tools, and subscribed resources without viewTick
  const busy = new Set<Promise<unknown>>()
  const going = new Map<unknown, AbortController>() // the requests being answered, by id
  const lines = createInterface({ input: process.stdin })
  lines.on('line', line => {
    if (!line.trim()) return
    let m: any
    try {
      m = JSON.parse(line)
    } catch {
      return send({ id: null, error: { code: -32700, message: 'parse error' } })
    }
    if (m.method === undefined && answers.has(m.id)) return answers.get(m.id)!(m) // the client's answer to an elicitation
    // a notification: nothing to say; cancelled: that request's calls aborted, and no answer to it (as MCP says)
    if (m.id === undefined || m.id === null) return void (m.method === 'notifications/cancelled' && going.get(m.params?.requestId)?.abort(new Error('cancelled by the client')))
    const stop = new AbortController()
    going.set(m.id, stop)
    const p = asked
      .run(stop.signal, () => answer(m))
      .then(
        result => stop.signal.aborted || send(result ? { id: m.id, result } : { id: m.id, error: { code: -32601, message: `no method ${m.method}` } }),
        e => stop.signal.aborted || send({ id: m.id, error: { code: -32603, message: String(e?.message ?? e) } }),
      )
      .finally(() => going.get(m.id) === stop && going.delete(m.id))
    busy.add(p)
    p.finally(() => busy.delete(p))
  })
  lines.on('close', () => Promise.all(busy).then(() => process.stdout.write('', () => process.exit(0)))) // the client hung up: answer what it asked, flushed
}
