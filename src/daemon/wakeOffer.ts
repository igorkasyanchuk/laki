// Continue after the Mac wakes: a turn that was at work as the Mac went to sleep (the app's powerMonitor resume: the
// presence call's slept) and whose chat has said nothing since it woke (its transcript unchanged WAKE_QUIET), or that
// retries an API error since then, gets one offer on its tab (TabView.woke: the Reader's strip, Continue and Dismiss).
// Nothing is sent unless you click Continue (Esc, then "Continue": send's interrupt mode). Its chat writing again, its
// turn's end or a new one, a stop, or Dismiss takes the offer away; once per turn. ponytail: claude's and codex's
// transcripts (meters); another agent's turn isn't watched
import { statSync } from 'node:fs'
import type { Tab } from '../shared/types.ts'
import { changed, rtOf, sessions, state, tracked } from './core.ts'
import { meterFile, meterView } from './meters.ts'

export const WAKE_QUIET = Number(process.env.LAKI_WAKE_QUIET_MS) || 120_000
type Woke = { at: number; turn: number; file: string; mtime: number; offered?: true; done?: true }
const woke = new Map<string, Woke>() // by tab: as the Mac woke, its turn and its transcript's time
const mtimeOf = (f?: string) => (f ? (statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0) : 0)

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
  if (now - w.at >= WAKE_QUIET || (retry && retry.until > now && now - w.at < WAKE_QUIET)) (w.offered = true), changed()
}
export const wakeOffered = (id: string) => !!woke.get(id)?.offered && !woke.get(id)?.done
// Continue's or Dismiss's: the offer goes (Continue's message is the window's send)
export function wakeDismiss(p: { tab?: unknown }) {
  const w = woke.get(String(p.tab))
  if (w) (w.done = true), changed()
  return { ok: true }
}
