// X31: Ship's Quick check: what Apple's model on this Mac would look at twice in the branch. Only where that model is
// ready; run by hand, beside shipping and never in its way
import { useEffect, useState } from 'react'
import { type PreShipNote, quickAsk, type QuickRan, quickRan, quickStale } from '../../shared/preShip'
import type { Call } from '../../shared/api'
import { Icon } from './ui'

const SAYS = { high: 'Look at it', medium: 'Worth a look', low: 'Small' }
// U47: a note opens its line in the sheet's diff, goes to the agent on a click (or all of them), and is dimmed once the
// diff or the files ticked aren't what the model read
export function QuickCheck({ call, ws, left, fp, onFile }: { call: Call; ws: string; left: string[]; fp?: string /* the diff's mark now (Stat.fp) */; onFile: (path: string, line?: number) => (() => void) | undefined /* shows its diff in the sheet, if it's there */ }) {
  const [ready, setReady] = useState(false)
  const [ran, setRan] = useState<QuickRan>()
  const [sent, setSent] = useState<ReadonlySet<PreShipNote>>(new Set())
  const [notes, setNotes] = useState<PreShipNote[]>()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    call('preShip', { ws, can: true }).then(r => live && setReady(r.ready), () => setReady(false)) // the phone, a browser: no such check there
    return () => void (live = false)
  }, [ws])
  if (!ready) return null
  const run = () => {
    setBusy(true), setErr('')
    const now = quickRan(left, fp)
    call('preShip', { ws, left }).then(r => (setNotes(r.notes), setRan(now), setSent(new Set())), (e: Error) => setErr(e.message)).finally(() => setBusy(false))
  }
  const stale = !!ran && quickStale(ran, quickRan(left, fp))
  const send = (ns: PreShipNote[]) => call('send', { target: ws, whenIdle: true, soon: true, text: quickAsk(ns) }).then(() => (setErr(''), setSent(s => new Set([...s, ...ns]))), (e: Error) => setErr(e.message))
  const unsent = (notes ?? []).filter(n => !sent.has(n))
  return (
    <div className="ship-quick small">
      <button type="button" className="small" disabled={busy} onClick={run} data-tip="Apple's model on this Mac reads a short brief of the branch: nothing leaves this Mac, and shipping never waits for it">
        {busy ? <span className="btn-spin" aria-hidden /> : <Icon name="ai" size={12} />} {notes ? 'Check again' : 'Quick check'} <span className="muted">(on this Mac · free)</span>
      </button>
      {notes && stale && !busy && <span className="warn" role="status">Changed since: check again</span>}
      {notes && !busy && unsent.length > 1 && (
        <button type="button" className="link" onClick={() => void send(unsent)}>
          Send all to agent
        </button>
      )}
      {err && <span className="warn">{err}</span>}
      {notes && !busy && (notes.length === 0 ? (
        <span className="muted">Nothing stood out. A small model: it can miss things.</span>
      ) : (
        <ul aria-label="Quick check" className={stale ? 'stale' : ''}>
          {notes.map((n, i) => (
            <li key={i}>
              <span className={`tag ${n.level === 'high' ? 'warn' : ''}`}>{SAYS[n.level]}</span>{' '}
              <button type="button" className="link mono" title={n.file} disabled={!onFile(n.file, n.line)} onClick={onFile(n.file, n.line)}>
                {n.file.split('/').pop()}
                {n.line ? `:${n.line}` : ''}
              </button>{' '}
              {n.note}{' '}
              {sent.has(n) ? <span className="muted">Sent</span> : (
                <button type="button" className="link" data-tip="Goes to this workspace's agent now, or as its turn ends" onClick={() => void send([n])}>
                  Send to agent
                </button>
              )}
            </li>
          ))}
        </ul>
      ))}
    </div>
  )
}
