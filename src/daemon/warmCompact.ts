// C4: Compact before the cache goes cold (settings.warmCompact, off unless true): a big idle Claude chat (shared
// coldCache: past COLD_MIN tokens) sent /compact once, shortly before its prompt cache expires, while nobody is at it:
// its Reader box empty, no key from a client in the last minute. Never codex (its own async compaction covers it). The
// view's warmed: when it was sent, till a prompt of yours starts a turn (the Reader's line instead of Cache went cold).
// ponytail: a 20 s sweep (main.ts ticks), not a timer per tab: it fires 2:00 to 1:40 before the cache expires
import type { CtxLast, Tab } from '../shared/types.ts'
import { coldCache } from '../shared/prices.ts'
import { capOver } from './cap.ts'
import { log, rtOf, sessions, state } from './core.ts'
import { meterView } from './meters.ts'
import { send } from './queue.ts'

export const WARM_AHEAD = 2 * 60e3
const TYPED_QUIET = 60e3
export type WarmTab = { on: boolean; agent?: string; status?: string; used?: number; last?: CtxLast; draft?: string; typedAt?: number; done?: number; held?: boolean /* R87: over its spend cap, at its plan limit, something queued, or its workspace archived */ }
// compact it now: warm now, cold within WARM_AHEAD, idle and untouched, not already for this answer. R87: never one that
// can't run it now (held): it would run later, on a cold cache
export function warmDecide(now: number, t: WarmTab): boolean {
  if (!t.on || t.held || t.agent !== 'claude' || t.status !== 'idle' || t.draft?.trim() || (t.typedAt !== undefined && now - t.typedAt < TYPED_QUIET)) return false
  if (!t.last?.at || t.done === t.last.at) return false
  const o = { agent: t.agent, used: t.used, last: t.last }
  return !coldCache(o, now) && !!coldCache(o, now + WARM_AHEAD)
}

const typed = new Map<string, number>()
const warmed = new Map<string, { at: number; for: number }>()
export const warmTyped = (tab: unknown) => void (typeof tab === 'string' && typed.set(tab, Date.now())) // main.ts input: a client's key
export function warmedOf(t: Tab) {
  const w = warmed.get(t.id)
  return w && (rtOf(t.id).turnFrom ?? 0) < w.at + 60e3 ? w.at : undefined // its own /compact's turn, not one of yours since
}
export function warmTick(now = Date.now()) {
  if (state.settings?.warmCompact !== true) return
  for (const t of state.tabs) {
    const s = sessions.get(t.id)
    if (t.preset !== 'claude' || !s || s.exited) continue
    const c = meterView(t).context
    const held = capOver(t.workspace) || !!rtOf(t.id).limit || !!t.queue?.length || !!state.workspaces.find(w => w.id === t.workspace)?.archived // normal states: nothing logged
    if (!warmDecide(now, { on: true, held, agent: t.preset, status: rtOf(t.id).status, used: c?.used, last: c?.last, draft: t.draft, typedAt: typed.get(t.id), done: warmed.get(t.id)?.for })) continue
    warmed.set(t.id, { at: now, for: c!.last!.at })
    try {
      send({ target: t.id, text: '/compact' })
      log(`warm compact ${t.workspace} ${t.name}: ${Math.round(c!.used / 1000)}k tokens, its cache would go cold in under 2 minutes`)
    } catch (e) {
      log(`warm compact ${t.workspace} ${t.name}: not sent: ${(e as Error).message}`)
    }
  }
}
