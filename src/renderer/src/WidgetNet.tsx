// S114: an extension's Network access, on its card and where you turn it on: Off, the https sites you list, or all of them.
// The list is saved as you leave it, checked by the daemon (shared/widgetNet.ts): refused, its why shows and nothing changed
import { type ReactNode, useEffect, useState } from 'react'
import type { WidgetView } from '../../shared/types'
import { netKey, type WidgetNet } from '../../shared/widgetNet'

export function WidgetNetPick({ w, set, children }: { w: WidgetView; set: (net: WidgetNet) => Promise<unknown>; children: ReactNode }) {
  const list = Array.isArray(w.net) ? w.net : undefined
  const [text, setText] = useState(list?.join('\n') ?? '')
  const [err, setErr] = useState('')
  useEffect(() => void (list && setText(list.join('\n'))), [netKey(w.net)]) // Off: what was listed stays here, for These sites again
  const save = (net: WidgetNet) => void set(net).then(() => setErr(''), (e: Error) => setErr(e.message))
  const sites = () => text.split(/[\s,]+/).filter(Boolean).map(s => (/^[a-z][a-z\d+.-]*:/i.test(s) && !/^[^/]+:\d+$/.test(s) ? s : `https://${s}`))
  return (
    <div className="switch-row" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--sp-3) var(--sp-5)' }}>
      <span className="switch-text">{children}</span>
      <select style={{ width: 'auto' }} value={list ? 'list' : w.js && w.net ? 'all' : 'off'} disabled={!w.js} aria-label="Network access" onChange={e => save(e.target.value === 'all' ? true : e.target.value === 'list' ? sites() : false)}>
        <option value="off">Off</option>
        <option value="list">These sites</option>
        <option value="all">All https sites</option>
      </select>
      {w.js && list && (
        <textarea className="mono" style={{ gridColumn: '1 / -1' }} rows={Math.min(6, Math.max(2, list.length + 1))} spellCheck={false} value={text} placeholder={'https://api.example.com\nOne a line; none: no network'} aria-label="Sites its page may reach" onChange={e => setText(e.target.value)} onBlur={() => sites().join() !== list.join() && save(sites())} />
      )}
      {err && <span className="field-err">{err}</span>}
    </div>
  )
}
