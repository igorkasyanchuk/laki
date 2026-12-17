// #1: an MCP server's question in the middle of a tool call (claude's Elicitation hook, shared/elicit.ts): its form with
// real fields, or its link, with Accept / Decline / Cancel. Under the tab (Body.tsx' foot: terminal and Reader) and in
// Needs you. Answer in the terminal: claude's own dialog instead
import { type ReactNode, useEffect, useState } from 'react'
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

// its fields, each by its type (the card's, and a popup's form: ShownBody.tsx). focus: the first takes the keyboard
export function ElicitFields({ fields, vs, set: change, focus = false, card }: { fields: ElicitField[]; vs: Record<string, string | boolean>; set: (name: string, v: string | boolean) => void; focus?: boolean; card?: (f: ElicitField) => ReactNode /* A45: one drawn its own way (options as cards) */ }) {
  const field = (f: ElicitField, i: number) => {
    const v = vs[f.name]
    const set = (x: string | boolean) => change(f.name, x)
    const label = `${f.title}${f.required ? ' *' : ''}`
    if (f.type === 'boolean')
      return (
        <label key={f.name} className="secret-row elicit-check" data-tip={f.description}>
          <input type="checkbox" checked={v === true} autoFocus={focus && i === 0} onChange={x => set(x.target.checked)} /> {label}
        </label>
      )
    return (
      <label key={f.name} className="secret-row secret-field" data-tip={f.description}>
        <span className="secret-name">{label}</span>
        {f.type === 'enum' ? (
          <select value={String(v ?? '')} autoFocus={focus && i === 0} aria-label={f.title} onChange={x => set(x.target.value)}>
            {!f.required || v === '' ? <option value="">—</option> : null}
            {f.options!.map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : (
          <input type={f.type === 'string' ? (f.format === 'email' ? 'email' : f.format === 'date' ? 'date' : 'text') : 'number'} step={f.type === 'integer' ? 1 : 'any'} value={String(v ?? '')} autoFocus={focus && i === 0} aria-label={f.title} placeholder={f.description} onChange={x => set(x.target.value)} />
        )}
      </label>
    )
  }
  return <>{fields.map((f, i) => card?.(f) ?? field(f, i))}</>
}
