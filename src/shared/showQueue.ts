// U56: what agents, bots and workflows put over the window (Shown.tsx): one window at a time, the rest in turn behind it
// or as cards in the corner, and nothing that waits for an answer is ever dropped. A window that comes while you type,
// or over another dialog, is a card with Show instead: it never takes the keyboard from you. Pure: test/show-queue.test.ts
import type { ElicitField } from './elicit.ts'

export type ShowItem = ShowWhat & { key: number; id?: string /* a popup's: answered elsewhere, it goes everywhere */; run: string; name: string; title: string; body: string; choices?: string[]; waits?: true /* a form, a page or a control that answers */ }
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
// a card's Show: the window now, or the next one when one is up
export const showOpen = <T extends ShowItem>(q: Shows<T>, key: number): Shows<T> => {
  const x = q.cards.find(c => c.key === key)
  if (!x) return q
  const cards = q.cards.filter(c => c !== x)
  return q.up ? { ...q, next: [x, ...q.next], cards } : { ...q, up: x, cards }
}
// gone (closed, answered here or elsewhere): the window's place goes to the next in turn
const without = <T extends ShowItem>(q: Shows<T>, is: (x: T) => boolean): Shows<T> => {
  if (![q.up, ...q.next, ...q.cards].some(x => x && is(x))) return q
  const next = q.next.filter(x => !is(x))
  const up = q.up && !is(q.up) ? q.up : next.shift()
  return { ...(up && { up }), next, cards: q.cards.filter(x => !is(x)) }
}
export const showDrop = <T extends ShowItem>(q: Shows<T>, key: number) => without(q, x => x.key === key)
export const showGone = <T extends ShowItem>(q: Shows<T>, id: string) => without(q, x => x.id === id)
// its run opened: the window goes out of its way, those behind it wait as cards
export const showAside = <T extends ShowItem>(q: Shows<T>): Shows<T> => ({ next: [], cards: [...q.cards, ...q.next] })
// the cards drawn (one that asks before one that tells, the oldest first) and who the rest are from
export function showCards<T extends ShowItem>(q: Shows<T>, max = CARDS_UP): { cards: T[]; more: number; from: string[] } {
  const all = [...q.cards.filter(asks), ...q.cards.filter(x => !asks(x)).reverse()] // of those that tell, the newest
  const rest = all.slice(max)
  return { cards: all.slice(0, max), more: rest.length, from: [...new Set(rest.map(x => x.name).filter(Boolean))] }
}
