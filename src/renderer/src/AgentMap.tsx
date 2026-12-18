// #7: the Board's other looks (Board.tsx' Board · Map · Village): every open workspace as a live picture. Map: each
// project a sun, each workspace a planet on its own orbit, sized by the lines its branch changed, colored by its board
// column (nextStep.ts boardCol); a working one moves along its orbit, one that needs you has a pulsing ring. Village:
// each project a street, each workspace a house that grows with its change (a tent, a cottage, a town house), a villager
// hammering while its agent works, a ? over the roof when it asks, a ! when something failed. The corner lists what
// needs you: a click opens it, an ask's options answer it right there. All SVG and CSS (board.css: orbits turn by CSS
// animation, still for reduced motion); nothing is drawn per frame in script
import { quickKind } from './appCtx'
import type { MouseEvent } from 'react'
import { type BoardCol, boardCol, popupWaits } from '../../shared/nextStep'
import type { TabView, View, WorkspaceView } from '../../shared/types'
import { wsShown } from './text'
import { Icon } from './ui'
import { choicesOf } from './boardFilter'

export type MapLook = 'map' | 'village'
export type MapApi = { open: (ws: string) => void; answer: (tab: string, n: number, label: string) => void; merge: (w: WorkspaceView) => boolean }
type Spot = { w: WorkspaceView; col: BoardCol; lines: number; asks: TabView[] }

const COLOR: Record<BoardCol, string> = { working: 'var(--running)', answer: 'var(--waiting)', fix: 'var(--error)', review: 'var(--accent)', merge: 'var(--accent)', waiting: 'var(--muted)', done: 'var(--muted)' }
const SAYS: Record<BoardCol, string> = { working: 'working', answer: 'needs you', fix: 'needs a fix', review: 'done: to review', merge: 'PR open', waiting: 'waiting on something', done: 'nothing left' }
const W = 1000
const H = 640
// a stable number for an id: where its planet starts on its orbit, how fast it goes
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const needs = (c: BoardCol) => c === 'answer' || c === 'fix'

export function AgentMap({ view, look, api, keep }: { view: View; look: MapLook; api: MapApi; keep?: (w: WorkspaceView) => boolean /* U72: the Board's filter */ }) {
  const projects = view.projects.filter(p => !quickKind(p.kind))
  const waits = popupWaits(view)
  const spots = (pid: string): Spot[] =>
    view.workspaces
      .filter(w => w.project === pid && !w.archived && !w.term && (!keep || keep(w)))
      .map(w => ({ w, col: boardCol(w, view.tabs, { asks: waits.some(p => p.ws === w.id), merge: api.merge(w), git: projects.find(p => p.id === pid)?.git !== false }), lines: (w.stat?.add ?? 0) + (w.stat?.del ?? 0), asks: view.tabs.filter(t => t.workspace === w.id && t.status === 'waiting') }))
  const groups = projects.map(p => ({ p, ws: spots(p.id) })).filter(g => g.ws.length)
  const all = groups.flatMap(g => g.ws)
  const open = (e: MouseEvent, id: string) => (e.stopPropagation(), api.open(id))
  const tip = (s: Spot) => `${wsShown(s.w)}: ${SAYS[s.col]}${s.lines ? ` · ${s.lines} lines changed` : ''}`
  const picture = !groups.length ? (
    <div className="am-empty muted">No open workspaces: start one, and it shows up here.</div>
  ) : look === 'map' ? (
    <svg className="am-sky" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Your agents as a star map">
      {groups.map((g, i) => {
        // the suns on a wide ellipse, one in the middle when it's alone
        const n = groups.length
        const a = (i / n) * Math.PI * 2 - Math.PI / 2
        const cx = n === 1 ? W / 2 : W / 2 + Math.cos(a) * W * 0.3
        const cy = n === 1 ? H / 2 : H / 2 + Math.sin(a) * H * 0.3
        const step = Math.min(26, (n === 1 ? 280 : 150) / Math.max(1, g.ws.length))
        return (
          <g key={g.p.id}>
            {g.ws.map((s, k) => {
              const r = 34 + (k + 1) * step
              const h = hash(s.w.id)
              const size = Math.min(16, 4 + Math.sqrt(s.lines) / 3)
              return (
                <g key={s.w.id}>
                  <circle className="am-path" cx={cx} cy={cy} r={r} />
                  <g className={`am-orbit ${s.col === 'working' ? 'go' : ''}`} style={{ '--a': `${h % 360}deg`, '--dur': `${24 + (h % 30)}s`, transformOrigin: `${cx}px ${cy}px` } as React.CSSProperties}>
                    <g className="am-planet" data-tip={tip(s)} onClick={e => open(e, s.w.id)}>
                      {needs(s.col) && <circle className="am-ring" cx={cx + r} cy={cy} r={size + 6} style={{ stroke: COLOR[s.col] }} />}
                      <circle cx={cx + r} cy={cy} r={size} style={{ fill: COLOR[s.col] }} />
                      <text x={cx + r} y={cy + size + 13} className="am-label">
                        {wsShown(s.w).slice(0, 22)}
                      </text>
                    </g>
                  </g>
                </g>
              )
            })}
            <circle className="am-sun" cx={cx} cy={cy} r={22} />
            <text x={cx} y={cy + 4} className="am-sun-label">
              {g.p.name.slice(0, 14)}
            </text>
          </g>
        )
      })}
    </svg>
  ) : (
    <svg className="am-village" viewBox={`0 0 ${W} ${Math.max(H, 40 + groups.length * 150)}`} role="img" aria-label="Your agents as a village" shapeRendering="crispEdges">
      {groups.map((g, i) => {
        const y = 40 + i * 150 + 100 // the street's ground
        return (
          <g key={g.p.id}>
            <rect className="am-street" x={0} y={y} width={W} height={14} />
            <text x={12} y={y + 34} className="am-street-label">
              {g.p.name}
            </text>
            {g.ws.slice(0, 9).map((s, k) => {
              const x = 30 + k * 108
              const big = s.lines >= 500 ? 2 : s.lines >= 50 ? 1 : 0 // a tent, a cottage, a town house
              const hw = [44, 60, 72][big]
              const hh = [30, 44, 74][big]
              return (
                <g key={s.w.id} className="am-house" data-tip={tip(s)} onClick={e => open(e, s.w.id)}>
                  {big === 0 ? (
                    <polygon points={`${x},${y} ${x + hw / 2},${y - hh} ${x + hw},${y}`} style={{ fill: COLOR[s.col] }} />
                  ) : (
                    <>
                      <rect x={x} y={y - hh} width={hw} height={hh} style={{ fill: COLOR[s.col] }} />
                      <polygon className="am-roof" points={`${x - 6},${y - hh} ${x + hw / 2},${y - hh - 22} ${x + hw + 6},${y - hh}`} />
                      <rect className="am-door" x={x + hw / 2 - 6} y={y - 18} width={12} height={18} />
                      {big === 2 && <rect className="am-door" x={x + 10} y={y - hh + 12} width={12} height={12} />}
                    </>
                  )}
                  {s.col === 'working' && (
                    <g className="am-villager">
                      <rect x={x + hw + 8} y={y - 16} width={8} height={16} />
                      <rect x={x + hw + 9} y={y - 24} width={6} height={6} />
                      <rect className="am-hammer" x={x + hw + 15} y={y - 18} width={10} height={3} style={{ transformOrigin: `${x + hw + 15}px ${y - 17}px` }} />
                    </g>
                  )}
                  {needs(s.col) && (
                    <text x={x + hw / 2} y={y - hh - (big ? 28 : 6)} className="am-mark" style={{ fill: COLOR[s.col] }}>
                      {s.col === 'answer' ? '?' : '!'}
                    </text>
                  )}
                  <text x={x + hw / 2} y={y + 28} className="am-label">
                    {wsShown(s.w).slice(0, 16)}
                  </text>
                </g>
              )
            })}
            {g.ws.length > 9 && (
              <text x={W - 20} y={y - 10} className="am-label end">
                +{g.ws.length - 9} more
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
  const asking = all.filter(s => needs(s.col))
  return (
    <div className="am">
      {picture}
      <div className="am-needs" role="region" aria-label="Needs you">
        <b>
          Needs you <span className="muted">({asking.length})</span>
        </b>
        {!asking.length && <span className="muted small">Nothing: every agent is at work or done.</span>}
        {asking.map(s => (
          <div key={s.w.id} className="am-need">
            <button type="button" className="am-need-go" onClick={e => open(e, s.w.id)}>
              <span style={{ color: COLOR[s.col] }}>{s.col === 'answer' ? '?' : '!'}</span> {wsShown(s.w)} <Icon name="chevronRight" size={12} />
            </button>
            {s.asks.map(t => (
              <div key={t.id} className="am-ask small">
                {t.ask?.question && <span className="muted">{t.ask.question.slice(0, 140)}</span>}
                {choicesOf(t.ask).length > 0 && (
                  <span className="am-opts">
                    {choicesOf(t.ask).map(o => (
                      <button key={o.n} type="button" className="small" onClick={() => api.answer(t.id, o.n, o.label)}>
                        {o.label.slice(0, 40)}
                      </button>
                    ))}
                  </span>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
