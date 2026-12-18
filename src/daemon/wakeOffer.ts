// Continue after the Mac wakes: a turn that was at work as the Mac went to sleep (the app's powerMonitor resume: the
// presence call's slept) and whose chat has said nothing since it woke (its transcript unchanged WAKE_QUIET), or that
// retries an API error since then, gets one offer on its tab (TabView.woke: the Reader's strip, Continue and Dismiss).
// Nothing is sent unless you click Continue (Esc, then "Continue": send's interrupt mode). Its chat writing again, its
// turn's end or a new one, a stop, or Dismiss takes the offer away; once per turn. ponytail: claude's and codex's
// transcripts (meters); another agent's turn isn't watched. R71: a turn that only waits on a command of this Mac's still
// running (its transcript's last tool call has no result yet: waitsOn) gets none, since Continue would cut it off;
// an API retry still gets one at once
import { closeSync, openSync, readSync, statSync } from 'node:fs'
import type { Tab } from '../shared/types.ts'
import { changed, rtOf, sessions, state, tracked } from './core.ts'
import { meterFile, meterView } from './meters.ts'

export const WAKE_QUIET = Number(process.env.LAKI_WAKE_QUIET_MS) || 120_000
type Woke = { at: number; turn: number; file: string; mtime: number; offered?: true; done?: true }
const woke = new Map<string, Woke>() // by tab: as the Mac woke, its turn and its transcript's time
const mtimeOf = (f?: string) => (f ? (statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0) : 0)
// R71: what a quiet turn waits on, by its transcript's last lines: 'tool' while a call of a tool that runs on this Mac
// (Bash and the like; codex's shell) has no result after it, else 'model'. claude's JSONL (an assistant entry's
// tool_use, a user entry's tool_result); codex's rollout (a response_item's function_call or local_shell_call and their
// outputs, by call_id). A line cut by the 64 KB read, or not JSON, is passed over
const LOCAL = /^(Bash|BashOutput|KillShell|KillBash|Read|Write|Edit|MultiEdit|NotebookEdit|Glob|Grep|LS|shell|local_shell|exec_command|apply_patch|write_stdin)$/
export function waitsOn(tail: string): 'tool' | 'model' {
  const open = new Set<string>()
  for (const line of tail.split('\n')) {
    let e: { type?: string; message?: { content?: unknown }; payload?: { type?: string; name?: string; call_id?: string } }
    try {
      e = JSON.parse(line)
    } catch {
      continue
    }
    const parts = Array.isArray(e?.message?.content) ? (e.message.content as { type?: string; id?: string; name?: string; tool_use_id?: string }[]) : []
    if (e?.type === 'assistant') for (const c of parts) if (c?.type === 'tool_use' && c.id && LOCAL.test(c.name ?? '')) open.add(c.id)
    if (e?.type === 'user') for (const c of parts) if (c?.type === 'tool_result' && c.tool_use_id) open.delete(c.tool_use_id)
    const p = e?.type === 'response_item' ? e.payload : undefined
    if (p?.call_id && (p.type === 'local_shell_call' || (p.type === 'function_call' && LOCAL.test(p.name ?? '')))) open.add(p.call_id)
    if (p?.call_id && /_output$/.test(p.type ?? '')) open.delete(p.call_id)
  }
  return open.size ? 'tool' : 'model'
}
const TAIL = 64 * 1024
function tailText(f: string) {
  try {
    const fd = openSync(f, 'r')
    try {
      const size = statSync(f).size
      const b = Buffer.alloc(Math.min(TAIL, size))
      readSync(fd, b, 0, b.length, size - b.length)
      return b.toString('utf8')
    } finally {
      closeSync(fd)
    }
  } catch {
    return ''
  }
}

export function wakeMark(slept: unknown, now = Date.now()) {
  if (typeof slept !== 'number') return
  for (const t of state.tabs) {
    const s = sessions.get(t.id)
    const r = rtOf(t.id)
    if (t.kind !== 'agent' || !tracked(t) || !s || s.exited || r.status !== 'running') continue
    const file = meterFile(t)
    if (!file) continue // no transcript to tell a quiet chat from a busy one: none offered
    woke.set(t.id, { at: now, turn: r.stretchAt ?? 0, file, mtime: mtimeOf(file) })
  }
}
// core's sweepRunning, every few seconds
export function wakeScan(t: Tab, now: number) {
  const w = woke.get(t.id)
  if (!w) return
  const s = sessions.get(t.id)
  const r = rtOf(t.id)
  const wrote = mtimeOf(w.file) > w.mtime
  if (!s || s.exited || r.status !== 'running' || (r.stretchAt ?? 0) !== w.turn || wrote || w.done) {
    woke.delete(t.id) // it went on, ended or was stopped: no offer (an offer shown goes)
    if (w.offered) changed()
    return
  }
  if (w.offered) return
  const retry = meterView(t).retry
  if ((retry && retry.until > now) || (now - w.at >= WAKE_QUIET && waitsOn(tailText(w.file)) === 'model')) (w.offered = true), changed() // R71: a command still running: none
}
export const wakeOffered = (id: string) => !!woke.get(id)?.offered && !woke.get(id)?.done
// Continue's or Dismiss's: the offer goes (Continue's message is the window's send)
export function wakeDismiss(p: { tab?: unknown }) {
  const w = woke.get(String(p.tab))
  if (w) (w.done = true), changed()
  return { ok: true }
}
