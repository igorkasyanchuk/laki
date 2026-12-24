// U133: a long answer in the Reader, read from its start: at the chat's end a chip that goes to its first line; inside it
// a bar over the chat with your question, the section you're in (a menu of them) and how far you are. Only the answer
// under the pane's top edge is measured, in the Reader's own onScroll, once a frame (readingOf); what it finds is a store
// of its own, so a scroll draws these two and nothing of the chat
import { useMemo, useSyncExternalStore } from 'react'
import { typedOf, splitReply } from '../../shared/promptHistory'
import { agentSaid } from '../../shared/fence'
import { outlineItems } from './MarkdownView'
import { holdAt } from './places'
import { type Reading, readingAt } from './readerTurns'
import type { ReaderLine } from './text'
import { Icon, useMenu } from './ui'
import './readerBar.css'

type At = (Reading & { i: number; el: HTMLElement; head?: string; heads: boolean }) | undefined
export type ReadStore = { get: () => At; on: (f: () => void) => () => void; measure: (s: HTMLElement | null, end: () => boolean, running: boolean) => void }
const HEADS = '.md :is(h1, h2, h3, h4, h5, h6)'
const EDGE = 52 // the glass over the chat's top edge (ui.tsx ScrollEdge), and the bar on it
export function readStore(): ReadStore {
  let at: At
  let frame = 0
  const heard = new Set<() => void>()
  const read = (s: HTMLElement, end: boolean, running: boolean): At => {
    const v = s.getBoundingClientRect()
    // the rows are in order: the last one that starts above the top edge. Each row's own box only (content-visibility: what's
    // inside one out of sight has no real place), then the headings of that one, which is in sight
    const rows = s.querySelectorAll<HTMLElement>('.rd-agent[data-i]')
    let [a, b] = [0, rows.length]
    while (a < b) (m => (rows[m].getBoundingClientRect().top < v.top - 1 ? (a = m + 1) : (b = m)))((a + b) >> 1)
    const el = rows[a - 1]
    if (!el) return
    const r = el.getBoundingClientRect()
    const now = readingAt({ top: r.top, bottom: r.bottom, viewTop: v.top, viewHeight: s.clientHeight, end })
    if (!now || (now.is === 'start' && running)) return
    const heads = now.is === 'middle' ? [...el.querySelectorAll(HEADS)].filter(h => h.textContent?.trim()) : []
    return { ...now, i: Number(el.dataset.i), el, heads: heads.length > 0, head: heads.findLast(h => h.getBoundingClientRect().top <= v.top + EDGE + 8)?.textContent?.trim() }
  }
  const same = (x: At, y: At) => x === y || (!!x && !!y && x.is === y.is && x.i === y.i && x.el === y.el && x.head === y.head && x.heads === y.heads && (x.is === 'start' ? x.screens : x.at) === (y.is === 'start' ? y.screens : y.at))
  return {
    get: () => at,
    on: f => (heard.add(f), () => void heard.delete(f)),
    measure: (s, end, running) => {
      if (!s || frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const now = s.isConnected && s.clientHeight ? read(s, end(), running) : undefined
        if (!same(at, now)) (at = now), heard.forEach(f => f())
      })
    },
  }
}

export function ReadStart({ store, scroll, unpin }: { store: ReadStore; scroll: () => HTMLElement | null; unpin: () => void }) {
  const at = useSyncExternalStore(store.on, store.get)
  if (at?.is !== 'start') return null
  return (
    <div className="rd-end rd-start">
      <button type="button" className="rd-chip" data-tip="This answer's first line, at the top" onClick={() => (s => s && (unpin(), holdAt(s, at.el, EDGE)))(scroll())}>
        <Icon name="arrowUp" size={12} /> Read from the start · {at.screens} screens
      </button>
    </div>
  )
}

// said: its message; toMsg: to one of them; phone: the question and the line only
export function ReadBar({ store, said, toMsg, phone }: { store: ReadStore; said: ReaderLine[]; toMsg: (i: number) => void; phone: boolean }) {
  const at = useSyncExternalStore(store.on, store.get)
  const [menu, openMenu] = useMenu()
  const i = at?.i ?? -1
  const you = useMemo(() => said.findLastIndex((x, k) => k < i && x.who === 'you'), [said, i])
  if (at?.is !== 'middle') return menu
  const asked = you < 0 ? '' : typedOf(splitReply(agentSaid(said[you].text)?.text ?? said[you].text)[1]).replace(/\s+/g, ' ').trim()
  return (
    <div className="rd-read">
      <div className="rd-read-bar">
        {asked && (
          <button type="button" className="rd-read-asked" data-tip="Your message" onClick={() => toMsg(you)}>
            {asked}
          </button>
        )}
        {!phone && at.heads && (
          <button type="button" className="rd-read-head" aria-haspopup="menu" data-tip="This answer's sections" onClick={e => openMenu(e, outlineItems(at.el))}>
            {at.head ?? 'Sections'} <Icon name="chevron" size={11} />
          </button>
        )}
        <progress className="rd-read-line" max={1} value={at.at} aria-label="How far you are in this answer" />
      </div>
      {menu}
    </div>
  )
}
