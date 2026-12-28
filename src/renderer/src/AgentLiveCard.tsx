// The agent browser's live card (AgentLive.tsx has its state), and its picture big (U310): the latest step's is the page
// as it is now, at its full width (main's agent-shot, blurred as every frame is), an older one's the frame kept
import { useEffect, useRef, useState } from 'react'
import './agentlive.css'
import { type Saved } from './AgentLive'
import type { LiveEvent, LiveState } from './liveCard'
import { type AgentFrame, bridge, openExternal } from './api'
import { Modal } from './panels'
import { BigPic, Elapsed, IconButton } from './ui'

const src = (jpeg?: string) => `data:image/jpeg;base64,${jpeg}`
const WEB = /^https?:\/\//
export function AgentLiveCard({ ws, list, state, on, held, rec, saved, onOver, onHold, onRecord, onHide, onSeen }: { ws: string; list: AgentFrame[]; state: LiveState; on: (e: LiveEvent) => void; held: boolean; rec?: number; saved?: Saved; onOver: (on: boolean) => void; onHold: () => void; onRecord: () => void; onHide: (e: React.MouseEvent) => void; onSeen: () => void }) {
  const [big, setBig] = useState<{ jpeg?: string; url?: string }>()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => void (state.open === 'you' && box.current?.focus({ preventScroll: true })), [state.open]) // Esc and ← → are its
  const found = state.at === null ? -1 : list.findIndex(f => f.at === state.at)
  const i = found < 0 ? list.length - 1 : found // let go of since: the latest
  const f = list[i]
  const step = (d: number) => (n => on({ at: n === list.length - 1 ? null : (list[n].at ?? null) }))(Math.max(0, Math.min(list.length - 1, i + d)))
  const look = () => {
    setBig({ jpeg: f.jpeg, url: f.url })
    on({ at: i === list.length - 1 ? null : (f.at ?? null) }) // yours now: it doesn't fold under the picture
    if (i === list.length - 1) void bridge?.agentShot?.(ws).then(s => s && setBig(b => b && { ...s }), () => {}) // no page now: the kept frame stays
  }
  const url = f.url && WEB.test(f.url) ? f.url : undefined
  const keys: Record<string, () => void> = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), Escape: () => on('fold') }
  return (
    <>
      <div ref={box} className="agent-live" role="region" aria-label="The agent browser, live" tabIndex={0} onPointerEnter={() => onOver(true)} onPointerLeave={() => onOver(false)}
        onKeyDown={e => keys[e.key] && (e.preventDefault(), e.stopPropagation(), keys[e.key]())}>
        <div className="al-head">
          <b>Agent browser</b>
          {url ? <button type="button" className="link al-url" data-tip={`${url} · open in the browser`} onClick={() => openExternal(url)}>{url.replace(WEB, '')}</button> : <span className="muted al-url">{f.url}</span>}
          {f.url && <IconButton icon="copy" title="Copy the address" onClick={() => void navigator.clipboard.writeText(f.url!)} />}
          <IconButton icon="minus" title="Fold (Esc)" onClick={() => on('fold')} />
          <IconButton icon="x" title="Hide…" onClick={onHide} />
        </div>
        <button type="button" className="al-pic" data-tip="Larger" onClick={look}><img src={src(f.jpeg)} alt={`The agent browser on ${f.url}`} /></button>
        <div className={`al-op ${f.failed ? 'bad' : ''}`}>
          <code>{f.op}</code>
          {f.failed ? ' · failed' : ''} · <Elapsed since={f.at ?? Date.now()} /> ago
        </div>
        <div className="al-foot">
          <button className={held ? 'primary' : ''} onClick={onHold} data-tip={held ? "The page goes back to the agent: its next step can run" : "The page's window is yours: the agent's steps are turned down until you give it back"}>
            {held ? 'Give back' : 'Take over'}
          </button>
          {held && bridge?.agentRecord && (
            <button className={`al-rec${rec !== undefined ? ' on' : ''}`} aria-pressed={rec !== undefined} onClick={onRecord} data-tip={rec !== undefined ? 'Stop and save what you did as a flow for laki browser batch' : 'Record what you do on the page as a flow the agent can run again (laki browser batch). Passwords and card numbers are left out'}>
              {rec !== undefined ? `Stop · ${rec} ${rec === 1 ? 'step' : 'steps'}` : 'Record'}
            </button>
          )}
          <span className="grow" />
          <IconButton icon="back" title="Step before (←)" disabled={i === 0} onClick={() => step(-1)} />
          <span className="muted small">{i + 1}/{list.length}</span>
          <IconButton icon="forward" title="Step after (→)" disabled={i === list.length - 1} onClick={() => step(1)} />
        </div>
        {saved && ('err' in saved ? (
          <div className="al-saved bad small">{saved.err}</div>
        ) : (
          <div className="al-saved small">
            <span className="grow">
              Saved <code>flows/{saved.path.split('/').pop()}</code> · {saved.steps} steps{saved.secrets ? ` · ${saved.secrets} secret${saved.secrets === 1 ? '' : 's'} to fill` : ''}
            </span>
            <IconButton icon="copy" title={`Copy: ${saved.command}`} onClick={() => void navigator.clipboard.writeText(saved.command)} />
            <IconButton icon="x" title="Hide" onClick={onSeen} />
          </div>
        ))}
      </div>
      {big && (
        <Modal title={big.url?.replace(WEB, '') || 'Agent browser'} onClose={() => setBig(undefined)} wide loose>
          <div className="art-big"><BigPic src={src(big.jpeg)} alt={`The agent browser on ${big.url}`} /></div>
        </Modal>
      )}
    </>
  )
}
