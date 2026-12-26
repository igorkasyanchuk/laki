// U73: a list's quick filter (the Bots list, the Workflows index), pure: every word typed found in an item's words (its
// name, group, project, state: asks, working, off, paused…), any case; nothing typed keeps all
import { wsShown } from '../../shared/types.ts'
export type Words = (string | undefined | false | null)[]
export const matchWords = (q: string, words: Words) => (hay => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w)))(words.filter(Boolean).join(' ').toLowerCase())
export const listMatch = <T,>(items: readonly T[], q: string, wordsOf: (t: T) => Words) => (q.trim() ? items.filter(t => matchWords(q, wordsOf(t))) : [...items])
// U153: the Bots list's rows, both parts in the order they're drawn (Schedules.tsx Grouped: no group first, then by name).
// Nothing typed: each lead, then its helpers while it's unfolded or one of them is the open bot, a pinned lead's too; a
// pinned helper once, among the pins. Words typed: over every bot, folded helpers included, the hits alone
type ListBot = { id: string; under?: string; pinned?: number; group?: string }
export function botRows<B extends ListBot>(bots: readonly B[], o: { unfolded: string[]; open?: string; q: string; words: (b: B) => Words }): { pinned: B[]; listed: B[] } {
  const lead = (b: B) => (b.under ? bots.find(l => l.id === b.under) : undefined) // gone: it's a row of its own
  const group = (b: B) => (lead(b) ?? b).group ?? ''
  const hit = !!o.q.trim()
  const withHelpers = (b: B) => (its => [b, ...(hit || o.unfolded.includes(b.id) || its.some(h => h.id === o.open) ? its : [])])(bots.filter(h => h.under === b.id && !h.pinned))
  const pins = bots.filter(b => b.pinned).sort((a, b) => a.pinned! - b.pinned!).flatMap(b => (lead(b) ? [b] : withHelpers(b)))
  const rest = bots.filter(b => !b.pinned && !lead(b)).flatMap(withHelpers).map((b, i) => ({ b, i })).sort((x, y) => group(x.b).localeCompare(group(y.b)) || x.i - y.i).map(x => x.b)
  return { pinned: listMatch(pins, o.q, o.words), listed: listMatch(rest, o.q, o.words) }
}
// the arrows' pick in the matches (Enter opens it): ↓ the next, ↑ the one before, kept inside the list; -1: none yet
export const stepIn = (at: number, n: number, key: string) => (n <= 0 ? -1 : key === 'ArrowDown' ? Math.min(n - 1, at + 1) : key === 'ArrowUp' ? Math.max(0, at - 1) : at)
// U75: Settings' Find: the active match kept inside the list (a new query: from its first; none found: -1); ↓↑ wrap
export const findClamp = (at: number, n: number) => (n ? Math.min(Math.max(0, at), n - 1) : -1)
// U87: the matches shown (the first FIND_MAX) and how many more there are, said under them
export const FIND_MAX = 12
export const findCut = <T,>(all: readonly T[], max = FIND_MAX) => ({ shown: all.slice(0, max), more: Math.max(0, all.length - max) })
export const findMove = (at: number, n: number, key: string) => (n && (key === 'ArrowDown' || key === 'ArrowUp') ? (findClamp(at, n) + (key === 'ArrowDown' ? 1 : -1) + n) % n : findClamp(at, n))
// U143: the sidebar's filter: what a workspace is found by (each typed word in any of them), and why it's there when its
// row doesn't show it: the ticket's or the tab's text a word was found in alone (undefined: its name, branch, PR, project)
type SideWs = { id: string; name?: string; branch?: string; ticket?: { key: string; title?: string }; prUrl?: string; pr?: { number: number; title?: string; author?: string } }
type SideTab = { name: string; alias?: string }
const own = (w: SideWs, project?: string): Words => [wsShown(w), w.name, w.branch, w.pr?.title, w.pr?.author, (n => (n ? `#${n}` : undefined))(w.pr?.number ?? /\/pull\/(\d+)/.exec(w.prUrl ?? '')?.[1]), project]
const extra = (w: SideWs, tabs: readonly SideTab[]) => [...(w.ticket ? [[w.ticket.key, w.ticket.title].filter(Boolean).join(' ')] : []), ...tabs.map(t => (t.alias ? `${t.name} @${t.alias}` : t.name))]
export const sideWords = (w: SideWs, tabs: readonly SideTab[], project?: string): Words => [...own(w, project), ...extra(w, tabs)]
export function sideWhy(q: string, w: SideWs, tabs: readonly SideTab[], project?: string): string | undefined {
  const left = q.toLowerCase().split(/\s+/).filter(x => x && !matchWords(x, own(w, project)))
  return left.length ? extra(w, tabs).find(x => left.some(y => x.toLowerCase().includes(y))) : undefined
}
