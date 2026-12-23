// #8: the side panel's Canvas tab: a workspace's HTML frames (the daemon's canvas.ts) at their real sizes, where the
// agent laid them out. Pan: drag the background (or Space-drag anywhere), or scroll; zoom: ⌘-scroll or a pinch, the
// bar's buttons, Shift+1 fits them all, Shift+2 the picked one, Shift+0 is 100%. Each frame is its page as the daemon
// serves an artifact (the artifact CSP's sandbox: an opaque origin, nothing reaching Laki) in a sandboxed iframe that
// takes no mouse until you double-click it (live: a click outside ends it; its keys are the page's). Drag a frame by its name to move
// it; right click: Use it live, Open (the artifacts viewer, with its Comment mode), Keep as artifact (canvasMenu.ts: a live route's are Open in Preview, Copy URL). F48: a frame with a
// path is the workspace's dev server at that route (LiveFrame: a webview in the Preview's partition and sandbox, only on
// this Mac), edges are arrows between frames, Comment mode (C) drops numbered pins Send to agent gives the agent as one
// message (laki_canvas comments reads them), a frame's Pick this tells the agent that one is the user's choice
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from 'react'
import type { WebviewTag } from 'electron'
import { bridge } from './api'
import { useLoad } from './Diff'
import { Icon, IconButton, type MenuItem, ON, useMenu } from './ui'
import { edgeLine } from '../../shared/canvasEdge'
import { type FrameAct, frameActs } from './canvasMenu'
import { pinchWebview } from './pinch'
import './pinch.css'
import { type Guide, snap } from './snap'
import './canvas.css'

export type CanvasFrame = { name: string; title?: string; path?: string; w: number; h: number; x: number; y: number; at: number }
export type CanvasEdge = { from: string; to: string; label?: string }
export type CanvasPin = { frame: string; x: number; y: number; text: string }
export type CanvasApi = {
  read: () => Promise<{ frames: CanvasFrame[]; edges?: CanvasEdge[] }>
  live?: (path: string) => string // F48: its dev server's address at that route (http://localhost:$PORT/…)
  comments?: () => Promise<{ comments: CanvasPin[] }> // the pins kept (canvasComments)
  pins?: (pins: CanvasPin[]) => Promise<unknown> // kept as they change (canvasPins)
  toAgent?: (text: string) => Promise<unknown> // Send to agent, Pick this: to the workspace's agent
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

// F48: a live route of the workspace's dev server, as the Preview draws one (main's will-attach-webview: localhost only,
// no preload, sandboxed, persist:preview); no mouse until it's live, as a page's frame
function LiveFrame({ url, w, h, title }: { url: string; w: number; h: number; title: string }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!bridge || !host.current) return
    const v = document.createElement('webview') as WebviewTag
    v.setAttribute('src', url)
    v.setAttribute('partition', 'persist:preview')
    v.setAttribute('title', title)
    pinchWebview(v)
    v.style.width = `${w}px`
    v.style.height = `${h}px`
    host.current.appendChild(v)
    return () => v.remove()
  }, [url, w, h])
  return bridge ? <div ref={host} className="cv-live" /> : <div className="muted small cv-live-off">{title}: a live page, shown in Laki's app</div>
}
const pinsText = (pins: CanvasPin[], frames: CanvasFrame[]) =>
  `Comments on the canvas (numbered pins, each on a frame at x,y in its pixels):\n${pins.map((p, i) => `${i + 1}. ${(f => f?.title || f?.name || p.frame)(frames.find(f => f.name === p.frame))} (${p.frame}) at ${Math.round(p.x)},${Math.round(p.y)}: ${p.text || '(no words)'}`).join('\n')}`

export function CanvasTab({ canvas, ws, onPreview }: { canvas: CanvasApi; ws: string; onPreview?: (path: string) => void /* F68: the Preview pane at that route */ }) {
  const [d, err, reload] = useLoad(canvas.read, `canvas:${ws}`, 3000)
  const [pins, setPins] = useState<CanvasPin[]>([]) // F48: Comment mode's
  const [pinning, setPinning] = useState(false)
  const [editing, setEditing] = useState<number>()
  useEffect(() => void canvas.comments?.().then(r => setPins(r.comments), () => {}), [ws]) // none kept, an older daemon: none
  const keepPins = (all: CanvasPin[]) => (next => (setPins(next), void canvas.pins?.(next).catch(e => setSaid(String(e?.message ?? e)))))(all.filter(p => frames.some(f => f.name === p.frame))) // a frame gone: its pins too
  const sendPins = () => canvas.toAgent && void canvas.toAgent(pinsText(pins, frames)).then(() => setSaid(`${pins.length} comment${pins.length === 1 ? '' : 's'} sent to the agent`), e => setSaid(String(e?.message ?? e)))
  const [view, setView] = useState({ x: 24, y: 40, z: 0.25 })
  const [live, setLive] = useState<string>()
  const [pick, setPick] = useState<string>()
  const [picked, setPicked] = useState<{ name: string; sending?: boolean }>() // F50: Pick this's: the frame sent as your pick
  const dropAt = useRef(-Infinity) // F50: a pin's × just now: its box's blur saves nothing
  const dropPin = (i: number) => ((dropAt.current = performance.now()), keepPins(pins.filter((_, j) => j !== i)), setEditing(undefined))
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
    if (f && pinning && !onName && !space.current) {
      // F48: a pin where it was clicked, in the frame's own pixels
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
      const next = [...pins, { frame: f.name, x: Math.round((e.clientX - r.left) / view.z), y: Math.round((e.clientY - r.top) / view.z), text: '' }]
      setPins(next)
      return setEditing(next.length - 1)
    }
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

  const menuOf = (f: CanvasFrame) => {
    const url = f.path && canvas.live?.(f.path)
    const acts: Record<FrameAct, MenuItem> = {
      live: { label: 'Use it live', icon: 'monitor', hint: 'double-click', run: () => setLive(f.name) },
      size: { label: 'Size', icon: 'devices', items: FRAME_SIZES.map(([name, w, h]) => ({ label: `${name} ${w}`, hint: f.w === w && f.h === h ? ON : `${w}×${h}`, run: () => resize(f, w, h) })) },
      preview: { label: 'Open in Preview', icon: 'globe', run: () => onPreview!(f.path!) },
      url: { label: 'Copy URL', icon: 'link', run: () => void navigator.clipboard.writeText(url!).then(() => setSaid('Copied'), () => setSaid("Couldn't copy it")) },
      open: { label: 'Open', icon: 'eye', hint: 'in the viewer: comment on it there', run: () => canvas.open(f.name) },
      keep: { label: 'Keep as artifact', icon: 'pin', run: () => keep(f.name) },
      fit: { label: 'Fit this frame', icon: 'maximize', hint: 'Shift+2', run: () => fit([f]) },
    }
    return frameActs(f, { url, preview: !!onPreview }).map(a => acts[a])
  }

  return (
    <div className="sp-body cv-tab">
      <div className="cv-bar">
        <IconButton icon="zoomOut" title="Zoom out (⌘-scroll)" onClick={() => zoomMid(1 / 1.25)} />
        <button type="button" className="cv-z small" data-tip="100% (Shift+0)" onClick={() => zoomMid(1 / view.z)}>
          {Math.round(view.z * 100)}%
        </button>
        <IconButton icon="zoomIn" title="Zoom in (⌘-scroll)" onClick={() => zoomMid(1.25)} />
        <IconButton icon="maximize" title="Fit them all (Shift+1)" onClick={() => fit()} />
        <span className="cv-say muted small">{pinning ? 'Comment mode: click a frame to drop a pin (C ends it)' : live ? `${live} is live: a click outside ends it` : said || `${frames.length} frame${frames.length === 1 ? '' : 's'} · double-click one to use it`}</span>
        {canvas.pins && <IconButton icon="message" title="Comment: pins on frames (C)" on={pinning} onClick={() => (setPinning(p => !p), setLive(undefined))} />}
        {pins.length > 0 && canvas.toAgent && (
          <button type="button" className="small" data-tip="Every pin, numbered, in one message to the workspace's agent" onClick={sendPins}>
            <Icon name="send" size={12} /> Send to agent ({pins.length})
          </button>
        )}
        {pins.length > 0 && canvas.pins && <IconButton icon="x" title="Clear the pins" onClick={() => (keepPins([]), setEditing(undefined))} />}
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
          else if ((e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey && !live && canvas.pins && e.target === e.currentTarget) (e.preventDefault(), setPinning(p => !p))
          else if (e.shiftKey && e.code === 'Digit1') (e.preventDefault(), fit())
          else if (e.shiftKey && e.code === 'Digit2') (e.preventDefault(), fit(frames.filter(f => f.name === pick).length ? frames.filter(f => f.name === pick) : frames))
          else if (e.shiftKey && e.code === 'Digit0') (e.preventDefault(), zoomMid(1 / view.z))
          else if (e.key === '=' || e.key === '+') zoomMid(1.25)
          else if (e.key === '-') zoomMid(1 / 1.25)
        }}
        onKeyUp={e => e.key === ' ' && (space.current = false)}
      >
        <div className={`cv-world${pinning ? ' pinning' : ''}`} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`, '--cvz': view.z } as CSSProperties}>
          {(d?.edges ?? []).length > 0 && (
            <svg className="cv-edges" aria-hidden>
              {d!.edges!.map((e, i) => {
                const [a, b] = [frames.find(f => f.name === e.from), frames.find(f => f.name === e.to)]
                if (!a || !b) return null
                const [ax, ay, bx, by] = edgeLine(a, b)
                return (
                  <g key={i}>
                    <line x1={ax} y1={ay} x2={bx} y2={by} markerEnd="url(#cv-arrow)" />
                    {e.label && <text x={(ax + bx) / 2} y={(ay + by) / 2 - 8}>{e.label}</text>}
                  </g>
                )
              })}
              <defs>
                <marker id="cv-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                  <path d="M0 0L10 5L0 10z" />
                </marker>
              </defs>
            </svg>
          )}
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
                  openMenu(e, menuOf(f))
                )}
              >
                <div className="cv-name" style={{ transform: `scale(${1 / view.z})` }} onPointerDown={e => (e.stopPropagation(), down(e, f.name, true))} data-tip="Drag to move it">
                  {f.title || f.name} <span className="muted">{f.path ? `live ${f.path} · ` : ''}{f.w}×{f.h}</span>
                  {picked?.name === f.name && !picked.sending ? (
                    <span className="cv-picked small">Picked</span>
                  ) : canvas.toAgent && (
                    <button type="button" className="link small cv-pick" disabled={picked?.sending} onPointerDown={e => e.stopPropagation()} onClick={() => (setPicked({ name: f.name, sending: true }), void canvas.toAgent!(`I pick ${f.title || f.name} (the canvas frame ${f.name}): go on with this one.`).then(() => (setPicked({ name: f.name }), setSaid(`${f.title || f.name}: sent to the agent as your pick`)), e => (setPicked(undefined), setSaid(String(e?.message ?? e)))))}>
                      Pick this
                    </button>
                  )}
                </div>
                {f.path ? (canvas.live ? <LiveFrame url={canvas.live(f.path)} w={f.w} h={f.h} title={f.title || f.name} /> : <div className="muted small">A live page: its workspace's dev server</div>) : url ? <iframe title={f.title || f.name} src={`${url}?v=${f.at}`} sandbox="allow-scripts" referrerPolicy="no-referrer" style={{ width: f.w, height: f.h }} /> : <div className="muted small">Its page shows on this Mac</div>}
                {pins.map((p, i) =>
                  p.frame !== f.name ? null : (
                    <div key={i} className="cv-pin" style={{ left: p.x, top: p.y, transform: `scale(${1 / view.z})` }} onPointerDown={e => e.stopPropagation()}>
                      <button type="button" className="cv-pin-n" aria-label={`Pin ${i + 1}: ${p.text || 'no words yet'}`} onClick={() => setEditing(i)}>
                        {i + 1}
                      </button>
                      {editing === i ? (
                        <textarea
                          className="cv-pin-text"
                          autoFocus
                          rows={2}
                          defaultValue={p.text}
                          placeholder="What about it?"
                          aria-label={`Pin ${i + 1}'s comment`}
                          onKeyDown={e => (e.stopPropagation(), e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), e.currentTarget.blur()), e.key === 'Escape' && e.currentTarget.blur())}
                          onBlur={e => (performance.now() - dropAt.current < 500 ? setEditing(undefined) : keepPins(pins.map((x, j) => (j === i ? { ...x, text: e.currentTarget.value.trim() } : x)).filter((x, j) => j !== i || x.text)), setEditing(undefined))}
                        />
                      ) : p.text ? (
                        <span className="cv-pin-says">{p.text}</span>
                      ) : null}
                      {editing === i && canvas.pins && (
                        <button type="button" className="ib cv-pin-x" aria-label="Remove this pin" data-tip="Remove this pin" onMouseDown={e => e.preventDefault() /* the box keeps the focus till the click */} onClick={() => dropPin(i)}>
                          <Icon name="x" size={12} />
                        </button>
                      )}
                    </div>
                  ),
                )}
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
