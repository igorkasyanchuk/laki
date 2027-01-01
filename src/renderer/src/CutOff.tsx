// R303: Needs you's card of the agents a restart cut off mid-turn (daemon/cutOff.ts), a tick each: Continue sends each its
// one message, Dismiss takes them off. Its files changed meanwhile: the turn's changes card, with Undo turn
import { useState } from 'react'
import type { LandRed, TabView, View, WorkspaceView } from '../../shared/types'
import { ago } from '../../shared/widget'
import { api, openExternal } from './api'
import { clock } from './clock'
import { ask } from './ui'
import { wsName } from './appCtx'

export function CutOffCard({ items, open }: { items: { t: TabView; w: WorkspaceView }[]; open: (t: TabView) => void }) {
  const tabs = items.map(x => x.t)
  const nameOf = (t: TabView) => wsName(items.find(x => x.t === t)!.w)
  const [off, setOff] = useState<Set<string>>(new Set())
  const [err, setErr] = useState('')
  const on = tabs.filter(t => !off.has(t.id))
  const go = (ts: TabView[], yes: boolean) => void api.call('cutOffGo', { tabs: ts.map(t => t.id), go: yes }).then(() => setErr(''), (e: Error) => setErr(e.message))
  return (
    <div className="need need-wait" role="group" aria-label="Cut off by a restart">
      <b className="small">{tabs.length === 1 ? '1 agent was' : `${tabs.length} agents were`} cut off when Laki restarted</b>
      {tabs.map(t => (
        <div key={t.id} className="needs-cut small">
          <input type="checkbox" checked={!off.has(t.id)} aria-label={`Continue ${nameOf(t)}`} onChange={() => setOff(s => ((n => (n.has(t.id) ? n.delete(t.id) : n.add(t.id), n))(new Set(s))))} />
          <button type="button" className="link grow" data-tip={`Its turn began at ${clock(t.cutOff!.at)}. Click: go to it`} onClick={() => open(t)}>
            <b>{nameOf(t)}</b> <span className="muted">{t.cutOff!.asked ?? t.name}</span>
          </button>
          <span className="muted">{t.changes?.n ? `${t.changes.n} file${t.changes.n === 1 ? '' : 's'}` : ''}</span>
        </div>
      ))}
      {err && <div className="err small">{err}</div>}
      <div className="buttons">
        <button type="button" className="primary" disabled={!on.length} onClick={() => go(on, true)}>Continue {on.length}</button>
        <button type="button" onClick={() => go(tabs, false)}>Dismiss</button>
      </div>
    </div>
  )
}

// F174: a base gone red since a PR Laki merged (daemon/landWatch.ts); Revert is asked first
export function LandCard({ x, go }: { x: LandRed; go: (ws: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const act = async (what: 'revert' | 'fix' | 'drop') => {
    if (what === 'revert' && !(await ask(`Revert #${x.pr}?`, { text: `A new PR that undoes “${x.title || `#${x.pr}`}” opens on GitHub, as you. Nothing merges by itself.`, ok: 'Open the revert' }))) return
    setBusy(true), setErr('')
    await api.call<{ ws?: string }>('landAct', { id: x.id, do: what }).then(r => r?.ws && go(r.ws), (e: Error) => setErr(e.message))
    setBusy(false)
  }
  return (
    <div className="need need-wait" role="group" aria-label={`${x.base} is red since #${x.pr}`} aria-busy={busy || undefined}>
      <b className="small">{x.base} is red since #{x.pr} {x.title}</b>
      <div className="small">{x.red.slice(0, 5).join(', ')}{x.red.length > 5 ? ` and ${x.red.length - 5} more` : ''} <span className="muted">· merged {ago(x.at)}, green before it</span></div>
      {err && <div className="err small">{err}</div>}
      <div className="buttons">
        {x.revert ? <button type="button" onClick={() => openExternal(x.revert!.url)}>Revert is #{x.revert.number}</button> : x.may && <button type="button" disabled={busy} onClick={() => void act('revert')}>Revert #{x.pr}</button>}
        <button type="button" className="primary" disabled={busy} data-tip={`A workspace off ${x.base}, its agent given the failing log`} onClick={() => void act('fix')}>Fix forward</button>
        <button type="button" className="ghost" disabled={busy} onClick={() => void act('drop')}>Not this one</button>
      </div>
    </div>
  )
}

// R191: workspaces a restart cut off while they were made: Finish makes each again as it was asked, Remove keeps its prompt in the history
export function MakingCard({ items }: { items: NonNullable<View['unfinished']> }) {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const go = (id: string, what: 'finish' | 'remove') => (setBusy(id), setErr(''), void api.call('makingDo', { id, do: what }).catch((e: Error) => setErr(e.message)).finally(() => setBusy('')))
  return (
    <div className="need need-wait" role="group" aria-label="Cut off as they were made">
      <b className="small">{items.length === 1 ? 'A workspace was' : `${items.length} workspaces were`} cut off while being made</b>
      {items.map(m => (
        <div key={m.id} className="needs-cut small">
          <span className="grow" data-tip={`Begun at ${clock(m.at)}, on ${m.branch}`}>
            <b>{m.id}</b> <span className="muted">{m.prompt ?? (m.by ? `for ${m.by}` : 'no prompt')}</span>
          </span>
          <button type="button" className="small primary" disabled={!!busy} onClick={() => go(m.id, 'finish')}>
            Finish
          </button>
          <button type="button" className="small" disabled={!!busy} data-tip="Takes away what was made; the prompt stays in the history" onClick={() => go(m.id, 'remove')}>
            Remove
          </button>
        </div>
      ))}
      {err && <div className="err small">{err}</div>}
    </div>
  )
}
