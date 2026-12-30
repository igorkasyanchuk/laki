// A65: laki ask (shared/tools.ts askAgent) without a look at the whole view each second: askNow, one tab's status, last
// answer, queue and question, read as the view moves (viewTick); and who waits on whom while an ask is open (asker tab →
// target tab, till its end or its minutes), so a question that would close a cycle (B asks A while A waits on B) is
// refused: neither turn could start
import { randomUUID } from 'node:crypto'
import { agentCaller, agentTab, resolveTarget, rtOf, save, state, statusOf, tabView } from './core.ts'
import { hiddenNo } from './rpcGates.ts'
import { askKey, wentIn } from './queue.ts'
import { agentSaid } from '../shared/fence.ts'

// A285: every open question of a tab is an edge of its own, by its id: a second one hides none
type Edge = { to: string; until: number }
const waits = new Map<string, Map<string, Edge>>()
const live = (id: string) => {
  const m = waits.get(id)
  for (const [k, w] of m ?? []) if (w.until <= Date.now()) m!.delete(k)
  if (m && !m.size) waits.delete(id)
  return [...(m?.values() ?? [])].map(w => w.to)
}
// the asker: the calling agent's own tab (from: the daemon's reading of who calls, never a word of the caller's). on: its
// id, for its end; an end without one (an older laki): all of the tab's
export function askWait(p: { from?: unknown; target?: unknown; on?: unknown; minutes?: unknown; id?: unknown }): { ok: true; tab?: string; id?: string } {
  const asker = agentTab(p.from)?.id ?? ''
  if (!asker) return { ok: true } // not an agent's: nothing waits on it
  if (p.on !== true) return askOver(asker, typeof p.id === 'string' ? p.id : undefined), { ok: true }
  const to = resolveTarget(String(p.target ?? '')).id
  const seen = new Set([to])
  for (const x of seen) for (const y of live(x)) seen.add(y) // a Set's walk takes what's added on the way
  if (seen.has(asker)) throw new Error(`a cycle: ${to === asker ? 'that is you' : 'it waits on your answer already'}: answer it first, then ask`)
  const until = Date.now() + Math.min(Math.max(Number(p.minutes) || 15, 1), 24 * 60) * 60_000
  const id = randomUUID().slice(0, 8)
  waits.set(asker, (waits.get(asker) ?? new Map<string, Edge>()).set(id, { to, until }))
  const t = state.tabs.find(x => x.id === to)
  if (t) (t.asked = { ...t.asked, until: Math.max(t.asked?.until ?? 0, until) }), save()
  return { ok: true, tab: to, id }
}
// R183: its end: a target keeps what was typed in only while another ask waits on it
function askOver(asker: string, id?: string) {
  const m = waits.get(asker)
  const over = id === undefined ? [...(m?.values() ?? [])] : [m?.get(id)].filter(w => !!w)
  if (id === undefined) waits.delete(asker)
  else if (m?.delete(id) && !m.size) waits.delete(asker)
  const still = new Set([...waits.keys()].flatMap(live))
  for (const t of state.tabs) if (t.asked && over.some(w => w.to === t.id) && !still.has(t.id)) delete t.asked, save()
}
// A281: a trusted client reads the fate of its own questions alone: the last 50 it sent, in memory (tab, askKey, when)
const theirs = new Map<string, { tab: string; k: string; at: number }[]>()
export const clientAsked = (client: string, tab: string, text: string) => void theirs.set(client, [...(theirs.get(client) ?? []), { tab, k: askKey(text), at: Date.now() }].slice(-50))
// main.ts clientNo, after its scope, projects and Recording mode: why not
export function clientAskNo(client: string, p: { tab?: unknown; text?: unknown }) {
  if (typeof p.text === 'string' && theirs.get(client)?.some(x => x.tab === p.tab && x.k === askKey(p.text as string))) return
  throw new Error(`no question of yours like this was sent to ${String(p.tab ?? '').slice(0, 80)} since Laki started. If you sent it, it's there: don't send it again, look at its screen (laki screen, laki_screen)`)
}
// one tab as an ask reads it: its status, last answer, queue, usage limit and what it asks the user. text (R155): that
// ask's own message, sent after: went: typed in, with the answer it had by then; null: not (it's in the queue, or was
// taken out of it or changed there)
export function askNow(p: { tab?: unknown; from?: unknown; text?: unknown; after?: unknown; byClient?: string }) {
  const t = state.tabs.find(x => x.id === p.tab)
  if (!t) return { gone: true as const }
  const me = agentCaller(p.from)
  if (me) hiddenNo(me, state.workspaces.find(w => w.id === t.workspace), t.id) // Recording mode: a private workspace's words are none to another's agent
  const v = tabView(t, statusOf(t))
  const sent = typeof p.text === 'string' ? wentIn(t, q => q === p.text || agentSaid(q)?.text === p.text, Number(p.after) || 0) ?? (t.asked && t.asked.until > Date.now() ? t.asked.went?.findLast(x => x.at >= (Number(p.after) || 0) && x.k === askKey(p.text as string)) : undefined) : undefined // R183: typed in by the daemon before this one
  return { status: v.status, last: v.last, queue: p.byClient ? v.queue?.filter(q => q === p.text || agentSaid(q)?.text === p.text) : v.queue, limit: v.limit, ...(typeof p.text === 'string' && { went: sent ? { last: sent.last } : null }), ...(sent && (rtOf(t.id).lastAt ?? 0) > sent.at && { fresh: true as const }), // A286: a turn ended with words of its own since it was typed in. ponytail: a Stop hook that comes only after the next message was typed in counts as that one's
    ...(v.ask?.question && { ask: v.ask.question.slice(0, 300) }) }
}
