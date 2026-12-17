// U50: a turn Risk Hold holds (daemon/turns.ts, Tab.riskHeld), on its Needs you card and over the Ship sheet's files: the
// phrase and the line that held it (masked by the daemon), the line in the Review tab, Keep, and Undo turn (the Mac's or
// Full access', as the turn's own Undo). Closing anything keeps it held
import { type MouseEvent, useState } from 'react'
import type { TabView } from '../../shared/types'
import { api } from './api'
import { hiddenChips } from './Diff'
import { ask } from './ui'

export function HeldTurn({ t, onLine, onFail }: { t: TabView; onLine: (t: TabView) => void; onFail: (e: Error) => void }) {
  const h = t.riskHeld!
  const stop = (e: MouseEvent) => (e.target as HTMLElement).closest('button') && e.stopPropagation() // the card opens its tab
  // U55: one at a time: a second click on either says it's held no more
  const [busy, setBusy] = useState<'keep' | 'undo' | ''>('')
  const go = (what: 'keep' | 'undo', p: () => Promise<unknown>) => (setBusy(what), void p().catch(onFail).finally(() => setBusy('')))
  const undo = async () => {
    if (await ask(`Undo ${t.name}'s last turn?`, { text: 'Its files go back as they were before it; files it made are removed. What you queued waits for Resume queue. Nothing is committed.', ok: 'Undo turn', danger: true })) await api.call('turnUndo', { tab: t.id })
  }
  return (
    <>
      <div className="need-q">
        Its last turn is held: it adds <b>{h.reason}</b>.
      </div>
      <pre className="mono small">{hiddenChips(h.line) ?? h.line}</pre>
      <div>
        <button type="button" className="link small" data-tip={`${h.file}${h.n ? `:${h.n}` : ''}, in the Review tab`} onClick={e => (e.stopPropagation(), onLine(t))}>Open the line</button> <span className="mono small muted">{h.file}{h.n ? `:${h.n}` : ''}</span>
      </div>
      <div className="need-acts" onClick={stop}>
        <span className="spacer" />
        {!api.answerOnly && <button type="button" disabled={!!busy} aria-busy={busy === 'undo' || undefined} onClick={() => go('undo', undo)}>Undo turn</button>}
        <button type="button" className="on" disabled={!!busy} aria-busy={busy === 'keep' || undefined} data-tip="The turn stays as it is: its queue and what waits for it go on" onClick={() => go('keep', () => api.call('riskKeep', { tab: t.id, at: h.at }))}>Keep</button>
      </div>
    </>
  )
}
