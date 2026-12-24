// A65: laki ask (shared/tools.ts askAgent) without a look at the whole view each second: askNow, one tab's status, last
// answer, queue and question, read as the view moves (viewTick); and who waits on whom while an ask is open (asker tab →
// target tab, till its end or its minutes), so a question that would close a cycle (B asks A while A waits on B) is
// refused: neither turn could start
import { agentCaller, agentTab, resolveTarget, state, statusOf, tabView } from './core.ts'
import { hiddenNo } from './rpcGates.ts'
import { wentIn } from './queue.ts'
import { agentSaid } from '../shared/fence.ts'

const waits = new Map<string, { to: string; until: number }>()
const live = (id: string) => (w => (w && w.until > Date.now() ? w.to : (w && waits.delete(id), undefined)))(waits.get(id))
// the asker: the calling agent's own tab (from: the daemon's reading of who calls, never a word of the caller's)
export function askWait(p: { from?: unknown; target?: unknown; on?: unknown; minutes?: unknown }) {
  const asker = agentTab(p.from)?.id ?? ''
  if (!asker) return { ok: true } // not an agent's: nothing waits on it
  if (p.on !== true) return void waits.delete(asker), { ok: true }
  const to = resolveTarget(String(p.target ?? '')).id
  for (let x: string | undefined = to, n = 0; x && n < 50; x = live(x), n++) if (x === asker) throw new Error(`a cycle: ${to === asker ? 'that is you' : 'it waits on your answer already'}: answer it first, then ask`)
  if (asker) waits.set(asker, { to, until: Date.now() + Math.min(Math.max(Number(p.minutes) || 15, 1), 24 * 60) * 60_000 })
  return { ok: true, tab: to }
}
// one tab as an ask reads it: its status, last answer, queue, usage limit and what it asks the user. text (R155): that
// ask's own message, sent after: went: typed in, with the answer it had by then; null: not (it's in the queue, or was
// taken out of it or changed there)
export function askNow(p: { tab?: unknown; from?: unknown; text?: unknown; after?: unknown }) {
  const t = state.tabs.find(x => x.id === p.tab)
  if (!t) return { gone: true as const }
  const me = agentCaller(p.from)
  if (me) hiddenNo(me, state.workspaces.find(w => w.id === t.workspace), t.id) // Recording mode: a private workspace's words are none to another's agent
  const v = tabView(t, statusOf(t))
  const sent = typeof p.text === 'string' ? wentIn(t, q => q === p.text || agentSaid(q)?.text === p.text, Number(p.after) || 0) : undefined
  return { status: v.status, last: v.last, queue: v.queue, limit: v.limit, ...(typeof p.text === 'string' && { went: sent ? { last: sent.last } : null }), ...(v.ask?.question && { ask: v.ask.question.slice(0, 300) }) }
}
