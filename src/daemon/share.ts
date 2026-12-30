// A shared tab (remote.ts' shareStart, the app's Share live view): a view-only page anyone with its link opens, kept up to date. Here: what it
// shows, as Markdown (Copy, Download) and as the page. An agent's chat from its transcript (claude's, codex's): your
// prompts, its answers, its tool calls a line each; anything else (a shell, agy…): the terminal's text.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import type { AskSecret } from '../shared/ask.ts'
import { esc, imgsAsLinks, markdownHtml } from '../shared/markdown.ts'
import { planFrom, type TabPlan } from '../shared/todos.ts'
import { type CtxLast, type Found, type Goal, type Parts, type GoalState, HIDDEN, type Retry, type SaidShow, type SecretFound, type UsageWindow } from '../shared/types.ts'
import { costOf, guardPrice, partsAdd, partsOf, partsTokens, priceOf } from '../shared/prices.ts'
import { codexRateWindows } from './usage.ts'
import { maskSecrets, SECRETS } from '../shared/secrets.ts'

export type Said = { who: 'you' | 'agent' | 'tool' | 'screen' | 'new' | 'think'; text: string;
  mid?: true /* U132: typed into a running turn: it starts none */; took?: number /* think: how long it thought, ms */; kid?: Kid /* #2: a codex subagent's launch (its own tool line) */; found?: Found[]; shown?: SaidShow[] /* F39: its laki_show calls */; ids?: string[] /* C31, a tool run's in the Reader: each line's call id ('': none) */; bad?: number[] /* its lines whose call failed */; fail?: number; stopped?: true; at?: number; end?: number; cost?: number } // F6: at, end: its first and last line's time (the transcript's); cost: on a `you`, what the turn it started cost so far (claude's usage at API prices; none: a model with no price, codex) // fail: a run of tool calls', how many failed (claude's is_error: the Reader's Hide successful keeps that run); stopped: you stopped the turn there (Esc): a prompt of yours with it had no answer (the Reader's Edit and resend); new: the Reader's line where the tab's next chat (a /clear) begins (meters.ts chatRead)

// #2: a codex subagent (spawn_agent) on its launch's line in the parent's Reader: its thread (from the call's output,
// else meters.ts' kidsInto matches them in order), its task, its steps (each tool call: the newest KID_STEPS; more: how many
// before them), its report (its last answer) and how it ended (none: at work)
export type Kid = { id: string; task: string; steps: string[]; more?: number; report?: string; end?: 'done' | 'failed' | 'stopped' }
const KID_STEPS = 40
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const taskOf = (s: unknown) => String(s ?? '').trim().split('\n')[0].replace(/\s+/g, ' ').slice(0, 160)
// a codex subagent's rollout (its thread id): its first message is its task; task_started and task_complete bound each
// turn, turn_aborted is a stop (Esc, close_agent), an error event a failure
export function kidOf(id: string, jsonl: string): Kid {
  const said = chatOf('codex', jsonl)
  let end: Kid['end']
  let report: string | undefined
  for (const line of jsonl.split('\n')) {
    if (!line.includes('"event_msg"')) continue
    let j: { payload?: { type?: string; last_agent_message?: unknown } }
    try {
      j = JSON.parse(line)
    } catch {
      continue
    }
    const t = j?.payload?.type
    if (t === 'task_started') end = undefined
    else if (t === 'error') end = 'failed'
    else if (t === 'turn_aborted') end = 'stopped'
    else if (t === 'task_complete') (m => ((end = end === 'failed' && !m ? 'failed' : 'done'), m && (report = m)))(typeof j.payload!.last_agent_message === 'string' ? j.payload!.last_agent_message : '')
  }
  const steps = said.filter(x => x.who === 'tool').flatMap(x => x.text.split('\n'))
  report ??= said.findLast(x => x.who === 'agent')?.text
  return { id, task: taskOf(said.find(x => x.who === 'you')?.text), steps: steps.slice(-KID_STEPS), ...(steps.length > KID_STEPS && { more: steps.length - KID_STEPS }), ...(report && { report: report.slice(0, 4000) }), ...(end && { end }) }
}

// claude's: <its config>/projects/<the folder's>/<session>.jsonl; codex's: <its home>/sessions/y/m/d/rollout-…-<thread>.jsonl;
// pi's: <its agent folder>/sessions/--<the folder's>--/<time>_<session>.jsonl (piDir: PI_CODING_AGENT_DIR, else ~/.pi/agent)
export const piDir = (env: Record<string, string | undefined> = process.env) => (d => (d === '~' ? homedir() : d?.startsWith('~/') ? homedir() + d.slice(1) : d))(env.PI_CODING_AGENT_DIR) || join(homedir(), '.pi', 'agent')
export function transcriptOf(agent: string, dir: string, id: string): string | undefined {
  if (!/^[\w-]+$/.test(id)) return // an id, never a path
  try {
    if (agent === 'claude') return readdirSync(join(dir, 'projects')).map(d => join(dir, 'projects', d, `${id}.jsonl`)).find(f => existsSync(f))
    if (agent === 'codex') {
      const f = (readdirSync(join(dir, 'sessions'), { recursive: true }) as string[]).find(f => f.endsWith(`-${id}.jsonl`))
      return f && join(dir, 'sessions', f)
    }
    if (agent === 'pi')
      for (const d of readdirSync(join(dir, 'sessions'))) {
        const f = (() => { try { return readdirSync(join(dir, 'sessions', d)).find(f => f.endsWith(`_${id}.jsonl`)) } catch { return undefined } })()
        if (f) return join(dir, 'sessions', d, f)
      }
  } catch {}
}

// what the agent adds to a prompt (context, a slash command's output), not what you typed
// claude's word that you stopped its turn (Esc), codex's: marks what came before (stopped), never said as yours
const STOPPED = /^\s*(\[Request interrupted by user|<turn_aborted>)/
const NOISE = /^\s*(<(command-|local-command|system-reminder|environment_context|user_instructions|permissions|turn_aborted|user_memory|task-notification|agent-message)|# AGENTS\.md instructions)/ // task-notification, agent-message: claude's word that a background task or subagent ended
const args = (a: unknown) => {
  if (typeof a !== 'string') return a
  try {
    return JSON.parse(a)
  } catch {
    return a
  }
}
// a tool call in a line: its name and what it ran or read
function toolLine(name: string, input: unknown) {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const patch = typeof input === 'string' && [...input.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)].map(m => m[1]) // codex's apply_patch
  const what = patch && patch.length ? patch.join(', ') : (i.command ?? i.cmd ?? i.skill ?? i.file_path ?? i.path ?? i.pattern ?? i.url ?? i.query ?? i.description ?? (typeof input === 'string' ? input : ''))
  const s = (Array.isArray(what) ? what.join(' ') : String(what)).replace(/\s+/g, ' ').trim()
  return `${name}${s ? `: ${s.length > 160 ? `${s.slice(0, 159)}…` : s}` : ''}`
}

// a transcript (JSON lines) as what was said, in order, onto out (what its earlier lines said); an agent's answers
// and tool calls in a row are one each
// calls: a claude chat's MCP tool calls (mcp__<server>__<tool>), each with the said line it's in (at) and, once it
// came, its result: the Reader's MCP Apps (mcpApps.ts). ids: a claude chat's every tool call, the said line it's in: a
// result that failed counts on it (fail)
export type McpCall = { id: string; server: string; tool: string; input: unknown; at: number; result?: unknown; error?: boolean }
// a transcript's line as JSON.parse gives it (claude's, codex's, pi's): what chatOf and bgOf read, each field checked
// where it's used
type Part = { type?: string; text?: string; thinking?: unknown; id?: string; name?: string; input?: Record<string, unknown>; tool_use_id?: string; is_error?: boolean; content?: unknown; arguments?: unknown }
type Line = { type?: string; attachment?: { type?: string; prompt?: unknown; commandMode?: string }; timestamp?: string; isSidechain?: boolean; isMeta?: boolean; content?: unknown; toolUseResult?: unknown; message?: { id?: string; model?: string; role?: string; usage?: Record<string, number>; content?: unknown; toolCallId?: unknown; isError?: boolean }; payload?: { type?: string; message?: unknown; name?: string; arguments?: unknown; input?: unknown; action?: unknown; call_id?: unknown; output?: unknown } }
const partsIn = (c: unknown): Part[] => (typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : [])
// F39: a laki_show call (claude's mcp__laki__laki_show, codex's) as the Reader's card has it, and its result onto it once it
// comes: what you picked or sent, a secret's shape masked. ponytail: MCP's alone; `laki show --view` in a shell is a step
const showing = new WeakMap<Said[], Map<string, SaidShow>>()
const SHOW_TOOL = /(?:^|__|\.)laki_(?:show|popup)$/
const UNSEEN = new RegExp(HIDDEN.source, 'gu')
const oneLine = (v: unknown, n: number) => (s => (s.length > n ? `${s.slice(0, n - 1)}…` : s))((typeof v === 'string' ? v : JSON.stringify(v) ?? '').replace(UNSEEN, ' ').replace(/\s+/g, ' ').trim())
export function showOf(input: unknown): SaidShow {
  const i = (input && typeof input === 'object' ? input : {}) as { title?: unknown; files?: unknown }
  const files = (Array.isArray(i.files) ? i.files : [i.files]).filter((f): f is string => typeof f === 'string' && !!f.trim()).slice(0, 12).map(f => oneLine(f, 500))
  return { title: (i.title ? oneLine(i.title, 80) : '') || files.map(f => basename(f)).join(', ').slice(0, 80) || 'A window', files }
}
export function showEnds(s: SaidShow, result: string, failed: boolean) {
  const at = result.indexOf('{')
  let r: Record<string, unknown> = {}
  try {
    r = (JSON.parse(result.slice(at)) ?? {}) as Record<string, unknown>
  } catch {}
  if (failed || at < 0 || r.shown === false || typeof r.id !== 'string') return void (s.end = 'none')
  s.id = r.id.slice(0, 40)
  const said = r.choice !== undefined ? r.choice : r.values && typeof r.values === 'object' ? Object.entries(r.values).map(([k, v]) => `${k}: ${String(v)}`).join(', ') : r.action !== undefined ? [r.action, r.value ?? ''].map(x => oneLine(x, 200)).filter(Boolean).join(': ') : r.value
  if (said !== undefined) (s.answer = maskSecrets(oneLine(said, 300))), delete s.end
  else if (s.end !== 'none' && (r.closed || r.timedOut)) s.end = r.closed ? 'closed' : 'timedOut'
}
// its call, kept on the line it's in (out's last), till its result
const shows = (out: Said[], id: unknown, input: unknown) => {
  const s = showOf(input)
  if (input && typeof input === 'object' && (input as { id?: unknown }).id) s.end = 'none' // A46: a window changed or closed in place: its first call's card has it, till a change brings an answer
  ;(out.at(-1)!.shown ??= []).push(s)
  if (typeof id === 'string') (m => (showing.set(out, m), m.set(id, s)))(showing.get(out) ?? new Map<string, SaidShow>())
}
const shownEnds = (out: Said[], id: string, result: unknown, failed: boolean) => {
  const s = showing.get(out)?.get(id)
  if (!s) return
  showing.get(out)!.delete(id)
  showEnds(s, typeof result === 'string' ? result : Array.isArray(result) ? result.map(x => (typeof x?.text === 'string' ? x.text : '')).join('\n') : String((result as { content?: unknown } | undefined)?.content ?? ''), failed)
}

// #10: claude's WebSearch, Grep and Glob calls not answered yet, by the list they're in (chatOf reads a chat a chunk at a
// time): their line and step, for the results to go on (found)
const seeking = new WeakMap<Said[], Map<string, { at: number; step: number; kind: Found['kind'] }>>()
const FOUND_MAX = 30
// a search's results from claude's toolUseResult: WebSearch's { query, results: [{ content: [{ title, url }] }, text] };
// Grep's { mode, filenames, content } (content's path:line: lines: each file's first line and count; count's path:n);
// Glob's { filenames }. None found: nothing (the step's line says what it did)
export function foundOf(kind: Found['kind'], r: unknown): Omit<Found, 'step'> | undefined {
  const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>
  const cut = <T>(items: T[], more: object) => (items.length ? { kind, items: items.slice(0, FOUND_MAX), ...more, ...(items.length > FOUND_MAX && { more: items.length - FOUND_MAX }) } : undefined)
  if (kind === 'web') {
    const pages = (Array.isArray(o.results) ? o.results : []).flatMap(x => (x && typeof x === 'object' && Array.isArray(x.content) ? x.content : []))
    const items = pages.filter(c => c && typeof c.url === 'string' && /^https?:\/\//.test(c.url)).map(c => ({ title: String(c.title ?? '').slice(0, 200), url: String(c.url).slice(0, 2000) }))
    return cut(items, typeof o.query === 'string' ? { query: o.query.slice(0, 200) } : {})
  }
  const hits = new Map<string, { line?: number; n: number }>()
  const lines = typeof o.content === 'string' ? o.content.split('\n') : []
  if (o.mode === 'content') for (const l of lines) (m => m && (h => (h ? h.n++ : hits.set(m[1], { line: Number(m[2]), n: 1 })))(hits.get(m[1])))(/^(.+?):(\d+)[:-]/.exec(l))
  if (o.mode === 'count') for (const l of lines) (m => m && hits.set(m[1], { n: Number(m[2]) }))(/^(.+):(\d+)$/.exec(l))
  for (const f of Array.isArray(o.filenames) ? o.filenames : []) if (typeof f === 'string' && f && !hits.has(f)) hits.set(f, { n: 0 })
  return cut([...hits].map(([path, h]) => ({ path: path.slice(0, 1000), ...(h.line && { line: h.line }), ...(h.n && { n: h.n }) })), {})
}
// think: a chat's thinking too (claude's summaries: settings.thinking; A50: pi's thinking blocks, codex's reasoning
// summaries), a line of their own (who: think), for the Reader
// alone: everyone else's reading (sharing, search, the last answer) goes without them (sansThoughts)
const lineAt = new WeakMap<Said[], number>() // the time of the last line read onto a list: a thought's start
export function sansThoughts(said: Said[]): Said[] {
  if (said.some(x => x.ids)) said = said.map(({ ids: _i, bad: _b, ...x }) => x) // C31: the Reader's too
  if (!said.some(x => x.who === 'think')) return said
  const out: Said[] = []
  for (const x of said) {
    if (x.who === 'think') continue
    const l = out.at(-1)
    if (!l || l.who !== x.who || (x.who !== 'agent' && x.who !== 'tool') || l.kid || x.kid) {
      out.push(x)
      continue
    }
    // one run again, as chatOf makes them with no thought between (copies: the Reader's lines stay as they are)
    const steps = l.text.split('\n').length
    const fail = (l.fail ?? 0) + (x.fail ?? 0)
    const shown = [...(l.shown ?? []), ...(x.shown ?? [])]
    const found = [...(l.found ?? []), ...(x.found ?? []).map(f => ({ ...f, step: f.step + steps }))]
    out[out.length - 1] = { ...l, text: `${l.text}${x.who === 'tool' ? '\n' : '\n\n'}${x.text}`, ...((x.end ?? x.at) && { end: x.end ?? x.at }), ...(fail && { fail }), ...(found.length && { found }), ...(shown.length && { shown }), ...(x.stopped && { stopped: true as const }) }
  }
  return out
}
// the last turn's cost: what its message started and what came after each one typed into it (U132: mid)
export const turnCostOf = (said: Said[]) =>
  said.slice(Math.max(0, said.findLastIndex(x => x.who === 'you' && !x.mid))).reduce<number | undefined>((n, x) => (x.cost === undefined ? n : (n ?? 0) + x.cost), undefined)
export function chatOf(agent: string, jsonl: string, out: Said[] = [], calls?: Map<string, McpCall>, ids?: Map<string, number>, think = false): Said[] {
  let at: number | undefined // the line's time
  // a thought: from the line before it to its own (claude writes one as it ends); two in a row are one
  const thought = (t: unknown) => {
    const text = String(t ?? '').trim()
    if (!text) return // left out by the API: no summary was asked for
    const was = lineAt.get(out)
    const took = at && was && at > was ? at - was : 0
    const last = out.at(-1)
    if (last?.who === 'think') (last.text += `\n\n${text}`), (last.took = (last.took ?? 0) + took), at && (last.end = at)
    else out.push({ who: 'think', text, took, ...(at && { at }) })
  }
  const add = (who: Said['who'], t: unknown) => {
    const text = String(t ?? '').trim()
    if (who === 'you' && STOPPED.test(text)) return void (l => l && (l.stopped = true))(out.findLast(x => x.who !== 'think')) // stopped as it thought: the line before
    if (!text || (who === 'you' && NOISE.test(text))) return
    const last = out.at(-1)
    if (last && last.who === who && who !== 'you' && !last.kid) (last.text += (who === 'tool' ? '\n' : '\n\n') + text), at && (last.end = at)
    else out.push({ who, text, ...(at && { at }) })
  }
  // a tool call, a line of its run; for the Reader (think) with its id, whose output it opens (C31)
  const step = (t: string, id: unknown) => {
    add('tool', t)
    if (think) (out.at(-1)!.ids ??= []).push(typeof id === 'string' ? id : '')
  }
  const failed = (use: string) => {
    const l = out[ids?.get(use) ?? -1]
    if (!l) return
    l.fail = (l.fail ?? 0) + 1
    if (l.ids?.includes(use)) (l.bad ??= []).push(l.ids.indexOf(use))
  }
  // F6: a claude answer's usage, at API prices, onto the message that started its turn. An answer is a line per block,
  // each with its usage so far: the last one counts, by its id (ids' "$" keys: what was counted for it)
  const spent = (j: Line) => {
    const u = j.message?.usage
    const you = ids && u && j.message!.model !== '<synthetic>' ? out.findLast(x => x.who === 'you') : undefined
    const msg = j.message!
    const cost = you && costOf(msg.model, usageParts(msg.model, u ?? {}))
    if (!you || cost === undefined) return
    const key = '$' + (msg.id ?? '')
    you.cost = (you.cost ?? 0) + cost - (msg.id ? (ids!.get(key) ?? 0) : 0)
    if (msg.id) ids!.set(key, cost)
  }
  for (const line of jsonl.split('\n')) {
    let j: Line
    try {
      j = JSON.parse(line)
    } catch {
      continue
    }
    if (!j || typeof j !== 'object') continue
    at = (t => (Number.isFinite(t) ? t : undefined))(Date.parse(String(j.timestamp)))
    if (agent === 'claude') {
      if (j.isSidechain || j.isMeta) continue // a subagent's, or what Laki or a command added
      // U132: a message typed into a running turn: written as an attachment where the turn took it in, never as a user's line
      if (j.type === 'attachment' && j.attachment?.type === 'queued_command' && (j.attachment.commandMode ?? 'prompt') === 'prompt') {
        const n = out.length
        for (const x of partsIn(j.attachment.prompt)) add('you', x.type === 'image' ? '[an image]' : x.text)
        for (const x of out.slice(n)) x.mid = true
      }
      if (j.type !== 'user' && j.type !== 'assistant') continue
      if (j.type === 'assistant') spent(j)
      for (const x of partsIn(j.message?.content)) {
        if (j.type === 'user' && x.type === 'text') add('you', x.text)
        else if (j.type === 'user' && x.type === 'image') add('you', '[an image]')
        else if (j.type === 'assistant' && x.type === 'text') add('agent', x.text)
        else if (j.type === 'assistant' && x.type === 'thinking') think && thought(x.thinking)
        else if (j.type === 'assistant' && x.type === 'tool_use') {
          step(toolLine(String(x.name), x.input), x.id)
          if (ids && typeof x.id === 'string') ids.set(x.id, out.length - 1)
          if (SHOW_TOOL.test(String(x.name)) && out.at(-1)?.who === 'tool') shows(out, x.id, x.input)
          if (typeof x.id === 'string' && (x.name === 'WebSearch' || x.name === 'Grep' || x.name === 'Glob') && out.at(-1)?.who === 'tool')
            (s => (seeking.set(out, s), s.set(x.id as string, { at: out.length - 1, step: out.at(-1)!.text.split('\n').length - 1, kind: x.name === 'WebSearch' ? 'web' : 'files' })))(seeking.get(out) ?? new Map())
          const m = calls && typeof x.id === 'string' && /^mcp__(.+?)__(.+)$/.exec(String(x.name))
          if (m && typeof x.id === 'string') calls!.set(x.id, { id: x.id, server: m[1], tool: m[2], input: x.input ?? {}, at: out.length - 1 })
        } else if (j.type === 'user' && x.type === 'tool_result') {
          const use = String(x.tool_use_id)
          shownEnds(out, use, x.content, !!x.is_error)
          if (x.is_error) failed(use)
          const sk = seeking.get(out)?.get(use)
          if (sk) seeking.get(out)!.delete(use), (f => f && out[sk.at] && (out[sk.at].found ??= []).push({ step: sk.step, ...f }))(x.is_error ? undefined : foundOf(sk.kind, j.toolUseResult))
          if (!calls?.has(use)) continue
          const c = calls.get(use)!
          const r = j.toolUseResult as { structuredContent?: unknown } | undefined
          // what the app is told (ui/notifications/tool-result): its content blocks, and structuredContent when claude kept it
          c.result = { content: typeof x.content === 'string' ? [{ type: 'text', text: x.content }] : Array.isArray(x.content) ? x.content : [], ...(r && typeof r === 'object' && !Array.isArray(r) && r.structuredContent ? { structuredContent: r.structuredContent } : {}) }
          if (x.is_error) c.error = true
        }
      }
    } else if (agent === 'pi') {
      // pi's session file: a message entry each (user, assistant: text, thinking, toolCall; toolResult: isError on its
      // call), the rest (its model, thinking level, compaction) not said. Its tools by name as a claude's are (Bash, Read)
      const m = j.type === 'message' ? j.message : undefined
      const parts = partsIn(m?.content)
      if (m?.role === 'toolResult') {
        if (m.isError) failed(String(m.toolCallId))
      } else
        for (const x of parts) {
          if (m?.role === 'user' && x?.type === 'text') add('you', x.text)
          else if (m?.role === 'user' && x?.type === 'image') add('you', '[an image]')
          else if (m?.role === 'assistant' && x?.type === 'text') add('agent', x.text)
          else if (m?.role === 'assistant' && x?.type === 'thinking') think && thought(x.thinking)
          else if (m?.role === 'assistant' && x?.type === 'toolCall') {
            step(toolLine(String(x.name ?? 'tool').replace(/^\w/, ch => ch.toUpperCase()), x.arguments), x.id)
            if (ids && typeof x.id === 'string') ids.set(x.id, out.length - 1)
          }
        }
    } else {
      // ponytail: codex's event messages (what its own UI shows); a codex too old to write them shows tool calls only
      const p = j.payload
      if (j.type === 'event_msg' && p?.type === 'user_message') add('you', p.message)
      else if (j.type === 'event_msg' && p?.type === 'agent_message') add('agent', p.message)
      else if (j.type === 'event_msg' && p?.type === 'agent_reasoning') think && thought((p as { text?: unknown }).text) // its reasoning's summary, as its UI shows it (response_item's reasoning holds the same, and encrypted)
      else if (j.type === 'response_item' && p?.type === 'function_call' && p.name === 'spawn_agent') {
        // #2: a subagent's launch, a line of its own (kidsInto puts its thread's steps and report on it); its call's
        // output names the thread
        const a = (o => (o && typeof o === 'object' ? o : {}))(args(p.arguments)) as Record<string, unknown>
        const task = taskOf(a.message ?? a.task_name ?? a.prompt ?? a.agent_type)
        out.push({ who: 'tool', text: `Subagent: ${task || 'a task'}`, kid: { id: '', task, steps: [] }, ...(at && { at }) })
        if (ids && typeof p.call_id === 'string') ids.set(p.call_id, out.length - 1)
      } else if (j.type === 'response_item' && p?.type === 'function_call_output' && typeof p.call_id === 'string' && ids?.has(p.call_id)) {
        shownEnds(out, p.call_id, p.output, false)
        const k = out[ids.get(p.call_id)!]?.kid
        const id = UUID.exec(typeof p.output === 'string' ? p.output : JSON.stringify(p.output ?? ''))?.[0]
        if (k && !k.id && id) k.id = id.toLowerCase()
      } else if (j.type === 'response_item' && p && ['function_call', 'custom_tool_call', 'local_shell_call'].includes(p.type ?? '')) {
        step(toolLine(p.name ?? 'shell', args(p.arguments ?? p.input ?? p.action)), p.call_id)
        if (SHOW_TOOL.test(String(p.name)) && out.at(-1)?.who === 'tool') shows(out, p.call_id, args(p.arguments ?? p.input))
        if (SHOW_TOOL.test(String(p.name)) && ids && typeof p.call_id === 'string') ids.set(p.call_id, out.length - 1)
      }
    }
    if (think && at) lineAt.set(out, at)
  }
  return out
}

// What a claude chat started and still runs (the Reader's chips over its box): its subagents (Agent or Task: running
// until their result, or a background one's task-notification) and background shells (Bash run_in_background: from its
// ID until a task-notification, KillShell or TaskStop ends it), each with the file its output goes to once it's said.
// Read on with its transcript (meters.ts chatRead), onto bg; wait: background shells' calls, until their result says
// their ID. ponytail: claude only; one whose end isn't in the transcript (claude quit) stays until the chat is read anew
export type BgTask = { id: string; kind: 'agent' | 'shell'; name: string; out?: string; cmd?: string } // cmd: a shell's command
// done: how many ended, the newest DONE_KEPT of them, when the last one did (its line's time: the status bar's Background
// card)
export type BgRead = { bg: Map<string, BgTask>; wait: Map<string, { name: string; cmd?: string }>; done?: { n: number; last: BgTask[]; at?: number } }
const DONE_KEPT = 5
const ENDED = /^(completed?|done|failed|killed|stopped|cancell?ed|error|timed?[_ ]?out)$/i
export function bgOf(jsonl: string, r: BgRead): BgRead {
  let at: number | undefined // the line's time
  const end = (id: string) => {
    const t = r.bg.get(id)
    if (!t || !r.bg.delete(id) || !r.done) return
    r.done.n++
    r.done.last = [t, ...r.done.last].slice(0, DONE_KEPT)
    r.done.at = at
  }
  const ended = (text: string) => {
    for (const n of text.split('<task-notification>').slice(1)) {
      const tag = (k: string) => new RegExp(`<${k}>\\s*([^<]*?)\\s*</${k}>`).exec(n)?.[1]
      if (tag('status') && !ENDED.test(tag('status')!)) continue
      for (const id of [tag('task-id'), tag('tool-use-id')]) if (id) end(id)
    }
  }
  for (const line of jsonl.split('\n')) {
    if (!line.includes('tool_use') && !line.includes('task-notification')) continue // most lines: not parsed
    let j: Line
    try {
      j = JSON.parse(line)
    } catch {
      continue
    }
    if (!j || typeof j !== 'object' || j.isSidechain) continue // a subagent's own calls
    at = (t => (Number.isFinite(t) ? t : undefined))(Date.parse(String(j.timestamp)))
    if (j.type === 'queue-operation' && typeof j.content === 'string') ended(j.content)
    for (const x of partsIn(j.message?.content)) {
      if (j.type === 'user' && x.type === 'text' && typeof x.text === 'string') ended(x.text)
      else if (j.type === 'assistant' && x.type === 'tool_use' && typeof x.id === 'string') {
        const i = x.input ?? {}
        const name = String(i.description || i.subagent_type || i.command || x.name).replace(/\s+/g, ' ').trim().slice(0, 80)
        if (x.name === 'Agent' || x.name === 'Task') r.bg.set(x.id, { id: x.id, kind: 'agent', name })
        else if (x.name === 'Bash' && i.run_in_background === true) r.wait.set(x.id, { name, ...(typeof i.command === 'string' && { cmd: i.command.replace(/\s+/g, ' ').trim().slice(0, 200) }) })
        else if (x.name === 'KillShell' || x.name === 'KillBash' || x.name === 'TaskStop') end(String(i.shell_id ?? i.task_id ?? i.id ?? ''))
      } else if (j.type === 'user' && x.type === 'tool_result' && typeof x.tool_use_id === 'string') {
        const res = (j.toolUseResult && typeof j.toolUseResult === 'object' ? j.toolUseResult : {}) as Record<string, unknown>
        const said = typeof x.content === 'string' ? x.content : partsIn(x.content).map(y => y?.text ?? '').join('\n')
        const a = r.bg.get(x.tool_use_id)
        if (a) {
          // a subagent's result: it's done, or (a background one) it runs on under its own id
          if (res.isAsync && typeof res.agentId === 'string') r.bg.delete(x.tool_use_id), r.bg.set(res.agentId, { ...a, id: res.agentId, ...(typeof res.outputFile === 'string' && { out: res.outputFile }) })
          else end(x.tool_use_id)
        }
        const shell = r.wait.get(x.tool_use_id)
        if (shell !== undefined) {
          r.wait.delete(x.tool_use_id)
          const id = typeof res.backgroundTaskId === 'string' ? res.backgroundTaskId : /with ID:\s*([\w-]+)/.exec(said)?.[1]
          const out = /written to:\s*(\S+?\.output)\b/.exec(said)?.[1]
          if (id && !x.is_error) r.bg.set(id, { id, kind: 'shell', ...shell, ...(out && { out }) })
        }
      }
    }
  }
  return r
}

// what a chat used, from its transcript read on (meters.ts; onto m, what its earlier lines said): used, what its
// context holds now (claude: the last answer's prompt, its cache's too; codex: its last token_count's) of max (codex's
// window; claude's transcript doesn't say), the tokens it took so far (input, output, cache writes and reads) as parts by
// each answer's model (by: types.ts partsOf; meterCost prices them now) and each day's of them (days: this Mac's day, the
// Usage page's and Today's, meters.ts' usage-days.json). owns: an answer's key (answerKey: claude's message id and
// request id, codex's token_count: its totals and limits), its day, model and parts (the largest of each so far), true
// when this chat counts it (meters.ts' ledger: the first chat to report it owns it and counts it there, once; a forked or
// resumed chat's copied lines are another's)
type Spent = { p: Parts; day: string; model: string; side?: boolean }
export type ByModel = Record<string, Parts> // a day's, by the model that answered
export type Owns = (key: string, day: string, model: string, p: Parts) => boolean
// one answer as a reader found it, for meters.ts' ledger: the chat it's in (its session id), its key (answerKey), this
// Mac's day, the model, its parts (priced by costOf) or the agent's own count (own: Grok's and OpenCode's price; none:
// tokens only), and the folder it ran in (cwd: the machine scan's, where a chat outside Laki shows)
export type UseRec = { chat: string; agent: string; key: string; day: string; model: string; p?: Parts; own?: { tokens: number; cost?: number }; cwd?: string }
// part by part the larger of two readings of one answer
export const partsMax = (a: Parts, b: Parts): Parts => { const out = { ...a }; for (const [k, v] of Object.entries(b)) if (v > (out[k] ?? 0)) out[k] = v; return out }
export type Meter = { cut?: true /* R251: a file over meters.ts' SHARE_READ, begun in its middle */; limits?: { windows: UsageWindow[]; at: number } /* R4: codex's rate_limits, its last */; used?: number; side?: ByModel /* C23: by's part that subagents' lines in this file are (isSidechain) */; last?: CtxLast /* its last answer: when, by which model, whether it wrote the hour's cache (C4: Cache went cold) */; max?: number; model?: string; tokens: number; by: ByModel; days?: Record<string, ByModel>; seen?: Map<string, Spent>; total?: Record<string, number>; plan?: TabPlan; retry?: Retry; skills?: SkillUse[]; goal?: Goal } // goal (A1): its /goal, the last said (goalIn); skills (B7): the skills the chat loaded, in that order (skillsIn); retry: claude's last API error it waits out (api_error), until an answer comes; seen: what claude's last 50 messages counted, by id; total: codex's last running totals; plan: codex's update_plan (claude's comes by its hooks)
// claude's usage as parts: its cache writes split by how long they're kept (cache_creation's ephemeral_1h_input_tokens:
// an hour, the rest 5 minutes; no split said: all 5 minutes), fast mode by usage.speed
export function usageParts(model: string | undefined, u: Record<string, any>): Parts {
  const w = num(u.cache_creation_input_tokens) ?? 0
  const w1 = Math.min(w, num(u.cache_creation?.ephemeral_1h_input_tokens) ?? 0)
  return partsOf(model, { in: num(u.input_tokens), out: num(u.output_tokens), w5: w - w1, w1, rd: num(u.cache_read_input_tokens) }, u.speed === 'fast')
}
// C23: how much of an answer's input came from the cache; none: its usage doesn't say
const cachedOf = (read: unknown, all: number) => (num(read) !== undefined && all > 0 ? { cached: num(read)! / all } : {})
export const answerKey = (a: string, b?: string) => createHash('sha256').update(b ? `${a}\0${b}` : a).digest('base64url').slice(0, 11) // 11 characters: 66 bits
// parts by model at today's prices: what the priced cost, the tokens of each model with no price (none) and their dollars
// as a cap counts them (guess: guardPrice's)
// guess: over its cost, 0 for one priced whole; R166: a fast answer's second half, where the model has no fast rate
export const guessOf = (model: string, p: Parts) => costOf(model, p, guardPrice(model))! - (costOf(model, p) ?? 0)
export function meterCost(by: ByModel) {
  let cost = 0
  let guess = 0
  let priced = false
  const none: Record<string, number> = {}
  for (const [model, p] of Object.entries(by)) {
    const c = costOf(model, p)
    guess += guessOf(model, p)
    if (c === undefined) none[model] = (none[model] ?? 0) + partsTokens(p)
    else (cost += c), (priced = true)
  }
  return { cost, priced, none, guess }
}
// B7: a skill the chat loaded: its name, its folder once the transcript says it (claude's "Base directory for this
// skill:" line, or the SKILL.md a tool read)
export type SkillUse = { name: string; path?: string }
const SKILL_MD = /((?:~|\/)[^\s"'`]*\/([^/\s"'`]+))\/SKILL\.md\b/
const SKILLS_MAX = 50
// claude: its Skill tool's calls ({ skill }), the message that loads one (its base directory) and a SKILL.md read with
// Read; codex: a SKILL.md its shell read (codex loads a skill so). The main chat's only, not a subagent's
type SkillLine = { isSidechain?: boolean; type?: string; message?: { content?: unknown }; payload?: { type?: string; arguments?: unknown; input?: unknown; action?: unknown } }
type SkillPart = { type?: string; name?: string; input?: { skill?: unknown; file_path?: unknown }; text?: unknown }
function skillsIn(agent: string, j: SkillLine, m: Meter) {
  const seen = (m.skills ??= [])
  const add = (name: string, path?: string) => {
    if (!name || name.length > 120) return
    const had = seen.find(x => x.name === name)
    if (had) return void (path && !had.path && (had.path = path))
    if (seen.length < SKILLS_MAX) seen.push({ name, ...(path && { path }) })
  }
  if (agent === 'claude') {
    if (j.isSidechain) return
    const c = j.message?.content
    for (const x of (typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : []) as SkillPart[]) {
      if (j.type === 'assistant' && x?.type === 'tool_use') {
        if (x.name === 'Skill' && typeof x.input?.skill === 'string') add(x.input.skill.trim())
        else if (x.name === 'Read' && typeof x.input?.file_path === 'string') (f => f && add(f[2], f[1]))(SKILL_MD.exec(x.input.file_path))
      } else if (j.type === 'user' && x?.type === 'text' && typeof x.text === 'string') {
        const d = /^Base directory for this skill: (\S[^\n]*)/m.exec(x.text)?.[1]?.trim()
        if (!d) continue
        const base = d.replace(/\/+$/, '').split('/').pop()!
        const named = seen.findLast(s => !s.path && (s.name === base || s.name.endsWith(`:${base}`)))
        named ? (named.path = d) : add(base, d)
      }
    }
  } else {
    const p = j.payload
    if (!p || j.type !== 'response_item' || !['function_call', 'custom_tool_call', 'local_shell_call'].includes(p.type ?? '')) return
    const a = p.arguments ?? p.input ?? p.action ?? ''
    const f = SKILL_MD.exec(typeof a === 'string' ? a : JSON.stringify(a))
    if (f) add(f[2], f[1])
  }
}
// A1: a /goal's state from its transcript: claude's goal_status attachments (a sentinel as it's set or cleared, met or
// not at each check, failed when it can't be), codex's thread_goal_updated (its status; none: cleared)
const CODEX_GOAL: Record<string, GoalState> = { active: 'working', paused: 'paused', budgetlimited: 'budget', usagelimited: 'limit', blocked: 'blocked', complete: 'reached', completed: 'reached' }
type GoalLine = { type?: string; isSidechain?: boolean; timestamp?: string; attachment?: { type?: string; met?: boolean; failed?: boolean; sentinel?: boolean; condition?: unknown }; payload?: { type?: string; goal?: { objective?: unknown; status?: unknown } | null; objective?: unknown; status?: unknown } }
function goalIn(agent: string, j: GoalLine, m: Meter, now: number) {
  const at = Date.parse(j.timestamp ?? '') || now
  if (agent === 'claude') {
    const a = j.attachment
    if (j.type !== 'attachment' || a?.type !== 'goal_status' || j.isSidechain) return
    const text = String(a.condition ?? '').trim().slice(0, 300)
    m.goal = a.met ? (a.sentinel ? undefined : { text, state: 'reached', at }) : { text, state: a.failed ? 'failed' : 'working', at }
  } else if (j.type === 'event_msg' && j.payload?.type === 'thread_goal_updated') {
    const p = j.payload
    const g = 'goal' in p ? p.goal : p.objective !== undefined ? p : undefined
    m.goal = g ? { text: String(g.objective ?? '').trim().slice(0, 300), state: CODEX_GOAL[String(g.status ?? 'active').toLowerCase().replace(/_/g, '')] ?? 'working', at } : undefined
  }
}
export const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)
export const dayOf = (t: number) => (d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`)(new Date(t))
export const meterNew = (): Meter => ({ tokens: 0, by: {} })
export function meterOf(agent: string, jsonl: string, m: Meter, now = Date.now(), owns?: Owns): Meter {
  if (agent === 'pi') return piMeter(jsonl, m, now, owns)
  const add = (s: Spent, by = 1) => {
    m.tokens += by * partsTokens(s.p)
    partsAdd((m.by[s.model] ??= {}), s.p, by)
    if (s.side) partsAdd(((m.side ??= {})[s.model] ??= {}), s.p, by)
    partsAdd(((m.days ??= {})[s.day] ??= {})[s.model] ??= {}, s.p, by)
  }
  for (const line of jsonl.split('\n')) {
    const skill = line.includes('SKILL.md') || line.includes('"Skill"') || line.includes('Base directory for this skill')
    const goal = line.includes(agent === 'claude' ? '"goal_status"' : '"thread_goal_updated"')
    if (!skill && !goal && !line.includes(agent === 'claude' ? '"usage"' : 'token_count') && !line.includes('"turn_context"') && (agent === 'claude' ? !line.includes('"api_error"') : !/"update_plan"|"user_message"/.test(line))) continue // most lines: not parsed
    let j: any
    try {
      j = JSON.parse(line)
    } catch {
      continue
    }
    const at = dayOf(Date.parse(j.timestamp) || now)
    if (skill) skillsIn(agent, j, m)
    if (goal) goalIn(agent, j, m, now)
    if (agent === 'claude') {
      if (j.type === 'system' && j.subtype === 'api_error' && !j.isSidechain) {
        const at = Date.parse(j.timestamp) || now
        m.retry = { n: num(j.retryAttempt), max: num(j.maxRetries), at, until: at + (num(j.retryInMs) ?? 0), why: String(j.error?.formatted || j.error?.message || '').slice(0, 120) || undefined }
        continue
      }
      if (j.type === 'assistant' && !j.isSidechain) m.retry = undefined // it answered: the wait's over
      const u = j.type === 'assistant' && j.message?.usage
      if (!u || j.message.model === '<synthetic>') continue // claude's own notes: no call
      const model = String(j.message.model || 'unknown')
      if (!j.isSidechain) m.used = (num(u.input_tokens) ?? 0) + (num(u.cache_creation_input_tokens) ?? 0) + (num(u.cache_read_input_tokens) ?? 0) // a subagent's is a context of its own
      if (!j.isSidechain) m.last = { at: Date.parse(j.timestamp) || now, model, ...cachedOf(u.cache_read_input_tokens, m.used ?? 0), ...((num(u.cache_creation?.ephemeral_1h_input_tokens) ?? 0) > 0 && { hour: true as const }) }
      // an answer is a line per block, each with its usage so far: of its lines the largest of each part counts (a
      // subagent's output grows as it streams; T3 Code's rule), once, by its id, so a subagent's lines in between don't
      // count it twice; one another chat owns (copied in) counts there. No id: the line's own (its uuid)
      const id = typeof j.message.id === 'string' ? j.message.id : undefined
      const key = id ? answerKey(id, typeof j.requestId === 'string' ? j.requestId : undefined) : typeof j.uuid === 'string' ? answerKey(`u:${j.uuid}`) : undefined
      const spend = (sid: string | undefined, k: string | undefined, model: string, p: Parts) => {
        const was = sid ? m.seen?.get(sid) : undefined
        const spent: Spent = was ? { ...was, p: partsMax(was.p, p) } : { p, day: at, model, ...(j.isSidechain && { side: true }) }
        if (k && owns && !owns(k, spent.day, spent.model, spent.p)) return
        if (was) add(was, -1)
        add(spent)
        if (!sid) return
        const seen = (m.seen ??= new Map())
        seen.delete(sid)
        seen.set(sid, spent)
        if (seen.size > 50) seen.delete(seen.keys().next().value!)
      }
      spend(id, key, model, usageParts(model, u))
      // its advisor's calls (usage.iterations' advisor_message: another model at its own prices; the top-level usage is the
      // executor's alone, T3 Code's Drivers/claudeUsage.ts): each its own, keyed as the answer's and its index; never the context
      for (const [i, it] of (Array.isArray(u.iterations) ? (u.iterations as Record<string, unknown>[]) : []).entries()) {
        if (it?.type !== 'advisor_message' || typeof it.model !== 'string' || !it.model || it.model === '<synthetic>') continue
        spend(id && `${id}:advisor:${i}`, key && answerKey(`${key}:advisor:${i}`), it.model, usageParts(it.model, { ...it, speed: u.speed }))
      }
    } else {
      const p = j.payload
      if (j.type === 'turn_context' && p?.model) m.model = p.model
      if (p?.type === 'user_message' && m.plan) m.plan.stale = true // a new ask: the list is the last one's until it writes one
      if (p?.type === 'function_call' && p.name === 'update_plan') {
        let input: unknown
        try {
          input = JSON.parse(p.arguments)
        } catch {}
        const next = planFrom(m.plan, { tool: 'update_plan', input, post: false })
        if (next) m.plan = next.items.length ? next : undefined
        continue
      }
      if (j.type === 'event_msg' && p?.type === 'token_count' && p.rate_limits) {
        const t = Date.parse(j.timestamp) || now
        const windows = codexRateWindows(p.rate_limits, t)
        if (windows.length && t >= (m.limits?.at ?? 0)) m.limits = { windows, at: t }
      }
      const i = j.type === 'event_msg' && p?.type === 'token_count' && p.info
      if (!i) continue
      if (i.model_context_window) m.max = i.model_context_window
      if (i.last_token_usage) (m.used = i.last_token_usage.total_tokens ?? 0), (m.last = { at: Date.parse(j.timestamp) || now, ...(m.model && { model: m.model }), ...cachedOf(i.last_token_usage.cached_input_tokens, num(i.last_token_usage.input_tokens) ?? 0) })
      const all = i.total_token_usage
      if (!all) continue
      // its running totals: what grew since the last (smaller: counted anew)
      // R251: read from its middle, none before it: only its last request's, the rest is older
      const last = i.last_token_usage
      const older = m.cut && !m.total && last && (all.total_tokens ?? 0) > (last.total_tokens ?? 0) ? Object.fromEntries(Object.keys(all).map(k => [k, (all[k] ?? 0) - (last[k] ?? 0)])) : undefined
      const was: Record<string, number> = older ?? (m.total && (all.total_tokens ?? 0) >= (m.total.total_tokens ?? 0) ? m.total : {})
      const d = (k: string) => (all[k] ?? 0) - (was[k] ?? 0)
      m.total = all
      if (!d('total_tokens')) continue // a rate limit's update: the same totals
      // its input has the cached in it; a long prompt by its own request's whole input (last_token_usage: what the totals
      // grew by can be several requests, a rollout read from its middle or its first token_count read)
      const p2 = partsOf(m.model, { in: d('input_tokens') - d('cached_input_tokens'), out: d('output_tokens'), rd: d('cached_input_tokens') }, false, num(i.last_token_usage?.input_tokens))
      if (owns && !owns(answerKey(JSON.stringify(p)), at, m.model || 'unknown', p2)) continue // a fork's or spawned thread's copy of its parent's: its totals and limits as they were (its line's time is the copy's)
      add({ p: p2, day: at, model: m.model || 'unknown' })
    }
  }
  return m
}

// Pi's session file: each assistant message's usage (input, output, cacheRead, cacheWrite) as parts at Laki's prices by
// its model, once by its entry's id and time (a /fork's or /clone's copy of it is the first chat's); the context its last
// one filled (input and cache). Its cost: what Pi itself recorded (usage.cost, a number or { total }: its parts' usd,
// costOf's), else Laki's table and your prices, as claude's and codex's (0: Pi had no price for it, so not free); its
// window comes from Laki's extension (meters.ts piCtx)
function piMeter(jsonl: string, m: Meter, now: number, owns?: Owns): Meter {
  for (const line of jsonl.split('\n')) {
    if (!line.includes('"usage"') || !line.includes('"assistant"')) continue
    type Usage = { input?: unknown; output?: unknown; cacheRead?: unknown; cacheWrite?: unknown; cost?: unknown }
    let j: { type?: unknown; id?: unknown; timestamp?: unknown; message?: { role?: unknown; model?: unknown; usage?: Usage; timestamp?: unknown } }
    try {
      j = JSON.parse(line)
    } catch {
      continue
    }
    const msg = j?.type === 'message' && j.message?.role === 'assistant' ? j.message : undefined
    const u = msg?.usage
    if (!msg || !u || typeof u !== 'object') continue
    const model = String(msg.model || 'unknown')
    const p = partsOf(model, { in: num(u.input), out: num(u.output), rd: num(u.cacheRead), w5: num(u.cacheWrite) })
    if (!Object.keys(p).length) continue
    const usd = typeof u.cost === 'number' ? u.cost : u.cost && typeof u.cost === 'object' ? (u.cost as { total?: unknown }).total : undefined
    if (typeof usd === 'number' && Number.isFinite(usd) && usd > 0 && usd < 1000) p.usd = usd
    const t = Date.parse(String(j.timestamp)) || num(msg.timestamp) || now
    const day = dayOf(t)
    if (owns && !owns(answerKey(`pi:${String(j.id)}:${t}`), day, model, p)) continue
    m.tokens += partsTokens(p)
    partsAdd((m.by[model] ??= {}), p)
    partsAdd(((m.days ??= {})[day] ??= {})[model] ??= {}, p)
    m.used = (num(u.input) ?? 0) + (num(u.cacheRead) ?? 0) + (num(u.cacheWrite) ?? 0)
    m.model = model
  }
  return m
}

// a day's tokens of one model, kept: its parts (p: priced by costOf now), the agent's own count (own: Grok's price,
// OpenCode's; no cost: no price, agy's), or one kept before parts (neither: its cost as it was, old)
export type Row = { p: Parts } | { tokens: number; cost?: number; own?: true }
export const isOld = (r: Row) => !('p' in r) && !r.own
export const rowTokens = (r: Row) => ('p' in r ? partsTokens(r.p) : (r.tokens ?? 0))
export const rowCost = (model: string, r: Row) => ('p' in r ? costOf(model, r.p) : r.cost)
// A88: a cap's: what a row with no price counts as, past its cost (its parts' only: a bare count's dollars are its agent's to say)
export const rowGuess = (model: string, r: Row) => ('p' in r ? guessOf(model, r.p) : 0)
// where: a chat no Laki tab ran (ws ''), named by its folder (meters.ts whereOf); host: the SSH host it ran on (its
// workspace's, or its folder's host:path: usageScan.ts hostScan), none on this Mac
export function daysRows(chats: Record<string, { ws: string; bot?: string; agent: string; days: Record<string, Record<string, Row>>; dir?: string }>, where: (dir?: string) => string = () => '', hostOf: (c: { ws: string; dir?: string }) => string | undefined = () => undefined) {
  type Day = { day: string; agent: string; model: string; ws: string; bot?: string; where?: string; host?: string; tokens: number; cost: number; priced: boolean; old?: true; read?: number; input?: number }
  const sum = new Map<string, Day>()
  for (const c of Object.values(chats)) {
    const w = c.ws ? undefined : where(c.dir)
    const host = hostOf(c)
    for (const [d, models] of Object.entries(c.days))
      for (const [model, r] of Object.entries(models)) {
        const day = (([y, m, dd]) => `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`)(d.split('-'))
        const key = `${day}|${c.agent}|${model}|${c.ws}|${w ?? ''}|${host ?? ''}|${c.bot ?? ''}`
        const x = sum.get(key) ?? (sum.set(key, { day, agent: c.agent, model, ws: c.ws, ...(c.bot && { bot: c.bot }), ...(w !== undefined && { where: w }), ...(host && { host }), tokens: 0, cost: 0, priced: true }), sum.get(key)!)
        const usd = rowCost(model, r)
        x.tokens += rowTokens(r)
        x.cost += usd ?? 0
        if (usd === undefined || (isOld(r) && !usd && !priceOf(model))) x.priced = false
        if (isOld(r)) x.old = true
        if ('p' in r) for (const [k, v] of Object.entries(r.p)) if (k !== 'usd') k.startsWith('rd') && (x.read = (x.read ?? 0) + v), k.startsWith('out') || (x.input = (x.input ?? 0) + v)
      }
  }
  return [...sum.values()].map(r => ({ ...r, cost: Math.round(r.cost * 1e4) / 1e4 })).sort((a, b) => a.day.localeCompare(b.day))
}

export const redact = (t: string) => SECRETS.reduce((s, [re, to]) => s.replace(re, to), t)
// each string in it redacted, whatever it's in (an event's body kept for later)
export const redactDeep = <T>(v: T): T => (typeof v === 'string' ? redact(v) : Array.isArray(v) ? v.map(redactDeep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactDeep(x)])) : v) as T
// Ship's secret check (core.ts shipSecrets): each of SECRETS' shapes in the text, by its line (1-based, where it starts),
// with its kind and itself masked (one masked whole keeps its first 4 characters: sk_l••••), and hash, salt's and its
// sha-256 (a "Not a secret" is remembered by it); S10: with a scope (its file), the value's half and the scope's, so one
// said in pay.ts lets that file's alone through; S92: skip, Ship's: one it says yes to is left out. One match where two shapes overlap (PASSWORD=sk-…). Never the match
export function findSecrets(text: string, salt = '', scope?: string, skip?: (m: { value: string; kind: string; rest: string; hash: string; code: boolean /* unquoted, in a variable: it may be a call */ }) => boolean): Omit<SecretFound, 'file'>[] {
  const out: (Omit<SecretFound, 'file'> & { at: number })[] = []
  const took: [number, number][] = []
  for (const [re, to, kind] of SECRETS)
    for (const m of text.matchAll(re)) {
      const at = m.index, end = at + m[0].length
      if (took.some(([a, b]) => at < b && end > a)) continue
      const masked = to === '••••' ? `${m[0].slice(0, 4)}••••` : m[0].replace(re, to)
      const hash = (h => (scope === undefined ? h(`${salt}\0${m[0]}`).slice(0, 32) : h(`${salt}\0${m[0]}`).slice(0, 16) + h(`${salt}\0${scope}\0${m[0]}`).slice(0, 16)))((x: string) => createHash('sha256').update(x).digest('hex'))
      const from = to.startsWith('$1') ? m[1].length + (m[2] ? 1 : 0) : 0 // the value alone, past its name and quote
      if (skip?.({ value: m[0].slice(from, m[2] || kind === 'password in a URL' ? -1 : undefined), kind, rest: text.slice(at + from, at + from + 400).split('\n')[0], hash, code: kind === 'secret in a variable' && !m[2] })) continue // not took: a key inside it (verify(eyJ…)) is still looked for
      took.push([at, end])
      out.push({ at, line: 0, kind, masked: masked.length > 80 ? `${masked.slice(0, 40)}…${masked.slice(-8)}` : masked, hash })
    }
  out.sort((x, y) => x.at - y.at)
  let line = 1, i = 0
  return out.map(({ at, ...f }) => {
    for (; i < at; i++) if (text.charCodeAt(i) === 10) line++
    return { ...f, line }
  })
}
// X1: the secrets a permission ask would put somewhere: every text its tool is given (a command, whole; what an Edit or
// Write puts in; an MCP tool's arguments), but not one the file had already (an Edit's old_string, a Write's file as it
// is: prior). A value read from the environment ($TOKEN, $(op read …), process.env.X) is a name: none. Each once, masked,
// never the match. Nor a type or a call in code (API_KEY: string, TOKEN = readToken()): what's in the call is still
// looked at. ponytail: the first 500 KB, the shapes findSecrets knows
const ENV_READ = /([=:]\s*)"?(?:\$[\w({]|(?:process|import\.meta|Deno)\.env\b|os\.(?:environ|getenv)\b|(?:string|number|boolean|undefined|null)(?![\w.-])|(?:await\s)?[A-Za-z_$][\w.$]{0,100}\((?=[^\n]{0,200}\)))/g
export function permSecrets(input: unknown, prior?: string | null): AskSecret[] {
  const now: string[] = [], was: string[] = [prior ?? '']
  const todo: [string, unknown][] = [['', input]]
  for (const [k, v] of todo)
    if (typeof v === 'string') (k === 'old_string' ? was : now).push(v)
    else if (v && typeof v === 'object') for (const e of Object.entries(v)) todo.push(e) // one at a time: a spread of 100,000 throws
  const found = (t: string[]) => findSecrets(t.join('\n').slice(0, 500_000).replace(ENV_READ, '$1""'))
  const all = new Map(found(now).map(s => [s.hash, { kind: s.kind, redacted: s.masked }]))
  if (all.size) for (const s of found(was)) all.delete(s.hash)
  return [...all.values()].slice(0, 5)
}
const fence = (t: string) => (f => `${f}\n${t}\n${f}`)('`'.repeat(Math.max(3, ...[...t.matchAll(/`+/g)].map(m => m[0].length + 1))))
export function shareMd(title: string, agent: string, said: Said[], skipped?: boolean) {
  const parts = [`# ${title}`, ...(skipped ? ['*The earlier part of this chat is not in this share: it is too long to be read whole.*'] : [])] // C42
  for (const s of said) {
    if (s.who === 'screen') parts.push(fence(s.text))
    else if (s.who === 'new') parts.push('---')
    else if (s.who === 'tool') parts.push(s.text.split('\n').map(l => `> ⚙ ${l}`).join('  \n'))
    else parts.push(`**${s.who === 'you' ? 'You' : agent}**\n\n${s.text}`)
  }
  return `${parts.join('\n\n')}\n`
}

// ---------- the page: everything escaped here (markdown.ts' tree holds no HTML); links http(s) and mailto only

// what was said as the page's main part (the page swaps it as it changes)
export function shareBody(agent: string, said: Said[]) {
  if (!said.length) return '<p class="empty">Nothing here yet.</p>'
  return said
    .map(s => {
      if (s.who === 'screen') return `<pre class="screen">${esc(s.text)}</pre>`
      if (s.who === 'new') return '<hr>'
      if (s.who === 'tool') {
        const lines = s.text.split('\n').map(l => `<div>${esc(l)}</div>`).join('')
        const n = s.text.split('\n').length
        return `<details class="tools"${n <= 3 ? ' open' : ''}><summary>${n} tool call${n === 1 ? '' : 's'}</summary>${lines}</details>`
      }
      const md = imgsAsLinks(markdownHtml(s.text)) // its CSP: img-src data:
      return `<section class="m ${s.who}"><div class="who">${s.who === 'you' ? 'You' : esc(agent)}</div><div class="md">${md}</div></section>`
    })
    .join('')
}

export function sharePage(o: { id: string; title: string; sub: string; body: string; v: number; nonce: string }) {
  const id = esc(o.id)
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(o.title)} · Laki</title>
<style nonce="${o.nonce}">
:root { --bg: #f6f7fb; --panel: #fff; --line: #e4e7ef; --fg: #161a26; --muted: #687087; --accent: #4f6bed; --accent-2: #8b5cf6; --you: #eef1ff; --you-line: #d9e0ff; --code: #f2f4f9; --live: #22c55e; --shadow: 0 1px 2px rgba(16, 24, 40, .04), 0 8px 24px -12px rgba(16, 24, 40, .12); --mono: 'JetBrains Mono', 'SF Mono', ui-monospace, Menlo, Monaco, monospace; --ui: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif; color-scheme: light dark }
@media (prefers-color-scheme: dark) { :root { --bg: #0b0d12; --panel: #13161e; --line: #232836; --fg: #e3e6ef; --muted: #8a92a6; --accent: #8ea2ff; --accent-2: #b794f6; --you: #171c2e; --you-line: #262f4d; --code: #181c26; --shadow: 0 1px 2px rgba(0, 0, 0, .3), 0 12px 32px -16px rgba(0, 0, 0, .6) } }
* { box-sizing: border-box }
html { scroll-behavior: smooth; -webkit-text-size-adjust: 100%; text-size-adjust: 100% }
body { margin: 0; background: var(--bg); color: var(--fg); font: 15.5px/1.65 var(--ui); -webkit-font-smoothing: antialiased }
header { position: sticky; top: 0; z-index: 2; background: color-mix(in srgb, var(--bg) 82%, transparent); backdrop-filter: saturate(1.6) blur(14px); -webkit-backdrop-filter: saturate(1.6) blur(14px); border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent) }
.bar { max-width: 820px; margin: 0 auto; padding: 12px 20px; display: flex; gap: 14px; align-items: center }
.mark { width: 30px; height: 30px; flex: none; border-radius: 9px; display: grid; place-items: center; color: #fff; font: 700 15px/1 var(--ui); background: linear-gradient(135deg, var(--accent), var(--accent-2)); box-shadow: 0 4px 12px -4px color-mix(in srgb, var(--accent) 60%, transparent) }
.t { flex: 1; min-width: 0 }
h1 { margin: 0; font-size: 15.5px; font-weight: 650; letter-spacing: -.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.sub { color: var(--muted); font-size: 12.5px; display: flex; gap: 7px; align-items: center; min-width: 0 }
.sub span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.live { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px 1px 6px; border-radius: 999px; font-size: 10.5px; font-weight: 700; letter-spacing: .06em; color: var(--live); background: color-mix(in srgb, var(--live) 12%, transparent) }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--live); box-shadow: 0 0 0 0 color-mix(in srgb, var(--live) 60%, transparent); animation: pulse 2s infinite }
@keyframes pulse { 70% { box-shadow: 0 0 0 6px transparent } 100% { box-shadow: 0 0 0 0 transparent } }
.ended .live { color: var(--muted); background: color-mix(in srgb, var(--muted) 14%, transparent) }
.ended .dot { background: var(--muted); animation: none }
.acts { display: flex; gap: 6px; align-items: center }
button, .btn { font: inherit; font-size: 13px; font-weight: 500; color: var(--fg); background: var(--panel); border: 1px solid var(--line); border-radius: 9px; padding: 6px 12px; cursor: pointer; text-decoration: none; white-space: nowrap; transition: border-color .15s, background .15s }
button:hover, .btn:hover { border-color: color-mix(in srgb, var(--accent) 60%, var(--line)) }
button:focus-visible, .btn:focus-visible, .tog:focus-within { outline: 2px solid var(--accent); outline-offset: 2px }
.tog { display: inline-flex; gap: 7px; align-items: center; font-size: 13px; color: var(--muted); white-space: nowrap; cursor: pointer; border-radius: 9px; padding: 4px 6px }
.tog input { appearance: none; width: 28px; height: 16px; margin: 0; border-radius: 999px; background: var(--line); position: relative; cursor: pointer; transition: background .15s }
.tog input::after { content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #fff; transition: transform .15s }
.tog input:checked { background: var(--accent) }
.tog input:checked::after { transform: translateX(12px) }
main { max-width: 820px; margin: 0 auto; padding: 20px 20px 72px; display: flex; flex-direction: column; gap: 14px }
.m { padding: 14px 18px; border-radius: 16px; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--shadow); min-width: 0 }
.m.you { align-self: flex-end; max-width: 88%; background: var(--you); border-color: var(--you-line); box-shadow: none; border-bottom-right-radius: 6px }
.m.agent { border-bottom-left-radius: 6px }
.who { display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 650; color: var(--muted); margin-bottom: 6px; text-transform: capitalize }
.m.agent .who::before { content: ''; width: 18px; height: 18px; border-radius: 6px; background: linear-gradient(135deg, var(--accent), var(--accent-2)) }
.m.you .who { justify-content: flex-end }
.md { overflow-wrap: anywhere }
.md > :first-child { margin-top: 0 } .md > :last-child { margin-bottom: 0 }
.md p { margin: .55em 0 }
.md h1, .md h2, .md h3 { font-size: 1.08em; letter-spacing: -.01em; margin: 1.1em 0 .4em }
.md ul, .md ol { padding-left: 1.4em }
a { color: var(--accent); text-underline-offset: 2px }
code { font: 13px var(--mono); background: var(--code); border-radius: 5px; padding: 1px 5px }
pre { background: var(--code); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; overflow-x: auto; font-size: 13px; line-height: 1.5 }
pre code { background: none; padding: 0 }
pre.screen { margin: 0; font: 12.5px/1.5 var(--mono); white-space: pre-wrap; word-break: break-word; background: var(--panel); box-shadow: var(--shadow) }
blockquote { margin: 0; padding: 2px 0 2px 14px; border-left: 3px solid color-mix(in srgb, var(--accent) 40%, var(--line)); color: var(--muted) }
.tw { overflow-x: auto } table { border-collapse: collapse; font-size: 14px } th, td { border: 1px solid var(--line); padding: 6px 10px } th { background: var(--code) } .center { text-align: center } .right { text-align: right }
img { max-width: 100%; border-radius: 10px }
.tools { align-self: flex-start; max-width: 100%; color: var(--muted); font: 12.5px/1.6 var(--mono); padding: 4px 12px; border-radius: 10px; border: 1px dashed var(--line) }
.tools[open] { align-self: stretch }
.tools summary { cursor: pointer; font: 500 12.5px var(--ui); list-style: none; display: flex; align-items: center; gap: 6px }
.tools summary::-webkit-details-marker { display: none }
.tools summary::before { content: '›'; display: inline-block; transition: transform .15s; font-size: 15px }
.tools[open] summary::before { transform: rotate(90deg) }
.tools div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-left: 14px }
.empty { color: var(--muted); text-align: center; padding: 72px 0 }
body.notools .tools { display: none }
#latest { position: fixed; bottom: 22px; right: 22px; z-index: 2; border-radius: 999px; padding: 8px 14px; background: var(--accent); color: #fff; border: none; box-shadow: var(--shadow); opacity: 0; pointer-events: none; transform: translateY(6px); transition: opacity .2s, transform .2s }
#latest.on { opacity: 1; pointer-events: auto; transform: none }
footer { max-width: 820px; margin: -48px auto 0; padding: 0 20px 28px; color: var(--muted); font-size: 12px; text-align: center }
.toast { position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%); background: var(--fg); color: var(--bg); padding: 7px 14px; border-radius: 999px; font-size: 13px; opacity: 0; transition: opacity .2s; pointer-events: none }
.toast.on { opacity: 1 }
@media (max-width: 600px) { body { font-size: 15px } .bar { flex-wrap: wrap; padding: 10px 14px; gap: 10px } .t { flex-basis: calc(100% - 44px) } .acts { width: 100%; justify-content: flex-end } .dl { display: none } main { padding: 14px 12px 64px } .m { padding: 12px 14px } .m.you { max-width: 94% } }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto } .dot { animation: none } }
</style></head>
<body><header><div class="bar"><div class="mark" aria-hidden="true">L</div><div class="t"><h1 id="title">${esc(o.title)}</h1><div class="sub" id="sub"><span class="live"><span class="dot"></span><span id="live">LIVE</span></span><span id="state">${esc(o.sub)}</span></div></div>
<div class="acts"><label class="tog"><input type="checkbox" id="tools" checked> Tool calls</label><button id="copy" type="button">Copy as Markdown</button><a class="btn dl" href="${id}.md?download=1" download>Download .md</a></div></div></header>
<main id="main">${o.body}</main><footer>Shared from Laki · view-only · it updates as it goes</footer><button id="latest" type="button">↓ New below</button><div class="toast" id="toast"></div>
<script nonce="${o.nonce}">
(() => {
  let v = ${o.v}
  const $ = id => document.getElementById(id)
  // tool calls shown or not: the reader's pick, kept in this browser (none kept: shown)
  const tools = on => { document.body.classList.toggle('notools', !on); $('tools').checked = on; try { localStorage.setItem('laki.tools', on ? '1' : '0') } catch {} }
  try { if (localStorage.getItem('laki.tools') === '0') tools(false) } catch {}
  $('tools').onchange = e => tools(e.target.checked)
  const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); setTimeout(() => $('toast').classList.remove('on'), 1600) }
  // the write starts in the click (Safari's rule), the text comes when fetched
  const md = () => fetch('${id}.md', { cache: 'no-store' }).then(r => r.text())
  $('copy').onclick = () => (window.ClipboardItem ? navigator.clipboard.write([new ClipboardItem({ 'text/plain': md().then(t => new Blob([t], { type: 'text/plain' })) })]) : md().then(t => navigator.clipboard.writeText(t))).then(() => toast('Copied as Markdown'), () => toast('Couldn\\u2019t copy'))
  const end = (why, word = 'ENDED') => { document.body.classList.add('ended'); $('live').textContent = word; $('state').textContent = why }
  const poll = () => fetch('${id}.json?v=' + v, { cache: 'no-store' }).then(r => (r.status === 404 ? end('This share has ended') : r.json().then(j => {
    $('state').textContent = j.sub
    document.body.classList.remove('ended')
    $('live').textContent = 'LIVE'
    if (j.v !== v) {
      const low = innerHeight + scrollY >= document.body.scrollHeight - 80 // at the end: follow what's new
      v = j.v
      const open = [...document.querySelectorAll('main details')].map(d => d.open) // the reader's picks: kept
      $('main').innerHTML = j.body // the server's, escaped there
      document.querySelectorAll('main details').forEach((d, k) => k < open.length && (d.open = open[k]))
      $('title').textContent = j.title
      document.title = j.title + ' \\u00b7 Laki'
      if (low) scrollTo(0, document.body.scrollHeight)
      else $('latest').classList.add('on') // something new below where the reader is
    }
    setTimeout(poll, 2500)
  }))).catch(() => (end('Can\\u2019t reach it now \\u00b7 trying again', 'OFFLINE'), setTimeout(poll, 5000))) // offline, the tunnel's error page
  $('latest').onclick = () => scrollTo(0, document.body.scrollHeight)
  addEventListener('scroll', () => innerHeight + scrollY >= document.body.scrollHeight - 80 && $('latest').classList.remove('on'), { passive: true })
  setTimeout(poll, 2500)
})()
</script></body></html>`
}
