// #1: an MCP server's question in the middle of a tool call (claude's Elicitation hook, shared/elicit.ts): its form with
// real fields, or its link, with Accept / Decline / Cancel. Under the tab (Body.tsx' foot: terminal and Reader) and in
// Needs you. Answer in the terminal: claude's own dialog instead
import { type ReactNode, useEffect, useId, useState } from 'react'
import type { TabView } from '../../shared/types'
import { type ElicitAction, type ElicitField, elicitContent, fieldStart } from '../../shared/elicit'
import { api, openExternal } from './api'
import { Icon } from './ui'

export function ElicitStrip({ tab, compact }: { tab: TabView; compact?: boolean }) {
  const e = tab.elicit
  const [vs, setVs] = useState<Record<string, string | boolean>>({})
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => (setVs(Object.fromEntries((e?.fields ?? []).map(f => [f.name, fieldStart(f)]))), setErr('')), [e?.id])
  if (!e) return null
  const go = (action: ElicitAction | 'terminal') => {
    if (action === 'accept' && e.mode === 'form') {
      const c = elicitContent(e.fields, vs)
      if (c.error) return setErr(c.error)
    }
    if (action === 'accept' && e.mode === 'url' && e.url) openExternal(e.url)
    setBusy(true)
    void api.call('elicitAnswer', { tab: tab.id, id: e.id, action, ...(e.mode === 'form' && { values: vs }) }).then(() => setErr(''), x => setErr((x as Error).message)).finally(() => setBusy(false))
  }
  return (
    <form className={`queue-strip secret-strip elicit-strip${compact ? ' compact' : ''}`} data-dock="bottom" role="region" aria-label={`${e.server} asks you, for ${tab.name}`} autoComplete="off" onSubmit={x => (x.preventDefault(), go('accept'))}>
      <div className="queue-head">
        <Icon name={e.mode === 'url' ? 'link' : 'help'} size={13} />
        <span className="queue-what">
          <b>{e.server}</b> (MCP) {e.mode === 'url' ? 'wants you to open a link' : 'asks'}
        </span>
      </div>
      {e.message && <div className="elicit-msg">{e.message}</div>}
      {e.mode === 'url' ? <div className="mono small elicit-url">{e.url}</div> : <ElicitFields fields={e.fields} vs={vs} set={(k, v) => (setVs(o => ({ ...o, [k]: v })), setErr(''))} focus />}
      {err && <div className="need-err small">{err}</div>}
      <div className="secret-row">
        <button type="button" className="link small" disabled={busy} data-tip="Claude shows its own question in the terminal instead" onClick={() => go('terminal')}>
          Answer in the terminal
        </button>
        <span className="grow" />
        <button type="button" disabled={busy} data-tip="Says no: the server goes on without it" onClick={() => go('decline')}>
          Decline
        </button>
        <button type="button" disabled={busy} data-tip="Drops the question: the tool call ends" onClick={() => go('cancel')}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={busy}>
          {e.mode === 'url' ? 'Open link' : 'Accept'}
        </button>
      </div>
    </form>
  )
}

const LONG = 120 // a text that may be longer than this: a line of its own
// its fields, each by its type (the card's, and a popup's form: ShownBody.tsx). focus: the first takes the keyboard.
// layout (V98): 'strip' under a terminal, 'group' a popup's: rows as System Settings has, a title, what it's for, its control at the end
export function ElicitFields({ fields, vs, set: change, focus = false, layout = 'strip', card }: { fields: ElicitField[]; vs: Record<string, string | boolean>; set: (name: string, v: string | boolean) => void; focus?: boolean; layout?: 'strip' | 'group'; card?: (f: ElicitField) => ReactNode /* A45: one drawn its own way (options as cards) */ }) {
  const uid = useId()
  // U58: what it's for under it, in sight (and read out with it), not only as it's hovered
  const says = (f: ElicitField) => {
    const text = [f.description, f.more && `+${f.more} more not shown: answer in the terminal to pick one of them`].filter(Boolean).join(' · ')
    return text ? { id: `${uid}${f.name}`, text } : undefined
  }
  const field = (f: ElicitField, i: number) => {
    const v = vs[f.name]
    const set = (x: string | boolean) => change(f.name, x)
    const label = `${f.title}${f.required ? ' *' : ''}`
    const s = says(f)
    const about = { 'aria-describedby': s?.id, autoFocus: focus && i === 0 }
    const control =
      f.type === 'boolean' ? (
        <input type="checkbox" checked={v === true} aria-label={f.title} {...about} onChange={x => set(x.target.checked)} />
      ) : f.type === 'enum' ? (
        <select value={String(v ?? '')} aria-label={f.title} {...about} onChange={x => set(x.target.value)}>
          {!f.required || v === '' ? <option value="">—</option> : null}
          {f.options!.map(o => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input type={f.type === 'string' ? (f.format === 'email' ? 'email' : f.format === 'date' ? 'date' : 'text') : 'number'} step={f.type === 'integer' ? 1 : 'any'} value={String(v ?? '')} aria-label={f.title} {...about} onChange={x => set(x.target.value)} />
      )
    if (layout === 'group')
      return (
        // the whole row is its label: a click anywhere on it takes the field; a long text has a line of its own
        <label key={f.name} className={`shown-row${f.type === 'string' && (f.max ?? 0) > LONG ? ' wide' : ''}`}>
          <span className="shown-row-what">
            {f.title}
            {f.required && <span className="small muted"> required</span>}
            {s && (
              <span id={s.id} className="elicit-says small muted">
                {s.text}
              </span>
            )}
          </span>
          {control}
        </label>
      )
    return (
      <div key={f.name} className="elicit-field">
        {f.type === 'boolean' ? (
          <label className="secret-row elicit-check">
            {control} {label}
          </label>
        ) : (
          <label className="secret-row secret-field">
            <span className="secret-name">{label}</span>
            {control}
          </label>
        )}
        {s && (
          <div id={s.id} className="elicit-says small muted">
            {s.text}
          </div>
        )}
      </div>
    )
  }
  if (layout === 'strip') return <>{fields.map((f, i) => card?.(f) ?? field(f, i))}</>
  // fields side by side share a group; cards between two of them part it
  const parts: ReactNode[] = []
  let rows: ReactNode[] = []
  const flush = () => rows.length > 0 && (parts.push(<div key={`g${parts.length}`} className="shown-group">{rows}</div>), (rows = []))
  fields.forEach((f, i) => (c => (c ? (flush(), parts.push(c)) : rows.push(field(f, i))))(card?.(f)))
  flush()
  return <>{parts}</>
}
