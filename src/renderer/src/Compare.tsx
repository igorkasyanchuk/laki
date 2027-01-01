// Compare (a race's page: the sidebar's ⚑ on a racing workspace, its menu, ⌘K): the workspaces one prompt went to,
// side by side: status, what Laki knows of each (V110: its Done check, its turns' time, cost and diff size, the better one
// marked where that's fair: shared/race.ts), what the agent said last, the files it changed, those only it did first, each
// with its diff; Keep this one archives the others. The facts' names stay at the left as the columns scroll
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import type { RaceFrom } from '../../daemon/raceBase'
import { tookText } from '../../shared/island'
import { type RaceFact, raceFacts, type RaceRow } from '../../shared/race'
import type { TabView, View, WorkspaceView } from '../../shared/types'
import { diffByFile, DiffRows, lineClass, NO_DIFF } from './Diff'
import { Glyph, rowGlyph } from './Glyph'
import type { Changes } from './SidePanel'
import type { SpendView } from './Spend'
import { Icon, Page, TurnTime } from './ui'
import './compare.css'

export type CompareApi = { open: (ws: string) => void; changes: (ws: string) => Promise<Changes>; from: (race: string) => Promise<RaceFrom>; keep: (winner: WorkspaceView, losers: WorkspaceView[]) => void; spend?: (ws: string) => Promise<SpendView>; check?: (ws: string) => void /* its Done check, run now */ }

export function ComparePage({ view, race, timers, api, onClose }: { view: View; race: string; timers?: boolean; api: CompareApi; onClose: () => void }) {
  const ws = view.workspaces.filter(w => w.race === race && !w.archived)
  // R306: the commit they started at; older races may differ, and then their diffs aren't of the same thing
  const [from, setFrom] = useState<RaceFrom>()
  useEffect(() => void api.from(race).then(setFrom, (e: Error) => console.warn(`race: ${e.message}`)), [race, ws.length])
  const name = (id: string) => (w => w?.name || id)(view.workspaces.find(w => w.id === id))
  const tabsOf = (w: WorkspaceView) => view.tabs.filter(t => t.workspace === w.id)
  const [got, setGot] = useState<Record<string, Got>>({}) // what each racer's column read of it
  const put = (id: string, x: Got) => setGot(g => ({ ...g, [id]: { ...g[id], ...x } }))
  // a model with no price among its chats: what the others cost isn't its cost
  const costOf = (w: WorkspaceView) => (tabsOf(w).some(t => t.usage?.unpriced?.length) ? undefined : w.cost?.usd)
  const facts = raceFacts(ws.map(w => ({ id: w.id, busy: busyOf(w, tabsOf(w)), check: w.check, time: got[w.id]?.time, cost: costOf(w), files: got[w.id]?.changes?.files })))
  return (
    <Page title={`Compare · ${ws.length} ${ws.length === 1 ? 'workspace' : 'workspaces'} on one prompt`} onClose={onClose} wide>
      {ws.length < 2 && <p className="muted">{ws.length ? 'The others are archived: this one is the race’s.' : 'Nothing left of this race.'}</p>}
      {from?.sha && (
        <p className="muted small">
          All from {from.ref} at <span className="mono">{from.sha.slice(0, 7)}</span>
          {from.ahead ? ` · ${from.ref} is ${from.ahead} commit${from.ahead === 1 ? '' : 's'} ahead now` : ''}
        </p>
      )}
      {from?.each && (
        <p className="warn small">
          They started from different commits of {from.ref}: {from.each.map(x => `${name(x.ws)} at ${x.sha.slice(0, 7)}`).join(', ')}. What one has over another may be {from.ref}’s, not its agent’s.
        </p>
      )}
      <div className="compare">
        {ws.length > 0 && (
          <div className="compare-labels muted small" aria-hidden="true">
            {ROWS.map(([k, label]) => <span key={k} className={`at-${k}`}>{label}</span>)}
          </div>
        )}
        {ws.map(w => (
          <Racer key={w.id} w={w} tabs={tabsOf(w)} timers={timers} api={api} rest={ws.filter(x => x !== w)} fact={facts.of.get(w.id)!} best={k => facts.best[k] === w.id} changes={got[w.id]?.changes} onGot={put} />
        ))}
      </div>
    </Page>
  )
}
type Got = { changes?: Changes; time?: number /* ms */ }
const busyOf = (w: WorkspaceView, tabs: TabView[]) => !!w.setup || tabs.some(t => t.status === 'running')
const ROWS = [['check', 'Check'], ['time', 'Time'], ['cost', 'Cost'], ['size', 'Changes']] as const
const WHY: Record<RaceRow, string> = { check: 'The only one whose check passed', time: 'The least time', cost: 'The least cost' }
const usd = (n: number) => `$${n.toFixed(n < 0.1 ? 3 : 2)}`

function Racer({ w, tabs, timers, api, rest, fact: f, best, changes, onGot }: { w: WorkspaceView; tabs: TabView[]; timers?: boolean; api: CompareApi; rest: WorkspaceView[]; fact: RaceFact; best: (k: RaceRow) => boolean; changes?: Changes; onGot: (id: string, x: Got) => void }) {
  const agent = tabs.find(t => t.kind === 'agent')
  const stat = JSON.stringify(w.stat ?? null)
  const busy = busyOf(w, tabs)
  // its changes again whenever its diff size moves (the daemon's 10 s scan), its turns' time as one ends
  useEffect(() => void api.changes(w.id).then(changes => onGot(w.id, { changes }), () => onGot(w.id, { changes: { base: '', files: [], diff: '' } })), [w.id, stat])
  useEffect(() => void (busy || w.host || !api.spend || api.spend(w.id).then(r => onGot(w.id, { time: r.time && r.time.s * 1000 }), (e: Error) => console.debug(`race: ${w.id}'s time: ${e.message}`))), [w.id, busy])
  const [open, setOpen] = useState<string>()
  const diffs = useMemo(() => (open && changes ? diffByFile(changes.diff) : undefined), [!!open, changes])
  const only = new Set(f.onlyHere)
  const files = changes && [...changes.files].sort((a, b) => Number(only.has(b.path)) - Number(only.has(a.path)))
  const row = (k: (typeof ROWS)[number], says: ReactNode, cls = '') => (
    <div key={k[0]} className={`compare-fact at-${k[0]} ${cls}`}>
      <span className="num-sr">{k[1]}: </span>
      {says}
      {k[0] !== 'size' && best(k[0]) && <span className="compare-best" role="img" aria-label={WHY[k[0]]} data-tip={WHY[k[0]]}><Icon name="check" size={12} /></span>}
    </div>
  )
  const check = { passed: 'Passed', failed: f.failed ? `${f.failed} failed` : 'Failed', running: 'Checking…', none: 'None' }[f.check]
  return (
    <section className="compare-col" aria-label={w.name || w.id}>
      <div>
        <div className="compare-head">
          <Glyph s={w.setup ? 'running' : rowGlyph(tabs)} />
          <b>{agent?.profile || agent?.preset || w.name || w.id}</b>
          <span className="spacer" />
          {timers && <TurnTime tabs={tabs} />}
        </div>
        <div className="muted small">
          {w.name || w.id} · {w.branch}
        </div>
      </div>
      {row(ROWS[0], <>{check}{f.check === 'none' && agent && api.check && <button type="button" className="link small" onClick={() => api.check!(w.id)}>Check now</button>}</>, f.check === 'passed' ? 'add' : f.check === 'failed' ? 'del' : f.check === 'none' ? 'muted' : '')}
      {row(ROWS[1], tookText(f.time) || '—')}
      {row(ROWS[2], f.cost === undefined ? '—' : usd(f.cost))}
      {row(ROWS[3], f.files === undefined ? 'Reading…' : <><span className="add">+{f.add}</span><span className="del">−{f.del}</span><span className="muted">in {f.files} {f.files === 1 ? 'file' : 'files'}{w.stat?.dirty ? `, ${w.stat.dirty} not committed` : ''}</span></>)}
      <div className="compare-last">{agent?.last || <span className="muted">Nothing said yet.</span>}</div>
      <div className="compare-files">
        {!files && <span className="muted small">Reading its changes…</span>}
        {files?.length === 0 && <span className="muted small">No changes yet.</span>}
        {files?.map((x, i) => (
          <div key={x.path}>
            {only.size > 0 && (i === 0 || i === only.size) && <div className="muted small">{i < only.size ? 'Only here' : 'In another too'}</div>}
            <button type="button" className="compare-file" aria-expanded={open === x.path} data-tip={x.path} onClick={() => setOpen(open === x.path ? undefined : x.path)}>
              <span className="mono">{x.path}</span>
              <span className="spacer" />
              <span className="add">+{x.add ?? 0}</span>
              <span className="del">−{x.del ?? 0}</span>
            </button>
            {open === x.path && <div className="sp-diff"><DiffRows fd={diffs?.get(x.path) ?? NO_DIFF} split={false} cls={l => lineClass(l)} row={() => ({})} head={l => l.text} /></div>}
          </div>
        ))}
      </div>
      <div className="row">
        <button onClick={() => api.open(w.id)}>Open</button>
        <span className="spacer" />
        {rest.length > 0 && (
          <button className="primary" onClick={() => api.keep(w, rest)}>
            Keep this one
          </button>
        )}
      </div>
    </section>
  )
}
