// Small shared UI: line icons (16px, currentColor), icon buttons, tooltips, popup and context menus,
// rows dragged into a new order.
import { haptic } from './haptic'
import { Component, Fragment, memo, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type DragEvent, type KeyboardEvent as KE, type MouseEvent, type PointerEvent as PE, type ReactNode } from 'react'
import { flipMoves } from './flip'
import { rovingNext } from './roving'
import { refDrop, refOver } from './refDrop'
import { EMOJIS, emojiOf, ICONS, iconLook, type IconLook, type IconName, iconOf, iconPx, isIconName, onIconLook } from '../../shared/icons'
import { type Account, accountMark, HOME_ACCOUNT, TAB_COLORS } from '../../shared/types'
import { createPortal, flushSync } from 'react-dom'
import { UNDO_MS } from './recent'
import { autoColor, badgeLetters, faceOf, type Face, inAim, liftAt, menuFind, menuKeys, midCut, rollCols, snap, stackOrder, tipDelay, tipParts } from './text'
import { keyShow, type KeyId } from '../../shared/keys'
import { overUsual } from '../../shared/nextStep'
import { fullZoom, wheelZooms, zoomPercent } from './zoom'
import { morphOk, moving, namer, still } from './motion'

// localStorage, per viewer: what's there may be gone, blocked or not JSON; keep(key, undefined) removes it
export function load<T>(key: string, or: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? or
  } catch {
    return or
  }
}
export const keep = (key: string, v: unknown) => {
  try {
    if (v === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(v))
  } catch {}
}
// U12: when the window was last seen (out of focus or hidden from then, kept across a quit): back after 4 hours or more,
// laki.digestSince holds that time for the Bots page's While you were away
const AWAY_DIGEST = 4 * 3600e3
if (typeof document !== 'undefined' && typeof addEventListener === 'function') {
  const gone = () => load('laki.awayFrom', 0) || keep('laki.awayFrom', Date.now())
  const back = () => ((t => (keep('laki.awayFrom', undefined), t && Date.now() - t >= AWAY_DIGEST && keep('laki.digestSince', t)))(load('laki.awayFrom', 0)))
  addEventListener('blur', gone)
  addEventListener('focus', back)
  document.addEventListener('visibilitychange', () => (document.hidden ? gone() : document.hasFocus() && back()))
  if (document.hasFocus()) back() // loaded in focus: no focus event comes, so a time kept from before a quit goes now
}
// Esc for a page or a dialog: not one something on it took (a menu, a field's own Esc), nor one that ends dictation or an
// IME's word
// a setting's ? card (SettingsKit's HelpQ) is open: it takes Esc first (a browser without the Popover API has none, and
// its querySelector would throw at :popover-open)
export const cardOpen = () => 'showPopover' in HTMLElement.prototype && !!document.querySelector('.help-card:popover-open')
export const escapes = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && !cardOpen()
// the layer a popup goes in: the top open modal dialog (panels.tsx Modal's <dialog>: the top layer, the window under it
// inert), else the window's .app. A menu, an ask or a toast opened over a dialog goes inside it, over its box (its
// z-index there), clickable; useLayer: drawn again as a dialog opens or closes (layerMoved)
let layerN = 0
const layerSubs = new Set<() => void>()
export const layerMoved = () => void (layerN++, layerSubs.forEach(f => f()))
export const layer = (): Element => Array.from(document.querySelectorAll('dialog:modal')).at(-1) ?? document.querySelector('.app') ?? document.body
export const useLayer = () => (useSyncExternalStore(f => (layerSubs.add(f), () => void layerSubs.delete(f)), () => layerN), layer())
// a popup's backdrop, a click on it closes: in the window's .app (or the top dialog: layer), not where it opens, so no
// ancestor's backdrop-filter (a status bar capsule's blur, every design but Frosted) is its fixed box, which placed it
// off screen
export const Backdrop = ({ onClose, children }: { onClose: () => void; children: ReactNode }) =>
  createPortal(
    <div className="menu-backdrop" onPointerDown={e => e.target === e.currentTarget && onClose()}>
      {children}
    </div>,
    useLayer(),
  )

export type { IconName }
export { isIconName } // an extension's icon

// in the pack, width and size Settings › Appearance › Icons picked (icons.ts' look; look: Settings' previews of another);
// size is at the default 14, scaled with it
export function Icon({ name, size = 14, look }: { name: IconName; size?: number; look?: IconLook }) {
  const now = useSyncExternalStore(onIconLook, iconLook)
  const l = look ?? now
  const i = iconOf(name, l)
  const px = iconPx(size, l)
  return <svg className="icon-svg" width={px} height={px} viewBox={`0 0 ${i.box} ${i.box}`} fill={i.fill ? 'currentColor' : 'none'} stroke={i.fill ? 'none' : 'currentColor'} strokeWidth={i.sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: i.inner }} />
}

// label: words beside the icon (the sidebar's foot)
// tip false: its name for screen readers only, no tooltip
// keyId: its Settings › Keys action (data-key: the hold-⌘ overlay's badge beside it)
// U11: a click target that isn't a <button> (a row, a cell, a picture): a button to the keyboard and a screen reader
// too: focusable, Enter and Space click it (its own key, not a child's). none: nothing to press, no role
// V13: what's on screen changes in a view transition, the place kept: a page cross-fades in the main area (styles.css'
// view-transition-name on .main's page; the root has none, so the sidebar and the terminals aren't snapshotted and a
// printing terminal never freezes); grow 'open': the sheet grows from the button (or menu item) that has the focus,
// 'close': it shrinks back there. Off without startViewTransition, under Reduce motion, Motion: Off, a window without the
// focus (one that draws no frames would hold the change until a frame comes: a daemon's view, a page opened from
// elsewhere) and ui-smoke (main marks the page data-smoke): fn at once. One whose change hasn't run in 400 ms is skipped
// (its change runs then)
let grewFrom: HTMLElement | null = null
const sheetOf = () => [...document.querySelectorAll<HTMLElement>('.overlay .modal, .main > .settings-page')].at(-1) ?? null
// a double click on a bar's empty room (the tab bar, a page's head) does what a native title bar's does: main reads macOS's
// setting (zoom, minimize or nothing); one on a control, a tab or a field is that one's own
export const titleDbl = (e: MouseEvent) => {
  if ((e.target as HTMLElement).closest('button, a, input, textarea, select, [role=tab], [role=button], [contenteditable=true], .tab, .nodrag')) return
  ;(window as { laki?: { titlebarDblClick?: () => void } }).laki?.titlebarDblClick?.()
}
export function morph(fn: () => void, grow?: 'open' | 'close') {
  // inside a card's flight (cardMorph: a Board card's open closes the page with setDialog): a transition of its own
  // would skip that one
  if (!morphOk() || carding) return fn()
  const named: HTMLElement[] = []
  const name = (el: HTMLElement | null | undefined) => void (el && ((el.style.viewTransitionName = 'morph'), named.push(el)))
  const clear = () => named.splice(0).forEach(el => (el.style.viewTransitionName = ''))
  const at = document.activeElement
  const from = grow === 'open' && at instanceof HTMLElement && at.matches('button, [role=menuitem], .menu-item') ? at : null
  const back = grow === 'close' && grewFrom?.isConnected ? grewFrom : null
  if (grow === 'open') (grewFrom = from), name(from)
  if (back) name(sheetOf())
  let ran = false
  // a page that covered the sidebar (Board, Schedule) going: its fading picture is cut to where the main area is after
  // (styles.css --vt-cut), else its text and card faded out over the sidebar's rows, already back under it
  const root = document.documentElement
  const left = () => document.querySelector('.main')?.getBoundingClientRect().left ?? 0
  const was = left()
  const t = document.startViewTransition(() => {
    ran = true
    clear()
    flushSync(fn)
    name(from ? sheetOf() : back)
    root.style.setProperty('--vt-cut', `${Math.max(0, left() - was)}px`)
  })
  void t.finished.finally(() => (clear(), root.style.removeProperty('--vt-cut')))
  t.ready.catch(() => {}) // skipped: its ready rejects
  setTimeout(() => ran || t.skipTransition(), 400)
}
// V20: a page switch (the rail's Projects to Terminals: its list and the main area) in a view transition: the main area
// named laki-page as it goes and as the next comes (styles.css: a short fade and lift, a spring in). As morph, fn at once
// without view transitions, under Reduce motion or Motion: Off, in a window away or in ui-smoke; skipped past 400 ms
// go (V89: ⌘[ ⌘] and the swipe): it slides that way instead, the page alone (data-travel: components.css)
let pageN = 0 // the latest page switch's: an earlier one's end (skipped by this one) leaves its name alone
export function pageMorph(fn: () => void, go?: 'back' | 'forward') {
  if (!morphOk()) return fn()
  const root = document.documentElement
  const way = (to?: string) => void (to ? (root.dataset.travel = to) : delete root.dataset.travel)
  const main = () => document.querySelector<HTMLElement>('.main')
  const name = (on: boolean) => void (m => m && (m.style.viewTransitionName = on ? 'laki-page' : ''))(main())
  const n = ++pageN
  way(go)
  name(true)
  let ran = false
  const t = document.startViewTransition(() => {
    ran = true
    name(false)
    flushSync(fn)
    name(true)
  })
  const end = () => n === pageN && (name(false), way())
  t.finished.then(end, end)
  t.ready.catch(() => {})
  setTimeout(() => ran || t.skipTransition(), 400)
}
// V20: the side panel closing on a spring (styles.css .side-panel[data-closing]), then gone; at once where nothing moves
// (Reduce motion, Motion: Off, a window away, ui-smoke)
export function springClose(el: Element | null | undefined, done: () => void, ms = 200) {
  if (!(el instanceof HTMLElement) || !moving() || 'smoke' in document.documentElement.dataset || el.hasAttribute('data-closing')) return done()
  el.setAttribute('data-closing', '')
  setTimeout(() => (el.removeAttribute('data-closing'), done()), ms)
}
// a Needs you card opening its tab (Sidebar's needs api open): the card flies into what shows its ask there, the tab's ask
// bar or, when the ask is only in the terminal (the card had its choices), the tab: both named the same for the change
// (a unique name, class need: styles.css' soft spring), cleared when it ends or is skipped. As morph, never without
// view transitions, under Reduce motion or Motion: Off, in a window away or in ui-smoke, nor over one still running (a
// second click only clears the first's names); answering from the card opens nothing, so it doesn't morph. cls: the
// names' class, whose CSS times it (a Board card's: board-card, board.css, into the workspace's body)
const cardNames = namer()
let carding = false
export function cardMorph(from: HTMLElement | null | undefined, fn: () => void, to: () => HTMLElement | null, cls = 'need') {
  cardNames.clear()
  if (!from || carding || !morphOk()) return fn()
  carding = true
  const id = `${cls}-${Math.random().toString(36).slice(2, 8)}`
  cardNames.name(from, id, cls)
  let ran = false
  const t = document.startViewTransition(() => {
    ran = true
    cardNames.clear()
    flushSync(fn)
    cardNames.name(to(), id, cls)
  })
  void t.finished.finally(() => (cardNames.clear(), (carding = false)))
  t.ready.catch(() => {})
  setTimeout(() => ran || t.skipTransition(), 400)
}
// a picture opening large from its thumbnail (a shared element: it grows into place): the thumbnail's <img> named zoom,
// and as open renders, the large one (an <img> in a [data-zoom] viewer) takes the name; closeTo is the way back, into
// the thumbnail when it's still there showing the same picture. One zoom at a time; as morph, none without view
// transitions, under Reduce motion or Motion: Off, in a window without the focus or in ui-smoke: a plain open or close
let zoomed: HTMLImageElement | null = null
let zooming = false
const bigImg = () => document.querySelector<HTMLImageElement>('[data-zoom] img')
const imgIn = (el: Element | null | undefined) => (el instanceof HTMLImageElement ? el : (el?.querySelector('img') ?? null))
function zoom(from: HTMLElement, fn: () => void, to: () => HTMLElement | null) {
  zooming = true
  from.style.viewTransitionName = 'zoom'
  let into: HTMLElement | null = null
  let ran = false
  const t = document.startViewTransition(() => {
    ran = true
    from.style.viewTransitionName = ''
    flushSync(fn)
    into = to()
    if (into) into.style.viewTransitionName = 'zoom'
  })
  void t.finished.finally(() => ((zooming = false), into && (into.style.viewTransitionName = '')))
  t.ready.catch(() => {})
  setTimeout(() => ran || t.skipTransition(), 400)
}
export function openFrom(el: Element | null | undefined, open: () => void) {
  const from = imgIn(el)
  zoomed = from
  if (!from || zooming || !morphOk()) return open()
  zoom(from, open, bigImg)
}
// U194: another picture is shown big now: this is the one it closes into
export const zoomOn = (el: Element) => void (zoomed = imgIn(el))
// it's drawn where you'd see it: inside the window and every box that scrolls it
function inSight(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const over = (b: { top: number; bottom: number; left: number; right: number }) => r.bottom > b.top && r.top < b.bottom && r.right > b.left && r.left < b.right
  if (!over({ top: 0, left: 0, bottom: innerHeight, right: innerWidth })) return false
  for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && !over(p.getBoundingClientRect())) return false
  return true
}
export function closeTo(close: () => void) {
  const from = bigImg()
  const back = zoomed?.isConnected && from && zoomed.currentSrc === from.currentSrc && inSight(zoomed) ? zoomed : null
  zoomed = null
  if (!from || !back || zooming || !morphOk()) return close()
  zoom(from, close, () => back)
}

// a picture's zoom, 1× (as it fits) to 8×: ⌘-scroll or a trackpad's pinch (a wheel with ctrlKey) about the pointer, a
// touch screen's two-finger pinch about their middle; zoomed, a drag moves it (pan: a trackpad's scroll too, and a mouse's wheel zooms: zoom.ts); a double click
// zooms in there, or fits it again; its corner's + − Fit about its center. The Markdown view's charts (MarkdownView:
// .mermaid, a plain scroll the page's) and the pictures shown big (.zoom-pic, pan: the artifacts' viewer, the Reader's,
// Laki AI's, a terminal link's card). ponytail: a pan isn't held inside the box; Fit or a double click brings it back
export function ZoomPic({ src, alt, w, className, pan, tip }: { src: string; alt: string; w?: number; className: string; pan?: boolean; tip: string }) {
  const box = useRef<HTMLDivElement>(null)
  const pic = useRef<HTMLImageElement>(null)
  const [v, setV] = useState({ z: 1, x: 0, y: 0 })
  const z = useRef(1) // the wheel's listener: whether there's anything to pan
  z.current = v.z
  const pts = useRef(new Map<number, [number, number]>()) // the pointers down on it, where each was last
  const [w0, setW0] = useState<[number, number]>([0, 0]) // its own width and as it fits. ponytail: as it loaded, not after the window is resized
  // by f about (x, y) in the box: that point stays where it is
  const zoomAt = (x: number, y: number, f: number) => {
    const qx = x - (pic.current?.offsetLeft ?? 0) // from the picture's own corner (its untransformed place)
    const qy = y - (pic.current?.offsetTop ?? 0)
    setV(o => (k => (k === 1 ? { z: k, x: 0, y: 0 } : { z: k, x: qx - ((qx - o.x) * k) / o.z, y: qy - ((qy - o.y) * k) / o.z }))(Math.min(8, Math.max(1, o.z * f))))
  }
  const inBox = (x: number, y: number) => (r => [x - r.left, y - r.top] as const)(box.current!.getBoundingClientRect())
  const fit = () => (setV({ z: 1, x: 0, y: 0 }), box.current?.style.removeProperty('height')) // a chart's box dragged taller: back too
  const step = (f: number) => box.current && zoomAt(box.current.clientWidth / 2, box.current.clientHeight / 2, f)
  useEffect(() => {
    const el = box.current
    if (!el) return
    let [zooms, at] = [false, 0] // told by a gesture's first step: a trackpad's flick has steps of 40 px and more further on
    const wheel = (e: WheelEvent) => {
      if (e.timeStamp - at > 200) zooms = wheelZooms(e)
      at = e.timeStamp
      if (e.ctrlKey || e.metaKey || (pan && zooms)) {
        e.preventDefault()
        zoomAt(...inBox(e.clientX, e.clientY), Math.exp(-Math.max(-50, Math.min(50, e.deltaMode ? e.deltaY * 16 : e.deltaY)) / 100))
      } else if (pan && z.current > 1) {
        e.preventDefault()
        setV(o => ({ ...o, x: o.x - e.deltaX, y: o.y - e.deltaY }))
      }
    }
    el.addEventListener('wheel', wheel, { passive: false }) // React's onWheel is passive: it couldn't stop the page's zoom
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const down = (e: PE<HTMLDivElement>) => {
    if (e.button || (v.z === 1 && e.pointerType !== 'touch')) return // a fitted picture: nothing to move, a click stays one
    pts.current.set(e.pointerId, [e.clientX, e.clientY])
    e.currentTarget.setPointerCapture(e.pointerId)
    e.preventDefault() // no image drag
  }
  const move = (e: PE<HTMLDivElement>) => {
    const p = pts.current
    const was = p.get(e.pointerId)
    if (!was) return
    const other = [...p].find(([id]) => id !== e.pointerId)?.[1]
    if (!other) setV(o => (o.z === 1 ? o : { ...o, x: o.x + e.clientX - was[0], y: o.y + e.clientY - was[1] }))
    else (d => d && zoomAt(...inBox((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2), Math.hypot(e.clientX - other[0], e.clientY - other[1]) / d))(Math.hypot(was[0] - other[0], was[1] - other[1]))
    p.set(e.pointerId, [e.clientX, e.clientY])
  }
  const up = (e: PE<HTMLDivElement>) => void pts.current.delete(e.pointerId)
  return (
    <div ref={box} className={`${className} ${v.z > 1 ? 'zoomed' : ''}`} data-tip={tip} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={e => (v.z > 1 ? fit() : zoomAt(...inBox(e.clientX, e.clientY), 2))}>
      <img ref={pic} src={src} width={w} alt={alt} draggable={false} onLoad={e => pan && setW0([e.currentTarget.naturalWidth, e.currentTarget.offsetWidth])} style={v.z > 1 ? { transform: `translate(${v.x}px, ${v.y}px) scale(${v.z})` } : undefined} />
      <div className="zoom-ctl" role="group" aria-label="Zoom" onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
        <button type="button" className="icon small" aria-label="Zoom in" data-tip="Zoom in" disabled={v.z >= 8} onClick={() => step(1.5)}>+</button>
        <button type="button" className="icon small" aria-label="Zoom out" data-tip="Zoom out" disabled={v.z <= 1} onClick={() => step(1 / 1.5)}>−</button>
        <button type="button" className="icon small" aria-label="Fit" data-tip="Fit" onClick={fit}>Fit</button>
        {pan && w0[0] > 0 && (
          <>
            <button type="button" className="icon small" aria-label="Actual size" data-tip="Actual size: a pixel of it to a pixel here" onClick={() => step(fullZoom(...w0) / v.z)}>100%</button>
            <span role="status" className="zoom-at muted">{zoomPercent(v.z, ...w0)}%</span>
          </>
        )}
      </div>
    </div>
  )
}
// a picture shown big (a [data-zoom] viewer's): ZoomPic with a plain scroll that pans
export const BigPic = ({ src, alt }: { src: string; alt: string }) => <ZoomPic src={src} alt={alt} className="zoom-pic" pan tip="Pinch, wheel or ⌘-scroll: zoom · drag or scroll: move · double click: zoom in, or fit" />

// a workspace's row that moved to another group (Pinned and back): a name each (only those), so it slides there
export function rowsMorph(ids: string[], fn: () => void) {
  if (!ids.length || !morphOk()) return fn()
  const rows = () => ids.map(id => document.querySelector<HTMLElement>(`.sidebar [data-row="ws:${CSS.escape(id)}"]`))
  const name = (on: boolean) => rows().forEach((el, i) => el && (el.style.viewTransitionName = on ? `row-${i}` : ''))
  name(true)
  let ran = false
  const t = document.startViewTransition(() => ((ran = true), name(false), flushSync(fn), name(true)))
  void t.finished.finally(() => name(false))
  t.ready.catch(() => {})
  setTimeout(() => ran || t.skipTransition(), 400)
}

// V11: a scrolling list's edge: once it's scrolled, its top fades under the header above it (styles.css
// [data-scrolled]: a mask). A sentinel, its scroller's first child, seen by one IntersectionObserver: no scroll listener.
// A data attribute, not a class: React leaves it alone as the scroller's className changes
// end: the last child instead, its parent data-more while more is below (a bottom fade: ⌘K, a long menu)
// glass: macOS 26's scroll edge effect over that edge (styles.css .edge-glass): three blurs, each stronger and shorter,
// fading out over 48px, shown while content is under it; the list's own fade otherwise (a flat look, Reduce
// transparency, Increase contrast). Never over a terminal's canvas
export function ScrollEdge({ end = false, glass = false }: { end?: boolean; glass?: boolean } = {}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    const root = el?.parentElement
    const at = end ? 'data-more' : 'data-scrolled'
    if (!el || !root || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => root.toggleAttribute(at, !e.isIntersecting), { root })
    io.observe(el)
    if (glass) root.setAttribute(end ? 'data-glass-end' : 'data-glass-top', '')
    return () => (io.disconnect(), root.removeAttribute(at), root.removeAttribute(end ? 'data-glass-end' : 'data-glass-top'))
  }, [end, glass])
  const edge = <div ref={ref} className={`scroll-edge${end ? ' end' : ''}`} aria-hidden />
  if (!glass) return edge
  const layers = (
    <div className={`edge-glass${end ? ' bottom' : ''}`} aria-hidden>
      <i />
      <i />
      <i />
    </div>
  )
  return end ? <>{layers}{edge}</> : <>{edge}{layers}</>
}

// space: what Space does instead of a click (U14: a file row's Quick Look)
export const act = <E extends Element>(f: ((e: MouseEvent<E>) => unknown) | false | null | undefined, space?: (() => unknown) | false) =>
  f ? { role: 'button', tabIndex: 0, onClick: f, onKeyDown: (e: KE<E>) => (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && (e.preventDefault(), e.key === ' ' && space ? space() : f(e as unknown as MouseEvent<E>)) } : {}

// U145: a search box over its results: the box keeps the focus and names the lit row for a screen reader, the rows are out of
// the Tab order, a press on one leaves the box its focus. box: the input's, list: the list's, row(i, f): a row's
export function useListbox(n: number, at: number, label: string) {
  const id = useId()
  return {
    box: { role: 'combobox', 'aria-label': label, 'aria-autocomplete': 'list', 'aria-expanded': n > 0, 'aria-controls': id, 'aria-activedescendant': at >= 0 && at < n ? `${id}${at}` : undefined } as const,
    list: { id, role: 'listbox', 'aria-label': `${label}: results`, onMouseDown: (e: MouseEvent) => !(e.target as Element).closest('button') && e.preventDefault() } as const,
    row: (i: number, f: () => unknown) => ({ id: `${id}${i}`, role: 'option', 'aria-selected': i === at, onClick: f }) as const,
  }
}
// how many it found, said once you stop typing (inside its dialog: what's outside a modal one isn't read)
export function ResultCount({ n, q }: { n: number; q: string }) {
  const [said, setSaid] = useState('')
  useEffect(() => (t => () => clearTimeout(t))(setTimeout(() => setSaid(q.trim() ? (n ? `${n} ${n === 1 ? 'result' : 'results'}` : 'No results') : ''), 600)), [n, q])
  return <div className="num-sr" role="status">{said}</div>
}

// U70: a radiogroup's, a tablist's keys (roving.ts): spread on the group, each item's tabIndex from it; go(i) picks
// item i (a radio's select, a tab's open), and the keyboard moves there
export function useRoving(n: number, at: number, go: (i: number) => void) {
  return {
    tabIndex: (i: number) => (i === (at >= 0 && at < n ? at : 0) ? 0 : -1),
    onKeyDown: (e: KE<HTMLElement>) => {
      const i = rovingNext(e.key, at, n)
      if (i === undefined) return
      e.preventDefault()
      go(i)
      ;(e.currentTarget.children[i] as HTMLElement | undefined)?.focus()
    },
  }
}
// U69: Tab and Shift+Tab kept inside box (a sheet of our own, not a <dialog>): past its last to its first, and back
export function trapTab(e: KeyboardEvent, box: HTMLElement) {
  const all = [...box.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => !x.hasAttribute('disabled'))
  const at = document.activeElement
  if (!all.length || !(e.shiftKey ? at === all[0] || !box.contains(at) : at === all.at(-1) || !box.contains(at))) return
  e.preventDefault()
  ;(e.shiftKey ? all.at(-1)! : all[0]).focus()
}
// U193: one of several, as buttons in a group (a .seg, its pill under the one that's on): a screen reader hears which is
// pressed, ← → (Home, End) pick along it, Tab leaves it. at: the one on (none of them: none)
export type SegItem<T extends string> = { id: T; label: ReactNode; tip?: string; off?: boolean }
export function Seg<T extends string>({ label, items, at, onPick, className = '' }: { label: string; items: SegItem<T>[]; at?: T; onPick: (id: T) => void; className?: string }) {
  const now = items.findIndex(x => x.id === at)
  const rove = useRoving(items.length, now, i => !items[i].off && onPick(items[i].id))
  return (
    <span className={`seg ${className}`} role="group" aria-label={label} onKeyDown={rove.onKeyDown}>
      {items.map((x, i) => (
        <button key={x.id} type="button" className={i === now ? 'on' : ''} aria-pressed={i === now} tabIndex={rove.tabIndex(i)} disabled={x.off} data-tip={x.tip} onClick={() => onPick(x.id)}>
          {x.label}
        </button>
      ))}
    </span>
  )
}
// on: a toggle's state, said too (aria-pressed); page: the page it opens is the one shown (aria-current)
export function IconButton({ icon, title, onClick, on, page, className = '', label, tip = true, disabled, onContextMenu, keyId, autoFocus }: { icon: IconName; title: string; onClick: (e: MouseEvent<HTMLButtonElement>) => void; on?: boolean; page?: boolean; className?: string; label?: string; tip?: boolean; disabled?: boolean; onContextMenu?: (e: MouseEvent<HTMLButtonElement>) => void; keyId?: string; autoFocus?: boolean }) {
  return (
    <button type="button" className={`ib ${on || page ? 'on' : ''} ${label ? 'labeled' : ''} ${className}`} aria-pressed={on} aria-current={page ? 'page' : undefined} data-tip={tip ? title : undefined} data-key={keyId} aria-label={title} disabled={disabled} onClick={onClick} onContextMenu={onContextMenu} autoFocus={autoFocus}>
      <Icon name={icon} />
      {label && <span className="ib-label">{label}</span>}
    </button>
  )
}

// how long a turn has been going (since: the daemon's clock, a phone's may differ a little): 42s, 12m, 1h 5m
// usual: its project's and profile's usual turn (seconds): past twice it and 5 minutes, drawn in the waiting color
// a name cut in the middle to its room (text.ts midCut), both ends readable: the whole one in a hidden span beside it
// sets the box's width, so the cut never shrinks it; one ResizeObserver for every MidText, so nothing is measured
// unless a box changes size (the sidebar resized) or its name changes. The whole name is its title and what a screen
// reader reads; one that fits is shown as it is
const fits = new WeakMap<Element, () => void>()
let midRo: ResizeObserver | undefined
// floor: at least that many characters (or all of a shorter name): its row (the closest [data-floor]) gets data-tight
// when the name has fewer, for the row to give room (a workspace row's One next step chip: its icon alone); it's let go
// once there's room for `extra` characters more (the chip's word back), so it doesn't flip back and forth
export function MidText({ text, className = '', floor, quiet }: { quiet?: boolean /* said by what it's in: hidden from a screen reader */; text: string; className?: string; floor?: { chars: number; extra: number } }) {
  const box = useRef<HTMLSpanElement>(null)
  const whole = useRef<HTMLSpanElement>(null)
  const cut = useRef<HTMLSpanElement>(null)
  const [max, setMax] = useState(Infinity)
  const [tipped, setTipped] = useState(false) // inside an element with Laki's tooltip or peek card (data-tip, data-peek): no native one beside it
  // the estimate (characters by the whole name's average width) can be a little long: one fewer until the cut fits
  useLayoutEffect(() => {
    const c = cut.current
    if (c && max !== Infinity && max > 2 && c.scrollWidth > c.clientWidth + 0.5) setMax(max - 1)
  }, [max])
  useLayoutEffect(() => {
    const el = box.current!
    const fit = () => {
      setTipped(!!el.parentElement?.closest('[data-tip], [data-peek]')) // read as it fits: a row's peek comes and goes with the window's width
      const w = el.clientWidth
      const fw = whole.current!.offsetWidth
      const len = [...text].length
      setMax(!fw || fw <= w + 0.5 ? Infinity : Math.max(2, Math.floor((len * w) / fw) - 1))
      const row = floor && fw ? el.closest<HTMLElement>('[data-floor]') : null
      if (!row || !floor) return
      const room = Math.floor((len * w) / fw) // characters it has room for
      const need = Math.min(floor.chars, len)
      if (row.hasAttribute('data-tight') ? room >= need + floor.extra : room < need) requestAnimationFrame(() => row.toggleAttribute('data-tight', room < need)) // next frame: not inside the observer's own (a loop warning)
    }
    fit()
    midRo ??= new ResizeObserver(es => es.forEach(e => fits.get(e.target)?.()))
    fits.set(el, fit)
    midRo.observe(el)
    return () => (midRo!.unobserve(el), void fits.delete(el))
  }, [text])
  return (
    <span ref={box} className={`mid ${className}`} aria-hidden={quiet} title={max !== Infinity && !tipped ? text : undefined /* the whole name, only when it's cut */}>
      <span ref={cut} className="mid-cut" aria-hidden>{midCut(text, max)}</span>
      <span ref={whole} className="mid-whole">{text}</span>
    </span>
  )
}

// One shared 1s clock for all Elapsed and Countdown timers: ticks only while mounted and visible, and Elapsed selects
// its formatted string so turns past 60s re-render once a minute instead of every second
let clockNow = Date.now()
let clockTimer: ReturnType<typeof setInterval> | undefined
const clockSubs = new Set<() => void>()
const clockTick = () => {
  if (typeof document !== 'undefined' && document.hidden) return
  clockNow = Date.now()
  for (const f of clockSubs) f()
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => !document.hidden && clockSubs.size && clockTick())
export function onClock(cb: () => void) {
  if (!clockSubs.size) {
    clockNow = Date.now()
    clockTimer = setInterval(clockTick, 1000)
  }
  clockSubs.add(cb)
  return () => {
    clockSubs.delete(cb)
    if (!clockSubs.size && clockTimer !== undefined) (clearInterval(clockTimer), (clockTimer = undefined))
  }
}

export function Elapsed({ since, usual }: { since: number; usual?: number }) {
  const shown = useSyncExternalStore(onClock, () => {
    const s = Math.max(0, Math.round((clockNow - since) / 1000))
    const text = s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
    return `${usual && overUsual(s, usual) ? '!' : ''}${text}`
  })
  const over = shown.startsWith('!')
  return <span className={`elapsed ${over ? 'over' : ''}`}>{over ? shown.slice(1) : shown}</span>
}

// F36: how long something still waits: "29 min", "40 s" in its last minute
export function TimeLeft({ to }: { to: number }) {
  return <span className="elapsed">{useSyncExternalStore(onClock, () => (s => (s < 60 ? `${s} s` : `${Math.ceil(s / 60)} min`))(Math.max(0, Math.ceil((to - clockNow) / 1000))))}</span>
}
// seconds left until `to`, ticking
export function Countdown({ to }: { to: number }) {
  const secs = useSyncExternalStore(onClock, () => Math.max(0, Math.ceil((to - clockNow) / 1000)))
  return <span className="elapsed">{secs} s</span>
}

// the turn timer (settings.timers): since the earliest turn going among these tabs
// B6: an empty page shows what it will hold: a few sample rows, faint, not for the screen reader or the pointer
// children: the page's own rows, drawn from sample items (inert: no click, no Tab stop); rows: a title and a line each,
// where a page has no row to borrow (My Desk's tiles are extensions). loading: that many skeleton rows while a list or
// table loads instead (their bars shimmer: .ai-shimmer, still under Reduce motion and Motion: None), busy for the
// screen reader with a hidden Loading
export function Ghosts({ rows, children, className = '', loading }: { rows?: [string, string][]; children?: ReactNode; className?: string; loading?: number }) {
  if (loading)
    return (
      <div className={`ghosts skel ${className}`} role="status" aria-busy="true">
        <span className="num-sr">Loading</span>
        {Array.from({ length: loading }, (_, i) => (
          <div key={i} className="ghost ai-shimmer" aria-hidden>
            <b />
            <span />
          </div>
        ))}
      </div>
    )
  return (
    <div className={`ghosts ${className}`} aria-hidden inert>
      {children ??
        rows?.map(([a, b]) => (
          <div key={a} className="ghost">
            <b>{a}</b>
            <span>{b}</span>
          </div>
        ))}
    </div>
  )
}

export function TurnTime({ tabs }: { tabs: { runAt?: number; usual?: number }[] }) {
  const since = Math.min(...tabs.map(t => t.runAt ?? Infinity))
  const first = tabs.find(t => t.runAt === since)
  return since < Infinity ? <Elapsed since={since} usual={first?.usual} /> : null
}

// a file Laki doesn't draw as text or a picture: audio and video play (src, the daemon's data URL); anything else, or
// one too big to play here, its kind and size with the ways to open it (the file preview's, the artifacts' big view)
export type FileAct = { label: string; icon: IconName; run: () => void; primary?: boolean }
// big: audio or video too big to play here, or (a string) why it won't play (else, with no src yet: still loading)
export function FileCard({ path, meta, media, src, big, acts }: { path: string; meta?: string; media?: string; src?: string; big?: boolean | string; acts: FileAct[] }) {
  const ext = /\.([^./]+)$/.exec(path)?.[1].toUpperCase() ?? 'File'
  return (
    <div className={`file-card ${src && media === 'video' ? 'video' : ''}`}>
      {src && media === 'video' ? <video controls preload="metadata" src={src} /> : <Icon name={media === 'audio' ? 'music' : media === 'video' ? 'film' : 'file'} size={30} />}
      <div className="file-card-name">{path.split('/').pop()}</div>
      <div className="muted small">
        {[ext, meta, media && !src ? (typeof big === 'string' ? big : big ? 'too big to play here' : 'loading…') : !media ? "Laki can't show this kind of file" : ''].filter(Boolean).join(' · ')}
      </div>
      {src && media === 'audio' && <audio controls preload="metadata" src={src} />}
      {acts.length > 0 && (
        <div className="file-card-acts">
          {acts.map(a => (
            <button key={a.label} className={`small ${a.primary ? 'primary' : ''}`} onClick={a.run}>
              <Icon name={a.icon} size={13} /> {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// an on/off switch: the status bar's auto toggles, Settings' options (a row: className="switch-row")
export function Switch({ on, onChange, tip, className = '', disabled, children }: { on?: boolean; onChange: (v: boolean) => void; tip?: string; className?: string; disabled?: boolean; children?: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={children ? undefined : tip} className={`toggle ${on ? 'on' : ''} ${className}`} data-tip={tip} disabled={disabled} onClick={() => onChange(!on)}>
      <span className="toggle-track">
        <span className="toggle-knob" />
      </span>
      {children}
    </button>
  )
}

// ask: a yes/no question in the app's own dialog (confirm() is the OS's sheet), true on OK. AskHost, mounted once
// in App, shows it; a newer question covers the one before, which waits, first in line, and comes back as the newer one
// closes (#18: a covered tool ask was a deny). Esc or a click outside: no; Enter: the focused
// button (OK at first); its keys never reach what's under it, ⌘ shortcuts aside. choose: the same dialog with any
// buttons (a widget's modal), the index picked, -1 for none; check: a checkbox under the text, its on as it was left.
type Choice = { label: string; primary?: boolean; danger?: boolean }
type Check = { label: string; on: boolean }
const maskAs = (v: string) => (/^"?op:\/\//.test(v) ? 'text' : 'password') // C57: a 1Password reference is no secret
type Field = { value: string; placeholder?: string; multi?: boolean; secret?: boolean; options?: { value: string; label: string }[] } // multi: a text box (Enter a new line, ⌘⏎ OK); secret: masked as typed; options: a dropdown of them (askPick)
// a line of ask's facts, under its text; icon: a name (Icon) or an emoji; tone: its icon's color (ok green, warn amber,
// bad red); chip: a pill before the value in that tone (a PR's Merged); pr: a PR's state (Info's prState: open, draft,
// merged, closed), its icon and chip in that state's color as everywhere else, over tone
export type Tone = 'ok' | 'warn' | 'bad'
export type Fact = { label: string; value: ReactNode; icon?: string; tone?: Tone; chip?: string; pr?: string } // value: words, or a few spans (a size's +/−)
export type Verdict = { tone: Tone; text: string } // a line over the facts: what it all comes to (Safe to delete…, Check first…)
// U29/U30: one of several workspaces a bulk Delete or Archive asks about (wsRow.ts wsRiskRow): its name, branch → base
// (sub), project (its color's name), how it looks (tone: its tick box's color), chips for what it has and would lose
// (a PR's in its state's color), when it was last touched
export type AskChip = { text: string; tone?: Tone; pr?: string }
export type AskRow = { id: string; name: string; sub?: string; project?: { name: string; color?: string }; tone?: Tone; chips: AskChip[]; ago?: string }
export function AskRowView({ r, on, onTick, disabled, said }: { r: AskRow; on: boolean; onTick: (on: boolean) => void; disabled?: boolean; said?: ReactNode }) {
  return (
    <label className="ask-row" data-tone={r.tone /* its box's color; a class would color its text (.warn) */}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={e => onTick(e.target.checked)} />
      <span className="ask-row-main">
        <span className="ask-row-head">
          <b className="ask-row-name">{r.name}</b>
          {r.project && <span className="ask-row-proj" style={colorVar(r.project.color)}>{r.project.name}</span>}
          {r.ago && <span className="ask-row-ago muted">{r.ago}</span>}
        </span>
        {r.sub && <span className="ask-row-sub muted">{r.sub}</span>}
        {!!r.chips.length && (
          <span className="ask-row-chips">
            {r.chips.map((c, i) => (
              <span key={i} className={`ask-chip ${c.pr ? `ask-pr ${c.pr}` : (c.tone ?? '')}`}>
                {c.text}
              </span>
            ))}
          </span>
        )}
      </span>
      {said}
    </label>
  )
}
// rows: a tick box each, all ticked at first (ids: the ticked, as left); risky: the ones Untick risky ones unticks; a
// button's {n}: how many are ticked, the primary one off at none
type Asking = { n?: number; title: string; text?: string; verdict?: Verdict; facts?: Fact[]; rows?: AskRow[]; ids?: string[]; none?: boolean; risky?: string[]; buttons: Choice[]; check?: Check; field?: Field; extra?: ReactNode /* F115: under its facts, its own fields (.ask-field.ask-late: the focus starts on the primary button) */; done: (i: number) => void; tag?: string }
let asker: ((a: Asking) => void) | null = null
export const ask = (title: string, o: { text?: string; verdict?: Verdict; facts?: Fact[]; ok?: string; danger?: boolean } = {}) =>
  new Promise<boolean>(done =>
    asker ? asker({ title, text: o.text, verdict: o.verdict, facts: o.facts, buttons: [{ label: 'Cancel' }, { label: o.ok ?? 'OK', primary: true, danger: o.danger }], done: i => done(i === 1) }) : done(confirm([title, o.text].filter(Boolean).join(' '))),
  )
// one asked before AskHost is there (an extension's ask as the window opens) waits for it, not a no
let early: Asking[] = []
let asked = 0
export const choose = (title: string, text: string | undefined, buttons: Choice[], check?: Check, tag?: string, facts?: Fact[], verdict?: Verdict, extra?: ReactNode) => new Promise<number>(done => (a => (asker ? asker(a) : early.push(a)))({ title, text, verdict, facts, buttons, check, done, tag, extra }))
// U29: several workspaces, a row each to tick (wsRow.ts): the button picked (-1: none) and the ticked ids
export const chooseRows = (title: string, o: { text?: string; verdict?: Verdict; rows: AskRow[]; risky?: string[]; buttons: Choice[]; check?: Check; none?: boolean /* F93: none ticked at first, and none is fine */ }) =>
  new Promise<{ i: number; ids: string[] }>(done => {
    const a: Asking = { title, text: o.text, verdict: o.verdict, rows: o.rows, risky: o.risky, none: o.none, ids: o.none ? [] : o.rows.map(r => r.id), buttons: o.buttons, check: o.check, done: i => done({ i, ids: a.ids ?? [] }) }
    if (asker) asker(a)
    else early.push(a)
  })
// a line typed in the app's own dialog (an extension action's ask): the text, or null for Cancel, Esc or outside
export const askText = (title: string, o: { text?: string; ok?: string; placeholder?: string; value?: string; multi?: boolean; secret?: boolean } = {}) =>
  new Promise<string | null>(done => {
    const field: Field = { value: o.value ?? '', placeholder: o.placeholder, multi: o.multi, secret: o.secret }
    if (!asker) return done(null)
    asker({ title, text: o.text, field, buttons: [{ label: o.ok ?? 'OK', primary: true }, { label: 'Cancel' }], done: i => done(i === 0 ? field.value : null) })
  })
// the same with a second yes (or: its label): which one, with the words
export const askTextOr = (title: string, o: { text?: string; ok: string; or: string; placeholder?: string; secret?: boolean }) =>
  new Promise<{ value: string; or: boolean } | null>(done => {
    const field: Field = { value: '', placeholder: o.placeholder, secret: o.secret }
    if (!asker) return done(null)
    asker({ title, text: o.text, field, buttons: [{ label: o.ok, primary: true }, { label: o.or }, { label: 'Cancel' }], done: i => done(i === 0 || i === 1 ? { value: field.value, or: i === 1 } : null) })
  })
// one of a few from a dropdown in the app's own dialog (where a deleted desktop's projects go): its value, or null for
// Cancel, Esc or outside
export const askPick = (title: string, o: { text?: string; ok?: string; options: { value: string; label: string }[] }) =>
  new Promise<string | null>(done => {
    const field: Field = { value: o.options[0]?.value ?? '', options: o.options }
    if (!asker) return done(null)
    asker({ title, text: o.text, field, buttons: [{ label: 'Cancel' }, { label: o.ok ?? 'OK', primary: true }], done: i => done(i === 1 ? field.value : null) })
  })
// unchoose: closes the dialog choose showed with that tag, waiting or on screen, as none (-1: answered elsewhere, a
// tool's notification) or as i (App's AWAY: a page opened over it)
let closer: ((tag: string, i: number) => void) | null = null
export const unchoose = (tag: string, i = -1) => ((early = early.filter(x => (x.tag === tag ? (x.done(i), false) : true))), closer?.(tag, i))

export function AskHost() {
  const [a, setA] = useState<Asking | null>(null)
  const [on, setOn] = useState(false) // check's
  const [ticked, setTicked] = useState<string[]>([]) // rows'
  const cur = useRef<{ a: Asking; back: Element | null } | null>(null)
  const waiting = useRef<Asking[]>([]) // ones a newer ask covered, the last covered first
  const box = useRef<HTMLDivElement>(null)
  const show = (next: Asking, back: Element | null) => {
    next.n ??= ++asked // its own dialog: a covered one back gets its own field, not the newer one's typing
    cur.current = { a: next, back }
    setOn(!!next.check?.on)
    setTicked(next.ids ?? [])
    setA(next)
  }
  const close = (i: number) => {
    const c = cur.current
    if (!c) return
    cur.current = null
    setA(null)
    c.a.done(i)
    const w = waiting.current.shift()
    const at = document.activeElement
    if (w) show(w, c.back) // the one it covered, back
    else if (c.back instanceof HTMLElement && (!at || at === document.body || box.current?.contains(at))) c.back.focus() // the terminal it came from, unless a page that opened over it has the keyboard
  }
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {})
  onKey.current = e => {
    const area = !!document.activeElement?.matches('.ask-field textarea')
    if (cur.current && area && (e.metaKey || e.ctrlKey) && e.key === 'Enter') return (e.preventDefault(), e.stopImmediatePropagation(), close(cur.current.a.buttons.findIndex(b => b.primary))) // ⌘⏎ in its text box: OK
    if (!cur.current || e.metaKey || e.ctrlKey || e.altKey) return
    e.stopImmediatePropagation() // the keys are its: not App's, nor the page's under it (its Esc)
    if (document.activeElement?.matches('.ask-field input, .ask-field textarea, .ask-field select') && !['Escape', ...(area ? [] : ['Enter']), 'Tab'].includes(e.key)) return // typing in it (a text box's Enter: a new line), a dropdown's arrows
    e.preventDefault()
    const btns = [...(box.current?.querySelectorAll<HTMLButtonElement>('.ask-buttons button') ?? [])] // its answers (a row's Untick risky ones isn't one)
    const at = btns.indexOf(document.activeElement as HTMLButtonElement)
    const n = btns.length
    if (e.key === 'Escape') close(-1)
    else if (e.key === ' ' && document.activeElement?.matches('.ask-check input, .ask-row input')) (document.activeElement as HTMLInputElement).click()
    else if (e.key === ' ' && document.activeElement?.matches('.ask-rows-head button')) (document.activeElement as HTMLButtonElement).click()
    else if (e.key === 'Enter') (i => !(i >= 0 && btns[i]?.disabled) && close(i))(at >= 0 ? at : cur.current.a.buttons.findIndex(b => b.primary)) // none ticked: its primary is off
    else if (e.key === 'Tab') {
      const all = [...(box.current?.querySelectorAll<HTMLElement>('.ask-field input, .ask-field textarea, .ask-field select, .ask-check input, .ask-row input, .ask-rows-head button, .ask-buttons button') ?? [])] // the checkbox too (Space toggles it)
      const i = all.indexOf(document.activeElement as HTMLElement)
      all[(i + (e.shiftKey ? all.length - 1 : 1)) % all.length]?.focus()
    } else if (['ArrowLeft', 'ArrowRight'].includes(e.key)) btns[(at + (e.key === 'ArrowLeft' ? n - 1 : 1)) % n]?.focus()
  }
  useEffect(() => {
    asker = next => {
      if (cur.current) waiting.current.unshift(cur.current.a)
      show(next, cur.current?.back ?? document.activeElement)
    }
    closer = (t, i) => {
      waiting.current = waiting.current.filter(x => (x.tag === t ? (x.done(i), false) : true))
      if (cur.current?.a.tag === t) close(i)
    }
    early.splice(0).forEach(asker)
    const f = (e: KeyboardEvent) => onKey.current(e)
    window.addEventListener('keydown', f, true) // before the terminal and the page under it
    return () => {
      asker = closer = null
      window.removeEventListener('keydown', f, true)
    }
  }, [])
  useEffect(() => void (el => (el?.focus(), el instanceof HTMLInputElement && el.select()))(box.current?.querySelector<HTMLElement>('.ask-field:not(.ask-late) :is(input, textarea, select), button.primary')), [a]) // a line's value selected: typing replaces it (a rename)
  const root = useLayer() // a dialog open: inside it, over it (layer)
  const tickTo = (ids: string[]) => (a && (a.ids = a.rows?.filter(r => ids.includes(r.id)).map(r => r.id)), setTicked(ids)) // in the rows' order
  if (!a) return null
  const el = (
    <div className="overlay ask-overlay" onMouseDown={e => e.target === e.currentTarget && close(-1)}>
      <div key={a.n} className={`modal ask-box${a.rows ? ' wide' : ''}`} role="alertdialog" aria-modal aria-label={a.title} ref={box}>
        <div className="ask-title">{a.title}</div>
        {a.text && <p className="ask-text">{a.text}</p>}
        {a.verdict && (
          <div className={`ask-verdict ${a.verdict.tone}`} role="status">
            <Icon name={a.verdict.tone === 'ok' ? 'checkCircle' : a.verdict.tone === 'warn' ? 'alertCircle' : 'xCircle'} />
            <span>{a.verdict.text}</span>
          </div>
        )}
        {!!a.rows?.length && (
          <>
            <div className="ask-rows-head small muted">
              {ticked.length} of {a.rows.length} ticked
              {!!a.risky?.some(id => ticked.includes(id)) && (
                <button type="button" className="link small" onClick={() => tickTo(ticked.filter(id => !a.risky!.includes(id)))}>
                  Untick risky ones
                </button>
              )}
            </div>
            <div className="ask-rows" role="group" aria-label="Which ones">
              {a.rows.map(r => (
                <AskRowView key={r.id} r={r} on={ticked.includes(r.id)} onTick={y => tickTo(y ? [...ticked, r.id] : ticked.filter(x => x !== r.id))} />
              ))}
            </div>
          </>
        )}
        {!!a.facts?.length && (
          <dl className="ask-facts">
            {a.facts.map(f => (
              <div key={f.label}>
                <dt className={f.pr ? `ask-pr ${f.pr}` : f.tone}>
                  {f.icon && (isIconName(f.icon) ? <Icon name={f.icon} /> : `${f.icon} `)}
                  {f.label}
                </dt>
                <dd>
                  {f.chip && <span className={`ask-chip ${f.pr ? `ask-pr ${f.pr}` : (f.tone ?? '')}`}>{f.chip}</span>}
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {a.field && (
          <label className="ask-field">
            {a.field.options ? (
              <select defaultValue={a.field.value} aria-label={a.text ?? a.title} onChange={e => (a.field!.value = e.target.value)}>
                {a.field.options.map(o => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : a.field.multi ? (
              <textarea defaultValue={a.field.value} placeholder={a.field.placeholder} rows={6} onChange={e => (a.field!.value = e.target.value)} />
            ) : (
              <input type={a.field.secret ? maskAs(a.field.value) : undefined} autoComplete={a.field.secret ? 'off' : undefined} defaultValue={a.field.value} placeholder={a.field.placeholder} spellCheck={false} onChange={e => ((a.field!.value = e.target.value), a.field!.secret && (e.target.type = maskAs(e.target.value)))} />
            )}
          </label>
        )}
        {a.extra}
        {a.check && (
          <label className="ask-check">
            <input type="checkbox" checked={on} onChange={e => setOn((a.check!.on = e.target.checked))} /> {a.check.label}
          </label>
        )}
        <div className="ask-buttons">
          {a.buttons.map((b, i) => (
            <button key={i} className={`${b.primary ? 'primary' : ''} ${b.danger ? 'danger' : ''}`} disabled={!!a.rows && !a.none && !!b.primary && !ticked.length} onClick={() => close(i)}>
              {b.label.replace('{n}', String(ticked.length))}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
  return root.tagName === 'DIALOG' ? createPortal(el, root) : el
}

// a page over the main area, as Settings is (the new-workspace form): its title, ✕ and Esc close it
// head: what the header shows in place of the title (the Specs page's breadcrumbs); tools: buttons before its ✕
// esc false: Esc doesn't close it (Workflows: a page you keep open while runs go)
// a settable hotkey is kept as keyLabel's text (shared/keys.ts: ⇧⌘C)
export const keyRec = { on: false } // Settings' KeyField is recording: App's keys stand aside (they'd run the combo)
export { keyLabel } from '../../shared/keys'

export const HOTKEY = '⌃⌥⌘L' // the global hotkey's keys (settings.hotkey unset)
export const SHOT_KEY = '⌃⌥⌘S' // Screenshot to Laki AI's (settings.shotKey unset)
export const QUICK_KEY = '⌥Space' // Q1: the quick bar's suggested keys (off until turned on: settings.quickOn)
export const INBOX_KEY = '⌥⌘I' // U192: the Inbox's suggested keys (off until turned on: settings.inboxOn)
export const TELL_KEY = '⌃⌥⌘T' // Q7: show and tell's suggested keys (off until turned on: settings.tellOn)
export const TALK_KEY = '⌃⌥⌘M' // Q2: the talk key's suggested keys (off until turned on: settings.talkOn)

// a resize edge's soft snap points while dragged (text.ts snap: within 8px; ⌥ held: none). Onto a point or off it, the
// edge jumps: html[data-glide] for the spring's 350 ms gives what it moves a width transition (styles.css), nil with
// Motion: Off or Reduce motion (their catch-alls), so the snap stays and the glide goes
let glideT = 0
let onPoint = false
export const snapStart = () => void (onPoint = false) // a drag begins: its first move onto a point glides, off one doesn't
export function snapped(px: number, total: number, points: number[], e: { altKey: boolean }, near?: number): number {
  const to = e.altKey ? px : snap(px, total, points, near)
  if (to !== px === onPoint) return to
  onPoint = to !== px
  if (onPoint) haptic('alignment') // onto a snap point: the trackpad taps (haptic.ts)
  const html = document.documentElement
  html.dataset.glide = ''
  clearTimeout(glideT)
  glideT = window.setTimeout(() => delete html.dataset.glide, 350)
  return to
}

// an edge between two columns (the full review's, Notes'): dragged (to: the pointer's x in the columns' box), double-clicked back to its width
// init: that width, a snap point (arrow keys move without one)
export function Edge({ x, to, done, reset, init }: { x: { left: number } | { right: number }; to: (x: number, box: DOMRect) => void; done: () => void; reset: () => void; init: number }) {
  const held = (e: PE<HTMLDivElement>) => e.currentTarget.hasPointerCapture(e.pointerId)
  const r = 'right' in x
  return (
    <div
      className={`fr-edge ${r ? 'r' : ''}`}
      style={x}
      data-tip="Drag to resize · double-click to reset"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize: the left and right arrows, Enter to reset"
      tabIndex={0}
      onKeyDown={e => {
        // R13: by keyboard too: 16px a press (⇧: 64), Enter back to its width
        if (e.key === 'Enter') return reset()
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        const at = e.currentTarget.getBoundingClientRect()
        to(at.left + (r ? at.width : 0) + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 64 : 16), e.currentTarget.parentElement!.getBoundingClientRect())
        done()
      }}
      onPointerDown={e => (e.currentTarget.setPointerCapture(e.pointerId), e.preventDefault(), snapStart())}
      onPointerMove={e => {
        if (!held(e)) return
        const box = e.currentTarget.parentElement!.getBoundingClientRect()
        const w = snapped(r ? box.right - e.clientX : e.clientX - box.left, box.width, [init], e)
        to(r ? box.right - w : box.left + w, box)
      }}
      onLostPointerCapture={done}
      onDoubleClick={reset}
    />
  )
}

// a page's own list (Notes', Laki AI's chats): its head's sidebar button hides and shows it, kept per page
// (laki.pageSides), apart from the app's sidebar
export function usePageSide(page: string): [boolean, ReactNode] {
  const all = () => (m => (m && typeof m === 'object' ? (m as Record<string, boolean>) : {}))(load<unknown>('laki.pageSides', {}))
  const [shown, setShown] = useState(() => all()[page] !== false)
  const flip = () => (setShown(!shown), keep('laki.pageSides', { ...all(), [page]: !shown }))
  return [shown, <IconButton icon="sidebar" title={shown ? 'Hide the list' : 'Show the list'} className="page-side-btn" onClick={flip} />]
}

// a page over the main area (.settings-page: Page, Settings, Help): its frame (.main) counts them as data-pages, which
// the chrome look hides what's under one by (styles.css; a :has(> .settings-page) there restyled the whole window)
export function usePageMark() {
  const el = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const m = el.current?.parentElement
    if (!m) return
    m.dataset.pages = String(Number(m.dataset.pages ?? 0) + 1)
    return () => void (Number(m.dataset.pages) > 1 ? (m.dataset.pages = String(Number(m.dataset.pages) - 1)) : delete m.dataset.pages)
  }, [])
  return el
}

// a page's large title (Page's big, Settings' section head): data-scrolled on its frame while its scroller (the page's
// body, Settings' main) is past 40px, which pagetitle.css (the page's own import: lazy) turns into the small title in its
// glass head. One passive listener, no React state per frame
export function usePageTitle(ref: { current: HTMLElement | null }, on = true) {
  useEffect(() => {
    const el = ref.current
    if (!el || !on) return
    const f = (e: Event) => (t => t instanceof HTMLElement && t.matches('.page-body, .settings-main') && el.toggleAttribute('data-scrolled', t.scrollTop > 40))(e.target)
    el.addEventListener('scroll', f, { capture: true, passive: true })
    return () => (el.removeEventListener('scroll', f, true), el.removeAttribute('data-scrolled'))
  }, [ref, on])
}

export function Page({ title, head, tools, onClose, children, wide, esc = true, close = true, flush, backdrop, big, side }: { title: string; head?: ReactNode; tools?: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; esc?: boolean; close?: boolean /* false: no × (a page to stay on: Bots) */; flush?: boolean /* its own list at its left: no room kept past the traffic lights beside the rail (.main[data-flush], frosted.css) */; backdrop?: ReactNode /* Backdrop.tsx's: behind the page's body */; big?: boolean | ReactNode /* its title large over its content, small in its head once scrolled (usePageTitle; the page imports pagetitle.css); a node: its own top, with a .page-title-l in it (the project page's) */; side?: ReactNode /* a panel at its right, beside the body under the head (Scheduled's task form); over it on a narrow window */ }) {
  useEffect(() => {
    if (!esc) return
    const f = (e: KeyboardEvent) => escapes(e) && !document.querySelector('.overlay') && onClose()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onClose, esc])
  const [onScroll, toTop] = useToTop()
  const el = usePageMark()
  usePageTitle(el, !!big)
  useLayoutEffect(() => {
    const m = el.current?.parentElement
    if (!flush || !m) return
    m.dataset.flush = ''
    return () => void delete m.dataset.flush
  }, [flush])
  return (
    <div ref={el} className="settings-page" role="dialog" aria-label={title} onScrollCapture={onScroll}>
      <div className="settings-head edge-blur" onDoubleClick={titleDbl}>
        {head ?? <b className={big ? 'page-title-s' : undefined}>{title}</b>}
        <span className="grow" />
        {tools}
        {close && <IconButton icon="x" title={esc ? 'Close (Esc)' : 'Close'} onClick={onClose} />}
      </div>
      {(body => (side ? <div className="page-split">{body}{side}</div> : body))((body => (backdrop ? <div className="page-frame">{backdrop}{body}</div> /* under the body, in its card (a chrome design's), never under the head */ : body))(<div className={`page-body ${wide ? 'wide' : ''}`}>{big === true ? <h1 className="page-title-l" aria-hidden>{title}</h1> /* a head of its own marks its small title page-title-s */ : big}{children}</div>))}
      {toTop}
    </div>
  )
}
// true once the element comes within a screen or so of sight, and then for good: what's costly to draw (a mermaid
// chart, a diagram) waits until it's scrolled to. Hidden (display: none, a closed <details>): never, until shown.
// scrollMargin: the page's own scroller would clip the margin away otherwise
export function useNear(): [(el: Element | null) => void, boolean] {
  const [el, setEl] = useState<Element | null>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (!el || near) return
    const o = new IntersectionObserver(es => es.some(e => e.isIntersecting) && setNear(true), { rootMargin: '800px', scrollMargin: '800px' } as IntersectionObserverInit)
    o.observe(el)
    return () => o.disconnect()
  }, [el, near])
  return [setEl, near]
}
// U128: true while the element is in sight (200px about it) and on is; false as its tab, page or window hides. One in
// sight as it's drawn counts at once (the observer's first call), after 150 ms: a fast scroll past starts nothing
export function useVisible(el: Element | null, on = true): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!el || !on) return
    let t: ReturnType<typeof setTimeout> | undefined
    let near = false
    const set = () => (clearTimeout(t), near && document.visibilityState !== 'hidden' ? void (t = setTimeout(() => setSeen(true), 150)) : setSeen(false))
    const o = new IntersectionObserver(es => ((near = !!es.at(-1)?.isIntersecting), set()), { rootMargin: '200px', scrollMargin: '200px' } as IntersectionObserverInit)
    o.observe(el)
    document.addEventListener('visibilitychange', set)
    return () => (clearTimeout(t), o.disconnect(), document.removeEventListener('visibilitychange', set), setSeen(false))
  }, [el, on])
  return seen
}
// a page scrolled well down (its body, or a list of its own): ↑ back to the top. Its frame takes onScroll (capture: a
// scroll doesn't bubble) and draws the button (Page, Settings, Help)
export function useToTop(): [(e: { target: EventTarget }) => void, ReactNode] {
  const [up, setUp] = useState<HTMLElement | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const onScroll = (e: { target: EventTarget }) => (el => el instanceof HTMLElement && el.scrollHeight - el.clientHeight > 400 && setUp(el.scrollTop > 400 ? el : null))(e.target)
  // at the scrolled list's own bottom right, not the frame's: a chat's thread ends above its composer (Laki AI's send
  // button was under it); again as it changes size (the composer grows). Rects are zoomed (Settings, Help), styles not
  useLayoutEffect(() => {
    const b = btn.current, box = b?.offsetParent
    if (!b || !up || !(box instanceof HTMLElement)) return
    const place = () => {
      const r = up.getBoundingClientRect(), o = box.getBoundingClientRect(), z = box.offsetWidth ? o.width / box.offsetWidth : 1
      b.style.bottom = `${Math.max(0, o.bottom - r.bottom) / z + 22}px`
      b.style.right = `${Math.max(0, o.right - r.right) / z + 24}px`
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(up)
    return () => ro.disconnect()
  }, [up])
  const button = up?.isConnected && (
    <button ref={btn} type="button" className="to-top" aria-label="Back to the top" data-tip="Back to the top" onClick={() => (up.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), setUp(null))}>
      <Icon name="arrowUp" size={15} />
    </button>
  )
  return [onScroll, button]
}

// What a throw while drawing leaves (React unmounts everything under the nearest boundary): a page's (title, onClose)
// keeps the rest of the window, the root's says so over it all; Reload (⌘R) loads the build again: a lazy page whose
// code is gone (a newer build behind remote access) needs it
// #7: the app's update bridge, for a page that failed to load because a new version replaced this one on disk
const updater = (window as unknown as { laki?: { update?: (op: 'state' | 'install') => Promise<{ replaced?: string } | null> } }).laki?.update
export class Boundary extends Component<{ title?: string; onClose?: () => void; children: ReactNode }, { error?: Error; replaced?: string }> {
  state: { error?: Error; replaced?: string } = {}
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error('Laki:', error)
    updater?.('state').then(s => s?.replaced && this.setState({ replaced: s.replaced }), () => {}) // no bridge (a browser): the error as it is
  }
  render() {
    const { error, replaced } = this.state
    if (!error) return this.props.children
    const body = replaced ? (
      <div className="boom">
        <Icon name="download" size={22} />
        <b>Laki was updated to {replaced}</b>
        <span className="muted small">Restart to finish the update{this.props.title ? ` and open ${this.props.title}` : ''}. Your agents keep running.</span>
        <div className="row">
          <button className="primary" onClick={() => void updater?.('install')}>
            Restart
          </button>
          {this.props.onClose && <button onClick={() => (this.setState({ error: undefined }), this.props.onClose!())}>Close</button>}
        </div>
      </div>
    ) : (
      <div className="boom">
        <Icon name="alertCircle" size={22} />
        <b>{this.props.title ? `${this.props.title} couldn't open` : 'Laki hit an error'}</b>
        <span className="muted small">{error.message || String(error)}</span>
        <span className="muted small">Your agents keep running. Reload (⌘R) draws the window again.</span>
        <div className="row">
          <button className="primary" onClick={() => location.reload()}>
            Reload
          </button>
          {this.props.onClose && <button onClick={() => (this.setState({ error: undefined }), this.props.onClose!())}>Close</button>}
        </div>
      </div>
    )
    return this.props.onClose ? (
      <Page title={this.props.title ?? 'Error'} onClose={this.props.onClose}>
        {body}
      </Page>
    ) : (
      <div className="boom-root">{body}</div>
    )
  }
}

// The daemon outlives the app, so after an update it can be an older one that lacks what this app asks of
// it. The status bar says so; restarting it (one click: the bar says what it cuts off) ends the agents, which resume.
// why: another Laki's daemon refused this window (the splash's: it never gets a view to show the bar)
// kept: its terminals go on (the pty host's); undefined: not known (no view: another Laki's daemon turned this window away)
export function StaleDaemon({ restart, newer, why, kept }: { restart?: () => Promise<unknown> /* none: a phone's page */; newer?: boolean; why?: string; kept?: boolean }) {
  const [step, setStep] = useState<'' | 'busy'>('') // one click: the bar says what a restart cuts off
  const [err, setErr] = useState('') // why it didn't restart: said, not swallowed
  useEffect(() => {
    if (!step) return
    const t = setTimeout(() => setStep(''), 15000) // unless the new daemon answers first (this goes)
    return () => clearTimeout(t)
  }, [step])
  // a bar across the top of the main area: easy to miss in the status bar, and what's new fails until it's done
  return (
    <div className="stale-bar" role="alert">
      <Icon name="conflict" size={16} />
      <span>
        <b>Restart Laki's daemon.</b> {why ? `It won't take this window: ${why}.` : newer ? "It's from a later Laki than this app (you went back), so the two may not fit until it restarts." : "It's older than this app, so what's new in it fails until it restarts."}{' '}
        {kept ? 'Terminals opened with Terminals outlive the daemon on go on; any other restarts.' : `${kept === undefined ? 'Unless Terminals outlive the daemon is on, every' : 'Every'} agent stops and resumes; a turn in progress is cut off.`}{err && <span className="stale-err"> It didn't restart: {err}</span>}
      </span>
      {restart ? <button disabled={step === 'busy'} onClick={() => (setStep('busy'), setErr(''), restart().catch((e: Error) => (setStep(''), setErr(e.message))))}>
        {step === 'busy' ? 'Restarting…' : 'Restart the daemon'}
      </button> : <span className="muted small">Restart it from Laki on your Mac.</span>}
    </div>
  )
}

// tab colors, by name: CSS --tc-<name> in each app's theme
export { TAB_COLORS }
export const AGENT_COLORS: Record<string, string> = { claude: 'orange', codex: 'teal', gemini: 'blue', grok: 'purple', opencode: 'green', pi: 'pink', cursor: 'gray' } // a tab's color unless it has its own; the new-workspace page's agent
export const colorVar = (c?: string) => (c && c !== 'none' ? ({ '--tab-c': `var(--tc-${c})` } as CSSProperties) : undefined)

// a project's own mark (projectSet's icon in its color, or its emoji, a line under it in the color); none set: or (the
// sidebar's kind icon), else nothing
// #5: a project with no icon of its own: its repo's picture (the daemon's pictureOf), else two letters on its color,
// distinct across your projects (App sets them from each view: setBadges)
let badges = new Map<string, string>()
let badgesOn = true // Settings › Layout › Project badges (settings.projectBadges): off, the plain mark (or)
export const setBadges = (ps: { id: string; name: string; letters?: string }[], on = true) => void ((badges = badgeLetters(ps)), (badgesOn = on))
export const badgesShown = () => badgesOn
// #9: an added account's badge (shared/types.ts accountMark): its letters on its color wherever the account is named
// (tabs, the Usage popup, the account menus; Settings edits it, with acctStyle); none for the agent's own sign-in
export const acctStyle = (color: string) => ({ '--acct': `var(--tc-${color})` }) as CSSProperties
export const AcctBadge = ({ mark, name }: { mark?: { letters: string; color: string }; name?: string }) => (mark ? <span className="acct-badge" style={acctStyle(mark.color)} aria-label={`Account: ${name ?? mark.letters}`}>{mark.letters}</span> : null)
// an account's mark by its id, among its agent's added ones (none: the home account, or one not found)
export const markOf = (accounts: Account[] | undefined, id?: string) => (a => (a ? accountMark(a, (accounts ?? []).filter(x => x.agent === a.agent)) : undefined))(id && id !== HOME_ACCOUNT ? accounts?.find(x => x.id === id) : undefined)
// the two letters its badge shows: yours, else its own
export const lettersOf = (p: { id: string; name: string; letters?: string }) => p.letters || badges.get(p.id) || badgeLetters([{ id: p.id, name: p.name }]).get(p.id)!
export function ProjectMark({ p, size = 12, or }: { p?: { id?: string; name?: string; icon?: string; color?: string; letters?: string; picture?: string | false; kind?: string }; size?: number; or?: IconName }) {
  const i = p?.icon
  const e = emojiOf(i)
  const name = isIconName(i) ? i : or
  const l = useSyncExternalStore(onIconLook, iconLook) // an emoji as big as an icon would be
  if (badgesOn && !e && !isIconName(i) && p?.id && p.name && !p.kind) {
    const px = iconPx(size, l) + 4
    if (typeof p.picture === 'string' && p.picture) return <img className="p-mark p-pic" src={p.picture} alt="" width={px} height={px} aria-hidden />
    return (
      <span className="p-mark p-letters" style={{ ...colorVar(p.color || autoColor(p.id, TAB_COLORS)), width: px, height: px, fontSize: px * 0.56 }} aria-hidden>
        {lettersOf({ id: p.id, name: p.name, letters: p.letters })}
      </span>
    )
  }
  if (!e && !name) return null
  return (
    <span className={`p-mark ${e ? 'emoji' : ''} ${p?.color ? 'tinted' : ''}`} style={{ ...colorVar(p?.color), ...(e && { fontSize: iconPx(size, l) }) }} aria-hidden>
      {e ?? <Icon name={name!} size={size} />}
    </span>
  )
}

// Icon… (a submenu: every icon by its words, arrowLeft: arrow left, for the filter, or an emoji typed or pasted into its
// box) and No icon once one is set: a Desk tab's, a project's
const ICON_NAMES = Object.keys(ICONS) as IconName[]
export const iconWords = (n: string) => n.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase()
// V14: a bot's character (Bot.face), in its color: what it's doing, as a face (bots.css .bot-face: working looks side to
// side, asks has a hand up, news smiles, idle or off has its eyes shut). The Bots page's and the rail's (Chrome.tsx, which
// loads bots.css for it)
export const BotFace = ({ b, size }: { b: Face; size: number }) => (
  <span className="bot-face" data-face={faceOf(b)} style={{ '--face': `${size}px` } as CSSProperties} aria-hidden>
    <i />
    <i />
    <b />
  </span>
)
export const iconItems = (now: string | undefined, set: (icon?: string) => void): MenuItem[] => [
  {
    label: 'Icon…',
    icon: isIconName(now) ? now : 'star',
    items: [{ filter: 'Find an icon, or type an emoji', typed: q => (e => (e ? { label: `Use ${e}`, run: () => set(e) } : null))(emojiOf(q)) }, ...ICON_NAMES.map(n => ({ label: iconWords(n), icon: n, hint: now === n ? ON : undefined, run: () => set(n) }))],
  },
  {
    label: 'Emoji…',
    icon: 'smile',
    ...(emojiOf(now) && { hint: now }),
    items: [{ filter: navigator.platform.startsWith('Mac') ? 'Find one, or paste any emoji (⌃⌘Space)' : 'Find one, or paste any emoji', typed: q => (e => (e ? { label: `Use ${e}`, run: () => set(e) } : null))(emojiOf(q)) }, { emojis: EMOJIS, value: now, pick: e => set(e) }],
  },
  ...(now ? [{ label: 'No icon', icon: 'x', run: () => set() } as MenuItem] : []),
]

// V18: rows that change place glide there (FLIP, flip.ts' flipMoves). useFlip: the [data-flip="<id>"] rows under ref, each placed against its closest `within` (a project's list, Needs
// you's cards: a project folding above doesn't move them). Each commit reads only their ids in order (no layout); a
// new order reads every row's place once, then animates the moved ones (translate, --t-spring on --spring, the two read
// once). Skipped: Motion: None or Reduce motion, a drag or swipe in it ([data-swiping]), a sidebar behind a page
// (data-away), a row coming in (.v-new). ponytail: the places kept are the last order's, so a row that grew since (an
// opened card) glides from a stale place once; getSnapshotBeforeUpdate would need a class component. V12: axis x (a
// tab bar's tabs, by their left) on the softer spring (--t-spring-soft, --spring-soft): the others slide aside as one is
// dropped in its new place
export const flipDropped = new Set<string>() // a tab just dropped (Panes.tsx useTabDrag, for half a second): it lands where it was let go, no glide
export function useFlip(ref: { current: HTMLElement | null }, within: string, o: { axis?: 'x' | 'y'; soft?: boolean } = {}) {
  const last = useRef({ order: '', at: new Map<string, number>() })
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const els = [...box.querySelectorAll<HTMLElement>('[data-flip]')]
    const order = els.map(el => el.dataset.flip).join()
    if (order === last.current.order) return
    const tops = new Map<Element, number>()
    const top = (el: Element) => tops.get(el) ?? (t => (tops.set(el, t), t))(el.getBoundingClientRect()[o.axis === 'x' ? 'left' : 'top'])
    const at = new Map(els.map(el => [el.dataset.flip!, top(el) - top(el.parentElement?.closest(within) ?? box)]))
    const was = last.current.at
    last.current = { order, at }
    const root = document.documentElement
    if (!was.size || still() || box.closest('[data-away], [data-swiping]') || box.querySelector('[data-swiping]')) return
    const moves = flipMoves(was, at)
    if (!moves?.length) return
    const cs = getComputedStyle(root)
    const duration = parseFloat(cs.getPropertyValue(o.soft ? '--t-spring-soft' : '--t-spring')) || 600 // ms (styles.css' :root)
    const easing = cs.getPropertyValue(o.soft ? '--spring-soft' : '--spring').trim() || 'ease-out'
    const byId = new Map(els.map(el => [el.dataset.flip!, el]))
    for (const [id, d] of moves) (el => el && !el.classList.contains('v-new') && !flipDropped.has(id) && el.animate([{ translate: o.axis === 'x' ? `${d}px 0` : `0 ${d}px` }, { translate: '0 0' }], { duration, easing }))(byId.get(id))
  })
}

// a row dropped before or after another of its kind (and group: workspaces stay in their project)
// into: onto a group's head (data-head) from a row that isn't one: first in that group (after the head)
export type RowDrop = { kind: string; id: string; target: string; after: boolean; into?: boolean }

// rows ([data-row="<kind>:<id>"], optional data-group) dragged into a new order; `over` is where the
// pointer would drop, for an insertion line
// a part drawn again only when one of its deps changed (each by Object.is; viewShare keeps a view's unchanged objects):
// a sidebar row, a tab, a pane. What it calls on an event goes through a live ref (App's cur), never the closures of the
// render it was kept from
export const Kept = memo(
  function Kept(p: { deps: readonly unknown[]; render: () => ReactNode }) {
    return <>{p.render()}</>
  },
  (a, b) => a.deps.length === b.deps.length && a.deps.every((d, i) => Object.is(d, b.deps[i])),
)

// a dragged item lifted, as macOS lifts one: a copy of it (styles.css .lift: a little bigger and tilted, the deepest
// shadow, its own corners, the panel's fill so glass doesn't show through) hangs from where it's held (text.ts liftAt),
// and the item itself is a gap of its height (data-lifted) until it's dropped. Motion: None and Reduce motion: the
// shadow only
export function liftCopy(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const c = el.cloneNode(true) as HTMLElement
  c.removeAttribute('id')
  c.removeAttribute('data-lifted')
  c.classList.add('lift')
  c.setAttribute('aria-hidden', '')
  Object.assign(c.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: getComputedStyle(el).borderRadius })
  return c
}
// a native drag's (draggable, its dataTransfer): the copy as its drag image, off screen, gone the next frame; spread on
// the element with its own onDragStart called after. Not for a file dragged out to Finder (its native file drag)
export function useLift() {
  return {
    onDragStart: (e: DragEvent<HTMLElement>) => {
      const el = e.currentTarget
      const c = liftCopy(el)
      Object.assign(c.style, { left: '-10000px', top: '-10000px' })
      document.body.append(c)
      const at = liftAt(el.getBoundingClientRect(), e.clientX, e.clientY)
      e.dataTransfer.setDragImage(c, at.x, at.y)
      requestAnimationFrame(() => c.remove())
      el.dataset.lifted = ''
    },
    // dropped or not: back from its slot, settling in on the spring (data-settle: the Board's board.css)
    onDragEnd: (e: DragEvent<HTMLElement>) => {
      const el = e.currentTarget
      delete el.dataset.lifted
      el.dataset.settle = ''
      setTimeout(() => delete el.dataset.settle, 450)
    },
  }
}

export function useRowDrag(onDrop: (d: RowDrop) => void) {
  const [over, setOver] = useState<RowDrop | null>(null)
  const dragged = useRef(false)
  const done = useRef(onDrop)
  done.current = onDrop
  const start = (e: PE, kind: string, id: string, group = '', head = false) => {
    if (e.button !== 0) return
    const y0 = e.clientY
    const row = e.currentTarget as HTMLElement
    const list = row.closest('.side-scroll') // the list it's in: it scrolls near (or past) its edges
    const at = liftAt(row.getBoundingClientRect(), e.clientX, e.clientY)
    let lifted: HTMLElement | null = null // its lifted copy, following the pointer (liftCopy)
    let cur: RowDrop | null = null
    let moved = false
    dragged.current = false
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientY - y0) < 5) return
      if (!moved) list?.setAttribute('data-swiping', '') // useFlip waits it out
      if (!moved) (lifted = liftCopy(row)), document.body.append(lifted), (row.dataset.lifted = '')
      moved = true
      if (lifted) Object.assign(lifted.style, { left: `${ev.clientX - at.x}px`, top: `${ev.clientY - at.y}px` })
      document.getSelection()?.removeAllRanges()
      // near the list's top or bottom edge, or past it: it scrolls (ponytail: only as the pointer moves)
      const box = list?.getBoundingClientRect()
      if (box) list!.scrollBy(0, ev.clientY < box.top + 30 ? -12 : ev.clientY > box.bottom - 30 ? 12 : 0)
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>(`[data-row^="${kind}:"]`)
      const target = el && (el.dataset.group ?? '') === group ? el.dataset.row!.slice(kind.length + 1) : ''
      const r = el?.getBoundingClientRect()
      // a group's head, for a row that isn't one: its top third is before it (the group above, or none), the rest into it
      const onHead = !head && el?.dataset.head !== undefined
      const into = onHead && !!r && ev.clientY > r.top + r.height / 3
      cur = target && target !== id && r ? { kind, id, target, after: into || (!onHead && ev.clientY > r.top + r.height / 2), into } : null
      setOver(cur)
      if (kind === 'ws') refOver(ev.clientX, ev.clientY) // over a prompt box: lit (refDrop.ts)
    }
    const up = (ev?: Event) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (ev?.type === 'pointercancel') cur = null // the system took the gesture (a scroll): nothing dropped
      list?.removeAttribute('data-swiping')
      lifted?.remove()
      delete row.dataset.lifted // its glide to the new place (useFlip) settles it
      setOver(null)
      dragged.current = moved // the click that ends a drag isn't one
      if (!cur && kind === 'ws' && moved && ev?.type === 'pointerup') refDrop((ev as PointerEvent).clientX, (ev as PointerEvent).clientY, id) // onto a prompt box: its @ mention
      refOver(-1, -1) // the box lit: unlit
      if (cur) done.current(cur)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  // the class a row gets while something would drop next to it
  const at = (kind: string, id: string) => (over?.kind === kind && over.target === id ? (over.into ? 'drop-into' : over.after ? 'drop-after' : 'drop-before') : '')
  return { start, at, dragged: () => dragged.current }
}

// several ids (the sidebar's picked ones, in their order) moved next to d.target as one block; onto one of them: as they were
export const moveIds = (ids: string[], block: string[], d: RowDrop) => {
  if (!block.length || block.includes(d.target)) return ids
  const rest = ids.filter(x => !block.includes(x))
  rest.splice(rest.indexOf(d.target) + (d.after ? 1 : 0), 0, ...ids.filter(x => block.includes(x)))
  return rest
}
// ids with d.id, and the n - 1 after it (a folded sep's workspaces), moved next to d.target; onto itself: as they were
export const moveId = (ids: string[], d: RowDrop, n = 1) => {
  const block = ids.slice(Math.max(0, ids.indexOf(d.id)), ids.indexOf(d.id) + n)
  if (!block.length || block.includes(d.target)) return ids
  const rest = ids.filter(x => !block.includes(x))
  rest.splice(rest.indexOf(d.target) + (d.after ? 1 : 0), 0, ...block)
  return rest
}

// null is a separator, { head } a section title, { colors } a row of swatches (keys 0-8). An item's key
// runs it while the menu is open; without one it gets the first free initial of its label's words. indent: under the
// item before it (a project's groups); sub: a line under its label; pill: a tag at its end (tone: good green, warn
// yellow); mono: its label in the terminal's font; foot: in the menu's foot, under a line; mark: drawn in place of its icon
// (a project's ProjectMark).
// { filter } puts a box on top (its placeholder): what's typed keeps the items it matches, and keys are for the box
export const ON = '✓' // a menu item's hint: the one picked (its label in the accent, a check after it)
// a picture to the clipboard as a PNG, the one kind it takes: a JPEG, a GIF's first frame or an SVG drawn again as one
export async function copyImage(img: HTMLImageElement) {
  const c = document.createElement('canvas')
  ;[c.width, c.height] = [img.naturalWidth || img.width, img.naturalHeight || img.height]
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  const png = new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error("couldn't copy it"))), 'image/png'))
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
}
type ItemBase = { find?: string /* what the filter reads besides its line, lower case (menuFind) */; toggle?: boolean /* on or off: a switch at its end (a menuitemcheckbox) */; off?: boolean; label: string; icon?: IconName; mark?: ReactNode; hint?: string; key?: string; danger?: boolean; good?: boolean; indent?: boolean; sub?: string; pill?: string; tone?: 'good' | 'warn'; note?: string /* after its label, muted: New workspace's plan left */; noteTone?: 'warn'; star?: { on: boolean; set: (on: boolean) => void } /* a star at its end: a favorite, set without closing the menu */; close?: { label: string; run: () => void } /* U24: an × at its end on hover (the tab switcher's Close tab): it runs and the menu closes */; mono?: boolean; foot?: boolean; tip?: string; font?: string } // font: its label drawn in it (a CSS font-family: the font pickers')
export type MenuItem =
  | (ItemBase & { run: () => void; cmd?: () => void; items?: never }) // cmd: what a ⌘-click or ⌘⏎ does instead (the + menu's: a tab of its own)
  | (ItemBase & { items: MenuItem[]; run?: never }) // a submenu: hover, a click, → or ⏎ opens it beside
  | { head: string }
  | { filter: string; max?: number /* matches drawn at most */; typed?: (q: string) => MenuItem; cap?: true } // typed: an item for what's typed itself, first (a Desk tab's emoji); null: none; cap: short (360px at most), above its anchor when there's room (U18: prompt history's)
  | { seg: { label: string; on: boolean; run: () => void }[]; note?: string } // U18: a segmented strip under the filter (prompt history's This chat · Project · All), a note under it
  | { colors: string[]; value?: string; pick: (c: string) => void }
  | { emojis: [string, string][]; value?: string; pick: (e: string) => void } // a grid of them, each with the words a filter matches
  | null
type Act = Extract<MenuItem, { label: string }>
const isAct = (it: MenuItem): it is Act => !!it && 'label' in it


// beside: a submenu's, the item it opens from (no backdrop of its own; onBack: ← or Esc closes only it)
// a menu opened from a control marked data-grow-menu (or .grow-menu: a workspace row's ⋯, Run, the new-workspace page's
// model; a key's open too) grows out of it: from the control's size at the menu's corner by it, its shape clipped from
// the control's corners to the menu's, on --spring-soft; its items fade in over the second half. motion.ts' exits
// plays it backwards as it closes (data-grow: the frame it starts from). None under Motion: None or Reduce motion
function growFrom(el: HTMLElement, from: HTMLElement, at: { left: number; top: number; w: number; h: number }) {
  if (still() || !el.animate) return
  const o = from.getBoundingClientRect()
  const sx = Math.min(1, o.width / at.w), sy = Math.min(1, o.height / at.h)
  const r = parseFloat(getComputedStyle(from).borderTopLeftRadius) || 0
  const cs = getComputedStyle(el)
  const origin = `${o.left + o.width / 2 <= at.left + at.w / 2 ? 'left' : 'right'} ${o.top + o.height / 2 <= at.top + at.h / 2 ? 'top' : 'bottom'}`
  const start = { transformOrigin: origin, scale: `${sx} ${sy}`, clipPath: `inset(0 round ${r / sx}px / ${r / sy}px)` }
  const end = { transformOrigin: origin, scale: '1 1', clipPath: `inset(-48px round ${cs.borderTopLeftRadius})` }
  el.dataset.grow = JSON.stringify([start, end]) // its frames: motion.ts' exits plays them backwards (its copy has no style to read)
  const ms = parseFloat(cs.getPropertyValue('--t-spring-soft')) || 350
  el.dataset.growAt = String(performance.now()) // when it started and for how long: closed mid-way, it goes back from there (motion.ts growBack)
  el.dataset.growMs = String(ms)
  el.animate([start, end], { duration: ms, easing: cs.getPropertyValue('--spring-soft').trim() || 'ease-out' })
  el.querySelector('.menu-list')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms / 2, delay: ms / 2, fill: 'backwards', easing: 'ease-out' })
}
// a button's menu held to the button by CSS anchor positioning (components.css .menu.anchored), where the engine has it
const ANCHORS = typeof CSS !== 'undefined' && CSS.supports('position-try-fallbacks', 'flip-block')
function Menu({ anchor, items: all, align, first, beside, onBack, onEnter, onClose: gone, onBox, from, opener }: { from?: HTMLElement; opener?: HTMLElement; onBox?: (el: HTMLDivElement | null) => void; anchor: DOMRect; items: MenuItem[]; align: 'left' | 'right'; first?: boolean; beside?: DOMRect; onBack?: () => void; onEnter?: () => void; onClose: () => void }) {
  const root = useLayer() // the top dialog's (layer): over one, inside it; drawn again as dialogs come and go (one going in the same render left it out of the document)
  const grown = useRef<HTMLElement>(undefined) // the opener it grew out of: once per opener (another opener reuses this menu)
  const box = useRef<HTMLDivElement>(null)
  const filter = all.find(it => !!it && 'filter' in it) as Extract<MenuItem, { filter: string }> | undefined
  const segs = all.find(it => !!it && 'seg' in it) as Extract<MenuItem, { seg: unknown }> | undefined
  const [q, setQ] = useState('')
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const typed = (q.trim() && filter?.typed?.(q.trim())) || null
  const grid = all.find(it => !!it && 'emojis' in it) as Extract<MenuItem, { emojis: unknown }> | undefined
  const gridShown = grid ? grid.emojis.filter(([, w]) => words.every(x => w.includes(x))) : []
  let room = filter?.max ?? Infinity
  const kept = (it: MenuItem): MenuItem[] => {
    if (it === filter || it === segs) return []
    if (!isAct(it)) return it === grid || !words.length ? [it] : []
    if (it.foot) return [it]
    const hit = words.length ? menuFind(it, words) : it
    return hit && room-- > 0 ? [hit.sub === it.sub ? it : { ...it, sub: hit.sub }] : []
  }
  const shown = [...(typed ? [typed] : []), ...all.flatMap(kept)]
  const items = shown.filter(it => !isAct(it) || !it.foot)
  const foot = shown.filter((it): it is Act => isAct(it) && !!it.foot)
  const main = items.filter(isAct)
  const acts = [...main, ...foot]
  const keys = filter ? [] : menuKeys(acts) // with a box, letters are for it
  // ↑↓ moves it, ⏎ runs it; first: opened by a key, ⏎ runs the first; -2 (a filter's): the first whose label matches
  // what's typed (else the first match by its line; none: nothing, never a foot's), or the picked one while nothing is
  const [at, setSel] = useState(filter ? -2 : first ? 0 : -1)
  const [stars, setStars] = useState<Record<string, boolean>>({}) // stars set while it's open (its items are as it opened: a row doesn't jump to Favorites under the mouse)
  const best = words.length ? (i => (i >= 0 ? i : main.length ? 0 : -1))(main.findIndex(a => words.every(w => a.label.toLowerCase().includes(w)))) : Math.max(0, acts.findIndex(a => a.hint === ON))
  const sel = at === -2 ? best : at
  // what had the keyboard (the new-workspace form, for its ⌘⏎; a terminal, the button that opened it) gets it back as the menu goes, unless a pick moved it
  const back = useRef(document.activeElement as HTMLElement | null)
  useEffect(() => () => void (back.current?.isConnected && (!document.activeElement || document.activeElement === document.body) && back.current.focus({ preventScroll: true })), [])
  // U144: and before a pick runs, so what it opens (a dialog) gives the keyboard back there too, not to an item that's gone
  const leave = () => void (box.current?.contains(document.activeElement) && back.current?.isConnected && back.current.focus({ preventScroll: true }))
  const onClose = () => (leave(), gone())
  const id = useId() // its list's and its items'
  // a submenu opens on a hover after a moment (a short one to switch, so a slant toward it doesn't close it)
  const [subOf, setSubOf] = useState<{ it: Act; at: DOMRect; anchor: DOMRect; first?: boolean } | null>(null)
  const wait = useRef(0)
  useEffect(() => () => clearTimeout(wait.current), [])
  const open = (it: Act, el: Element, first?: boolean) => {
    clearTimeout(wait.current)
    const at = el.getBoundingClientRect()
    setSubOf({ it, at, anchor: new DOMRect(at.right + 4, at.top - 10, 0, 0), first })
  }
  const hover = (it: Act, el: Element) => {
    clearTimeout(wait.current)
    if (subOf?.it !== it && (subOf || it.items)) wait.current = window.setTimeout(() => (it.items ? open(it, el) : setSubOf(null)), subOf ? 250 : 120)
  }
  // the safe triangle (text.ts inAim): with a submenu open, the mouse on its way there over the items between doesn't
  // move the highlight or close it; what it would have done waits till it leaves the triangle or rests 300 ms. Its
  // positions from this menu's own pointermoves (capture: before an item's); a touch skips it; the keys never wait
  const subBox = useRef<HTMLDivElement | null>(null)
  const aim = useRef<{ prev?: [number, number]; cur?: [number, number]; pending?: () => void; t?: number }>({})
  useEffect(() => () => clearTimeout(aim.current.t), [])
  const aiming = (p: [number, number]) => {
    const a = aim.current
    const el = subBox.current
    const from = a.cur && (a.cur[0] !== p[0] || a.cur[1] !== p[1]) ? a.cur : a.prev
    if (!subOf || !el || !from || !box.current) return false
    const r = el.getBoundingClientRect()
    return inAim(from, p, r, r.left >= box.current.getBoundingClientRect().right - 2 ? 'right' : 'left')
  }
  const guard = (e: { clientX: number; clientY: number; pointerType: string }, f: () => void) => {
    const a = aim.current
    if (e.pointerType === 'touch' || !aiming([e.clientX, e.clientY])) return void ((a.pending = undefined), clearTimeout(a.t), f())
    a.pending = f
    clearTimeout(a.t)
    a.t = window.setTimeout(() => (f => ((aim.current.pending = undefined), f?.()))(aim.current.pending), 300)
  }
  const track = (e: { clientX: number; clientY: number; pointerType: string }) => {
    const a = aim.current
    if (e.pointerType === 'touch') return
    a.prev = a.cur
    a.cur = [e.clientX, e.clientY]
    if (a.pending && !aiming(a.cur)) (f => ((a.pending = undefined), clearTimeout(a.t), f()))(a.pending)
  }
  const pick = (a: Act, el?: Element | null, first = true, meta = false) => {
    if (a.items) return el && open(a, el, first) // a key's: its first item picked
    onClose()
    const go = meta && a.cmd ? a.cmd : a.run
    go?.()
  }
  const elOf = (a: Act) => box.current?.querySelectorAll('.menu-item')[acts.indexOf(a)] ?? null
  // U18: one highlight, .sel. As it opens, and after ↑↓ or the wheel, the menu is the keys' (data-nav="key": a row
  // under a still mouse isn't lit, styles.css); the mouse moved 2px or more takes it back (its rows follow it again)
  const navAt = useRef<[number, number] | undefined>(undefined)
  const keyNav = () => ((navAt.current = undefined), box.current?.setAttribute('data-nav', 'key'))
  const pointerNav = (e: { clientX: number; clientY: number; pointerType: string }) => {
    if (e.pointerType === 'touch' || box.current?.dataset.nav !== 'key') return
    const a = navAt.current
    if (!a) navAt.current = [e.clientX, e.clientY]
    else if (Math.hypot(e.clientX - a[0], e.clientY - a[1]) >= 2) box.current.setAttribute('data-nav', 'pointer')
  }
  const colors = items.find(it => !!it && 'colors' in it) as Extract<MenuItem, { colors: string[] }> | undefined
  // keys go to the menu while it's open (not to the terminal under it); ⌘ shortcuts still work
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {})
  onKey.current = e => {
    if ((e.metaKey && e.key !== 'Enter') || e.ctrlKey || e.altKey || subOf) return // an open submenu has the keys; ⌘⏎ is a pick with ⌘
    if (filter && !['Escape', 'ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return // typed into the box
    if (filter && e.key === 'Escape' && q) return e.preventDefault(), e.stopPropagation(), setQ('') // Esc clears it first
    e.preventDefault()
    e.stopPropagation()
    const k = e.key.toLowerCase()
    if (e.key === 'Escape' || (e.key === 'ArrowLeft' && onBack)) onBack ? (leave(), onBack()) : onClose()
    else if (e.key === 'ArrowDown') keyNav(), setSel((sel + 1) % acts.length)
    else if (e.key === 'ArrowUp') keyNav(), setSel((sel <= 0 ? acts.length : sel) - 1)
    else if ((e.key === 'Enter' || (e.key === ' ' && !filter) || (e.key === 'ArrowRight' && acts[sel]?.items)) && acts[sel]) pick(acts[sel], elOf(acts[sel]), true, e.metaKey)
    else if (e.key === 'Enter' && grid && gridShown.length) (onClose(), grid.pick(gridShown[0][0])) // the first emoji the filter left
    else if (colors && /^[0-9]$/.test(k) && +k <= colors.colors.length) {
      onClose()
      colors.pick(['none', ...colors.colors][+k])
    } else if (keys.includes(k)) pick(acts[keys.indexOf(k)], elOf(acts[keys.indexOf(k)]))
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => onKey.current(e)
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [])
  // U144: the keys' item has the focus, so a screen reader says it; with a filter the box keeps it and names the item
  // (aria-activedescendant). The one under the mouse has neither
  useEffect(() => {
    if (sel < 0 || !acts[sel] || box.current?.dataset.nav !== 'key') return
    const el = elOf(acts[sel]) as HTMLElement | null
    if (!filter) el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'nearest' })
  }, [sel])
  // V19: its items' stagger (styles.css) only as it opens: set before the first paint, gone after 250 ms
  useLayoutEffect(() => {
    const el = box.current
    el?.setAttribute('data-opening', '')
    const t = setTimeout(() => el?.removeAttribute('data-opening'), 250)
    return () => clearTimeout(t)
  }, [])
  // kept inside the window: flipped up or left when there's no room. Inside a zoomed page (Settings' size) a px of its
  // style is z of the window's: every place is the window's over z
  useLayoutEffect(() => {
    const el = box.current!
    const z = el.currentCSSZoom || 1
    const px = (n: number) => `${n / z}px`
    el.style.bottom = '' // another anchor: placed again
    el.style.top = px(anchor.bottom + 4)
    // the window's height, not CSS's 70vh: a workspace's menu scrolled its last items (Delete) out of sight; still too
    // tall, its rows packed and their lines under dropped (data-tight), then it scrolls
    el.style.maxHeight = px(filter?.cap ? Math.min(360, Math.max(180, anchor.top - 16)) : window.innerHeight - 12)
    el.removeAttribute('data-tight')
    const list = el.querySelector<HTMLElement>('.menu-list')
    if (list && list.scrollHeight > list.clientHeight + 1) el.setAttribute('data-tight', '')
    // a button's menu: its place is CSS's (components.css .menu.anchored: under the button, flipped above or across with
    // no room), then pinned there by the edges nearest the button (a filter that shrinks it keeps it by the button), the
    // anchor let go at once: a button shown only on its row's hover is gone as the backdrop takes the pointer, and a
    // menu still held to it would jump. One it can't take inside the window, or an anchor CSS can't reach: by hand below
    if (opener && !beside && ANCHORS) {
      opener.style.setProperty('anchor-name', '--menu-at')
      el.style.setProperty('position-anchor', '--menu-at')
      el.style.top = el.style.left = el.style.right = '' // no place of its own (the render gives none either): CSS's
      el.classList.add('anchored')
      // its box untransformed (offsets: the open's scale, @starting-style's 0.96, would move a measured rect's edges)
      const [left, top, w, h] = [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight].map(v => v * z)
      el.classList.remove('anchored')
      el.style.removeProperty('position-anchor')
      opener.style.removeProperty('anchor-name')
      const above = Math.abs(top + h - anchor.top) < 8
      if (left >= 0 && top >= 0 && left + w <= window.innerWidth && top + h <= window.innerHeight && (above || Math.abs(top - anchor.bottom) < 8)) {
        if (Math.abs(left + w - anchor.right) < 1) el.style.right = px(window.innerWidth - left - w)
        else el.style.left = px(left)
        if (above) (el.style.top = 'auto'), (el.style.bottom = px(window.innerHeight - top - h))
        else el.style.top = px(top)
        el.style.setProperty('--ox', px((anchor.left + anchor.right) / 2 - left))
        el.style.setProperty('--oy', px((anchor.top + anchor.bottom) / 2 - top))
        if (from && grown.current !== from) (grown.current = from), growFrom(el, from, { left, top, w, h })
        return
      }
      el.style.top = px(anchor.bottom + 4)
    }
    if (align === 'left') (el.style.right = ''), (el.style.left = px(anchor.left)) // a flip before held it by the other edge
    else (el.style.left = ''), (el.style.right = px(window.innerWidth - anchor.right))
    const r = el.getBoundingClientRect()
    // above it, held by its bottom: a filter that shrinks it keeps it by the button
    if (r.bottom > window.innerHeight - 6) beside ? (el.style.top = px(Math.max(6, window.innerHeight - r.height - 6))) : anchor.top - r.height - 4 < 6 ? (el.style.top = px(6)) : ((el.style.top = 'auto'), (el.style.bottom = px(window.innerHeight - anchor.top + 4)))
    // held by its right edge: by the left one, its width as measured squeezed against the window's edge, it'd widen past it;
    // also flip/clamp when a right-aligned menu or left-flipped submenu overflows past the window's left edge
    const [w, h, iw, ih] = [r.width, r.height, window.innerWidth, window.innerHeight]
    let left = align === 'left' ? anchor.left : anchor.right - w
    let flip = false
    if (r.right > iw - 6) {
      flip = true
      if (beside && beside.left - 4 - w >= 6) {
        el.style.left = 'auto'
        el.style.right = px(iw - beside.left + 4)
        left = beside.left - 4 - w
      } else if (iw - 6 - w >= 6) {
        el.style.left = 'auto'
        el.style.right = px(6)
        left = iw - 6 - w
      } else {
        el.style.right = 'auto'
        el.style.left = px(6)
        left = 6
      }
    } else if (r.left < 6) {
      flip = true
      left = align === 'right' && anchor.left >= 6 && anchor.left + w <= iw - 6 ? anchor.left : 6
      el.style.right = 'auto'
      el.style.left = px(left)
    }
    const top = r.bottom > ih - 6 ? (beside ? Math.max(6, ih - h - 6) : anchor.top - h - 4 < 6 ? 6 : anchor.top - 4 - h) : anchor.bottom + 4
    const [x, y] = beside ? [flip ? beside.left : beside.right, (beside.top + beside.bottom) / 2] : [(anchor.left + anchor.right) / 2, (anchor.top + anchor.bottom) / 2]
    el.style.setProperty('--ox', px(x - left))
    el.style.setProperty('--oy', px(y - top))
    if (from && grown.current !== from) (grown.current = from), growFrom(el, from, { left, top, w, h })
    if (filter?.cap && anchor.top >= 196) (el.style.top = 'auto'), (el.style.bottom = px(window.innerHeight - anchor.top + 4)) // docked above its box, its filter shrinking it toward the box
  }, [anchor])
  // its opener dims while it's open: the two read as one object
  useEffect(() => {
    if (!from) return
    from.dataset.menuOpen = ''
    return () => void delete from.dataset.menuOpen
  }, [from])
  const pos = align === 'left' ? { left: anchor.left } : { right: window.innerWidth - anchor.right }
  const menu = (
      <div className={`menu ${filter || all.some(it => isAct(it) && it.sub) ? 'rich' : ''}`} role="menu" data-align={align} ref={el => ((box.current = el), onBox?.(el))} style={opener && !beside && ANCHORS ? undefined : { top: anchor.bottom + 4, ...pos }} onPointerEnter={onEnter} onPointerMoveCapture={e => (pointerNav(e), track(e))} onWheel={keyNav} data-nav="key">
        {filter && <input className="menu-filter" value={q} placeholder={filter.filter} aria-label="Filter" role="combobox" aria-expanded aria-autocomplete="list" aria-controls={`${id}list`} aria-activedescendant={acts[sel] && `${id}${sel}`} spellCheck={false} autoFocus={!matchMedia('(pointer: coarse)').matches /* no keyboard popping up on a phone */} onChange={e => (setQ(e.target.value), setSel(-2))} />}
        {segs && (
          <div className="menu-seg" role="tablist" aria-label="Which">
            {segs.seg.map(x => (
              <button key={x.label} type="button" role="tab" aria-selected={x.on} className={x.on ? 'on' : ''} onPointerDown={e => e.preventDefault() /* the filter keeps the keys */} onClick={x.run}>
                {x.label}
              </button>
            ))}
          </div>
        )}
        {segs?.note && <div className="menu-seg-note">{segs.note}</div>}
        <div className="menu-list" id={`${id}list`}>
          {items.map((it, i) =>
            !it ? (
              <div key={i} className="menu-sep" />
            ) : 'head' in it ? (
              <div key={i} className="menu-head">
                {it.head}
              </div>
            ) : 'emojis' in it ? (
              <div key={i} className="menu-emojis">
                {gridShown.map(([e, w]) => (
                  <button key={e} type="button" className={`menu-emoji ${e === it.value ? 'on' : ''}`} aria-pressed={e === it.value} data-tip={w.split(' ')[0]} aria-label={w} onClick={() => (onClose(), it.pick(e))}>
                    {e}
                  </button>
                ))}
              </div>
            ) : 'colors' in it ? (
              <div key={i} className="menu-colors">
                {['none', ...it.colors].map((c, n) => (
                  <button
                    key={c}
                    className={`swatch ${c === (it.value ?? 'none') ? 'on' : ''}`}
                    aria-pressed={c === (it.value ?? 'none')}
                    style={colorVar(c)}
                    aria-label={c === 'none' ? 'No color' : c}
                    data-tip={`${c === 'none' ? 'No color' : c}${n <= 9 ? ` · ${n}` : ''}`}
                    onClick={() => {
                      onClose()
                      it.pick(c)
                    }}
                  />
                ))}
              </div>
            ) : (
              isAct(it) && item(it, i)
            ),
          )}
          {words.length > 0 && !main.length && !gridShown.length && <div className="menu-none">Nothing matches</div>}
          <ScrollEdge end glass />
        </div>
        {foot.length > 0 && <div className="menu-foot">{foot.map(item)}</div>}
      </div>
  )
  const sub = subOf && <Menu key={subOf.it.label} anchor={subOf.anchor} beside={subOf.at} items={subOf.it.items!} align="left" first={subOf.first} onBack={() => setSubOf(null)} onEnter={() => (clearTimeout(wait.current), clearTimeout(aim.current.t), (aim.current.pending = undefined))} onBox={el => (subBox.current = el)} onClose={onClose} />
  if (beside) return (
    <>
      {menu}
      {sub}
    </>
  )
  return createPortal(
    <div className="menu-backdrop" onPointerDown={e => e.target === e.currentTarget && onClose()} onContextMenu={e => (e.preventDefault(), onClose())}>
      {menu}
      {sub}
    </div>,
    root,
  )
  function item(it: Act, i: number) {
    const on = it.hint === ON
    const starred = it.star && (stars[it.label] ?? it.star.on)
    const long = !!it.hint && !on && String(it.hint).length > 12 // a path: it gives way, the label keeps its words
    return (
      <button
        key={i}
        id={`${id}${acts.indexOf(it)}`}
        role={it.toggle === undefined ? 'menuitem' : 'menuitemcheckbox'}
        aria-checked={it.toggle}
        aria-haspopup={it.items ? 'menu' : undefined}
        aria-expanded={it.items ? subOf?.it === it : undefined}
        className={`menu-item ${it.off ? 'off' : ''} ${it.danger ? 'danger' : ''} ${it.good ? 'good' : ''} ${it.indent ? 'indent' : ''} ${it.foot ? 'foot' : ''} ${on ? 'on' : ''} ${it.sub ? 'two' : ''} ${acts[sel] === it || subOf?.it === it ? 'sel' : ''}`}
        data-tip={it.tip}
        onClick={e => pick(it, e.currentTarget, e.detail === 0, e.metaKey)}
        onPointerEnter={e => (el => guard(e, () => hover(it, el)))(e.currentTarget)}
        onPointerMove={e => box.current?.dataset.nav !== 'key' && guard(e, () => setSel(acts.indexOf(it)))} // the one under the mouse is ⏎'s, as in a native menu (once it moves: pointerNav)
      >
        <span className="menu-icon">{it.mark ?? (it.icon && <Icon name={it.icon} />)}</span>
        <span className={`menu-text${long ? ' keep' : ''}`}>
          <span className={`menu-label ${it.mono ? 'mono' : ''}`}>
            <span style={it.font ? { fontFamily: it.font } : undefined}>{it.label}</span>
            {it.note && <span className={`menu-note ${it.noteTone ?? ''}`}>{it.note}</span>}
            {on && <Icon name="check" size={12} />}
          </span>
          {it.sub && <span className="menu-sub">{it.sub}</span>}
        </span>
        {it.hint && !on && <span className={`menu-hint${long ? ' long' : ''}`}>{it.hint}</span>}
        {it.pill && <span className={`menu-pill ${it.tone ?? ''}`}>{it.pill}</span>}
        {it.star && (
          <span
            role="button"
            className={`menu-star ${starred ? 'on' : ''}`}
            aria-label={starred ? `Take ${it.label} out of Favorites` : `Add ${it.label} to Favorites`}
            aria-pressed={starred}
            data-tip={starred ? 'In Favorites: a click takes it out' : 'Add to Favorites: at the top of this menu'}
            onClick={e => (e.stopPropagation(), setStars(s => ({ ...s, [it.label]: !starred })), it.star!.set(!starred))}
          >
            <Icon name="star" size={12} />
          </span>
        )}
        {it.close && (
          <span role="button" className="menu-star menu-x" aria-label={it.close.label} data-tip={it.close.label} onClick={e => (e.stopPropagation(), onClose(), it.close!.run())}>
            <Icon name="x" size={12} />
          </span>
        )}
        {it.toggle !== undefined && (
          <span className={`toggle menu-toggle ${it.toggle ? 'on' : ''}`} aria-hidden>
            <span className="toggle-track">
              <span className="toggle-knob" />
            </span>
          </span>
        )}
        {keys[acts.indexOf(it)] && <kbd className="menu-key">{keys[acts.indexOf(it)]!.toUpperCase()}</kbd>}
        {it.items && <Icon name="chevronRight" size={12} />}
      </button>
    )
  }
}

// [the open menu (render it somewhere), open(event, items, align)]: under the clicked element, or at the
// pointer for a right click (contextmenu)
// a click opens it at its button; a rect: there (a menu whose items came after an await, the click's target gone)
// The open menu is the slot's state, not the caller's: opening or closing one draws the menu alone, not App (10 ms a
// time with 40 workspaces). The slot is one element for good, so the caller's renders pass it by.
type Opened = { anchor: DOMRect; items: MenuItem[]; align: 'left' | 'right'; first?: boolean; from?: HTMLElement; opener?: HTMLElement }
type SetOpened = (m: Opened | null | ((was: Opened | null) => Opened | null)) => void
function MenuSlot({ to, said }: { to: { current: SetOpened }; said: { current?: (on: boolean) => void } }) {
  const [m, setM] = useState<Opened | null>(null)
  to.current = setM
  useEffect(() => void said.current?.(!!m), [!!m]) // void: what it answers is no cleanup
  return m && <Menu {...m} onClose={() => setM(null)} />
}
// its third: new items for the menu while it's open, where it is, its filter kept (U17: a model menu as its list comes)
// said: told as it opens and closes (the quick bar's window grows for it)
export function useMenu(said?: (on: boolean) => void): [ReactNode, (e: MouseEvent | DOMRect, items: MenuItem[], align?: 'left' | 'right') => void, (items: MenuItem[]) => void] {
  const to = useRef<SetOpened>(() => {})
  const saidNow = useRef(said)
  saidNow.current = said
  const [slot] = useState(() => <MenuSlot to={to} said={saidNow} />)
  const setM = (m: Opened) => to.current(m)
  const open = (e: MouseEvent | DOMRect, items: MenuItem[], align: 'left' | 'right' = 'left') => {
    if (e instanceof DOMRect) return setM({ anchor: e, items, align })
    e.stopPropagation()
    e.preventDefault()
    const anchor = e.type === 'contextmenu' ? new DOMRect(e.clientX, e.clientY - 4, 0, 0) : (e.currentTarget as HTMLElement).getBoundingClientRect()
    const from = e.type === 'contextmenu' ? undefined : ((e.currentTarget as HTMLElement).closest<HTMLElement>('[data-grow-menu], .grow-menu') ?? undefined) // it grows out of it (growFrom)
    setM({ anchor, items, align: e.type === 'contextmenu' ? 'left' : align, first: e.detail === 0 && e.type === 'click', ...(from && { from }), ...(e.type !== 'contextmenu' && { opener: e.currentTarget as HTMLElement }) }) // a key's click (⌘⇧N, Space): the first is picked
  }
  return [slot, open, items => to.current(m => m && { ...m, items })]
}

// tooltips for anything with data-tip, after a short hover (WebKit doesn't show title tooltips reliably). Warm, as
// macOS's: within a second of one going, the next shows at once and doesn't fade in (data-warm; text.ts tipDelay). The
// keyboard's focus (:focus-visible) shows its tip after TIP_FOCUS; any key, a press or leaving it hides it. An element
// with data-tip-card has its tip as a card (tipCard), its --tab-c color on the card's edge. In the top layer (popover
// manual): over a modal dialog (a diagram's full view) and Settings' help cards too
const TIP_FOCUS = 600
export function Tips() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; at: number; below: boolean; menu?: DOMRect; warm?: boolean; card?: boolean; color?: string; from?: HTMLElement } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // centered on the element, but kept inside the window (measured before it's painted); a menu item's beside its menu,
  // never over the items under it: on its left when there's room, else its right
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !tip) return
    if (el.showPopover && !el.matches(':popover-open')) el.showPopover() // no popover (Safari before 17, remote access): it draws where it is
    const m = tip.menu
    // a plain one: CSS anchor positioning's place (components.css .tip.anchored: under its element, above with no room),
    // pinned there and the anchor let go at once, as a button's menu (Menu): its element may go while it shows. One CSS
    // can't keep inside the window, a menu item's, or no anchors: by hand below
    if (!m && tip.from?.isConnected && ANCHORS) {
      const z = el.currentCSSZoom || 1
      el.style.left = el.style.top = ''
      tip.from.style.setProperty('anchor-name', '--tip-at')
      el.classList.add('anchored')
      const [left, top, w, h] = [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight].map(v => v * z)
      el.classList.remove('anchored')
      tip.from.style.removeProperty('anchor-name')
      const mt = parseFloat(getComputedStyle(el).marginTop) * z // the place set below is its margin's edge, the measure its border's: the margin pinned (a flip above swapped it while anchored)
      if (left >= 8 && top >= 8 && left + w <= window.innerWidth - 8 && top + h <= window.innerHeight - 8) return void ((el.style.left = `${left / z}px`), (el.style.top = `${(top - mt) / z}px`))
    }
    const w = el.offsetWidth
    el.style.left = `${m ? (m.left - w - 8 >= 8 ? m.left - w - 8 : Math.min(m.right + 8, window.innerWidth - w - 8)) : Math.max(8, Math.min(tip.x - w / 2, window.innerWidth - w - 8))}px`
    // under its element, else above (a card taller than the room under it too), else centered on a menu item; kept in
    // the window. Set here each time: the element is reused from one tip to the next
    const h = el.offsetHeight
    let top = m ? tip.y - h / 2 : tip.below ? tip.y : tip.y - h
    if (!m && tip.below && top + h > window.innerHeight - 8) top = tip.at - 12 - h // .tip's 6px margin is the rest of the gap
    el.style.top = `${Math.max(8, Math.min(top, window.innerHeight - h - 8))}px`
  }, [tip])
  useEffect(() => {
    let timer = 0
    let cur: HTMLElement | null = null
    let showing = false
    let byFocus = false // cur's tip is the keyboard focus's (focusout hides only that one: a pressed button's cur stays)
    let lastShown = -Infinity // when a tip was last on screen (performance.now()): the warm-up's
    const hide = () => {
      clearTimeout(timer)
      if (showing) lastShown = performance.now()
      showing = false
      byFocus = false
      cur = null
      setTip(null)
    }
    const show = (el: HTMLElement, warm: boolean) => {
      if (!el.isConnected || !el.dataset.tip) return
      const r = el.getBoundingClientRect()
      const menu = el.closest('.menu')?.getBoundingClientRect()
      showing = true
      if (menu) return setTip({ text: el.dataset.tip, x: 0, y: r.top + r.height / 2, at: r.top, below: true, menu, warm })
      const below = r.bottom + 30 < window.innerHeight
      const card = el.hasAttribute('data-tip-card')
      setTip({ text: el.dataset.tip, x: r.left + r.width / 2, y: below ? r.bottom : r.top - 12, at: r.top, below, warm, card, color: (card && getComputedStyle(el).getPropertyValue('--tab-c').trim()) || undefined, from: el })
    }
    const after = (el: HTMLElement, ms: number) => {
      cur = el
      if (!ms) return show(el, true)
      timer = window.setTimeout(() => show(el, false), ms)
    }
    const over = (e: PointerEvent) => {
      // a view transition's picture is the root's: the pointer "leaves" a button under it and comes back as it ends, and
      // a rail button just pressed got its tip again, over the sidebar
      if (e.target === document.documentElement && document.documentElement.matches(':active-view-transition')) return
      const el = (e.target as Element | null)?.closest?.<HTMLElement>('[data-tip]') ?? null
      if (el === cur) return
      hide()
      if (el?.dataset.tip) after(el, tipDelay(performance.now(), lastShown))
    }
    // the keyboard's focus: a Tab's keydown hid the last one first (keydown comes before the focus moves)
    const focusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null
      if (!el?.dataset?.tip || el === cur || !el.matches(':focus-visible') || el.matches('input, textarea, select, [contenteditable]')) return // a field: focused to type in (a key's, a page's own), its tip would cover it
      hide()
      after(el, TIP_FOCUS)
      byFocus = true
    }
    const focusOut = (e: FocusEvent) => void (byFocus && e.target === cur && hide())
    // pressed: none, and none again until the pointer leaves it (over its icon, a child, would start one: a menu it
    // opens would have the tip over its first item)
    const down = (e: PointerEvent) => (hide(), (cur = (e.target as Element | null)?.closest?.<HTMLElement>('[data-tip]') ?? null))
    window.addEventListener('pointerover', over)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', hide, true)
    window.addEventListener('focusin', focusIn)
    window.addEventListener('focusout', focusOut)
    return () => {
      hide()
      window.removeEventListener('pointerover', over)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', hide, true)
      window.removeEventListener('focusin', focusIn)
      window.removeEventListener('focusout', focusOut)
    }
  }, [])
  if (!tip) return null
  return (
    <div popover="manual" className={`tip ${tip.menu ? 'side' : ''} ${tip.card ? 'tip-card' : ''}`} data-warm={tip.warm || undefined} ref={box} style={tip.color ? ({ '--tip-c': tip.color } as CSSProperties) : undefined}>
      {tip.card ? tipCard(tip.text) : tipText(tip.text)}
    </div>
  )
}
// a card tip (text.ts tipParts): its title with a dot in its color, "Label: value" rows in two columns (the label
// muted), a section's head between them (a split's tab), the foot (the hints, muted); Context's share at its end
// (… · 71%) in its level's color
export function tipCard(text: string) {
  const { title, lines, foot } = tipParts(text)
  return (
    <>
      {title && <div className="tip-title">{tipText(title)}</div>}
      {lines.length > 0 && (
        <div className="tip-rows">
          {lines.map((l, i) =>
            typeof l === 'string' ? (
              <span key={i} className="tip-head">
                {tipText(l)}
              </span>
            ) : (
              <Fragment key={i}>
                <span className="tip-k">{l[0]}</span>
                <span className="tip-v">{l[0] === 'Context' ? tipShare(l[1]) : tipText(l[1])}</span>
              </Fragment>
            ),
          )}
        </div>
      )}
      {foot && <div className="tip-foot">{tipText(foot)}</div>}
    </>
  )
}
const tipShare = (v: string) =>
  (m => (m ? <>{tipText(v.slice(0, m.index + 2))}<b className={`tip-pct ${+m[1] >= 90 ? 'high' : +m[1] >= 70 ? 'mid' : 'low'}`}>{m[1]}%</b></> : tipText(v)))(/· (\d{1,3})%$/.exec(v))
// Settings › Keys' keys in use (App sets it as it draws), for keyTip outside App: a tooltip's keys are never hard-coded
export const tipKeys: { map: Partial<Record<KeyId, string>> } = { map: {} }
export const keyTip = (title: string, id: KeyId) => (tipKeys.map[id] ? `${title} (${keyShow(tipKeys.map[id]!)})` : title)
// a tooltip's keys, "Settings (⌘,)", as keycaps (a modifier each, then the key), and a diff's +added −deleted in their
// colors (Review's tab, the status bar's changes, a row's stat…)
const KEYS_IN = /\(([⌃⌥⇧⌘]+[^\s()]{1,6})\)/
const tipText = (text: string) =>
  text.split(KEYS_IN).map((part, j) =>
    j % 2 ? (
      <span key={`k${j}`} className="tip-keys">
        {[...(part.match(/^[⌃⌥⇧⌘]+/)![0])].concat(part.replace(/^[⌃⌥⇧⌘]+/, '')).map((k, i) => <kbd key={i}>{k}</kbd>)}
      </span>
    ) : (
      part.split(/(\+\d[\d.,k]* −\d[\d.,k]*)/).map((s, i) => (i % 2 ? (([add, del]) => <span key={`${j}-${i}`} className="ws-stat"><span className="add">{add}</span> <span className="del">{del}</span></span>)(s.split(' ')) : s))
    ),
  )

// a number that rolls to its new value, digit by digit: each position a column (tabular figures) whose old digit
// slides out and new one in on --spring (up as it grows, down as it shrinks; text.ts rollCols: a dot, a sign or a
// currency mark swaps in place), as wide as the wider of the two until it settles. None as it first draws, within a
// second of its last change (it just swaps), with Motion: None, Reduce motion or the window away (motion.ts moving).
// Its name is the plain value; the columns are aria-hidden
export function Num({ value, format }: { value: number | string; format?: (v: number | string) => string }) {
  const text = format ? format(value) : String(value)
  const was = useRef(text)
  const last = useRef(0)
  const [roll, setRoll] = useState<{ from: string; dir: 'up' | 'down'; k: number } | null>(null)
  useEffect(() => {
    const old = was.current
    if (old === text) return
    was.current = text
    const now = Date.now()
    const quick = now - last.current < 1000
    last.current = now
    if (quick || !moving()) return setRoll(null)
    const n = (v: string) => Number(v.match(/-?\d+(\.\d+)?/)?.[0] ?? NaN)
    setRoll({ from: old, dir: n(text) < n(old) ? 'down' : 'up', k: now })
    const t = setTimeout(() => setRoll(null), 650) // --t-spring and a frame
    return () => clearTimeout(t)
  }, [text])
  return (
    <span className={`num-roll${roll ? ` num-${roll.dir}` : ''}`} aria-label={text}>
      <span className="num-sr">{text}</span>
      <span className="num-cols" aria-hidden>
        {roll
          ? rollCols(roll.from, text).map((c, i) =>
              c.rolls ? (
                <span key={`${roll.k}-${i}`} className="num-col">
                  <span className="num-out">{c.from}</span>
                  <span className="num-in">{c.to}</span>
                </span>
              ) : (
                <span key={`${roll.k}-${i}`} className="num-col">{c.to}</span>
              ),
            )
          : text}
      </span>
    </span>
  )
}

// the capsules' light (styles.css .capsule::after, and their rim's and ⌘K's: ::before): one listener for the window,
// the capsule (or ⌘K) under the pointer lit where it is (--mx, --my, a frame at most), the one it left unlit; Frosted's
// glass rail and list too, as one panel each (looks/frosted.css), never a row
let lit: HTMLElement | null = null
let litRect: DOMRect | null = null
const LIT_BASE = '.capsule, .finder, .modal.palette'
const LIT_FROST = ".capsule, .finder, .modal.palette, html[data-look='frosted'] :is(button.primary, .board-card, .wf-node, .modal, .bot-starter, .bot-art-view, .bot-card, .ready-start, .desk-tile, .cf-place), html[data-look='frosted'].glass .app[data-dz] :is(.need, .side-panel, .rail, .sidebar)" // T19: the primary buttons, a board's cards, a workflow's blocks too // a Needs you card in the list: it, not the list
let litAt: { x: number; y: number } | null = null
let litFrame = 0
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const still = window.matchMedia?.('(hover: none), (prefers-reduced-motion: reduce)') // a touch screen, Reduce motion: no light follows a pointer
  const dropRect = () => (litRect = null)
  window.addEventListener('resize', dropRect, { passive: true })
  window.addEventListener('scroll', dropRect, { capture: true, passive: true })
  window.addEventListener(
    'pointermove',
    e => {
      if (still?.matches || document.documentElement.classList.contains('no-light')) return void (lit?.removeAttribute('data-lit'), (lit = null))
      litAt = { x: e.clientX, y: e.clientY }
      const sel = document.documentElement.dataset.look === 'frosted' ? LIT_FROST : LIT_BASE
      const over = (e.target as Element | null)?.closest?.(sel) as HTMLElement | null
      if (over !== lit) lit?.removeAttribute('data-lit'), (lit = over), (litRect = null), over?.setAttribute('data-lit', '')
      if (!lit || litFrame) return
      litFrame = requestAnimationFrame(() => {
        litFrame = 0
        if (!lit || !litAt) return
        const r = (litRect ??= lit.getBoundingClientRect())
        lit.style.setProperty('--mx', `${litAt.x - r.left}px`)
        lit.style.setProperty('--my', `${litAt.y - r.top}px`)
      })
    },
    { passive: true },
  )
}
if (typeof document !== 'undefined') document.documentElement?.addEventListener?.('pointerleave', () => (lit?.removeAttribute('data-lit'), (lit = null), (litRect = null))) // out of the window: none lit
// V57: a Review diff or a dialog scrolling, in Frosted: its glass edge lit toward where it goes (--sheen: 1 down, -1 up),
// out 180 ms after the last scroll (looks/frosted.css, the value on the spring of its @property). Never a terminal;
// Motion: None and Reduce motion: none
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const was = new WeakMap<Element, number>()
  const out = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()
  window.addEventListener(
    'scroll',
    e => {
      const d = document.documentElement
      const t = e.target instanceof HTMLElement ? e.target : null
      if (!t || d.dataset.look !== 'frosted' || d.dataset.motion === 'none' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || t.closest('.xterm')) return
      const el = t.closest<HTMLElement>('.fr-diff, .modal:not(.palette)')
      if (!el) return
      const dy = t.scrollTop - (was.get(t) ?? t.scrollTop)
      was.set(t, t.scrollTop)
      if (dy) el.style.setProperty('--sheen', dy > 0 ? '1' : '-1')
      clearTimeout(out.get(el))
      out.set(el, setTimeout(() => el.style.setProperty('--sheen', '0'), 180))
    },
    { capture: true, passive: true },
  )
}

// U7: toasts lifted over a page's bottom composer (Bots' chat, Laki AI) while it's drawn: a ref for it, which sets
// --toast-bottom on the root (its top's distance from the window's foot, and a gap) as it grows or the window resizes;
// gone with it
export function useToastLift() {
  const [lift] = useState(() => {
    let off: (() => void) | undefined
    const ref = (el: HTMLElement | null) => {
      off?.()
      off = undefined
      if (!el) return
      const css = document.documentElement.style
      const set = () => css.setProperty('--toast-bottom', `calc(${Math.max(0, Math.round(innerHeight - el.getBoundingClientRect().top))}px + var(--sp-6))`)
      const o = new ResizeObserver(set)
      o.observe(el)
      addEventListener('resize', set)
      set()
      off = () => (o.disconnect(), removeEventListener('resize', set), css.removeProperty('--toast-bottom'))
    }
    return ref // one for the page's life: React calls it with the composer and with null as it goes
  })
  return lift
}

// in-window toasts (App's toast): a column at the bottom right, the front first (text.ts stackOrder: errors, then an
// Undo's, then the newest). More than two: stacked as macOS stacks notifications, the front whole, the next two
// behind it (smaller, lower, fainter), the rest kept but hidden and out of the keyboard's reach; the mouse on it or
// the keyboard in it opens the column, with Close all, and it closes 600 ms after. Each keeps its own timer (App's),
// which stands still meanwhile (U180: onHold); one with an Undo shows what's left as a line along its foot.
// A polite live region: each is read once as it comes. Motion: Off, the plain column
export type Toast = { ms?: number; from?: number; left?: number /* U180: text.ts ToastTime */; id: number; at: number; text: string; undo?: () => void; label?: string; ok?: boolean; busy?: boolean; err?: boolean; more?: { label: string; run: (at: DOMRect) => void }[] } // more: other ways on (at: the button's place, for a menu), after its first button
// U179: an editor with a ⌘Z of its own is open (Workflows', a diagram's): the key is its, wherever the focus is
export const ownUndo = () => !!document.querySelector('.react-flow, [data-own-undo]')
// undoKey: ⌘Z works in this window (App's keydown.ts; the side panel's own window has none), so the newest Undo names it
export function Toasts({ toasts, drop, Busy, onHold, undoKey }: { toasts: Toast[]; drop: (id?: number) => void; Busy: ReactNode; onHold?: (on: boolean) => void; undoKey?: boolean }) {
  const [open, setOpen] = useState(false)
  const shut = useRef<ReturnType<typeof setTimeout>>(undefined)
  const show = () => (clearTimeout(shut.current), onHold?.(true), setOpen(true))
  const hide = () => (clearTimeout(shut.current), onHold?.(false), (shut.current = setTimeout(() => setOpen(false), 600)))
  useEffect(() => () => clearTimeout(shut.current), [])
  // the toast that had the focus or the pointer went (its Undo pressed): no blur nor leave comes for it, and the rest would
  // stand still for good. Looked at a moment later: what's under the pointer is known once it's drawn
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => box.current && !box.current.matches(':hover') && !box.current.contains(document.activeElement) && hide(), 100)
    return () => clearTimeout(t)
  }, [toasts])
  const list = stackOrder(toasts)
  const undoes = list.reduce((id, t) => (t.undo && (t.label ?? 'Undo') === 'Undo' && t.id > id ? t.id : id), 0) // U179: ⌘Z is the newest's
  const stacked = list.length > 2 && !open && document.documentElement.dataset.motion !== 'none'
  const root = useLayer() // a dialog open: inside it, over it (layer)
  const keyed = undoKey && root.tagName !== 'DIALOG' && !ownUndo() && !matchMedia('(pointer: coarse)').matches
  // U148: there while it's empty (it takes no room): a screen reader reads what comes into a region it knows, not one that comes with its words
  const el = (
    <div ref={box} className={`toasts${stacked ? ' stacked' : ''}`} role="status" aria-live="polite" aria-atomic={false} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={e => !e.currentTarget.contains(e.relatedTarget as Node) && hide()}>
      {list.map((t, i) => (
        <div key={t.id} className={`toast ${t.undo ? 'has-undo' : ''} ${t.more?.length ? 'has-more' : ''} ${t.ok || t.busy ? 'ok' : ''} ${t.err ? 'err' : ''}${stacked && i === 0 ? ' front' : ''}`} style={{ '--i': Math.min(i, 3) } as CSSProperties} inert={stacked && i > 0 ? true : undefined} role={t.err ? 'alert' : undefined /* an error interrupts, as before the stack */}>
          {t.ok && <Icon name="check" size={14} />}
          {t.busy && Busy}
          <span>{t.text}</span>
          {t.undo && (
            <button className="toast-undo" onClick={() => (drop(t.id), t.undo!())}>
              {t.label ?? 'Undo'}
              {t.id === undoes && keyed && Date.now() - t.at <= UNDO_MS /* one that waited longer, the window hidden: the key's time is over, its button's isn't */ && <kbd aria-hidden="true">⌘Z</kbd>}
            </button>
          )}
          {t.more?.map(m => (
            <button key={m.label} className="toast-undo more" onClick={e => (at => (drop(t.id), m.run(at)))(e.currentTarget.getBoundingClientRect())}>
              {m.label}
            </button>
          ))}
          {t.undo && t.ms !== undefined && <i key={`${t.from}`} className="toast-left" aria-hidden="true" style={{ animationDuration: `${t.ms}ms`, animationPlayState: t.left === undefined ? 'running' : 'paused' }} />}
          {stacked && i === 0 && <span className="toast-count" aria-hidden="true">+{list.length - 1}</span>}
        </div>
      ))}
      {open && list.length > 1 && (
        <button type="button" className="toasts-close" onClick={() => (drop(), setOpen(false))}>
          Close all
        </button>
      )}
    </div>
  )
  return root.tagName === 'DIALOG' ? createPortal(el, root) : el
}

// what folds open and shut (the Needs you list, a project's workspaces): its height on the spring, both ways (a grid
// row from 0fr to 1fr: 260 ms open, 180 ms shut), the rows kept while it shuts and only then let go (children(false):
// what shows shut, a project's workspace on its way). Motion: None or Reduce motion: at once. Between folds no grid and
// no clip (display: contents): its rows' rings and shadows unclipped
const FOLD_MS = { open: 260, shut: 180 }
export function Fold({ open, children }: { open: boolean; children: (shown: boolean) => ReactNode }) {
  const [s, setS] = useState<{ shown: boolean; rows?: '0fr' | '1fr' }>({ shown: open })
  const first = useRef(true)
  useLayoutEffect(() => {
    if (first.current) return void (first.current = false)
    if (still() || document.documentElement.classList.contains('away')) return setS({ shown: open })
    setS({ shown: true, rows: open ? '0fr' : '1fr' }) // drawn where it starts
    let t: ReturnType<typeof setTimeout> | undefined
    let f = requestAnimationFrame(() => (f = requestAnimationFrame(() => {
      setS({ shown: true, rows: open ? '1fr' : '0fr' })
      t = setTimeout(() => setS({ shown: open }), open ? FOLD_MS.open : FOLD_MS.shut)
    })))
    return () => (cancelAnimationFrame(f), clearTimeout(t))
  }, [open])
  return (
    <div className="fold" data-folding={s.rows ? (open ? 'open' : 'shut') : undefined} style={s.rows && { gridTemplateRows: s.rows }}>
      {children(s.shown)}
    </div>
  )
}

// a part that leaves with a moment's exit (the side panel): still drawn `ms` after `on` goes off, as data-leaving; at
// once under Motion: None or Reduce motion
export function useKept(on: boolean, ms: number) {
  const [kept, setKept] = useState(on)
  useEffect(() => {
    if (on || still()) return setKept(on)
    const t = setTimeout(() => setKept(false), ms)
    return () => clearTimeout(t)
  }, [on])
  return on || kept
}

// Esc in a modal over a page (Specs, a bot's page): its own (cancel, close), never the page's (Page closes on one not prevented)
export function useEscape(f: (() => void) | null) {
  const last = useRef(f)
  last.current = f
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !e.isComposing && (e.preventDefault(), last.current?.())
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [])
}
