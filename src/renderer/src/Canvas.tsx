// #8: the side panel's Canvas tab: a workspace's HTML frames (the daemon's canvas.ts) at their real sizes, where the
// agent laid them out. Pan: drag the background (or Space-drag anywhere), or scroll; zoom: ⌘-scroll or a pinch, the
// bar's buttons, Shift+1 fits them all, Shift+2 the picked one, Shift+0 is 100%. Each frame is its page as the daemon
// serves an artifact (the artifact CSP's sandbox: an opaque origin, nothing reaching Laki) in a sandboxed iframe that
// takes no mouse until you double-click it (live: a click outside ends it; its keys are the page's). Drag a frame by its name to move
// it; right click: Use it live, Open (the artifacts viewer, with its Comment mode), Keep as artifact
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from 'react'
import { useLoad } from './Diff'
import { IconButton, ON, useMenu } from './ui'
import { type Guide, snap } from './snap'
import './canvas.css'

export type CanvasFrame = { name: string; title?: string; w: number; h: number; x: number; y: number; at: number }
export type CanvasApi = {
  read: () => Promise<{ frames: CanvasFrame[] }>
  url: (name: string) => string | undefined // its page (GET /artifact/…), none: no key for it (remote access before its view)
  move: (name: string, x: number, y: number, size?: string) => Promise<unknown> // size: 390x844 (V33)
  keep: (name: string) => Promise<{ path: string }>
  open: (name: string) => void // in the artifacts viewer
}
// V33: a frame's sizes (right click), as laki canvas put --size has them
const FRAME_SIZES: [string, number, number][] = [['Mac', 1440, 900], ['Tablet', 768, 1024], ['Phone', 390, 844]]
const Z_MIN = 0.05
const Z_MAX = 4
const clampZ = (z: number) => Math.min(Z_MAX, Math.max(Z_MIN, z))
type Grab = { kind: 'pan'; sx: number; sy: number; vx: number; vy: number } | { kind: 'move'; name: string; sx: number; sy: number; fx: number; fy: number }

export function CanvasTab({ canvas, ws }: { canvas: CanvasApi; ws: string }) {
  const [d, err, reload] = useLoad(canvas.read, `canvas:${ws}`, 3000)
  const [view, setView] = useState({ x: 24, y: 40, z: 0.25 })
  const [live, setLive] = useState<string>()
  const [pick, setPick] = useState<string>()
  const [moved, setMoved] = useState<{ name: string; x: number; y: number }>() // a frame being dragged, where it is now
  const [guides, setGuides] = useState<Guide[]>([]) // what the dragged one lines up on
  const [said, setSaid] = useState('')
  const [menu, openMenu] = useMenu()
  const box = useRef<HTMLDivElement>(null)
  const grab = useRef<Grab | undefined>(undefined)
  const space = useRef(false)
  const fitted = useRef(false)
  const frames = d?.frames ?? []

  const fit = (only = frames) => {
    const el = box.current
    if (!el || !only.length) return
    const [x0, y0] = [Math.min(...only.map(f => f.x)), Math.min(...only.map(f => f.y))]
    const [x1, y1] = [Math.max(...only.map(f => f.x + f.w)), Math.max(...only.map(f => f.y + f.h))]
    const pad = 28
    const z = clampZ(Math.min(1, (el.clientWidth - pad * 2) / (x1 - x0), (el.clientHeight - pad * 2 - 16) / (y1 - y0)))
    setView({ z, x: (el.clientWidth - (x1 - x0) * z) / 2 - x0 * z, y: (el.clientHeight - (y1 - y0) * z) / 2 - y0 * z + 8 })
  }
  useEffect(() => {
    if (!fitted.current && frames.length && box.current) (fitted.current = true), fit()
  })
  const zoomAt = (k: number, cx: number, cy: number) => setView(v => (z => ({ z, x: cx - ((cx - v.x) * z) / v.z, y: cy - ((cy - v.y) * z) / v.z }))(clampZ(v.z * k)))
  const zoomMid = (k: number) => box.current && zoomAt(k, box.current.clientWidth / 2, box.current.clientHeight / 2)
  // the wheel: not passive (React's is), so the side panel doesn't scroll instead
  useEffect(() => {
    const el = box.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX - r.left, e.clientY - r.top) // a pinch comes as ctrl+wheel
      else setView(v => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [d !== null])

  const down = (e: PointerEvent, name?: string, onName = false) => {
    if (e.button === 2) return
    const f = name && frames.find(x => x.name === name)
    if (live && live !== name) setLive(undefined) // a click outside the live one ends it, on another frame too
    if (f && onName && !space.current) grab.current = { kind: 'move', name: f.name, sx: e.clientX, sy: e.clientY, fx: f.x, fy: f.y }
    else if (!f || space.current || e.button === 1) grab.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }
    else return setPick(f.name)
    if (!f) (setLive(undefined), setPick(undefined))
    box.current?.setPointerCapture(e.pointerId)
    box.current?.focus({ preventScroll: true })
  }
  const move = (e: PointerEvent) => {
    const g = grab.current
    if (g?.kind === 'pan') setView(v => ({ ...v, x: g.vx + e.clientX - g.sx, y: g.vy + e.clientY - g.sy }))
    const f = g?.kind === 'move' && frames.find(x => x.name === g.name)
    if (!f || g?.kind !== 'move') return
    const at = { x: g.fx + (e.clientX - g.sx) / view.z, y: g.fy + (e.clientY - g.sy) / view.z, w: f.w, h: f.h }
    const s = e.metaKey ? { ...at, guides: [] } : snap(at, frames.filter(x => x !== f), 6 / view.z) // 6 px on screen at any zoom; ⌘: free
    setGuides(s.guides)
    setMoved({ name: g.name, x: Math.round(s.x), y: Math.round(s.y) })
  }
  const up = () => {
    const g = grab.current
    grab.current = undefined
    setGuides([])
    if (g?.kind !== 'move' || !moved) return
    setPick(g.name)
    void canvas.move(moved.name, moved.x, moved.y).then(reload, e => setSaid(String(e?.message ?? e))).finally(() => setMoved(undefined))
  }
  const resize = (f: CanvasFrame, w: number, h: number) => void canvas.move(f.name, f.x, f.y, `${w}x${h}`).then(reload, e => setSaid(String(e?.message ?? e)))
  const keep = (name: string) => void canvas.keep(name).then(r => setSaid(`Kept as ${r.path} in its Artifacts`), e => setSaid(String(e?.message ?? e)))

  return (
    <div className="sp-body cv-tab">
      <div className="cv-bar">
        <IconButton icon="zoomOut" title="Zoom out (⌘-scroll)" onClick={() => zoomMid(1 / 1.25)} />
        <button type="button" className="cv-z small" data-tip="100% (Shift+0)" onClick={() => zoomMid(1 / view.z)}>
          {Math.round(view.z * 100)}%
        </button>
        <IconButton icon="zoomIn" title="Zoom in (⌘-scroll)" onClick={() => zoomMid(1.25)} />
        <IconButton icon="maximize" title="Fit them all (Shift+1)" onClick={() => fit()} />
        <span className="cv-say muted small">{live ? `${live} is live: a click outside ends it` : said || `${frames.length} frame${frames.length === 1 ? '' : 's'} · double-click one to use it`}</span>
      </div>
      {err && <div className="warn small">{err}</div>}
      {d && !frames.length && <div className="muted small cv-empty">No frames yet: ask the agent to draw screens here (laki canvas put).</div>}
      <div
        ref={box}
        className="cv"
        tabIndex={0}
        role="application"
        aria-label="Canvas: drag to pan, ⌘-scroll to zoom"
        onPointerDown={e => down(e)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={e => {
          if (e.key === ' ') (e.preventDefault(), (space.current = true))
          else if (e.key === 'Escape' && live) (e.stopPropagation(), setLive(undefined))
          else if (e.shiftKey && e.code === 'Digit1') (e.preventDefault(), fit())
          else if (e.shiftKey && e.code === 'Digit2') (e.preventDefault(), fit(frames.filter(f => f.name === pick).length ? frames.filter(f => f.name === pick) : frames))
          else if (e.shiftKey && e.code === 'Digit0') (e.preventDefault(), zoomMid(1 / view.z))
          else if (e.key === '=' || e.key === '+') zoomMid(1.25)
          else if (e.key === '-') zoomMid(1 / 1.25)
        }}
        onKeyUp={e => e.key === ' ' && (space.current = false)}
      >
        <div className="cv-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`, '--cvz': view.z } as CSSProperties}>
          {frames.map(f => {
            const at = moved?.name === f.name ? moved : f
            const url = canvas.url(f.name)
            return (
              <div
                key={f.name}
                className={`cv-frame${pick === f.name ? ' on' : ''}${live === f.name ? ' live' : ''}`}
                style={{ left: at.x, top: at.y, width: f.w, height: f.h }}
                onPointerDown={e => (e.stopPropagation(), down(e, f.name))}
                onDoubleClick={() => (setPick(f.name), setLive(f.name))}
                onContextMenu={e => (
                  e.preventDefault(),
                  setPick(f.name),
                  openMenu(e, [
                    { label: 'Use it live', icon: 'monitor', hint: 'double-click', run: () => setLive(f.name) },
                    { label: 'Size', icon: 'devices', items: FRAME_SIZES.map(([name, w, h]) => ({ label: `${name} ${w}`, hint: f.w === w && f.h === h ? ON : `${w}×${h}`, run: () => resize(f, w, h) })) },
                    { label: 'Open', icon: 'eye', hint: 'in the viewer: comment on it there', run: () => canvas.open(f.name) },
                    { label: 'Keep as artifact', icon: 'pin', run: () => keep(f.name) },
                    { label: 'Fit this frame', icon: 'maximize', hint: 'Shift+2', run: () => fit([f]) },
                  ])
                )}
              >
                <div className="cv-name" style={{ transform: `scale(${1 / view.z})` }} onPointerDown={e => (e.stopPropagation(), down(e, f.name, true))} data-tip="Drag to move it">
                  {f.title || f.name} <span className="muted">{f.w}×{f.h}</span>
                </div>
                {url ? <iframe title={f.title || f.name} src={`${url}?v=${f.at}`} sandbox="allow-scripts" referrerPolicy="no-referrer" style={{ width: f.w, height: f.h }} /> : <div className="muted small">Its page shows on this Mac</div>}
              </div>
            )
          })}
          {guides.length > 0 && <svg className="cv-guides" aria-hidden>{guides.map((l, i) => <line key={i} {...l} />)}</svg>}
        </div>
      </div>
      {menu}
    </div>
  )
}
