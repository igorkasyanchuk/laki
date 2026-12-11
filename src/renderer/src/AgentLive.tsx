// #1 Live view: while an agent drives the agent browser (laki browser), the page after each op in a card in the corner
// of its workspace's terminals (main's agent-frame: passwords and card numbers blurred), the op and how long ago; Take
// over shows its window for you (its ops refused meanwhile), Give back hides it again. 10 s after the last op the card
// folds to a pill; ◀ ▶ (or ← →) step through the turn's frames. Settings › Security › Agent browser › Live view.
// A7: Record (while it's yours): what you do there, its steps counted; Stop, Give back or its window closed saves the
// flow to the workspace's storage (browserFlowSave: flows/<name>.json), its batch command to copy, the agent told once
// ponytail: frames in memory, the last 40 per workspace (an hour quiet: dropped), a new run of ops after 10 quiet minutes starts afresh
import { useEffect, useState } from 'react'
import { type AgentFrame, api, bridge } from './api'
import type { FlowStep } from '../../shared/browserRecord'
import { Elapsed, IconButton } from './ui'

const KEEP = 40
const frames = new Map<string, AgentFrame[]>()
const heard = new Set<(f: AgentFrame) => void>()
const holding = new Set<string>() // the workspaces whose page you took over (main's AgentWin.held)
const recs = new Map<string, number>() // A7: the workspaces recording, their steps so far
type Saved = { path: string; command: string; steps: number; secrets: number } | { err: string }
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
  if (f.jpeg) {
    const l = frames.get(f.ws) ?? []
    const fresh = !l.length || (f.at ?? 0) - (l.at(-1)!.at ?? 0) > 10 * 60e3
    frames.set(f.ws, [...(fresh ? [] : l), f].slice(-KEEP))
    for (const [ws, x] of frames) if ((f.at ?? 0) - (x.at(-1)?.at ?? 0) > 60 * 60e3) frames.delete(ws) // quiet an hour: gone
  }
  heard.forEach(h => h(f))
})

export function AgentLive({ ws }: { ws: string }) {
  const [, redraw] = useState(0)
  const [open, setOpen] = useState(false) // the card, else the pill
  const [gone, setGone] = useState(false) // ✕: until the next op
  const [at, setAt] = useState<number | null>(null) // a step looked back at; null: the latest
  const [held, setHeld] = useState(() => holding.has(ws))
  const [over, setOver] = useState(false)
  const list = frames.get(ws) ?? []
  useEffect(() => {
    const h = (f: AgentFrame) => {
      if (f.ws !== ws) return
      if (f.held === false) setHeld(false)
      if (!f.jpeg) return void redraw(n => n + 1) // Record's count, a flow saved
      setOpen(true)
      setGone(false)
      setAt(null)
      redraw(n => n + 1)
    }
    heard.add(h)
    return () => void heard.delete(h)
  }, [ws])
  const last = list.at(-1)?.at
  useEffect(() => {
    if (!open || over || held || at !== null) return
    const t = setTimeout(() => setOpen(false), Math.max(0, (last ?? 0) + 10_000 - Date.now()))
    return () => clearTimeout(t)
  }, [open, over, held, at, last])
  if (!list.length || gone) return null
  const i = Math.min(at ?? list.length - 1, list.length - 1)
  const f = list[i]
  const step = (d: number) => setAt(Math.max(0, Math.min(list.length - 1, i + d)))
  const hold = async () => {
    if (held && recs.has(ws)) await bridge?.agentRecord?.(ws, false).then(r => save(ws, r?.steps), () => save(ws)) // Give back: its flow saved first
    await bridge?.agentHold?.(ws, !held).then(ok => (h => (h ? holding.add(ws) : holding.delete(ws), setHeld(h)))(ok ? !held : false), () => (holding.delete(ws), setHeld(false)))
    redraw(n => n + 1)
  }
  const record = () => {
    const on = !recs.has(ws)
    if (on) saved.delete(ws)
    void bridge?.agentRecord?.(ws, on).then(
      r => (on ? void recs.set(ws, r?.n ?? 0) : save(ws, r?.steps)),
      e => saved.set(ws, { err: String((e as Error).message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') }),
    ).then(() => redraw(n => n + 1))
  }
  const rec = recs.get(ws)
  const kept = saved.get(ws)
  if (!open)
    return (
      <button className="agent-live-pill" onClick={() => setOpen(true)} data-tip="The agent browser: its last steps">
        Agent browser · {list.length} {list.length === 1 ? 'step' : 'steps'}
      </button>
    )
  return (
    <div className="agent-live" role="region" aria-label="The agent browser, live" tabIndex={0} onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}
      onKeyDown={e => (e.key === 'ArrowLeft' ? (e.preventDefault(), step(-1)) : e.key === 'ArrowRight' ? (e.preventDefault(), step(1)) : undefined)}>
      <div className="al-head">
        <b>Agent browser</b>
        <span className="muted al-url">{f.url?.replace(/^https?:\/\//, '')}</span>
        <IconButton icon="x" title="Hide until its next step" onClick={() => setGone(true)} />
      </div>
      <img src={`data:image/jpeg;base64,${f.jpeg}`} alt={`The agent browser on ${f.url}`} />
      <div className={`al-op ${f.failed ? 'bad' : ''}`}>
        <code>{f.op}</code>
        {f.failed ? ' · failed' : ''} · <Elapsed since={f.at ?? Date.now()} /> ago
      </div>
      <div className="al-foot">
        <button className={held ? 'primary' : ''} onClick={() => void hold()} data-tip={held ? "The page goes back to the agent: its next step can run" : "The page's window is yours: the agent's steps are turned down until you give it back"}>
          {held ? 'Give back' : 'Take over'}
        </button>
        {held && bridge?.agentRecord && (
          <button className={`al-rec${rec !== undefined ? ' on' : ''}`} aria-pressed={rec !== undefined} onClick={record} data-tip={rec !== undefined ? 'Stop and save what you did as a flow for laki browser batch' : 'Record what you do on the page as a flow the agent can run again (laki browser batch). Passwords and card numbers are left out'}>
            {rec !== undefined ? `Stop · ${rec} ${rec === 1 ? 'step' : 'steps'}` : 'Record'}
          </button>
        )}
        <span className="grow" />
        <IconButton icon="back" title="Step before (←)" disabled={i === 0} onClick={() => step(-1)} />
        <span className="muted small">{i + 1}/{list.length}</span>
        <IconButton icon="forward" title="Step after (→)" disabled={i === list.length - 1} onClick={() => step(1)} />
      </div>
      {kept && ('err' in kept ? (
        <div className="al-saved bad small">{kept.err}</div>
      ) : (
        <div className="al-saved small">
          <span className="grow">
            Saved <code>flows/{kept.path.split('/').pop()}</code> · {kept.steps} steps{kept.secrets ? ` · ${kept.secrets} secret${kept.secrets === 1 ? '' : 's'} to fill` : ''}
          </span>
          <IconButton icon="copy" title={`Copy: ${kept.command}`} onClick={() => void navigator.clipboard.writeText(kept.command)} />
          <IconButton icon="x" title="Hide" onClick={() => (saved.delete(ws), redraw(n => n + 1))} />
        </div>
      ))}
    </div>
  )
}
