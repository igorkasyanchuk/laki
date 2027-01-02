// U108: where you read in a chat (by tab) and in a Review (by workspace), kept while its page is away: in this window's
// memory only
import type { LeftAt, ReaderLine } from './text.ts'

// U139: what this window shows of its tabs, for the daemon and its own notices: none under a page (Board, Settings, Bots…)
// or a phone's drawer, so a turn that ends there gets its dot, its Needs you row and its notification. Under a page, tab is
// still the one selected: the daemon finds its workspace by it (files.ts viewWs: the Review tab's numbers; the words voice knows)
export const inSight = (o: { drawer: boolean; page: boolean; tab: string | null; tabs: string[] }) => (o.drawer ? { tab: null, tabs: [] as string[] } : { tab: o.tab, tabs: o.page ? [] : o.tabs })

// n: the message at the top, counted from the chat's first (the ones not loaded too); text: how it starts; off: its top
// from the frame's, px; left, limit: the Reader's own (Latest / New reply, Load earlier)
export type ReadPlace = { n: number; text: string; off: number; left: LeftAt | null; limit?: number }
export const readPlaces = new Map<string, ReadPlace>()

// U376: the last thing you saw of a chat you left at its end: its message (n, text: as ReadPlace's), how long it was and how
// many blocks of it were drawn (an agent's next words may join it)
export type SeenAt = { n: number; text: string; len: number; blocks: number }
export const seenPlaces = new Map<string, SeenAt>()
export const seenOf = (said: ReaderLine[], earlier: number, blocks: number): SeenAt | undefined => (l => l && { n: earlier + said.length - 1, text: l.text.slice(0, 80), len: l.text.length, blocks })(said.at(-1))
// where what the agent said since begins: its message among the ones loaded, and the block of it when you saw its start.
// None: nothing of the agent's came, or the chat is another one now
export function newFrom(s: SeenAt | undefined, said: ReaderLine[], earlier: number): { i: number; block?: number } | undefined {
  if (!s) return
  const at = s.n - earlier, was = said[at]
  if (!was?.text.startsWith(s.text)) return
  if (was.who === 'agent' && was.text.length > s.len) return { i: at, block: s.blocks }
  const i = said.findIndex((x, j) => j > at && x.who === 'agent')
  return i < 0 ? undefined : { i }
}
// drawn: a message's blocks, its Markdown's own children
export const blocksIn = (row: Element | null | undefined) => row?.querySelector(':scope > .md')?.children.length ?? 0
// the element that begins it in the chat's box, when it and all below are taller than the box: there's more than it shows
export function newIn(box: HTMLElement, at: { i: number; block?: number }): HTMLElement | undefined {
  const rows = [...box.querySelectorAll<HTMLElement>('.rd-agent[data-i]')].filter(x => Number(x.dataset.i) >= at.i)
  for (const x of rows) x.style.contentVisibility = 'visible' // its real height, not the guess of one not drawn yet
  const block = at.block !== undefined && rows[0]?.dataset.i === String(at.i) ? (rows[0].querySelector(':scope > .md')?.children[at.block] as HTMLElement | undefined) : undefined
  const el = at.block !== undefined && rows[0]?.dataset.i === String(at.i) ? (block ?? rows[1]) : rows[0]
  const tall = !!el && box.getBoundingClientRect().top - box.scrollTop + box.scrollHeight - el.getBoundingClientRect().top > box.clientHeight
  for (const x of rows) x.style.contentVisibility = ''
  return tall ? el : undefined
}

// a tab's Reader going away: at its end it keeps what you had seen (seen), else where you were. top: the first message in
// sight (its place in said) and its offset
export function readKeep(tab: string, pinned: boolean, top: { i: number; off: number } | undefined, now: { said: ReaderLine[]; earlier: number; left: LeftAt | null; limit?: number }, seen?: SeenAt) {
  if (pinned && seen) seenPlaces.set(tab, seen)
  else seenPlaces.delete(tab)
  if (pinned || !top || !now.said[top.i]) return void readPlaces.delete(tab)
  readPlaces.set(tab, { n: now.earlier + top.i, text: now.said[top.i].text.slice(0, 80), off: top.off, left: now.left, ...(now.limit && { limit: now.limit }) })
}
// its message among the ones loaded now; -1: it's gone, so the chat's end
export const readAt = (p: ReadPlace | undefined, said: ReaderLine[], earlier: number) => (p && said[p.n - earlier]?.text.startsWith(p.text) ? p.n - earlier : -1)

// a Review's file at the top and its offset; a file asked for (reviewFile.ts) goes first
export type ReviewPlace = { path: string; off: number }
export const reviewPlaces = new Map<string, ReviewPlace>()
export const reviewAt = (ws: string, asked: { ws: string; path: string }) => (asked.ws === ws && asked.path ? undefined : reviewPlaces.get(ws))

// a box scrolled so that el's top is off px from its own, for a few frames: what's around has its height only once drawn
// (content-visibility), so the first may stop short, at the box's end for now (data-jumped: the Reader isn't pinned by it)
const holds = new WeakMap<HTMLElement, number>()
export function holdAt(box: HTMLElement, el: HTMLElement, off: number, frames = 8) {
  if (frames > 0) box.dataset.jumped = '1'
  else delete box.dataset.jumped
  box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - off
  if (frames > 0) holds.set(box, requestAnimationFrame(() => (el.isConnected ? holdAt(box, el, off, frames - 1) : delete box.dataset.jumped)))
}
// its frames left end: you asked for another place meanwhile (Latest, right as you're back), and they'd take you from it
export function letGo(box: HTMLElement) {
  cancelAnimationFrame(holds.get(box) ?? 0)
  delete box.dataset.jumped
}

// U123: a chat's read onto the one here (meters.ts windowed): all of it, or (tail) its lines from there on; the ones
// before are the very ones here, so they aren't drawn again. earlier moves on as the window does: as many go off the top.
// None: it doesn't fit what's here, read it whole
export function joinTail<L>(was: { said: L[]; earlier: number } | undefined, r: { said?: L[]; tail?: number; earlier?: number }): L[] | undefined {
  if (r.tail === undefined) return r.said ?? []
  const off = (r.earlier ?? 0) - (was?.earlier ?? 0)
  if (!was || off < 0 || was.said.length < off + r.tail) return
  return [...was.said.slice(off, off + r.tail), ...(r.said ?? [])]
}
// U164: a row's key: its message's place in the whole chat (the ones above the window counted), so a row stays its own as
// the window of 400 slides and the browser's scroll anchoring holds what you read. part: which of the message's rows
export const rowKey = (earlier: number, i: number, part = '') => `${part}${earlier + i}`

// U159: how you left a page (the Board, Bird view), by its name: its words, what it shows, and where each box of it that
// scrolls stood (pageScroll.ts: the page's own first). This window's memory alone; back: the page on screen came by Back or
// Forward (App's travel), so its place comes back too; by a click it opens at its top
export type PagePlace = { q?: string; show?: string; at?: [top: number, left: number][] }
export const pagePlaces = new Map<string, PagePlace>()
export const placeKeep = (page: string, p: PagePlace) => void pagePlaces.set(page, { ...pagePlaces.get(page), ...p })
export const came = { back: false }
