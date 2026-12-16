// X31: Ship's Quick check: what Apple's model on this Mac would look at twice in the branch. Only where that model is
// ready; run by hand, beside shipping and never in its way
import { useEffect, useState } from 'react'
import type { PreShipNote } from '../../shared/preShip'
import type { Call } from '../../shared/api'
import { Icon } from './ui'

const SAYS = { high: 'Look at it', medium: 'Worth a look', low: 'Small' }
export function QuickCheck({ call, ws, left, onFile }: { call: Call; ws: string; left: string[]; onFile: (path: string) => (() => void) | undefined /* shows its diff in the sheet, if it's there */ }) {
  const [ready, setReady] = useState(false)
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
    call('preShip', { ws, left }).then(r => setNotes(r.notes), (e: Error) => setErr(e.message)).finally(() => setBusy(false))
  }
  return (
    <div className="ship-quick small">
      <button type="button" className="small" disabled={busy} onClick={run} data-tip="Apple's model on this Mac reads a short brief of the branch: nothing leaves this Mac, and shipping never waits for it">
        {busy ? <span className="btn-spin" aria-hidden /> : <Icon name="ai" size={12} />} {notes ? 'Check again' : 'Quick check'} <span className="muted">(on this Mac · free)</span>
      </button>
      {err && <span className="warn">{err}</span>}
      {notes && !busy && (notes.length === 0 ? (
        <span className="muted">Nothing stood out. A small model: it can miss things.</span>
      ) : (
        <ul aria-label="Quick check">
          {notes.map((n, i) => (
            <li key={i}>
              <span className={`tag ${n.level === 'high' ? 'warn' : ''}`}>{SAYS[n.level]}</span>{' '}
              <button type="button" className="link mono" title={n.file} disabled={!onFile(n.file)} onClick={onFile(n.file)}>
                {n.file.split('/').pop()}
                {n.line ? `:${n.line}` : ''}
              </button>{' '}
              {n.note}
            </li>
          ))}
        </ul>
      ))}
    </div>
  )
}
