// the remote page's outbox (outbox.ts): a line saying how many wait (Offline · n queued, Sending… as they go), each
// with Not sent yet and Cancel; what was dropped, and why; what went once the Mac was back
import { useSyncExternalStore } from 'react'
import { outbox, outIsDesk, outText } from './outbox'

// inline: a tab whose Reader shows its own (Reader.tsx, at the end of its chat): not here too
export function Outbox({ name, inline }: { name: (tab: string) => string; inline?: (tab: string) => boolean }) {
  const { box: all, notes, sending } = useSyncExternalStore(outbox.on, outbox.get)
  const box = all.filter(it => !(it.method === 'send' && inline?.(it.tab)))
  if (!box.length && !notes.length) return null
  return (
    <div className="outbox" role="status" aria-live="polite">
      {all.length > 0 && <div className="outbox-head small">{sending ? `Sending ${all.length} queued…` : outIsDesk() ? `Reconnecting · ${all.length} action${all.length === 1 ? '' : 's'} queued` : `Offline · ${all.length} queued to send when the Mac reconnects`}</div>}
      {box.map(it => (
        <div key={it.cid} className="outbox-item">
          <span className="outbox-text">{outText(it)}</span>
          <span className="muted small">→ {it.method === 'wsNew' ? 'a new workspace' : name(it.tab)} · {sending === it.cid ? 'Sending…' : 'Not sent yet'}</span>
          <button type="button" className="link" onClick={() => outbox.cancel(it.cid)}>Cancel</button>
        </div>
      ))}
      {notes.map(n => (
        <div key={n.cid} className="outbox-item note">
          <span className="outbox-text">{n.text}</span>
          <span className="muted small">{n.why}</span>
          <button type="button" className="link" onClick={() => outbox.seen(n.cid)}>OK</button>
        </div>
      ))}
    </div>
  )
}
