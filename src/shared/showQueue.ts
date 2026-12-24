// U56: what agents, bots and workflows put over the window (Shown.tsx): one window at a time, the rest in turn behind it
// or as cards in the corner, and nothing that waits for an answer is ever dropped. A window that comes while you type,
// or over another dialog, is a card with Show instead: it never takes the keyboard from you. Pure: test/show-queue.test.ts
import type { ElicitField } from './elicit.ts'

export type ShowItem = ShowWhat & { updating?: true /* A69: a stay window answered: till its agent changes it */; key: number; id?: string /* a popup's: answered elsewhere, it goes everywhere */; run: string; name: string; title: string; body: string; choices?: string[]; waits?: true /* a form, a page or a control that answers */; tab?: string /* the agent's that showed it */; ws?: string /* that tab's workspace */; dirty?: true /* you typed in its form */; stale?: true /* R65, R66: nothing waits for its answer any more */ }
// F34: what a window has besides its words (daemon/showWhat.ts). A file: its path from its workspace's storage folder
// (wt: from its worktree), none for one of no workspace's (a bot's own), read by the window as popupFile. live: the
// page's laki.answer is awaited
export type ShowKind = 'image' | 'video' | 'page' | 'md' | 'pdf' | 'text' | 'folder' | 'file'
export type ShowRef = { name: string; kind: ShowKind; size: number; at: number; ws?: string; path?: string; wt?: true; live?: true }
export type ShowWhat = { files?: ShowRef[]; compare?: true; ui?: string /* the UI kit's JSON */; form?: ElicitField[] }
export type Shows<T extends ShowItem = ShowItem> = { up?: T; next: T[] /* its turn comes as the one up closes */; cards: T[] }
export const NO_SHOWS: Shows<never> = { next: [], cards: [] }
export const TYPING_MS = 1500 // typed this lately: you're writing
export const CARDS_UP = 3 // cards drawn; the rest are a line that names who they're from
const TOLD_KEPT = 50 // ponytail: cards that only tell, past this the oldest go (a night of a workflow's popovers); one that asks stays

const asks = (x: ShowItem) => !!x.choices?.length || !!x.waits
const has = (q: Shows, id?: string) => !!id && [q.up, ...q.next, ...q.cards].some(x => x?.id === id)
export { has as showHas } // showPick brings up only one it has: this window may not (it connected while Recording mode hid it)
const capped = <T extends ShowItem>(l: T[]) => {
  let over = l.filter(x => !asks(x)).length - TOLD_KEPT
  return over > 0 ? l.filter(x => asks(x) || over-- <= 0) : l
}

// one more: card (a popover), or a window. typedAt: the last key you pressed; dialog: one that isn't the queue's is open
export function showAdd<T extends ShowItem>(q: Shows<T>, x: T, o: { card?: boolean; typedAt?: number; dialog?: boolean; now?: number } = {}): Shows<T> {
  if (has(q, x.id)) return q // a window that connects again is sent what waits again
  if (o.card) return { ...q, cards: capped([...q.cards, x]) }
  if (q.up) return { ...q, next: capped([...q.next, x]) }
  const busy = o.dialog || (o.now ?? Date.now()) - (o.typedAt ?? 0) < TYPING_MS
  return busy ? { ...q, cards: capped([...q.cards, x]) } : { ...q, up: x }
}
// V48: the room one picture or video gets in its window, by its own size: never bigger than it is (an icon sits in a small
// window, not blown up), never past 88% of the window either way (a tall phone shot, a panorama, a retina screenshot
// shrink to it). The window's width too: its words need SHOW_MIN. SHOW_CHROME: its head, foot and a Reply line
export const SHOW_MIN = 420
export const SHOW_CHROME = 150
export function fitShowBox(natW: number, natH: number, viewW: number, viewH: number): { width: number; height: number } {
  const [maxW, maxH] = [viewW * 0.88, Math.max(120, viewH * 0.88 - SHOW_CHROME)]
  const k = natW > 0 && natH > 0 ? Math.min(1, maxW / natW, maxH / natH) : 0
  return { width: Math.round(Math.min(maxW, Math.max(SHOW_MIN, natW * k))), height: Math.round(Math.min(maxH, Math.max(120, natH * k))) }
}
// one you asked for yourself (an alert's thumbnail, Recently shown): up now, the one that was takes the next turn
export const showNow = <T extends ShowItem>(q: Shows<T>, x: T): Shows<T> => (has(q, x.id) ? q : { ...q, up: x, next: q.up ? [q.up, ...q.next] : q.next })
// a card's Show: the window now, or the next one when one is up
export const showOpen = <T extends ShowItem>(q: Shows<T>, key: number): Shows<T> => {
  const x = q.cards.find(c => c.key === key)
  if (!x) return q
  const cards = q.cards.filter(c => c !== x)
  return q.up ? { ...q, next: [x, ...q.next], cards } : { ...q, up: x, cards }
}
// A46: one changed by its agent while it's up: what it shows now, where it was, as yours as it was (what you typed, its
// place); not here (closed, or a window opened since): nothing comes up
// A69: a stay window answered: Updating, in its place, till its agent's change (showPatch) clears it
export function showBusy<T extends ShowItem>(q: Shows<T>, id: string): Shows<T> {
  const of = (x: T): T => (x.id === id ? { ...x, updating: true } : x)
  return has(q, id) ? { ...(q.up && { up: of(q.up) }), next: q.next.map(of), cards: q.cards.map(of) } : q
}
export function showPatch<T extends ShowItem>(q: Shows<T>, id: string, now: Omit<T, 'key'>): Shows<T> {
  if (!has(q, id)) return q
  const of = (x: T): T => (x.id !== id ? x : ({ ...now, key: x.key, ...(x.dirty && { dirty: true }), ...(x.stale && { stale: true }) } as T))
  return { ...(q.up && { up: of(q.up) }), next: q.next.map(of), cards: q.cards.map(of) }
}
// F36: one that waits, picked by its id (Needs you, the Board, the menu bar, a tab's bubble): up now, the one that was next
export const showPick = <T extends ShowItem>(q: Shows<T>, id: string): Shows<T> => {
  const x = [...q.next, ...q.cards].find(x => x.id === id)
  return x ? { up: x, next: [...(q.up ? [q.up] : []), ...q.next.filter(y => y !== x)], cards: q.cards.filter(y => y !== x) } : q
}
// gone (closed, answered here or elsewhere): the window's place goes to the next in turn
const without = <T extends ShowItem>(q: Shows<T>, is: (x: T) => boolean): Shows<T> => {
  if (![q.up, ...q.next, ...q.cards].some(x => x && is(x))) return q
  const next = q.next.filter(x => !is(x))
  const up = q.up && !is(q.up) ? q.up : next.shift()
  return { ...(up && { up }), next, cards: q.cards.filter(x => !is(x)) }
}
export const showDrop = <T extends ShowItem>(q: Shows<T>, key: number) => without(q, x => x.key === key)
// answered elsewhere, its time up, its agent gone: gone here too, but the form you're typing in stays, as stale: what you
// typed can still be copied, or go as a message (R66)
const stale = <T extends ShowItem>(x: T): T => ({ ...x, stale: true as const })
export const showGone = <T extends ShowItem>(q: Shows<T>, id: string, dirty = q.up?.id === id && !!q.up.dirty): Shows<T> => (dirty && q.up?.id === id ? (q.up.stale ? q : { ...q, up: stale(q.up) }) : without(q, x => x.id === id))
export const showTouched = <T extends ShowItem>(q: Shows<T>, id: string): Shows<T> => (q.up?.id === id && !q.up.dirty ? { ...q, up: { ...q.up, dirty: true as const } } : q)
// R65: a daemon that started again waits for none of what was up before: live is what it waits for now
export function showLive<T extends ShowItem>(q: Shows<T>, live: ReadonlySet<string>): Shows<T> {
  const lost = (x?: T) => !!x?.id && asks(x) && !x.stale && !live.has(x.id)
  if (![q.up, ...q.next, ...q.cards].some(lost)) return q
  const of = (x: T) => (lost(x) ? stale(x) : x)
  return { ...(q.up && { up: of(q.up) }), next: q.next.map(of), cards: q.cards.map(of) }
}
// an answer in words, for when only a message can carry it
export type ShowAnswer = { choice?: string; values?: unknown; value?: unknown; action?: string }
export function showSaid(s: Pick<ShowItem, 'title' | 'form'>, p: ShowAnswer): string {
  const head = `About “${s.title}”`
  if (p.choice !== undefined) return `${head}: ${p.choice}`
  if (p.values && typeof p.values === 'object') {
    const v = p.values as Record<string, unknown>
    const of = (f: ElicitField) => (f.type === 'boolean' ? (v[f.name] === true ? 'yes' : 'no') : (x => f.options?.find(o => o.value === x)?.label ?? x)(String(v[f.name] ?? '').trim()))
    return `${head}:\n${(s.form ?? []).flatMap(f => (t => (t ? [`- ${f.title}: ${t}`] : []))(of(f))).join('\n')}`
  }
  return `${head}: ${[p.action, typeof p.value === 'string' ? p.value : p.value == null ? '' : JSON.stringify(p.value)].filter(Boolean).join(' ')}`
}
// U62: your words about what it shows, naming the file you looked at
export const showReply = (text: string, files: Pick<ShowRef, 'name' | 'path'>[]) => (files.length ? `About ${files.map(f => f.path ?? f.name).join(' and ')}, which you showed me:\n${text}` : text)
// its run opened: the window goes out of its way, those behind it wait as cards; keep (U62: you went to the tab that
// asks): itself too
export const showAside = <T extends ShowItem>(q: Shows<T>, keep = false): Shows<T> => ({ next: [], cards: [...q.cards, ...(keep && q.up ? [q.up] : []), ...q.next] })
// the cards drawn (one that asks before one that tells, the oldest first) and who the rest are from. held (U59): the
// keys drawn as the pointer came over them: these alone, in that order, so nothing moves under it; those that came since
// wait in the rest
export function showCards<T extends ShowItem>(q: Shows<T>, max = CARDS_UP, held?: readonly number[]): { cards: T[]; more: number; from: string[] } {
  const all = [...q.cards.filter(asks), ...q.cards.filter(x => !asks(x)).reverse()] // of those that tell, the newest
  const cards = held ? held.flatMap(k => all.find(x => x.key === k) ?? []) : all.slice(0, max)
  const rest = all.filter(x => !cards.includes(x))
  return { cards, more: rest.length, from: [...new Set(rest.map(x => x.name).filter(Boolean))] }
}
