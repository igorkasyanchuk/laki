// U362: every archived workspace in one place, whatever its project: search (a name, a branch, a project, #412), Merged and
// Expiring soon, Restore and Delete, one or the ticked ones. Restore and Delete are the ones used everywhere else
// (App's restore, WsRemove's rmWs and rmSome: asked, kept in Deleted workspaces, Undo)
import { useMemo, useState } from 'react'
import type { WorkspaceView } from '../../shared/types'
import { type AppCtx, wsName } from './appCtx'
import { type ArchivedKind, archivedIs, archivedPr, filterArchived } from './archivedFilter'
import { Modal } from './panels'
import { dayClock } from './text'
import { ago } from './Info'
import { Icon } from './ui'
import './archived.css'

const KINDS: [ArchivedKind, string][] = [['all', 'All'], ['merged', 'Merged'], ['soon', 'Expiring soon']]
const SHOWN = 200 // rows drawn; the rest by a search
export function Archived({ app, onClose }: { app: AppCtx; onClose: () => void }) {
  const { view, rmSome, call, done } = app
  const [q, setQ] = useState('')
  const [project, setProject] = useState('')
  const [kind, setKind] = useState<ArchivedKind>('all')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const all = useMemo(() => filterArchived(view?.workspaces ?? [], view?.projects ?? [], ''), [view?.workspaces, view?.projects])
  const rows = filterArchived(all, view?.projects ?? [], q, { project, kind })
  const ticked = rows.filter(w => picked.includes(w.id)) // of the ones in sight: never one a search hides
  const projects = (view?.projects ?? []).filter(p => all.some(w => w.project === p.id))
  const restore = async (ws_: WorkspaceView[]) => {
    setBusy(true)
    const back = await Promise.all(ws_.map(w => call('wsRestore', { id: w.id }).then(() => w, () => undefined))) // call toasts why one didn't
    setBusy(false)
    const n = back.filter(x => !!x)
    if (n.length) done(n.length === 1 ? `Restored ${wsName(n[0]!)}` : `Restored ${n.length} workspaces`)
  }
  const rm = (ws_: WorkspaceView[]) => (setBusy(true), void rmSome(ws_).finally(() => setBusy(false)))
  const only = app.view?.remote?.level === 'answer' // a phone that only answers: to look at
  return (
    <Modal wide title="Archived workspaces" onClose={onClose}>
      <div className="archived">
        <div className="row">
          <input autoFocus className="grow" type="search" value={q} placeholder="A name, a branch, a project or #412" aria-label="Search archived workspaces" onChange={e => setQ(e.target.value)} />
          <select style={{ width: 'auto' }} value={project} aria-label="Project" onChange={e => setProject(e.target.value)}>
            <option value="">Every project</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="row">
          <span className="seg" role="group" aria-label="Which archived workspaces">
            {KINDS.map(([k, words]) => <button type="button" key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{words} {all.filter(w => archivedIs(w, k)).length}</button>)}
          </span>
          <span className="grow" />
          {rows.length > 0 && !only && (
            <button type="button" className="link small" onClick={() => setPicked(ticked.length === rows.length ? [] : rows.map(w => w.id))}>{ticked.length === rows.length ? 'Untick all' : `Tick all ${rows.length}`}</button>
          )}
        </div>
        <ul className="archived-rows">
          {rows.slice(0, SHOWN).map(w => {
            const pr = archivedPr(w)
            const gone = w.soon?.at ?? (w.csSoon ? w.csGoneAt : undefined)
            return (
              <li key={w.id} data-archived={w.id}>
                {!only && <input type="checkbox" checked={picked.includes(w.id)} aria-label={`Tick ${wsName(w)}`} onChange={e => setPicked(l => (e.target.checked ? [...l, w.id] : l.filter(x => x !== w.id)))} />}
                <span className="grow archived-what">
                  <span><b>{wsName(w)}</b> {pr !== undefined && <span className="tag">#{pr}{archivedIs(w, 'merged') ? ' merged' : ''}</span>}</span>
                  <span className="muted small">{[view?.projects.find(p => p.id === w.project)?.name, w.branch, w.archivedAt && `archived ${ago(w.archivedAt)}`].filter(Boolean).join(' · ')}</span>
                  {gone && <span className="warn-soft small">Deleted {dayClock(gone)}{w.soon?.what.length ? `: ${w.soon.what.join(' and ')} go to the trash` : ''}</span>}
                </span>
                {!only && (
                  <>
                    <button type="button" className="small" disabled={busy} onClick={() => void restore([w])}>Restore</button>
                    <button type="button" className="small ghost" disabled={busy} onClick={() => rm([w])}>Delete…</button>
                  </>
                )}
              </li>
            )
          })}
        </ul>
        {!rows.length && <p className="muted">{all.length ? 'No archived workspaces match' : 'Nothing is archived.'}</p>}
        {rows.length > SHOWN && <p className="muted small">{rows.length - SHOWN} more: search for them.</p>}
        {ticked.length > 0 && (
          <div className="row archived-bar">
            <span className="grow small"><Icon name="check" size={12} /> {ticked.length} ticked</span>
            <button type="button" disabled={busy} onClick={() => void restore(ticked)}>Restore selected ({ticked.length})</button>
            <button type="button" className="danger" disabled={busy} onClick={() => rm(ticked)}>Delete selected ({ticked.length})…</button>
          </div>
        )}
      </div>
    </Modal>
  )
}
