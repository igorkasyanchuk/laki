// Desk (experimental, settings.desk; the rail's Desk, ⌘K): the extensions placed there (a place like the sidebar, and
// any number of places at once) as tiles on a page of their own, each with its full view when it has one: an overview
// of what's going on. Drag a tile's head to put it in any cell of the grid (gaps stay; one in its way moves down; onto a
// tab: to that tab), its corner to resize it; the cells, sizes and tabs are settings.deskTiles and deskTabs (none: one tab, Desk; laki.deskTab: the one shown). Build with AI's dialog
// (DeskBuild: what it should show, screenshots, files) opens a new extension's page on it: Laki AI asks, then writes one
// placed here, a tile with its sample data, off until you turn it on. App.tsx passes a DeskApi.
import { deskBack, deskSame, type DeskState } from './deskUndo'
import { undoBack, undoNew, undoPush, undoRedo } from './undoStack'
import { type CSSProperties, type PointerEvent as ReactPointerEvent, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { emojiOf, iconLook } from '../../shared/icons'
import { DESK_STEPS, type DeskStep, deskStep } from './arrange'
import { DESK_COLS, DESK_ROW, DESK_TILE, deskCell, type DeskTab, type DeskTile, deskLayout, placesOf, type WidgetPlace, type WidgetView } from '../../shared/types'
import { api as daemon, bridge } from './api'
import { Modal } from './panels'
import { type Img, PromptInput, useDraft } from './PromptInput'
import { useFlipXY } from './flipXY'
import { haptic } from './haptic'
import { useHeld } from './held'
import { animateSpring, popoverCollapse, popoverExpand, springStop } from './spring'
import { Ghosts, colorVar, Icon, IconButton, iconItems, isIconName, type MenuItem, Page, ScrollEdge, TAB_COLORS, useEscape, useMenu, useRoving } from './ui'
import { tileOld } from './text'
import { ago } from './Info'
import { CellButton, status, type WidgetApi, WidgetBody } from './Widgets'
import { flushSync } from 'react-dom'
import './desk.css'
import './popBig.css'
import './pagetitle.css'

export type DeskApi = WidgetApi & {
  place(id: string, places: WidgetPlace[], on?: boolean): Promise<unknown> // its places (and on: turned on with it)
  save(o: { tiles?: DeskTile[]; tabs?: DeskTab[] }): Promise<unknown> // the tiles' order, sizes and tabs, the tabs: saved at once
  failed(e: Error, again: () => void): void // a save that didn't go: said, with Try again
  undo?: (text: string, back: () => unknown) => void // done, with Undo
  build?: (a: DeskAsk) => void // Build with AI: a new extension's page, its first ask this (unset: Laki AI is off)
}
export type DeskAsk = { want: string; text: string; images: Img[] } // what's wanted (its id's words), the ask, its screenshots
const GAP = 10 // px between tiles, as styles.css' .desk-grid
// a tile: placed on the Desk and on, or made there by Laki AI (off until you look: its sample shows)
export const onDesk = (w: WidgetView) => placesOf(w).includes('desk') && (w.on || !!w.byAi)
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const MAIN: DeskTab = { id: 'main', name: 'My Desk' } // the one tab while none are set
const TAB_KEY = 'laki.deskTab'
const tabNow = () => {
  try {
    return localStorage.getItem(TAB_KEY) ?? ''
  } catch {
    return ''
  }
}

// wsName: the workspace a per-workspace tile shows (the one selected last), named on its head
export function DeskPage({ widgets, wsName, tiles: saved = [], tabs: savedTabs = [], api, onClose }: { widgets: WidgetView[]; wsName?: string; tiles?: DeskTile[]; tabs?: DeskTab[]; api: DeskApi; onClose: () => void }) {
  const [menu, openMenu] = useMenu()
  const grid = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState<DeskTile | null>(null) // the tile being moved or resized, as it is under the pointer
  const [drag, setDrag] = useState<string | null>(null) // the tile being moved
  const sizing = useRef<() => void>(undefined) // a move's or resize's listeners off: closed mid-drag too
  useEffect(() => () => sizing.current?.(), [])
  const [mine, holdTiles] = useHeld(saved) // what was just saved, shown until the settings have it
  const [myTabs, holdTabs] = useHeld(savedTabs)
  const tabList = myTabs.length ? myTabs : [MAIN]
  const [cur, setCur] = useState(tabNow)
  const tab = tabList.some(t => t.id === cur) ? cur : tabList[0].id
  const show = (id: string) => {
    setCur(id)
    try {
      localStorage.setItem(TAB_KEY, id)
    } catch {}
  }
  // V60: ← → (Home, End) between its tabs while the strip has the keys; ⌘1…⌘9 pick one while it's shown (keydown.ts)
  const tabKeys = useRoving(tabList.length, tabList.findIndex(t => t.id === tab), i => show(tabList[i].id))
  const tabOf = (t: DeskTile) => (t.tab && tabList.some(x => x.id === t.tab) ? t.tab : tabList[0].id)
  const [naming, setNaming] = useState<string | null>(null) // the tab whose name is being typed
  const [over, setOver] = useState<string | null>(null) // the tab a tile is dragged over
  const [building, setBuilding] = useState(false) // Build with AI's dialog
  const here = widgets.filter(onDesk)
  // the saved order first, then any placed here since (DESK_TILE); gone ones dropped
  const tiles: DeskTile[] = [...mine.filter(t => here.some(w => w.id === t.id)), ...here.filter(w => !mine.some(t => t.id === w.id)).map(w => ({ id: w.id, ...DESK_TILE }))]
  const shown = tiles.filter(t => tabOf(t) === tab)
  // one placed here since (Settings, Laki AI's Build): kept on the tab shown, where you'd look for it
  const fresh = here.filter(w => !mine.some(t => t.id === w.id)).map(w => w.id)
  useEffect(() => void (fresh.length && put({ tiles: tidy(tiles.map(t => (fresh.includes(t.id) ? { ...t, tab } : t))) }, false)), [fresh.join()])
  const tidy = (t: DeskTile[]) => [...t, ...mine.filter(s => !t.some(x => x.id === s.id))].map(({ id, w, h, tab, x, y }) => ({ id, w, h, ...(tab && { tab }), ...(x !== undefined && y !== undefined && { x, y }) })) // one off for now keeps its size, cell and tab
  const save = (t: DeskTile[], tabs?: DeskTab[]) => {
    put({ tiles: tidy(t), ...(tabs && { tabs }) })
  }
  const saveTabs = (tabs: DeskTab[]) => put({ tabs })
  // one that fails goes back to the settings' at once, with Try again
  const puts = useRef(0)
  // U349: each change of yours is a step ⌘Z takes back (step: not the automatic save of one placed since, nor an undo's own);
  // one that isn't saved leaves none
  const steps = useRef(undoNew<DeskState>())
  const [, stepped] = useState(0)
  const put = (o: { tiles?: DeskTile[]; tabs?: DeskTab[] }, step = true) => {
    const was: DeskState = { tiles: mine, tabs: myTabs }
    const mark = step && !deskSame(was, { ...was, ...o })
    if (mark) (steps.current = undoPush(steps.current, was)), stepped(n => n + 1)
    const save = api.save(o)
    const n = ++puts.current
    if (o.tiles) holdTiles(o.tiles, save)
    if (o.tabs) holdTabs(o.tabs, save)
    if (mark) save.catch(() => ((steps.current = { ...steps.current, past: steps.current.past.filter(x => x !== was) }), stepped(n => n + 1)))
    save.catch((e: Error) => api.failed(e, () => n === puts.current && put(o))) // changed since: the newer one stands
  }
  const undo = (redo = false) => {
    const now: DeskState = { tiles: mine, tabs: myTabs }
    const r = (redo ? undoRedo : undoBack)(steps.current, now)
    if (!r) return
    steps.current = r[0]
    stepped(n => n + 1)
    put(deskBack(r[1], now, here.map(w => w.id)), false)
    setSaid(redo ? 'Redone' : 'Undone')
  }
  const undoRef = useRef(undo)
  undoRef.current = undo
  const busy = useRef(false) // a tile held, a name typed: ⌘Z is theirs, or waits
  busy.current = !!drag || !!live || !!naming
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => {
      const field = (e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable], .xterm')
      if (e.metaKey && !e.altKey && !e.ctrlKey && e.key.toLowerCase() === 'z' && !field && !busy.current && !document.querySelector('.ask-overlay, dialog[open]')) e.preventDefault(), undoRef.current(e.shiftKey)
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])
  const newTab = () => {
    const taken = new Set(tabList.map(t => t.name))
    let k = tabList.length + 1
    while (taken.has(`Tab ${k}`)) k++
    const t = { id: Math.random().toString(36).slice(2, 8), name: `Tab ${k}` }
    return { t, tabs: [...tabList, t] }
  }
  const addTab = () => {
    const { t, tabs } = newTab()
    saveTabs(tabs)
    show(t.id)
    setNaming(t.id)
  }
  const rename = (id: string, name: string) => {
    const n = name.trim().slice(0, 40)
    setNaming(null)
    if (n && n !== tabList.find(t => t.id === id)?.name) saveTabs(tabList.map(t => (t.id === id ? { ...t, name: n } : t)))
  }
  const setIcon = (id: string, icon?: string) => saveTabs(tabList.map(t => (t.id === id ? { ...t, icon } : t))) // none: undefined, which JSON leaves out
  const setColor = (id: string, c: string) => saveTabs(tabList.map(t => (t.id === id ? { ...t, color: c === 'none' ? undefined : c } : t)))
  // a tab gone: its tiles to the first of the others, under the tiles there (their cells were another tab's)
  const removeTab = (id: string) => {
    const tabs = tabList.filter(t => t.id !== id)
    if (!tabs.length) return
    save(
      tiles.map(t => (tabOf(t) === id ? { id: t.id, w: t.w, h: t.h, tab: tabs[0].id } : t)),
      tabs,
    )
    if (tab === id) show(tabs[0].id)
  }
  const shiftTab = (id: string, by: number) => {
    const i = tabList.findIndex(t => t.id === id)
    const j = i + by
    if (i < 0 || j < 0 || j >= tabList.length) return
    const tabs = [...tabList]
    ;[tabs[i], tabs[j]] = [tabs[j], tabs[i]]
    // a tile with no tab is the first tab's: pinned where it is, so it doesn't follow another tab moved first
    save([...tiles, ...mine.filter(s => !tiles.some(t => t.id === s.id))].map(t => ({ ...t, tab: tabOf(t) })), tabs)
  }
  // a tile to another tab: under the tiles there
  const moveTo = (id: string, to: string, tabs?: DeskTab[]) => {
    const t = tiles.find(x => x.id === id)
    if (!t) return
    save([...tiles.filter(x => x.id !== id), { id, w: t.w, h: t.h, tab: to }], tabs)
  }
  const tabMenu = (e: React.MouseEvent, t: DeskTab) =>
    openMenu(e, [
      { label: 'Rename', icon: 'pencil', run: () => setNaming(t.id) },
      ...iconItems(t.icon, i => setIcon(t.id, i)),
      { colors: TAB_COLORS, value: t.color, pick: c => setColor(t.id, c) },
      ...(tabList[0].id !== t.id ? [{ label: 'Move left', icon: 'chevronLeft', run: () => shiftTab(t.id, -1) } as MenuItem] : []),
      ...(tabList.at(-1)!.id !== t.id ? [{ label: 'Move right', icon: 'chevronRight', run: () => shiftTab(t.id, 1) } as MenuItem] : []),
      null,
      ...(tabList.length > 1 ? [{ label: `Remove the tab (its tiles go to ${tabList.find(x => x.id !== t.id)!.name})`, icon: 'x', run: () => removeTab(t.id) } as MenuItem] : []),
    ])
  // where this tab's tiles are, each in its cell (one not placed yet: where the grid's flow had it, under the placed
  // ones); with one moved or resized (at): the others pinned where they are first, then it where the pointer has it
  const base = deskLayout(shown)
  const at = (t: DeskTile) => deskLayout(base.map(x => (x.id === t.id ? t : x)), t.id)
  const laid = live ? at(live) : base
  // V35: let go, the tile held lands in its cell from where the pointer left it, at its speed: its own translate off first
  // (useFlipXY measures it in its cell), then the spring
  const landing = useRef<{ id: string; x: number; y: number; v: number[] } | null>(null) // its center and its speed (px/s) as it was let go
  const tileEl = (id: string) => grid.current?.querySelector<HTMLElement>(`[data-flip="${CSS.escape(id)}"]`)
  useLayoutEffect(() => {
    const el = landing.current && !drag ? tileEl(landing.current.id) : undefined
    if (el) el.style.translate = ''
  })
  useFlipXY(grid, `${live ? 'held ' : ''}${laid.map(t => `${t.id} ${t.x} ${t.y} ${t.w} ${t.h}`).join()}`, live?.id ?? landing.current?.id) // V24: the ones that make room glide; never the one held
  useLayoutEffect(() => {
    const l = landing.current
    if (!l || drag) return
    landing.current = null
    const el = tileEl(l.id) // none: it went to another tab
    if (!el) return
    const r = el.getBoundingClientRect()
    const z = el.currentCSSZoom || 1 // the page's own ⌘± size: its px aren't the pointer's
    const a = animateSpring(el, 'translate', { from: [(l.x - r.left - r.width / 2) / z, (l.y - r.top - r.height / 2) / z], to: [0, 0], velocity: l.v.map(v => v / z) })
    if (!a) return
    el.style.zIndex = '2' // over the ones it lands beside
    a.addEventListener('finish', () => el.style.removeProperty('z-index'))
    a.addEventListener('cancel', () => el.style.removeProperty('z-index'))
  })
  const cellW = (el: HTMLElement) => (el.clientWidth - GAP * (DESK_COLS - 1)) / DESK_COLS
  // after a move or a resize: every tile of the tab saved in its cell, so the ones it pushed down stay there
  const keep = (t: DeskTile) => (to => save(tiles.map(x => to.find(y => y.id === x.id) ?? x)))(at(t))
  // a drag's end saves with the tiles as they are then (a view that came meanwhile: Laki AI placed one, another window)
  const ends = useRef({ keep, moveTo })
  ends.current = { keep, moveTo }
  // a drag of a tile's head or corner until it ends, every way once: the capture goes with a release, a cancel, and a
  // release the page never got (outside the window, over its title bar or a frame: Chromium drops the capture at the
  // next move, with no pointerup); the window's blur too, which keeps where it got to; Esc (done's cancel). Near the page's top or
  // bottom edge it scrolls, a scroll meanwhile counts; the grid keeps its height meanwhile: a bottom tile shrinking
  // would shorten the page, which scrolls it up under the pointer, which shrinks it again
  const track = (e: ReactPointerEvent, el: HTMLElement, step: (at: { x: number; y: number }) => void, done: (cancel: boolean) => void) => {
    const handle = e.currentTarget as HTMLElement
    const id = e.pointerId
    handle.setPointerCapture(id) // the pointer stays its own over a widget's frame and outside the window
    const page = (p => { for (; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p })(el.parentElement) ?? undefined
    el.style.minHeight = `${el.offsetHeight}px`
    el.style.setProperty('--cw', `${cellW(el) + GAP}px`) // the grid's dots while it moves
    let at = { x: e.clientX, y: e.clientY }
    let raf = 0
    const again = () => step(at)
    const edge = () => {
      raf = 0
      const b = page?.getBoundingClientRect()
      const v = !b ? 0 : at.y > b.bottom - 40 ? 14 : at.y < b.top + 40 ? -14 : 0
      if (!page || !v || (v < 0 ? page.scrollTop <= 0 : page.scrollTop + page.clientHeight >= page.scrollHeight)) return
      page.scrollTop += v
      raf = requestAnimationFrame(edge)
    }
    const move = (m: PointerEvent) => ((at = { x: m.clientX, y: m.clientY }), step(at), raf || (raf = requestAnimationFrame(edge)))
    const off = (sizing.current = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('lostpointercapture', end)
      window.removeEventListener('blur', end)
      window.removeEventListener('keydown', key, true)
      page?.removeEventListener('scroll', again)
      cancelAnimationFrame(raf)
      el.style.minHeight = ''
      el.style.removeProperty('--cw')
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
      sizing.current = undefined
    })
    const end = () => (off(), done(false))
    const key = (k: KeyboardEvent) => k.key === 'Escape' && (k.preventDefault(), k.stopPropagation(), off(), done(true))
    handle.addEventListener('pointermove', move)
    handle.addEventListener('lostpointercapture', end)
    window.addEventListener('blur', end)
    window.addEventListener('keydown', key, true)
    page?.addEventListener('scroll', again)
  }
  // the corner: the size from where the pointer is over the tile as it is now, not from how far it moved; up to the
  // grid's right edge. Esc keeps the size it has, as a release would. A phone's one column (.narrow): its height only
  const resize = (e: ReactPointerEvent, t: DeskTile & { x: number; y: number }) => {
    e.preventDefault()
    const el = grid.current
    if (!el || e.button !== 0) return
    const tile = (e.currentTarget as HTMLElement).parentElement!
    const cell = cellW(el)
    const box = tile.getBoundingClientRect()
    const [dx, dy] = [box.right - e.clientX, box.bottom - e.clientY] // where on its corner it was taken
    const tall = !!el.closest('.narrow') // no columns to widen it across
    let now: DeskTile = t
    track(
      e,
      el,
      at => {
        const r = tile.getBoundingClientRect()
        const z = el.currentCSSZoom || 1 // the page's own ⌘± size
        const [w, h] = [tall ? t.w : clamp(Math.round(((at.x + dx - r.left) / z + GAP) / (cell + GAP)), 2, DESK_COLS - t.x), clamp(Math.round(((at.y + dy - r.top) / z + GAP) / (DESK_ROW + GAP)), 2, 30)]
        if (w !== now.w || h !== now.h) setLive((now = { ...t, w, h })) // a scroll's every event: only a new size draws
      },
      () => (now !== t && ends.current.keep(now), setLive(null)),
    )
    setLive(t)
  }
  // the head: the tile follows the pointer (where on it it was taken kept), the cell it's over outlined, the ones in its way
  // moved down as it goes; onto a tab of the bar: to that tab; Esc: back where it was. Under 4px it's a click. Its place is
  // set on the element itself: a render only as the cell changes
  const move = (e: ReactPointerEvent, t: DeskTile & { x: number; y: number }) => {
    const el = grid.current
    // a phone's one column (.narrow) has no cells to put it in: the tiles keep the desktop's
    if (!el || e.button !== 0 || el.closest('.narrow') || (e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    const tile = tileEl(t.id)
    if (!tile) return
    const cell = cellW(el)
    const g = el.getBoundingClientRect()
    const [sx, sy] = [e.clientX, e.clientY]
    let speed = [{ t: e.timeStamp, x: sx, y: sy }] // its last 80 ms, for its speed as it's let go
    let now: DeskTile = t
    let to: string | null = null
    let going = false
    track(
      e,
      el,
      at => {
        if (!going && Math.hypot(at.x - sx, at.y - sy) < 4) return
        if (!going) (going = true), springStop(tile, 'translate'), setDrag(t.id), setLive(t)
        const r = el.getBoundingClientRect()
        const z = el.currentCSSZoom || 1 // the page's own ⌘± size
        const [dx, dy] = [(at.x - sx - (r.left - g.left)) / z, (at.y - sy - (r.top - g.top)) / z] // a scroll meanwhile counts
        tile.style.translate = `${dx}px ${dy}px`
        const ms = performance.now()
        speed = [...speed.filter(s => ms - s.t <= 80), { t: ms, x: at.x, y: at.y }]
        const over = document.elementsFromPoint(at.x, at.y).map(x => x.closest<HTMLElement>('[data-desk-tab]')).find(Boolean)?.dataset.deskTab // under the tile held
        if ((over && over !== tab ? over : null) !== to) setOver((to = over && over !== tab ? over : null)), to && haptic('alignment')
        if (to) return // where it was on this tab stays shown
        const { x, y } = deskCell(t, dx, dy, cell + GAP, DESK_ROW + GAP)
        if (x !== now.x || y !== now.y) haptic('alignment'), setLive((now = { ...t, x, y }))
      },
      cancel => {
        if (!going) return
        const b = tile.getBoundingClientRect()
        const s = speed.filter(p => performance.now() - p.t <= 80)
        const ms = s.length > 1 ? s.at(-1)!.t - s[0].t : 0
        const v = (k: 'x' | 'y') => (ms > 0 ? clamp(((s.at(-1)![k] - s[0][k]) * 1000) / ms, -4000, 4000) : 0)
        landing.current = { id: t.id, x: b.left + b.width / 2, y: b.top + b.height / 2, v: cancel ? [0, 0] : [v('x'), v('y')] }
        if (!cancel) to ? ends.current.moveTo(t.id, to) : now !== t && ends.current.keep(now) // Esc: back where it was
        setLive(null), setDrag(null), setOver(null)
      },
    )
  }
  // V29: a tile over the window, as a bot's page card opens (BotPage.tsx PageCard): the same element in the top layer, so
  // its frame isn't loaded again. Esc, ×: back in its cell
  // V36: grown out of its cell and back into it (spring.ts)
  const [big, setBig] = useState<string | null>(null)
  const bigFrom = useRef<DOMRect>(undefined)
  const grow = (id: string) => ((bigFrom.current = tileEl(id)?.getBoundingClientRect()), setBig(id))
  const shrink = () => popoverCollapse(big ? tileEl(big) : undefined, () => flushSync(() => setBig(null)))
  useEscape(big ? shrink : null)
  useLayoutEffect(() => {
    const el = big ? tileEl(big) : undefined
    if (el) popoverExpand(el, bigFrom.current), (bigFrom.current = undefined), el.focus()
    if (big && !el) setBig(null) // taken off the Desk meanwhile
  }, [big, shown.some(t => t.id === big)])
  const addable = widgets.filter(w => !here.includes(w))
  const addMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      { head: addable.length ? 'Put an extension on My Desk' : 'Every extension is here' },
      ...addable.map(w => ({ label: w.name, sub: w.description?.slice(0, 80), icon: 'plus', run: () => (save([...tiles.filter(t => t.id !== w.id), { id: w.id, ...(mine.find(t => t.id === w.id) ?? DESK_TILE), tab }]), void api.place(w.id, w.on ? [...placesOf(w), 'desk'] : ['desk'], true).catch(() => {})) }) as MenuItem), // on this tab
      null,
      ...(api.build ? [{ label: 'Build one with Laki AI…', icon: 'ai', run: () => setBuilding(true) } as MenuItem] : []),
      { label: 'Extensions in Settings…', icon: 'settings', run: () => api.settings() },
    ])
  // U71: Arrange, the keyboard's move and resize: a cell or a size at a time (off at an edge), the others making room as
  // for a drag, where it is now said to a screen reader
  const [said, setSaid] = useState('')
  const arrange = (w: WidgetView, s: DeskStep) => {
    const t = laid.find(x => x.id === w.id)
    const to = t && deskStep(t, s)
    if (!t || !to) return
    keep({ ...t, ...to })
    setSaid(`${w.name}: column ${to.x + 1}, row ${to.y + 1}, ${to.w} by ${to.h}`)
  }
  const ARRANGE: Record<DeskStep, string> = { left: 'Move left', right: 'Move right', up: 'Move up', down: 'Move down', wider: 'Wider', narrower: 'Narrower', taller: 'Taller', shorter: 'Shorter' }
  const arrangeItems = (w: WidgetView): MenuItem[] => (t => (Object.keys(DESK_STEPS) as DeskStep[]).map(s => ({ label: ARRANGE[s], off: !t || !deskStep(t, s), run: () => arrange(w, s) })))(laid.find(x => x.id === w.id))
  // its places as they were, and on again if this turned it off (a repo's that changed asks first, as ever); its cell is kept
  const takeOff = (w: WidgetView) => {
    const places = placesOf(w)
    void (places.length > 1 ? api.place(w.id, places.filter(p => p !== 'desk')) : api.place(w.id, ['side'], false)).then(
      () => api.undo?.(`${w.name} is off My Desk`, () => api.place(w.id, places, places.length === 1 && w.on ? true : undefined)),
      () => {},
    )
  }
  // its own items, then what every extension's right click has (api.items: Fetch now and Edit among them)
  const tileMenu = (e: React.MouseEvent, w: WidgetView) =>
    openMenu(e, [
      ...(api.items ? [] : [...(w.on && w.every !== undefined && w.here !== null ? [{ label: 'Fetch now', icon: 'refresh', run: () => void api.run(w.id, w.here ?? undefined).catch(() => {}) } as MenuItem] : []), { label: 'Edit', icon: 'settings', run: () => api.settings(w.id) } as MenuItem]),
      ...(w.full ? [{ label: 'Open its full view', icon: 'expand', run: () => api.full(w.id) } as MenuItem] : []),
      { label: 'Arrange', icon: 'layout', items: arrangeItems(w) },
      {
        label: 'Move to tab',
        icon: 'arrowRight',
        items: [
          ...tabList.filter(t => t.id !== tab).map(t => ({ label: t.name, run: () => moveTo(w.id, t.id) }) as MenuItem),
          { label: 'A new tab', icon: 'plus', run: () => (({ t, tabs }) => (moveTo(w.id, t.id, tabs), show(t.id), setNaming(t.id)))(newTab()) },
        ],
      },
      null,
      // its only place: off, and the sidebar's when it's on again (one Laki AI made shows here while it's off)
      { label: 'Take it off My Desk', icon: 'x', run: () => takeOff(w) },
      ...(api.items ? [null, ...api.items(w)] : []),
    ])
  return (
    <Page
      title="My Desk"
      big
      wide
      esc={false} /* a page to stay on, as the rail's others: Esc never closes it */
      onClose={onClose}
      tools={
        <>
          {steps.current.past.length > 0 && <IconButton icon="undo" title="Undo the last change of the layout (⌘Z)" onClick={() => undo()} />}
          {(ws => ws.length > 0 && <IconButton icon="refresh" title="Fetch this tab's now" onClick={() => ws.forEach(w => void api.run(w.id, w.here ?? undefined).catch(() => {}))} />)(here.filter(w => shown.some(t => t.id === w.id) && w.on && w.every !== undefined && w.here !== null))}
          {api.build && (
            <button type="button" onClick={() => setBuilding(true)}>
              <Icon name="ai" size={12} /> Build with AI
            </button>
          )}
          <button type="button" className="primary" onClick={addMenu}>
            <Icon name="plus" size={12} /> Add
          </button>
        </>
      }
    >
      {menu}
      <span className="num-sr" aria-live="polite" data-own-undo={steps.current.past.length || steps.current.future.length ? '' : undefined /* its ⌘Z, above: never keydown.ts' */}>{said}</span>
      {building && api.build && <DeskBuild onBuild={a => (setBuilding(false), api.build!(a))} onClose={() => setBuilding(false)} />}
      {(here.length > 0 || savedTabs.length > 0) && (
        <div className="desk-tabs" role="tablist" aria-label="Desk tabs" onKeyDown={e => naming || tabKeys.onKeyDown(e)}>
          {tabList.map(t =>
            naming === t.id ? (
              <input key={t.id} className="desk-tab-name" autoFocus defaultValue={t.name} maxLength={40} aria-label="The tab's name" onFocus={e => e.currentTarget.select()} onBlur={e => rename(t.id, e.currentTarget.value)} onKeyDown={e => (e.key === 'Enter' ? rename(t.id, e.currentTarget.value) : e.key === 'Escape' && (e.preventDefault(), (e.currentTarget.value = t.name), setNaming(null)))} />
            ) : (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                tabIndex={tabKeys.tabIndex(tabList.indexOf(t))}
                className={`desk-tab${tab === t.id ? ' on' : ''}${drag && over === t.id ? ' over' : ''}`}
                data-tip={drag ? `Move it to ${t.name}` : 'Double-click to rename; right click for more'}
                onClick={() => show(t.id)}
                onDoubleClick={() => setNaming(t.id)}
                onContextMenu={e => (e.preventDefault(), tabMenu(e, t))}
                data-desk-tab={t.id}
                style={colorVar(t.color)}
              >
                {t.color && !isIconName(t.icon) && <span className="desk-dot" aria-hidden />}
                {isIconName(t.icon) ? <Icon name={t.icon} size={13} /> : emojiOf(t.icon) && <span aria-hidden style={{ fontSize: `${iconLook().size / 14}em` }}>{t.icon}</span>}
                {t.name}
              </button>
            ),
          )}
          <IconButton icon="plus" title="New tab" onClick={addTab} />
        </div>
      )}
      <ScrollEdge glass /> {/* V60: under its tab strip, as the other pages' */}
      {!here.length ? (
        <div className="desk-empty">
          <Ghosts className="tiles" rows={[['My PRs', '3 open · 1 needs a review'], ['Today', '4 turns · 2 workspaces waiting'], ['Links', 'the staging site, the board, the docs']]} />
          <b>My Desk is empty</b>
          <p className="muted small">
            Put extensions here (your PRs, links, ones you build with Laki AI) as tiles of any size: an overview of what's
            going on. An extension can be here and in the sidebar at once.
          </p>
          <div className="row">
            <button type="button" className="primary" onClick={addMenu}>
              <Icon name="plus" size={12} /> Add an extension
            </button>
            {api.build && (
              <button type="button" onClick={() => setBuilding(true)}>
                <Icon name="ai" size={12} /> Build one with Laki AI
              </button>
            )}
          </div>
        </div>
      ) : !shown.length ? (
        <div className="desk-empty">
          <b>Nothing on {tabList.find(t => t.id === tab)!.name} yet</b>
          <p className="muted small">Drag a tile's head onto this tab, pick it in a tile's ⋯ › Move to tab, or add one here.</p>
          <div className="row">
            <button type="button" className="primary" onClick={addMenu}>
              <Icon name="plus" size={12} /> Add an extension
            </button>
          </div>
        </div>
      ) : (
        <div ref={grid} role="tabpanel" className={`desk-grid ${live && !drag ? 'sizing' : ''} ${drag ? 'moving' : ''}`}>
          {/* in the order saved, whatever the cells: a frame moved in the page loads again */}
          {shown.map(t => {
            const w = here.find(x => x.id === t.id)!
            const s = (drag === t.id ? base : laid).find(x => x.id === t.id)! // held: its own cell, its translate from there
            return (
              <div key={t.id} data-flip={t.id} popover={big === t.id ? 'manual' : undefined} role={big === t.id ? 'dialog' : undefined} aria-label={big === t.id ? w.name : undefined} tabIndex={-1} className={`desk-tile pop-big ${big === t.id ? 'big' : ''} ${drag === t.id ? `dragging ${over ? 'to-tab' : ''}` : ''} ${live?.id === t.id && !drag ? 'sizing' : ''} ${w.on ? '' : 'off'}`} style={{ gridColumn: `${s.x + 1} / span ${s.w}`, gridRow: `${s.y + 1} / span ${s.h}`, order: s.y * DESK_COLS + s.x, '--h': s.h } as CSSProperties}>
                <div className="desk-head" onPointerDown={e => big === t.id || move(e, s)} onContextMenu={e => (big === t.id ? e.preventDefault() : tileMenu(e, w)) /* a menu would open under it */} data-tip={drag || big === t.id ? undefined : 'Drag to put it anywhere on the grid'}>
                  <FreshDot w={w} />
                  <b>{w.name}</b>
                  {w.scope === 'workspace' && <span className="small muted" data-tip="Per workspace: the one you selected last">{wsName ?? 'no workspace'}</span>}
                  <span className={`small ${w.error && !w.running && w.on ? 'warn' : 'muted'}`}>{w.on ? status(w) : w.sample ? 'off · made-up data' : 'off'}</span>
                  <span className="grow" />
                  {big === t.id ? <IconButton icon="x" title="Back to the Desk (Esc)" onClick={shrink} /> : <IconButton icon="expand" title={`Expand ${w.name}`} onClick={() => grow(t.id)} />}
                  {big !== t.id && <IconButton icon="more" title={w.name} onClick={e => tileMenu(e, w)} />}
                </div>
                <div className="desk-body">{w.button && !w.full ? <CellButton w={w} api={api} sample={!w.on && (w.sample ?? true)} /> : <WidgetBody w={w} full={w.full} api={api} sample={!w.on && w.sample} />}</div>
                {!w.on && (
                  <div className="desk-off">
                    <Icon name="ai" size={12} />
                    <span className="grow">By Laki AI · off</span>
                    <button onClick={() => api.settings(w.id)}>Look</button>
                    <button className="primary" onClick={() => void api.place(w.id, placesOf(w), true).catch(() => {})}>
                      Turn on
                    </button>
                  </div>
                )}
                {big !== t.id && <span className="desk-size" onPointerDown={e => resize(e, s)} data-tip={`${s.w}×${s.h}: drag to resize`} />}
                {live?.id === t.id && <span className="desk-dims">{s.w} × {s.h}</span>}
              </div>
            )
          })}
          {drag && !over && (s => s && <div className="desk-slot" aria-hidden style={{ gridColumn: `${s.x + 1} / span ${s.w}`, gridRow: `${s.y + 1} / span ${s.h}` }} />)(laid.find(x => x.id === drag))}
        </div>
      )}
    </Page>
  )
}

// whether what a tile shows is as fresh as it should be: two fetches missed, and its dot is a hollow one
function FreshDot({ w }: { w: WidgetView }) {
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const t = setInterval(tick, 30_000)
    return () => clearInterval(t)
  }, [])
  if (!w.on || !w.every || !w.at) return null
  const old = tileOld(w.at, w.every)
  return <span className={`desk-fresh${old ? ' old' : ''}`} role="img" aria-label={old ? 'Old data' : 'Fresh data'} data-tip={`Fetched ${ago(w.at)}, every ${w.every} min${old ? ': late' : ''}`} />
}

// Build with AI: what it should show and where from, with screenshots (pasted, dropped, attached, or taken: a part of
// the screen) and files (text: each goes in the ask, cut at FILE_MAX); Build it opens a new extension's page on it
const FILE_MAX = 20_000 // characters of a file in the ask
const FILE_BYTES = 1_000_000 // a file bigger than this isn't read
const fence = (t: string) => '`'.repeat(Math.max(3, ...[...t.matchAll(/`+/g)].map(m => m[0].length + 1))) // longer than any run of backticks in it
export const deskAsk = (want: string, files: { name: string; text: string }[]) =>
  [want.trim(), 'It goes on my Desk ("place": "desk"): a tile there.', ...files.map(f => (c => `Attached: ${f.name}\n${fence(c)}\n${c}\n${fence(c)}`)(f.text.length > FILE_MAX ? `${f.text.slice(0, FILE_MAX)}\n… (cut: ${f.text.length} characters in all)` : f.text))].join('\n\n')

function DeskBuild({ onBuild, onClose }: { onBuild: (a: DeskAsk) => void; onClose: () => void }) {
  const [text, setText, images, setImages] = useDraft('desk:build')
  const [files, setFiles] = useState<{ name: string; text: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const save = (data: string, ext: string) => daemon.call<string>('imageSave', { data, ext })
  const attach = async (fs: File[]) => {
    setErr('')
    for (const f of fs) {
      const t = f.size > FILE_BYTES ? null : await f.text().catch(() => '\u0000')
      if (t === null || t.includes('\u0000')) setErr(`${f.name}: ${t === null ? 'over 1 MB' : 'not a text file'}; screenshots and text files only`)
      else setFiles(x => [...x.filter(y => y.name !== f.name), { name: f.name, text: t }])
    }
  }
  const shoot = async () => {
    setErr('')
    try {
      const png = await bridge!.shoot!()
      if (!png) return // cancelled
      const path = await save(png, 'png')
      setImages(x => [...x, { path, url: `data:image/png;base64,${png}` }])
    } catch (e) {
      setErr(`The screenshot: ${(e as Error).message}`)
    }
  }
  const ok = !saving && !!text.trim()
  const build = () => ok && (onBuild({ want: text.trim(), text: deskAsk(text, files), images }), setText(''), setImages([]))
  return (
    <Modal title="Build an extension with Laki AI" wide onClose={onClose}>
      <form className="form desk-build" onSubmit={e => (e.preventDefault(), build())}>
        <div className="nw-card nw-composer">
          <PromptInput
            value={text}
            onChange={setText}
            images={images}
            onImages={setImages}
            save={save}
            files={fs => void attach(fs)}
            dictate={bridge?.dictate}
            dictationSettings={bridge?.dictationSettings}
            onSubmit={build}
            onBusy={setSaving}
            rows={7}
            placeholder={'What should it show, and where does it come from? e.g. the PRs posted in a Slack channel, each with its review state, since the last run.\n\nPaste or drop screenshots and files here.'}
            tools={
              bridge?.shoot && (
                <button type="button" className="ib" aria-label="Take a screenshot" data-tip="Take a screenshot: drag over a part of the screen (Space, then a click: a window)" onClick={() => void shoot()}>
                  <Icon name="crop" />
                </button>
              )
            }
          />
        </div>
        {files.length > 0 && (
          <div className="desk-files" aria-label="Attached files">
            {files.map(f => (
              <span key={f.name} className="tag" data-tip={`${f.text.length.toLocaleString()} characters${f.text.length > FILE_MAX ? `: the first ${FILE_MAX.toLocaleString()} go` : ''}`}>
                <Icon name="file" size={11} /> {f.name}
                <button type="button" className="link" aria-label={`Remove ${f.name}`} onClick={() => setFiles(x => x.filter(y => y !== f))}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        {err && <p className="warn small">{err}</p>}
        <p className="muted small">A new extension's page opens with it: Laki AI writes it (asking only what it can't tell), then puts it on My Desk with made-up data, off until you turn it on. Ask it for changes there until you like it.</p>
        <div className="buttons">
          <span className="muted small">⌘⏎</span>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!ok}>
            <Icon name="ai" size={12} /> Build it
          </button>
        </div>
      </form>
    </Modal>
  )
}
