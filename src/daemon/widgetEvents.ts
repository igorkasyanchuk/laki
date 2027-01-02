// what runs an extension besides its schedule: Laki's events and custom ones, gates before a ship, merge or archive,
// and streams (a fetch that runs all along). widgets.ts re-exports it.

import { mcpRuleOf } from '../shared/ask.ts'
import { redact } from './share.ts'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { type ChildProcess, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { CUSTOM_EVENT, type EventSent, type Gate, type GateHeld, type WidgetEvent, type WidgetStream, type Workspace } from '../shared/types.ts'
import { actionCmd, gateOf, TIMEOUTS, timeoutOf } from '../shared/widgetSchema.ts'
import { boxRun } from './widgetBox.ts'
import { dataOf, type Entry, envOf, eventWs, exec, faceOf, placesOf, type Failed, find, guarded, inProj, instOk, keep, keyOf, lastLine, onOf, outside, ownFetch, ran, readStore, RUN_JS, scoped, shown, sourceOf, tail, trusted, where, widgetAction, widgetRun, widgets, wLog, wsEnv, writeStore, wsInfo, type WsInfo } from './widgets.ts'
import { isObj } from '../shared/small.ts'
import type { Gating } from '../shared/types.ts'
import { agentIn, broadcast, callerAgent, changed, devLog, rtOf, state } from './core.ts'
import { hidden } from './phone.ts'
import { killGroup, own } from './resources.ts'
import { heldNamed, heldSays, scriptText } from './widgetEnv.ts'
import { filesHash } from './widgetTrust.ts'
import { dir } from './dir.ts'
import { dayKey } from '../shared/day.ts'
import { droppedOn } from './widgetSpend.ts'
import { approve, granted, grantKey, keepGrant } from './widgetTools.ts'
import { LOG_RUN, xlog } from './widgetLogs.ts'
import { safeOn, safeSeen } from './safe.ts'

// ---------- events (widget.json's on: { "<event>": "<action>" | "refresh" }): core calls widgetEvent as each happens.
// Every extension that's on and answers it runs that action, or fetches again, with LAKI_EVENT, the event's JSON on
// stdin and in LAKI_EVENT_FILE (deleted after) and reason event:<name>; a scope workspace one only its workspace's, in
// that instance. One at a time per extension, QUEUE_MAX waiting (past it the oldest goes). What a handler's action says
// (toast, modal) goes to the app's windows. Workflows with on: <event> start through eventHooks.flows (workflow.ts sets
// it: no import cycle). The last SENT_MAX events are kept in memory, with what they reached (laki widget events)
const QUEUE_MAX = 20
const EVENT_MAX = 64 << 10
export const HOPS_MAX = 3 // an emit made while handling an event is one hop more: past this, dropped (a loop)
const SENT_MAX = 50
type Job = { name: string; json: string; h: string; ws?: string; gone?: WsInfo; hops: number; agent?: string; of?: string; hid?: boolean; rec: EventSent; tab?: string; at: number } // agent: an agent's event (its from.agent); of: the event's workspace (whose Always); hid: Recording mode hid it then (widgets.ts tell); rec: what laki widget events says of it
type From = { widget?: string; tab?: { id: string; name: string }; agent?: string }
const queues = new Map<string, Job[]>()
// laki events (main.ts' events): the objects extensions get (tool.call's aside: every tool call), numbered, the newest
// STREAM_MAX kept while something listened within HEARD_IDLE (none: none kept). Each call waits up to its wait for one
// past its after that it may see and asked for
const STREAM_MAX = 500
const HEARD_IDLE = 60_000
const stream: { n: number; ws?: string; event: string; json: string }[] = []
let streamN = 0
let heardAt = 0
const waiters = new Set<() => void>()
function streamPush(event: string, ws: string | undefined, json: () => string) {
  if (Date.now() - heardAt > HEARD_IDLE) return void (stream.length = 0)
  stream.push({ n: ++streamN, ...(ws && { ws }), event, json: json() })
  if (stream.length > STREAM_MAX) stream.shift()
  for (const w of [...waiters]) w()
}
export async function eventsWait(o: { after?: number; ws?: string[]; type?: string[]; wait: number; ok: (ws?: string) => boolean }): Promise<{ next: number; events: Record<string, unknown>[] }> {
  heardAt = Date.now()
  const after = o.after !== undefined && o.after <= streamN ? o.after : streamN // none (or a daemon started since): from now
  const pick = () => stream.filter(s => s.n > after && (!o.type?.length || o.type.includes(s.event)) && (!o.ws?.length || (!!s.ws && o.ws.includes(s.ws))) && o.ok(s.ws))
  const end = Date.now() + o.wait
  let got = pick()
  while (!got.length && Date.now() < end) {
    await new Promise<void>(r => {
      const done = () => (clearTimeout(t), waiters.delete(done), r())
      const t = setTimeout(done, end - Date.now())
      waiters.add(done)
    })
    got = pick()
  }
  heardAt = Date.now()
  return { next: streamN, events: got.map(s => JSON.parse(s.json)) }
}
const draining = new Set<string>()
const sent: EventSent[] = []
export const eventHooks: { missed?: (names: string[], project: string, why: string) => void /* W70: events not read: each listening workflow's Last events */; flows?: (name: string, payload: Record<string, unknown>, ws: string | undefined, agent: string | undefined, hops: number) => { flows: string[]; refused: string[] }; listens?: (name: string, project?: string) => boolean } = {}
// U244: the oldest of a full queue let go: its record says so, and today's count (its page's chip)
function dropped(w: Entry, j: Job) {
  wLog(w, `event ${j.name}: dropped, ${QUEUE_MAX} more waiting`, 'warn')
  j.rec.widgets = j.rec.widgets.filter(x => x !== w.id)
  j.rec.dropped = [...(j.rec.dropped ?? []), w.id]
  const s = readStore(w.id)
  s.dropped = { day: dayKey(new Date()), n: droppedOn(s) + 1 }
  writeStore(w.id, s)
  w.s = { ...w.s, dropped: s.dropped }
  changed()
}
// some extension that's on, or a workflow (workflow.ts' listens), answers that event: inbound.ts reads GitHub for it only then
// project: one that hears it there (a repo's extension or workflow its own project's, a global one any)
export const listened = (name: string, project?: string) => [...widgets.values()].some(w => onOf(w) && handlerOf(w, name) && (!project || !w.project || w.project === project)) || !!eventHooks.listens?.(name, project)
// its handler of that event: on[name], or on["custom.*"] for a custom one
function handlerOf(w: Entry, name: string) {
  const on = w.m.on
  const h = !on ? undefined : Object.hasOwn(on, name) ? on[name] : name.startsWith('custom.') && Object.hasOwn(on, 'custom.*') ? on['custom.*'] : undefined
  return typeof h === 'string' ? h : undefined
}
export function widgetEvent(name: WidgetEvent, extra: Record<string, unknown> = {}, ws?: string, tab?: { id: string; name: string; preset?: string }, o: { from?: From; hops?: number } = {}) {
  const hops = o.hops ?? 0
  const x = ws ? state.workspaces.find(v => v.id === ws) : undefined
  const i = x && wsInfo(x)
  const head = { event: name, at: Date.now(), ...(x && { ws: eventWs(x) }), ...(tab && { tab: { id: tab.id, name: tab.name, agent: tab.preset } }), ...(o.from && { from: o.from }) }
  const rec: EventSent = { at: head.at, event: name, ...(x && { ws: x.id }), ...(o.from && { from: { widget: o.from.widget, tab: o.from.tab?.id, agent: o.from.agent } }), ...(hops && { hops }), widgets: [], flows: [] }
  const every = name === 'tool.call' || name === 'tool.result' // C20: each tool call and its end: only for an extension that answers it
  if (!every) streamPush(name, x?.id, () => (JSON.stringify(extra).length > EVENT_MAX ? JSON.stringify({ ...head, cut: true }) : JSON.stringify({ ...head, ...extra })))
  if (every && ![...widgets.values()].some(w => handlerOf(w, name))) return rec // every tool call: kept only when an extension answers it, or it'd be the whole log
  sent.push(rec)
  if (sent.length > SENT_MAX) sent.shift()
  if (safeOn()) return rec // safe mode: no workflow starts, no handler runs (safe.ts)
  const flows = every ? undefined : eventHooks.flows?.(name, { ...head, ...extra }, x?.id, o.from?.agent, hops) // every tool call: never a workflow's start
  if (flows) Object.assign(rec, { flows: flows.flows }, flows.refused.length && { refused: flows.refused })
  if (![...widgets.values()].some(w => handlerOf(w, name))) return rec // none answers it: nothing built
  const fields = JSON.stringify(extra)
  const json = fields.length > EVENT_MAX ? JSON.stringify({ ...head, cut: true }) : JSON.stringify({ ...head, ...extra }) // ponytail: fields past 64 KB all go (the head's own room on top: an emit just under it arrives whole)
  for (const w of widgets.values()) {
    const h = handlerOf(w, name)
    if (!h || !onOf(w) || w.id === o.from?.widget) continue // never its own emits
    const pj = x?.project ?? (extra.project as { id?: string } | undefined)?.id // issue.labeled's, a webhook's: a project, no workspace
    if (w.project && (pj ? pj !== w.project : !(name === 'app.open' || name.startsWith('custom.')))) continue // a repo's: its project's
    // its workspace's only; as one is archived or removed, that one's too (its action runs on what it was, keeps nothing)
    const going = (name === 'workspace.archived' || name === 'workspace.removed') && !!x && instOk({ ...x, archived: false })
    if (scoped(w) && !(x && (instOk(x) || going))) continue
    const q = queues.get(w.id) ?? []
    const at = scoped(w) ? x!.id : undefined
    if (h === 'refresh' && q.some(j => j.h === 'refresh' && j.ws === at && !j.gone)) {
      wLog(w, `event ${name}: a fetch for it waits already`) // one fetch after the burst, not one per event
      continue
    }
    q.push({ name, json, h, ws: at, gone: scoped(w) && going ? i : undefined, hops, agent: o.from?.agent, of: x?.id, hid: hidden(x), rec, tab: tab?.id, at: head.at })
    rec.widgets.push(w.id)
    if (q.length > QUEUE_MAX) dropped(w, q.shift()!)
    queues.set(w.id, q)
    void drain(w.id)
  }
  return rec
}
// ---------- gates (an action's "gate": ["ship", "merge", "archive"]): before Laki ships, merges or archives a
// workspace, each gate for that step runs: on, a scope workspace one only in a workspace it has (instOk), GATE_MAX at
// most, together, gateWait each. stdin and LAKI_EVENT_FILE: { gate, ws, pr, stat, by }, LAKI_GATE the step, the
// workspace's env. It prints { "ok": false, "why", "fix" } to hold the step. An error or no answer (#2: a crash, past
// gateWait, a repo gate whose files changed) holds it, "its gate failed", unless you started the step: then it goes ahead,
// said (a log line, a toast). An agent could make its gate fail (its tests hang) to get past it
const GATE_MAX = 8
const gateWait = (a?: unknown) => Number(process.env.LAKI_GATE_MS) || timeoutOf(isObj(a) ? a.timeout : undefined, TIMEOUTS.gate) || 30_000 // tests' shorter; F127: its own
// F127: the steps whose gates run now, by workspace: the view's (wsView gating), and Cancel's
type Going = Gating & { ws: string; stop: AbortController }
const going = new Set<Going>()
export const gatingOf = (ws: string): Gating[] | undefined => (l => (l.length ? l.map(g => ({ step: g.step, at: g.at, ms: g.ms })) : undefined))([...going].filter(x => x.ws === ws && !x.stop.signal.aborted))
// at shutdown: a gate killed with the daemon is no answer, so its step is cancelled, never gone ahead with
export const gatesStop = () => going.forEach(g => g.stop.abort())
export function gateStop(o: { ws: string; step?: Gate }) {
  const l = [...going].filter(x => x.ws === o.ws && (!o.step || x.step === o.step))
  if (!l.length) throw new Error('no check runs there now')
  for (const x of l) x.stop.abort()
  return { stopped: l.length }
}
export type GateBy = 'you' | 'agent' | 'auto' | 'workflow'
export const gatesOf = (w: Entry, step?: Gate) => Object.entries(w.m.actions ?? {}).filter(([, a]) => (step ? gateOf(a).includes(step) : gateOf(a).length))
// the gates' extensions as they are now: a hold is tried again once one of them changed (Merge when green)
export const gatesKey = (ids: string[]) => ids.map(id => (w => (w ? `${id}:${onOf(w)}:${filesHash(w)}` : `${id}:gone`))(widgets.get(id))).join(',')
export async function widgetGates(step: Gate, x: Workspace, by: GateBy, facts: { pr: unknown; stat: unknown }): Promise<GateHeld[]> {
  const here = (w: Entry) => inProj(w, x) && (!scoped(w) || instOk(x))
  const all = [...widgets.values()].filter(w => onOf(w) && here(w)).flatMap(w => gatesOf(w, step).map(([a]) => ({ w, a })))
  // a repo's (or an agent's linked) gate that went off as its files changed (untrust: the watcher's scan, a second
  // later): it fails as changed, so a rewrite never takes its gate away from anyone but you
  const moved = [...widgets.values()].filter(w => !onOf(w) && guarded(w) && w.s.changed && here(w) && gatesOf(w, step).length)
  if (!all.length && !moved.length) return []
  // F127: asked again while it runs (the Ship sheet closed and opened, an agent's CLI that gave up waiting): one step, never two
  if ([...going].some(g => g.ws === x.id && g.step === step && !g.stop.signal.aborted)) return [{ widget: '', name: 'Laki', gate: step, why: `its check before this ${step} runs already: wait for it, or cancel it` }]
  for (const { w, a } of all.slice(GATE_MAX)) wLog(w, `gate ${a} (${step}): not run, ${GATE_MAX} gates at most for a step`, 'warn')
  const input = JSON.stringify({ gate: step, ws: wsInfo(x), pr: facts.pr ?? null, stat: facts.stat ?? null, by })
  const held: GateHeld[] = []
  for (const w of moved) {
    const name = w.m.name || w.id
    if (by !== 'you') {
      wLog(w, `gate (${step}, by ${by}): changed, off until you look: held`, 'error')
      held.push({ widget: w.id, name, gate: step, why: `its gate failed: ${name} changed ${where(w)}: off until you look`, ...(w.m.icon && { icon: w.m.icon }) })
    } else broadcast({ ev: 'widget-say', widget: w.id, toast: `${name}'s gate changed (off until you look). Went ahead` })
  }
  const mine: Going = { ws: x.id, step, at: Date.now(), ms: Math.max(0, ...all.slice(0, GATE_MAX).map(({ w, a }) => gateWait(w.m.actions![a]))), stop: new AbortController() }
  if (all.length) going.add(mine), changed()
  await Promise.all(
    all.slice(0, GATE_MAX).map(async ({ w, a }) => {
      const name = w.m.name || w.id
      const hold = (why: string, fix?: string) => void held.push({ widget: w.id, name, gate: step, why, ...(fix && { fix }), ...(w.m.icon && { icon: w.m.icon }) })
      const file = join(tmpdir(), `laki-gate-${randomBytes(8).toString('hex')}.json`)
      writeFileSync(file, input, { mode: 0o600 })
      const k = keyOf(w.id, scoped(w) ? x.id : undefined)
      const reason = `gate:${step}`
      const t0 = Date.now()
      let problem: string | undefined
      let changed = false
      // what it said: {"ok": …} (all of stdout, else its last line), whatever its exit code: a no that exits 1 is a no
      const said = (out: string) => {
        const j = [out, lastLine(out)].map(t => {
          try {
            return JSON.parse(t ?? '') as unknown
          } catch {
            return undefined
          }
        }).find(isObj)
        if (!j || typeof j.ok !== 'boolean') return false
        if (j.ok) return wLog(w, `gate ${a} (${step}, by ${by}): ok`), true
        const why = typeof j.why === 'string' && j.why.trim() ? j.why.trim().slice(0, 2000) : 'it said no'
        wLog(w, `gate ${a} (${step}, by ${by}): held: ${why}`, 'warn')
        hold(why, typeof j.fix === 'string' && j.fix.trim() ? j.fix.trim().slice(0, 8000) : undefined)
        return true
      }
      try {
        const { out, err, gh } = await exec(w, '/bin/sh', ['-c', actionCmd(w.m.actions![a])!], { LAKI_REFRESH_REASON: reason, ...wsEnv(w, x), LAKI_GATE: step, LAKI_EVENT_FILE: file }, input, gateWait(w.m.actions![a]), mine.stop.signal)
        ran(k, { at: t0, ms: Date.now() - t0, reason, why: by, action: a, ok: true, bytes: Buffer.byteLength(out), stderr: tail(err), exit: 0, gh }, err)
        if (!said(out)) problem = `printed no {"ok": …}: ${lastLine(out) ?? 'nothing'}`
      } catch (e) {
        const f = e as Failed
        ran(k, { at: t0, ms: Date.now() - t0, reason, why: by, action: a, ok: false, bytes: 0, error: f.message, stderr: tail(f.stderr), exit: f.exit, gh: f.gh }, f.stderr)
        if (!said(f.stdout ?? '')) (problem = f.message), (changed = !!f.changed)
      } finally {
        rmSync(file, { force: true })
      }
      if (problem === undefined || mine.stop.signal.aborted) return
      if (by !== 'you') {
        wLog(w, `gate ${a} (${step}, by ${by}) failed: ${problem}: held`, 'error')
        return hold(`its gate failed: ${problem}`)
      }
      wLog(w, `gate ${a} (${step}) failed: ${problem}: went ahead`, 'error')
      broadcast({ ev: 'widget-say', widget: w.id, toast: changed ? `${name}'s gate changed (off until you look). Went ahead` : `${name}'s gate failed: ${problem.slice(0, 120)}. Went ahead` })
    }),
  ).finally(() => going.delete(mine) && changed())
  // cancelled: the step isn't done, whatever the gates that had ended said
  if (mine.stop.signal.aborted) return [{ widget: '', name: 'You', gate: step, why: 'cancelled while its check ran', stopped: true }]
  for (const h of held) widgetEvent('gate.held', { gate: h.gate, widget: h.widget, why: h.why }, x.id)
  return held
}

// C20: a tool call's end (claude's PostToolUse, PostToolUseFailure): its name, whether it failed and what it gave back
// (its error), masked and cut to RESULT_MAX; only when an extension answers tool.result, never a workflow's start
const RESULT_MAX = 2000
export function toolResult(tab: { id: string; name: string; preset?: string; workspace: string }, pl: { hook_event_name?: unknown; tool_name?: unknown; tool_response?: unknown; error?: unknown }) {
  if (typeof pl?.tool_name !== 'string' || (pl.hook_event_name !== 'PostToolUse' && pl.hook_event_name !== 'PostToolUseFailure') || ![...widgets.values()].some(w => handlerOf(w, 'tool.result'))) return
  const error = pl.hook_event_name === 'PostToolUseFailure'
  const raw = error ? pl.error : pl.tool_response
  const text = typeof raw === 'string' ? raw : (JSON.stringify(raw ?? '') ?? '')
  const said = redact(text.slice(0, 64 << 10))
  widgetEvent('tool.result', { tool: pl.tool_name, error, summary: said.length > RESULT_MAX ? `${said.slice(0, RESULT_MAX)}…` : said }, tab.workspace, tab)
}
// a tool call claude is about to make (its PreToolUse hook, core's hook): each on extension's gate "tool" here sees it,
// { gate: 'tool', ws, tab, tool, input } on stdin, one after another, all within TOOL_GATE_MS. {"ok": false, "why"}
// denies it (claude gets the why), {"input": {…}} changes its input (the next gate sees the new one; claude then asks
// you, showing it), anything else lets it go. An error, a timeout, no time left: it goes, never held past TOOL_GATE_MS.
// The hook (src/cli/hook.ts) waits that long only while toolFlag's file is there (toolGateFlag: some gate is on).
// S11: a gate's action with "failClosed": true denies instead: its error or no time left here, and the file's
// {"failClosed":true} tells the hook to deny when the daemon doesn't answer at all (restarting, stalled)
export const TOOL_GATE_MS = 3000
const closedOf = (w: Entry, a: string) => (x => !!x && typeof x === 'object' && (x as { failClosed?: unknown }).failClosed === true)(w.m.actions?.[a])
const TOOL_IN_MAX = 1 << 20 // a call's input past it (a big Write): gates see its long strings cut, and can only refuse it
const CUT_AT = 64 << 10
const cutBig = (v: unknown) => (isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' && x.length > CUT_AT ? `${x.slice(0, CUT_AT)}… (cut)` : x])) : v)
export const toolFlag = () => join(dir, 'tool-gates')
let gateOn = false
export const toolGateOn = () => gateOn // some tool gate is on (as toolGateFlag last saw it)
export function toolGateFlag() {
  const on = (gateOn = [...widgets.values()].some(w => onOf(w) && gatesOf(w, 'tool').length) || state.projects.some(p => p.mcpRules?.length)) // C16: a project's MCP rules too
  const body = [...widgets.values()].some(w => onOf(w) && gatesOf(w, 'tool').some(([a]) => closedOf(w, a))) ? '{"failClosed":true}' : '{}'
  try {
    if (on) (existsSync(toolFlag()) && readFileSync(toolFlag(), 'utf8') === body) || writeFileSync(toolFlag(), body)
    else rmSync(toolFlag(), { force: true })
  } catch {}
}
export async function toolGate(x: Workspace, tab: { id: string; name: string; preset?: string }, tool: string, input: unknown): Promise<{ deny?: string; ask?: string; input?: unknown; by?: string } | undefined> {
  toolGateFlag()
  // C16: the project's MCP rule: a deny refuses the call at once; an ask asks you even where Claude Code wouldn't (a tool
  // allowed before, a mode that never asks), once the extensions' gates had their say (their deny wins, their change
  // goes with the ask); its PermissionRequest is core's (mcpRules.ts)
  const mr = mcpRuleOf(state.projects.find(p => p.id === x.project)?.mcpRules, tool, input)
  if (mr?.act === 'deny') return { deny: `the project's rule ${mr.rule}` }
  const ask = mr && `the project's rule ${mr.rule}`
  const here = (w: Entry) => inProj(w, x) && (!scoped(w) || instOk(x))
  const all = [...widgets.values()].filter(w => onOf(w) && here(w)).flatMap(w => gatesOf(w, 'tool').map(([a]) => ({ w, a }))).slice(0, GATE_MAX)
  if (!all.length) return ask ? { ask } : undefined
  const big = JSON.stringify(input ?? null).length > TOOL_IN_MAX
  const end = Date.now() + TOOL_GATE_MS
  let now = big ? cutBig(input) : input
  const by: string[] = []
  for (const { w, a } of all) {
    const left = end - Date.now()
    if (left < 100) {
      wLog(w, `gate ${a} (tool ${tool}): not run, no time left${closedOf(w, a) ? ': denied (failClosed)' : ''}`, 'warn')
      if (closedOf(w, a)) return { deny: `${w.m.name || w.id}: its gate didn't answer in time (try again)` }
      continue
    }
    const name = w.m.name || w.id
    const body = JSON.stringify({ gate: 'tool', ws: wsInfo(x), tab: { id: tab.id, name: tab.name, agent: tab.preset }, tool, input: now })
    const file = join(tmpdir(), `laki-gate-${randomBytes(8).toString('hex')}.json`)
    writeFileSync(file, body, { mode: 0o600 })
    const k = keyOf(w.id, scoped(w) ? x.id : undefined)
    const reason = 'gate:tool'
    const t0 = Date.now()
    try {
      const { out, err, gh } = await exec(w, '/bin/sh', ['-c', actionCmd(w.m.actions![a])!], { LAKI_REFRESH_REASON: reason, ...wsEnv(w, x), LAKI_GATE: 'tool', LAKI_EVENT_FILE: file }, body, left)
      ran(k, { at: t0, ms: Date.now() - t0, reason, why: tool, action: a, ok: true, bytes: Buffer.byteLength(out), stderr: tail(err), exit: 0, gh }, err)
      const j = [out, lastLine(out)]
        .map(t => {
          try {
            return JSON.parse(t ?? '') as unknown
          } catch {
            return undefined
          }
        })
        .find(isObj)
      if (j?.ok === false) {
        const why = typeof j.why === 'string' && j.why.trim() ? j.why.trim().slice(0, 2000) : 'it said no'
        wLog(w, `gate ${a} (tool ${tool}): denied: ${why}`, 'warn')
        return { deny: `${name}: ${why}` }
      }
      if (isObj(j?.input) && big) wLog(w, `gate ${a} (tool ${tool}): a change to a cut input isn't taken`, 'warn')
      else if (isObj(j?.input)) (now = j.input), by.push(name), wLog(w, `gate ${a} (tool ${tool}): changed its input`)
    } catch (e) {
      const f = e as Failed
      ran(k, { at: t0, ms: Date.now() - t0, reason, why: tool, action: a, ok: false, bytes: 0, error: f.message, stderr: tail(f.stderr), exit: f.exit, gh: f.gh }, f.stderr)
      wLog(w, `gate ${a} (tool ${tool}) failed: ${f.message}: ${closedOf(w, a) ? 'denied (failClosed)' : 'went ahead'}`, 'error')
      if (closedOf(w, a)) return { deny: `${name}: its gate failed (try again): ${f.message.slice(0, 200)}` }
    } finally {
      rmSync(file, { force: true })
    }
  }
  return by.length ? { input: now, by: by.join(', '), ...(ask && { ask }) } : ask ? { ask } : undefined
}

// an event of your own (laki widget emit, MCP's laki_extension_emit): custom.<name> with data (64 KB at most), from an
// extension's command (its LAKI_WIDGET), an agent's tab or you; hops: the event being handled when it was made (its
// handler's LAKI_EVENT_HOPS), one more here
export function widgetEmit(o: { name?: unknown; data?: unknown; ws?: unknown; from?: { widget?: unknown; tab?: unknown; ws?: unknown }; hops?: unknown; ai?: unknown; agent?: unknown }) {
  const raw = String(o.name ?? '').trim()
  const name = raw.startsWith('custom.') ? raw : `custom.${raw}`
  if (!CUSTOM_EVENT.test(name)) throw new Error(`${raw || '(none)'}: an event's name is letters, digits, . _ - (custom.<name>, 41 at most)`)
  const data = o.data === undefined ? {} : o.data
  if (JSON.stringify({ data }).length > EVENT_MAX) throw new Error(`its data is over ${EVENT_MAX >> 10} KB`) // as widgetEvent measures it
  const ws = typeof o.ws === 'string' && o.ws ? state.workspaces.find(x => x.id === o.ws || x.name === o.ws) : undefined
  if (o.ws && !ws) throw new Error(`no workspace ${o.ws}`)
  const t = typeof o.from?.tab === 'string' ? state.tabs.find(x => x.id === o.from!.tab) : undefined
  const widget = typeof o.from?.widget === 'string' && widgets.has(o.from.widget) ? o.from.widget : undefined
  // Laki AI's counts as an agent's, and so does one an extension makes handling an agent's event: the daemon's own
  // handling (its handler can't drop that), else its LAKI_EVENT_AGENT. The input may add an agent, never take one off
  const agent = callerAgent(o.from) ?? (o.ai === true ? 'Laki AI' : (widget && handling.get(widget)) || agentIn(o.agent))
  const from: From = { ...(widget && { widget }), ...(t && { tab: { id: t.id, name: t.name } }), ...(agent && { agent }) }
  const hops = o.hops === undefined || o.hops === '' ? 0 : (Number(o.hops) || 0) + 1
  if (hops > HOPS_MAX) {
    const w = widget ? widgets.get(widget) : undefined
    if (w) wLog(w, `emit ${name}: dropped, ${hops} hops (a loop of events?)`, 'warn')
    sent.push({ at: Date.now(), event: name, ...(ws && { ws: ws.id }), from: { widget, tab: t?.id, agent }, hops, widgets: [], flows: [], refused: [`${hops} hops: dropped`] })
    if (sent.length > SENT_MAX) sent.shift()
    return { ok: false, dropped: `${hops} hops: a loop of events? dropped` }
  }
  const rec = widgetEvent(name as WidgetEvent, { data }, ws?.id, undefined, { from, hops })
  return { ok: true, event: name, widgets: rec.widgets, flows: rec.flows }
}
export const widgetEvents = () => [...sent].reverse()
// P5: a turn place's (per workspace) turn.done handler that left new data (a refresh's fetch, an action's { data }):
// that data and its face kept for that turn of that tab, in memory as Proof cards are, the last TURN_MARKS turns a tab
// had marks for; the Reader's chip under the turn, Needs you's card; widgetRender's turn draws its full view
export const TURN_MARKS = 20
// R20: a mark's data kept whole up to TURN_MARK_MAX (its JSON's bytes, UTF-8); past it, a small placeholder (its face, worked
// out from the whole, stays), so TURN_MARKS turns of an extension that fetches megabytes stay small in memory
export const TURN_MARK_MAX = 64 << 10
export function markData(data: unknown): unknown {
  let n: number
  try {
    n = Buffer.byteLength(JSON.stringify(data) ?? '')
  } catch {
    n = Infinity // a cycle, a BigInt: not kept
  }
  return n > TURN_MARK_MAX ? { _trimmed: true, bytes: Number.isFinite(n) ? n : undefined } : data
}
function turnMark(w: Entry, j: Job) {
  const s = dataOf(w, j.ws)
  if (s.error || s.data === undefined || !s.at || s.at < j.at || !state.tabs.some(t => t.id === j.tab)) return
  const { label, badge, tip, tone, hidden } = faceOf(w, s.data, j.ws)
  const r = rtOf(j.tab!)
  const list = [...(r.marks ?? []).filter(m => !(m.at === j.at && m.widget === w.id)), ...(hidden ? [] : [{ widget: w.id, at: j.at, data: markData(s.data), label, badge, tip, tone }])].sort((a, b) => a.at - b.at)
  const ats = [...new Set(list.map(m => m.at))].slice(-TURN_MARKS)
  r.marks = list.filter(m => ats.includes(m.at))
  changed()
}
async function drain(id: string) {
  if (draining.has(id)) return
  draining.add(id)
  try {
    for (let j = queues.get(id)?.shift(); j; j = queues.get(id)?.shift()) await handle(id, j).catch(e => wLog({ id }, `event ${j!.name}: ${(e as Error).message}`, 'error'))
  } finally {
    draining.delete(id)
    queues.delete(id)
  }
}
// an extension handling an agent's event: that agent's, until its handler ends (an event it emits meanwhile is the agent's)
const handling = new Map<string, string>()
async function handle(id: string, j: Job) {
  safeSeen({ kind: 'extension', id, name: widgets.get(id)?.m.name || id })
  const w = widgets.get(id)
  if (!w || !onOf(w)) return
  // an agent's event and an action: a command the user never asked for, asked first as an agent's tool is (Always: for
  // that action as it is now, in the event's workspace); a fetch isn't asked
  if (j.agent && j.h !== 'refresh') {
    const ws = j.of ?? ''
    const key = grantKey(w, j.h, true)
    if (!granted(key, ws)) {
      const how = await approve(w, j.h, { description: `Its "${j.h}" action, on ${j.name}: an event ${j.agent} sent`, ask: 'first', ws: ws || undefined, agent: j.agent }).catch((e: Error) => {
        wLog(w, `event ${j.name} from ${j.agent}: action ${j.h} not run: ${e.message}`, 'warn')
        ;(j.rec.refused ??= []).push(`${id}: ${j.h} not run: ${e.message}`)
      })
      if (!how) return
      keepGrant(w, j.h, ws, key, how)
    }
  }
  const file = join(tmpdir(), `laki-event-${randomBytes(8).toString('hex')}.json`)
  writeFileSync(file, j.json, { mode: 0o600 })
  const ev = { env: { LAKI_EVENT: j.name, LAKI_EVENT_FILE: file, LAKI_EVENT_HOPS: String(j.hops), ...(j.agent && { LAKI_EVENT_AGENT: j.agent }) }, stdin: j.json, gone: j.gone, of: j.of, hid: j.hid }
  if (j.agent) handling.set(id, j.agent)
  const marks = j.name === 'turn.done' && !!j.tab && !!j.ws && placesOf(w).includes('turn') && scoped(w) // P5: a turn chip after it (turnMark: data newer than the turn's end)
  try {
    if (j.h === 'refresh' && j.gone) wLog(w, `event ${j.name}: not fetched: ${j.gone.name} is gone, nothing to keep (an action runs on it)`)
    else if (j.h === 'refresh') {
      const r = await widgetRun({ id, reason: `event:${j.name}`, ws: j.ws }, false, ev)
      if (!r.ok) wLog(w, `event ${j.name}: not fetched: ${r.error}`, 'warn')
    } else {
      const r = await widgetAction({ id, action: j.h, ws: j.ws }, `event:${j.name}`, ev)
      if (r.ok && (r.toast || r.modal || r.close)) broadcast({ ev: 'widget-say', widget: id, ws: j.ws, toast: r.toast, modal: r.modal, close: r.close })
    }
    if (marks) turnMark(w, j)
  } finally {
    rmSync(file, { force: true })
    handling.delete(id)
  }
}

// ---------- streams (widget.json's stream: true; global ones only): its fetch runs all along (spawn), each line of
// JSON it prints its data, other lines its log. The view follows at most every 250 ms, the store every 5 s and as it
// ends. It runs while it's on and a window was shown in the last STREAM_IDLE (and within widgetHours); it stops when
// it's off, gone, reloaded, Stopped in Settings › Resources (until Fetch now, a switch or a reload) and at shutdown;
// after an exit it starts again 1, 2, 4… 60 s later (1 again once it ran a minute)
type Stream = { p?: ChildProcess; since?: number; restarts: number; last?: string; next?: number; wait: number; timer?: NodeJS.Timeout; view?: NodeJS.Timeout; save?: NodeJS.Timeout; data?: unknown; unsaved?: boolean; ending?: boolean; stopped?: boolean; err: string }
export const streams = new Map<string, Stream>()
const STREAM_IDLE = 10 * 60_000
let shownAt = 0 // the last time a window was shown
export const streaming = (w: Entry) => w.m.stream === true && !scoped(w) && sourceOf(w).kind === 'fetch' && ownFetch(w)
export function streamSync(now = Date.now()) {
  if (shown()) shownAt = now
  const ok = (w: Entry) => now - shownAt < STREAM_IDLE && !outside(w, now)
  for (const [id, st] of streams) {
    const w = widgets.get(id)
    if (w && streaming(w) && onOf(w) && !w.s.mock && ok(w)) continue
    if (st.stopped && w && onOf(w)) continue // a Stop stays while it's on: nothing runs
    stopStream(id)
  }
  for (const w of widgets.values()) if (streaming(w) && onOf(w) && !w.s.mock && ok(w) && !streams.get(w.id)?.stopped) startStream(w)
}
function startStream(w: Entry) {
  const was = streams.get(w.id)
  if (was?.p || was?.timer) return
  try {
    trusted(w)
  } catch {
    return
  }
  const script = w.m.script ? resolve(w.dir, w.m.script) : undefined
  if (script && !script.startsWith(w.dir + '/')) return
  const st: Stream = was ?? { restarts: 0, wait: 1, err: '' }
  streams.set(w.id, st)
  const env = envOf(w, { LAKI_REFRESH_REASON: 'stream', ...(script && process.versions.electron && { ELECTRON_RUN_AS_NODE: '1' }) })
  let box: ReturnType<typeof boxRun>
  try {
    box = boxRun(w, script ? process.execPath : '/bin/sh', script ? ['--input-type=module', '-e', RUN_JS, script] : ['-c', w.m.fetch!], env) // F302
  } catch (e) {
    const error = (e as Error).message // on its card, as a fetch's; said once, tried again at each tick
    if (readStore(w.id).error !== error) wLog(w, `stream: ${error}`, 'error'), keep(w, undefined, s => void (s.error = error)), changed()
    return
  }
  const p = spawn(box.cmd, box.args, { cwd: w.dir, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true }) // its group: a stop ends what it started
  p.once('exit', box.done).once('error', box.done)
  own(p, `Extension · ${w.m.name || w.id} (stream)`, `stream:${w.id}`)
  Object.assign(st, { p, since: Date.now(), next: undefined, ending: false })
  if (readStore(w.id).error) keep(w, undefined, s => void (s.error = undefined)) // why it couldn't start, over: it may print nothing for long
  wLog(w, `stream: ${script ? `node ${w.m.script}` : w.m.fetch}`)
  createInterface({ input: p.stdout! }).on('line', line => {
    st.last = line.slice(0, 500)
    let d: unknown
    try {
      d = JSON.parse(line)
    } catch {
      devLog(`widget:${w.id}`, `stream: ${line.slice(0, 300)}`)
      return xlog(w, 'info', 'stream', line)
    }
    st.data = d
    st.unsaved = true
    st.view ??= setTimeout(() => streamView(w.id), 250)
  })
  let part = '' // a line cut between two reads
  p.stderr!.setEncoding('utf8').on('data', raw => {
    const b = box.mask(raw)
    st.err = (st.err + b).slice(-4096)
    const lines = (part + b).split('\n')
    part = lines.pop()!.slice(-LOG_RUN)
    if (lines.length) xlog(w, 'info', 'stream', lines.join('\n'))
  })
  p.stderr!.on('end', () => part && xlog(w, 'info', 'stream', part))
  p.on('error', e => wLog(w, `stream: ${e.message}`, 'error'))
  p.on('exit', (code, sig) => {
    st.p = undefined
    streamView(w.id, true)
    const up = Date.now() - (st.since ?? Date.now())
    const held = code && !st.ending ? heldNamed(w, w.m.fetch, scriptText(w), st.err) : [] // F125
    ran(w.id, { at: st.since ?? Date.now(), ms: up, reason: 'stream', ok: !code || st.ending === true, bytes: 0, error: code && !st.ending ? lastLine(st.err) || `exit ${code}` : undefined, stderr: tail(st.err), exit: code ?? 0, ...(held.length && { kind: 'auth' as const, hint: heldSays(held) }) })
    st.err = ''
    changed()
    if (st.ending || streams.get(w.id) !== st) return // stopped
    if (up >= 60_000) st.wait = 1
    st.restarts++
    st.next = Date.now() + st.wait * 1000
    wLog(w, `stream ended (${sig ?? `exit ${code}`}) after ${Math.round(up / 1000)} s: again in ${st.wait} s`)
    st.timer = setTimeout(() => {
      st.timer = undefined
      if (streams.get(w.id) === st && !st.stopped) streamSync()
    }, st.wait * 1000)
    st.wait = Math.min(60, st.wait * 2)
  })
  changed()
}
// its last line to the view (at), and to the store every 5 s (end: now)
function streamView(id: string, end = false) {
  const st = streams.get(id)
  const w = widgets.get(id)
  if (!st || !w) return
  clearTimeout(st.view)
  st.view = undefined
  if (st.data !== undefined && st.unsaved) {
    w.s = { ...w.s, at: Date.now(), error: undefined }
    w.face = faceOf(w, st.data)
    changed()
  }
  const save = () => {
    clearTimeout(st.save)
    st.save = undefined
    if (!st.unsaved) return
    st.unsaved = false
    keep(w, undefined, s => ((s.data = st.data), (s.at = w.s.at), (s.error = undefined)))
  }
  if (end) save()
  else st.save ??= setTimeout(save, 5000)
}
export function stopStream(id: string, park = false) {
  const st = streams.get(id)
  if (!st) return
  clearTimeout(st.timer)
  st.timer = undefined
  st.ending = true
  streamView(id, true)
  if (st.p) killGroup(st.p)
  if (park) (st.stopped = true), (st.next = undefined)
  else streams.delete(id)
  changed()
}
// Settings › Resources' Stop: until Fetch now, a switch or a reload
export const widgetStreamStop = (id: string) => stopStream(find(id).id, true)
export const streamOf = (id: string): WidgetStream | undefined => (st => st && { running: !!st.p, since: st.p ? st.since : undefined, restarts: st.restarts, last: st.last, next: st.timer ? st.next : undefined, stopped: st.stopped })(streams.get(id))
