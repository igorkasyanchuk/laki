// the Workflows page's Runs: a row each, live ones first; W120: what each is about (its PR or issue), found by #412,
// acme/web#412, its title, the run's task or its workflow's name
import { useState } from 'react'
import { subjectMatch, subjectWords } from '../../shared/flowSubject'
import { ago } from '../../shared/widget'
import { type FlowView, leftWords } from '../../shared/workflow'
import { openExternal } from './api'
import { IconButton, type MenuItem, type useMenu } from './ui'
import { atEnd, ended, statusWords } from './Workflows'

const RUNS_SHOWN = 12
type P = { openMenu: ReturnType<typeof useMenu>[1]; flows: FlowView[]; failed: number; open: (id: string) => void; again: (id: string) => unknown; waitEnd: (id: string, act: 'continue' | 'cancel') => unknown; removeRun: (r: FlowView) => unknown }
export function WorkflowRuns({ openMenu, flows, failed, open, again, waitEnd, removeRun }: P) {
  const [allRuns, setAllRuns] = useState(false)
  const [q, setQ] = useState('')
  const w = q.trim().toLowerCase()
  const found = w ? flows.filter(r => subjectMatch(r.subject, w) || (!w.includes('#') && `${r.task}\n${r.name}`.toLowerCase().includes(w))) : flows
  return (
    <section>
      <div className="sched-head">
        <h3>Runs</h3>
        {flows.length > 0 && (
          <span className="muted small">
            {flows.length}
            {failed > 0 && <span className="sched-failed"> · {failed} failed</span>}
          </span>
        )}
      </div>
      {(flows.length > 4 || !!q) && (
        <div className="row wf-filter">
          <input type="search" className="list-filter" value={q} placeholder="Filter: #412, a title, a workflow" aria-label="Filter runs: a pull request or an issue by #number, a title, a workflow" onChange={e => setQ(e.target.value)} />
        </div>
      )}
      {!!w && !found.length && <p className="muted small">No run matches.</p>}
      {!flows.length ? (
        <p className="muted small">None yet: open a workflow and Run it.</p>
      ) : (
        <div className="sched-list">
          {(allRuns ? found : found.slice(0, RUNS_SHOWN)).map(r => (
            <div key={r.id} className="sched-run live wf-run-row" data-status={r.status} role="button" tabIndex={0} onClick={() => open(r.id)} onKeyDown={e => e.target === e.currentTarget && e.key === 'Enter' && open(r.id)}>
              <span className="wf-status-dot" />
              <b>{r.task || r.name}</b>
              {r.subject && (
                <button type="button" className="tag wf-subject" data-tip={`${r.subject.repo}#${r.subject.number}${r.subject.title ? `: ${r.subject.title}` : ''} · click: open it`} onClick={e => (e.stopPropagation(), openExternal(r.subject!.url))}>
                  {subjectWords(r.subject)}
                </button>
              )}
              <span className="muted">
                {r.name}{r.sim ? ' (simulated)' : ''}{r.fromBot ? ` · by ${r.fromBot.name}` : ''} · {r.status === 'waiting' && r.wait?.kind === 'ask' && r.wait.until ? `waits for you · ${leftWords(r.wait.until - Date.now())} left` : statusWords(r)}
                {!ended(r) && r.block ? ` · ${atEnd(r) ? 'the end' : r.block}` : ''}
              </span>
              <span className="sched-run-at">{ago(r.ended ?? r.started)}</span>
              <span className="sched-acts" onClick={e => e.stopPropagation()}>
                <IconButton
                  icon="more"
                  title="More: run again, delete"
                  onClick={e =>
                    openMenu(e, [
                      ...(ended(r) ? [{ label: 'Run again', sub: 'Its task and inputs, the workflow as it is now', icon: 'refresh', run: () => void again(r.id) } as MenuItem, null] : []),
                      ...(r.status === 'waiting' && r.wait?.kind === 'timer' ? [{ label: 'Continue now', sub: 'It goes on at once, not at its time', icon: 'run', run: () => void waitEnd(r.id, 'continue') } as MenuItem, { label: 'Cancel', sub: 'Stops the run', icon: 'stop', run: () => void waitEnd(r.id, 'cancel') } as MenuItem, null] : []),
                      { label: 'Delete…', icon: 'trash', danger: true, run: () => void removeRun(r) },
                    ])
                  }
                />
              </span>
            </div>
          ))}
        </div>
      )}
      {found.length > RUNS_SHOWN && (
        <button type="button" className="link small sched-more" onClick={() => setAllRuns(a => !a)}>
          {allRuns ? 'Show fewer' : `Show all ${found.length}`}
        </button>
      )}
    </section>
  )
}
