// #1 Live view: while an agent drives the agent browser (laki browser), the page after each op in a card in the corner
// of its workspace's terminals (main's agent-frame: passwords and card numbers blurred), the op and how long ago; Take
// over shows its window for you (its ops refused meanwhile), Give back hides it again. 10 s after the last op a card
// a step opened folds to a pill; one you opened stays till you fold it (U310: liveCard.ts); ◀ ▶ (or ← →) step through the
// turn's frames. The card itself: AgentLiveCard.tsx, loaded as it's first drawn. Settings › Security › Agent browser › Live view.
// A7: Record (while it's yours): what you do there, its steps counted; Stop, Give back or its window closed saves the
// flow to the workspace's storage (browserFlowSave: flows/<name>.json), its batch command to copy, the agent told once
// ponytail: frames in memory, the last 40 per workspace (an hour quiet: dropped), a new run of ops after 10 quiet minutes starts afresh
import { lazy, Suspense, useEffect, useReducer, useState } from 'react'
import { type AgentFrame, api, bridge } from './api'
import type { FlowStep } from '../../shared/browserRecord'
import { LIVE0, liveHidden, liveHide, liveNext } from './liveCard'
import { useMenu } from './ui'

const Card = lazy(() => import('./AgentLiveCard').then(m => ({ default: m.AgentLiveCard })))

const KEEP = 40
const frames = new Map<string, AgentFrame[]>()
const heard = new Set<(f: AgentFrame) => void>()
const holding = new Set<string>() // the workspaces whose page you took over (main's AgentWin.held)
const recs = new Map<string, number>() // A7: the workspaces recording, their steps so far
export type Saved = { path: string; command: string; steps: number; secrets: number } | { err: string }
const saved = new Map<string, Saved>()
const save = (ws: string, steps?: FlowStep[]) => {
  recs.delete(ws)
  if (!steps?.length) return Promise.resolve()
  return api.call<Saved>('browserFlowSave', { ws, steps }).then(r => void saved.set(ws, r), e => void saved.set(ws, { err: (e as Error).message }))
}
bridge?.onAgentFrame?.(f => {
  if (f.held === false) holding.delete(f.ws)
  if (f.rec !== undefined && recs.has(f.ws)) recs.set(f.ws, f.rec)
  if (f.flow || f.held === false) void save(f.ws, f.flow).then(() => heard.forEach(h => h({ ws: f.ws })))
  if (f.jpeg && !(liveHidden(f.ws) && !holding.has(f.ws))) {
    const l = frames.get(f.ws) ?? []
    const fresh = !l.length || (f.at ?? 0) - (l.at(-1)!.at ?? 0) > 10 * 60e3
    frames.set(f.ws, [...(fresh ? [] : l), f].slice(-KEEP))
    for (const [ws, x] of frames) if ((f.at ?? 0) - (x.at(-1)?.at ?? 0) > 60 * 60e3) frames.delete(ws) // quiet an hour: gone
  }
  heard.forEach(h => h(f))
})

export function AgentLive({ ws }: { ws: string }) {
  const [, redraw] = useState(0)
  const [s, on] = useReducer(liveNext, LIVE0)
  const [held, setHeld] = useState(() => holding.has(ws))
  const [over, setOver] = useState(false)
  const [menu, openMenu] = useMenu()
  const list = frames.get(ws) ?? []
  useEffect(() => {
    const h = (f: AgentFrame) => {
      if (f.ws !== ws) return
      if (f.held === false) setHeld(false)
      if (f.jpeg) on('frame')
      redraw(n => n + 1) // Record's count and a flow saved too
    }
    heard.add(h)
    return () => void heard.delete(h)
  }, [ws])
  const last = list.at(-1)?.at
  useEffect(() => {
    if (s.open !== 'auto' || over || held) return
    const t = setTimeout(() => on('quiet'), Math.max(0, (last ?? 0) + 10_000 - Date.now()))
    return () => clearTimeout(t)
  }, [s.open, over, held, last])
  if (!list.length || s.gone || (liveHidden(ws) && !held)) return null
  const hold = async () => {
    if (held && recs.has(ws)) await bridge?.agentRecord?.(ws, false).then(r => save(ws, r?.steps), () => save(ws)) // Give back: its flow saved first
    await bridge?.agentHold?.(ws, !held).then(ok => (h => (h ? holding.add(ws) : holding.delete(ws), setHeld(h)))(ok ? !held : false), () => (holding.delete(ws), setHeld(false)))
    redraw(n => n + 1)
  }
  const record = () => {
    const start = !recs.has(ws)
    if (start) saved.delete(ws)
    void bridge?.agentRecord?.(ws, start).then(
      r => (start ? void recs.set(ws, r?.n ?? 0) : save(ws, r?.steps)),
      e => saved.set(ws, { err: String((e as Error).message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') }),
    ).then(() => redraw(n => n + 1))
  }
  // ×, on the card and the pill: held or recording, it only folds (its Give back is there, and no step comes to bring it back)
  const hide = (e: React.MouseEvent) =>
    held ? on('fold') : openMenu(e, [
      { label: 'Hide until its next step', icon: 'timer', run: () => on('hide') },
      { label: 'Hide in this workspace', icon: 'x', tip: '⌘K brings it back', run: () => (liveHide(ws, true), frames.delete(ws), redraw(n => n + 1)) },
      { label: 'Clear the steps', icon: 'trash', run: () => (frames.delete(ws), on('fold')) },
    ])
  return (
    <>
      {menu}
      {!s.open ? (
        <span className="agent-live-pill">
          <button onClick={() => on('open')} data-tip="The agent browser: its last steps">
            Agent browser · {list.length} {list.length === 1 ? 'step' : 'steps'}
          </button>
          <button aria-label="Hide…" onClick={hide}>×</button>
        </span>
      ) : (
        <Suspense fallback={null}>
          <Card ws={ws} list={list} state={s} on={on} held={held} rec={recs.get(ws)} saved={saved.get(ws)} onOver={setOver} onHold={() => void hold()} onRecord={record} onHide={hide} onSeen={() => (saved.delete(ws), redraw(n => n + 1))} />
        </Suspense>
      )}
    </>
  )
}
