// A337: a bot's About, Instructions or Goal as it was before each change (the daemon's botText.ts), under its field: read as
// it's opened; Restore puts one back like a change of yours, so what it replaces is a version too
import { useEffect, useState } from 'react'
import type { BotText, BotTextWas, BotView } from '../../shared/types'
import { api } from './api'
import { ago } from './Info'

export function BotTextHistory({ b, field, now, onSet }: { b: BotView; field: BotText; now?: string; onSet: (text: string) => unknown }) {
  const [l, setL] = useState<BotTextWas[]>()
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)
  useEffect(() => void (open && api.call<BotTextWas[]>('botTextHistory', { id: b.id, field }).then(setL, (e: Error) => setErr(e.message))), [open, now]) // again as it changes
  return (
    <details className="bot-was" onToggle={e => e.target === e.currentTarget && setOpen(e.currentTarget.open)}>
      <summary className="small muted">History{l ? ` (${l.length})` : ''}</summary>
      {err && <span className="err small">{err}</span>}
      {l && !l.length && <span className="muted small">No earlier version yet: each change keeps the one before it, the last 10.</span>}
      {l?.map(v => (
        <details key={v.at}>
          <summary className="small">
            {ago(v.at)} <span className="muted">· {v.text.length} characters · {v.text.replace(/\s+/g, ' ').slice(0, 60)}</span>
          </summary>
          <p className="bot-was-text small">{v.text}</p>
          <button type="button" className="small" disabled={v.text === (now ?? '')} onClick={() => onSet(v.text)}>Restore</button>
        </details>
      ))}
    </details>
  )
}
