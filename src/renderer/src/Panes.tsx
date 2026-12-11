// A tab's terminal area split into panes (layout.ts), panes and tabs dragged around, and the sidebar's
// resize handle. Panes are absolutely placed siblings keyed by session, so splitting never remounts a terminal.
import { useRef, useState, type MouseEvent, type PointerEvent as PE, type ReactNode } from 'react'
import { type Bar, type Layout, place, type Spot } from '../../shared/layout'
import { colorVar, flipDropped, keep, Kept, snapped, snapStart } from './ui'

export type Drag = { tab: string; whole: boolean; x: number; y: number; over?: Spot; line?: { left: number; top: number; width: number; height: number } }
// a drop's place in the panes, as parts of them: the half of the pane its edge names, the whole pane for its center.
// One element for the whole drag (Panes), so it glides from half to half and pane to pane (styles.css .drop-zone)
export const dropBox = (b: { x: number; y: number; w: number; h: number } | undefined, edge: string) =>
  !b ? undefined : edge === 'left' ? { ...b, w: b.w / 2 } : edge === 'right' ? { ...b, x: b.x + b.w / 2, w: b.w / 2 } : edge === 'top' ? { ...b, h: b.h / 2 } : edge === 'bottom' ? { ...b, y: b.y + b.h / 2, h: b.h / 2 } : b

const THIRDS = [1 / 3, 1 / 2, 2 / 3] // a split's and a right panel's snap points, of the room
// the widths a resize edge settles on besides its default (a Mac's detents: within 6px, ⌥ held: none): the sidebar's,
// the right panel's (its thirds of the room too)
const SIDE_AT = [240, 280, 340]
const PANEL_AT = [380, 480, 600]
const DETENT = 6

const ZONE = 0.3 // a pane's edge band, of its width or height: a split there; inside it, the center

// what's under the pointer: a tab bar ([data-tabbar]) with tabs, the index between them and a line there (fixed), or
// a pane ([data-pane]): its edge within ZONE, or its center
function overAt(x: number, y: number): Pick<Drag, 'over' | 'line'> | undefined {
  const el = document.elementFromPoint(x, y)
  const bar = el?.closest<HTMLElement>('[data-tabbar]')
  if (bar) {
    // the tabs shown, by their group's index (data-gi: some may be behind +n, TabList's fitTabs); +n itself: the end
    if (el?.closest('.tab-more')) return { over: { bar: Number(el.closest<HTMLElement>('.tab-more')!.dataset.gi) } }
    const tabs = [...bar.querySelectorAll<HTMLElement>('.tab[data-gi]')]
    const rs = tabs.map(t => t.getBoundingClientRect())
    if (!rs.length) return undefined // the top bar while tabs are elsewhere
    const col = getComputedStyle(bar).flexDirection.startsWith('column')
    const i = rs.filter(r => (col ? y > r.top + r.height / 2 : x > r.left + r.width / 2)).length
    const r = rs[Math.min(i, rs.length - 1)]
    const at = i < rs.length ? (col ? r.top : r.left) : col ? r.bottom : r.right
    const gi = i < tabs.length ? Number(tabs[i].dataset.gi) : Number(tabs[tabs.length - 1].dataset.gi) + 1
    return { over: { bar: gi }, line: col ? { left: r.left, top: at - 1, width: r.width, height: 2 } : { left: at - 1, top: r.top, width: 2, height: r.height } }
  }
  const p = el?.closest<HTMLElement>('[data-pane]')
  if (!p) return undefined
  const r = p.getBoundingClientRect()
  const fx = (x - r.left) / r.width
  const fy = (y - r.top) / r.height
  const [edge, d] = ([['left', fx], ['right', 1 - fx], ['top', fy], ['bottom', 1 - fy]] as const).reduce((m, e) => (e[1] < m[1] ? e : m))
  return { over: { pane: p.dataset.pane!, edge: d < ZONE ? edge : 'center' } }
}

// a text field outside the panes has the keyboard (a terminal's own textarea is inside one): hover focus waits
const typing = () => !!document.activeElement?.matches('input, textarea, select, [contenteditable]') && !document.activeElement.closest('.pane')

// a pane header (one session) or a tab (whole: all its panes) dragged past 4px (less: a click), VS Code style: a
// target only where ok says the drop changes something; a release there, onDrop; Esc, a release elsewhere, losing
// the window or the pointer: nothing
export function useTabDrag(onDrop: (tab: string, whole: boolean, over: Spot) => void, ok: (tab: string, whole: boolean, over: Spot) => boolean) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const cb = useRef({ onDrop, ok })
  cb.current = { onDrop, ok }
  const start = (e: PE, tab: string, whole: boolean) => {
    if (e.button !== 0) return
    e.preventDefault() // no text selection, and the keyboard stays where it is
    const x0 = e.clientX
    const y0 = e.clientY
    let cur: Drag | null = null
    const move = (ev: PointerEvent) => {
      if (!cur && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return
      if (!cur) document.documentElement.classList.add('tab-dragging') // grabbing everywhere, no selection
      const at = overAt(ev.clientX, ev.clientY)
      cur = { tab, whole, x: ev.clientX, y: ev.clientY, ...(at?.over && cb.current.ok(tab, whole, at.over) && at) }
      setDrag(cur)
    }
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !cur) return
      ev.preventDefault()
      ev.stopPropagation() // not the terminal's Esc
      stop()
    }
    const up = (ev: PointerEvent) => {
      if (cur) move(ev) // where it's released
      const over = cur?.over
      stop()
      if (over) flipDropped.add(tab), setTimeout(() => flipDropped.delete(tab), 500), cb.current.onDrop(tab, whole, over) // V12: the others slide aside, it lands
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('blur', stop)
      window.removeEventListener('keydown', key, true)
      document.documentElement.classList.remove('tab-dragging')
      cur = null
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('blur', stop)
    window.addEventListener('keydown', key, true)
  }
  return { drag, start }
}

// a divider or handle that follows the pointer while pressed (pointer capture: no window listeners)
const grab = (e: PE) => {
  e.currentTarget.setPointerCapture(e.pointerId)
  e.preventDefault()
  snapStart()
}
const held = (e: PE) => e.currentTarget.hasPointerCapture(e.pointerId)

export function Panes(p: {
  layout: Layout
  active: string | null
  drag: Drag | null
  label: (tab: string) => ReactNode // pane header
  color: (tab: string) => string | undefined // its tab color's name
  onMenu: (e: MouseEvent, tab: string) => void // right click on a pane header
  ghost: ReactNode // what follows the pointer while dragging
  render: (tab: string) => ReactNode
  deps: (tab: string) => readonly unknown[] // what its body and foot draw from: drawn again only when one changed (ui.tsx Kept)
  head?: (tab: string) => ReactNode // a split pane's header's own controls (Terminal | Reader), before its ×
  foot?: (tab: string) => ReactNode // under the pane's terminal, which gets shorter (a tab's queue)
  onFocus: (tab: string) => void
  hoverFocus?: boolean // the pane under the mouse gets the keyboard (Settings › Terminal)
  onClose: (tab: string) => void
  onResize: (path: string, at: number) => void
  startDrag: (e: PE, tab: string) => void
}) {
  const area = useRef<HTMLDivElement>(null)
  const { panes, bars } = place(p.layout)
  const pct = (f: number) => `${f * 100}%`
  // where the bar goes, as a part of its box: a third, a half or two thirds snap (⌥: none)
  const at = (e: PE, b: Bar) => {
    const r = area.current!.getBoundingClientRect()
    const size = b.dir === 'row' ? r.width * b.box.w : r.height * b.box.h
    const f = b.dir === 'row' ? ((e.clientX - r.left) / r.width - b.box.x) / b.box.w : ((e.clientY - r.top) / r.height - b.box.y) / b.box.h
    return size > 0 ? snapped(f * size, size, THIRDS, e) / size : f
  }
  const over = p.drag?.over
  return (
    <div className="panes" ref={area}>
      {panes.map(({ tab, box }) => (
        <div
          key={tab}
          data-pane={tab}
          className={`pane ${panes.length > 1 ? 'multi' : ''} ${tab === p.active ? 'active' : ''}`}
          style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}
          onPointerDownCapture={() => p.onFocus(tab)}
          onPointerEnter={e => p.hoverFocus && !e.buttons && document.hasFocus() && !typing() && p.onFocus(tab) /* not mid-drag or mid-selection, nor while typing elsewhere */}
        >
          {panes.length > 1 && (
            <div className="pane-head" style={colorVar(p.color(tab))} onPointerDown={e => p.startDrag(e, tab)} onContextMenu={e => p.onMenu(e, tab)}>
              {p.label(tab)}
              <span className="spacer" />
              {p.head?.(tab)}
              <button className="x" aria-label="Close the tab" data-tip="Close" onPointerDown={e => e.stopPropagation()} onClick={() => p.onClose(tab)}>
                ×
              </button>
            </div>
          )}
          <Kept deps={p.deps(tab)} render={() => (
            <>
              <div className="pane-body">{p.render(tab)}</div>
              {p.foot?.(tab)}
            </>
          )} />
        </div>
      ))}
      {over && 'pane' in over && (z => z && <div key="drop" className="drop-zone" style={{ left: pct(z.x), top: pct(z.y), width: pct(z.w), height: pct(z.h) }} />)(dropBox(panes.find(x => x.tab === over.pane)?.box, over.edge))}
      {bars.map(b => (
        <div
          key={b.path}
          className={`bar ${b.dir}`}
          style={
            b.dir === 'row'
              ? { left: pct(b.box.x + b.box.w * b.at), top: pct(b.box.y), height: pct(b.box.h) }
              : { top: pct(b.box.y + b.box.h * b.at), left: pct(b.box.x), width: pct(b.box.w) }
          }
          onPointerDown={grab}
          onPointerMove={e => held(e) && p.onResize(b.path, at(e, b))}
        />
      ))}
      {p.drag && (
        <div className="drag-ghost lift" style={{ left: Math.min(p.drag.x + 12, innerWidth - 272), top: Math.min(p.drag.y + 10, innerHeight - 32) /* in the window: 260 wide at most */ }}>
          {p.ghost}
        </div>
      )}
      {p.drag?.line && <div className="drop-line" style={p.drag.line} />}
    </div>
  )
}

// a right panel's left edge (the side panel's, the info panel's): drag to resize, double-click for the default width;
// snap points: that width, a third, a half and two thirds of the room it shares with the terminals
export function PanelHandle({ onWidth, init }: { onWidth: (w: number) => void; init: number }) {
  return (
    <div
      className="sp-handle"
      data-tip="Drag to resize · double-click to reset"
      onPointerDown={grab}
      onPointerMove={e => {
        if (!held(e)) return
        if (under(e.currentTarget)) return panelH(e.currentTarget, e.currentTarget.parentElement!.getBoundingClientRect().bottom - e.clientY)
        // as wide as you like, the terminals keep 280px (a tab strip beside them aside; CSS too, as the window narrows)
        const panel = e.currentTarget.parentElement!
        const terms = panel.parentElement!.querySelector<HTMLElement>(':scope > .term-wrap')?.offsetWidth ?? 0
        const room = panel.offsetWidth + terms
        const r = panel.getBoundingClientRect()
        const w = panel.closest('.side-right') ? e.clientX - r.left : r.right - e.clientX // #9: the panel at the left, its handle on its right edge
        onWidth(Math.round(Math.max(240, Math.min(room - 280, snapped(w, room, [...(init > 1 ? [init] : []), ...PANEL_AT, ...THIRDS], e, DETENT)))))
      }}
      onDoubleClick={e => (under(e.currentTarget) ? panelH(e.currentTarget, PANEL_H) : onWidth(init))}
    />
  )
}
// #4: the side panel under the terminals (Body.tsx' panel-bottom, or panel-auto in a portrait window): its top edge sets
// its height, 160px at least, the terminals keeping 120px; kept apart from its width
export const PANEL_H = 320
const under = (h: Element) => !!h.parentElement?.matches('.side-panel') && !!h.closest('.body.panel-bottom, html.portrait .body.panel-auto') // the file preview's edge stays a width
function panelH(h: Element, px: number) {
  const body = h.closest<HTMLElement>('.body')!
  const v = Math.round(Math.max(160, Math.min(body.clientHeight - 120, px)))
  body.style.setProperty('--panel-h', `${v}px`)
  keep('laki.panelH', v)
}

// the sidebar's right edge: drag to resize, double-click for the default width (a snap point too)
// at: what's left of the sidebar (the layout's rail)
// right (#9 Sidebar on the right): from the window's right edge, mirrored
export function SideHandle({ width, onWidth, init, at = 0, right }: { width: number; onWidth: (w: number) => void; init: number; at?: number; right?: boolean }) {
  return (
    <div
      className="side-handle"
      style={right ? { right: at + width } : { left: at + width }}
      data-tip="Drag to resize · double-click to reset"
      onPointerDown={grab}
      onPointerMove={e => held(e) && onWidth(Math.round(Math.min(480, Math.max(160, snapped((right ? innerWidth - e.clientX : e.clientX) - at, 0, [init, ...SIDE_AT], e, DETENT)))))}
      onDoubleClick={() => onWidth(init)}
    />
  )
}
