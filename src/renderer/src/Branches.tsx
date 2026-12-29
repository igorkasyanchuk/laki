// F279: every session's branch against its base, fetched as it opens (wsOverview), and Update all: a clean one merged by
// Laki, an agent asked only where it conflicts, the rest left with why (shared/branches.ts bulkDo). Nothing is pushed
import { useEffect, useMemo, useState } from 'react'
import { branchIs, type BranchOnly, type Bulked, bulkDo, bulkUpdate, type Overview } from '../../shared/branches'
import { api } from './api'
import { Modal } from './panels'
import { Icon } from './ui'
import './drafts.css'

const SHOW: [BranchOnly | 'all', string][] = [['behind', 'Behind'], ['conflict', 'In conflict'], ['dirty', 'Not committed'], ['all', 'All']]
const DID = { merged: ['check', 'Merged'], asked: ['agent', 'Its agent is asked'], skipped: ['minus', 'Skipped'], failed: ['alertCircle', 'Not updated'] } as const

export function Branches({ onClose }: { onClose: () => void }) {
  const [o, setO] = useState<Overview>()
  const [err, setErr] = useState('')
  const [show, setShow] = useState<BranchOnly | 'all'>('behind')
  const [off, setOff] = useState<string[]>([]) // unticked
  const [did, setDid] = useState<Bulked[]>()
  const [busy, setBusy] = useState(false)
  useEffect(() => void api.call('wsOverview', {}).then(setO, e => setErr((e as Error).message)), [])
  const rows = useMemo(() => (o?.rows ?? []).filter(r => branchIs(r, show === 'all' ? undefined : show)), [o, show])
  const go = api.answerOnly ? [] : rows.filter(r => bulkDo(r).do !== 'skip' && !off.includes(r.ws)) // a phone that only answers: to look at
  const asks = go.filter(r => bulkDo(r).do === 'ask').length
  const update = async () => {
    setBusy(true), setDid([])
    await bulkUpdate((m, p) => api.call(m, p), go, r => setDid(l => [...(l ?? []), r]))
    setBusy(false)
  }
  return (
    <Modal title="Branches behind their base" onClose={onClose}>
      <div className="drafts branches">
        <div className="row">
          <span className="seg" role="group" aria-label="Which branches to show">
            {SHOW.map(([k, words]) => (
              <button type="button" key={k} className={show === k ? 'on' : ''} aria-pressed={show === k} disabled={!!did} onClick={() => setShow(k)}>{words}{o && ` ${o.rows.filter(r => branchIs(r, k === 'all' ? undefined : k)).length}`}</button>
            ))}
          </span>
        </div>
        {err ? <p className="err">{err}</p> : !o ? <p className="muted">Fetching each repository…</p> : !rows.length && <p className="muted">{show === 'behind' ? 'Every branch has its whole base.' : 'None.'}</p>}
        {rows.map(r => {
          const plan = bulkDo(r)
          const done = did?.find(d => d.ws === r.ws)
          return (
            <label key={r.ws} className="draft-row">
              {done ? <Icon name={DID[done.did][0]} size={14} /> : <input type="checkbox" disabled={plan.do === 'skip' || !!did} checked={plan.do !== 'skip' && !off.includes(r.ws)} onChange={e => setOff(l => (e.target.checked ? l.filter(x => x !== r.ws) : [...l, r.ws]))} />}
              <span className="grow">
                <span>{r.name}</span> <span className="muted small">{[r.behind ? `↓${r.behind}` : '', r.ahead ? `↑${r.ahead}` : '', r.pr && `#${r.pr.number}`].filter(Boolean).join(' ')}</span>
                <span className="muted small branch-why" data-tip={r.conflicts?.join('\n')}>{done ? `${DID[done.did][1]}: ${done.why}` : plan.do === 'skip' ? `Skipped: ${plan.why}` : plan.why}</span>
              </span>
            </label>
          )
        })}
        <div className="row">
          <span className="muted small grow">{did ? (busy ? `${did.length} of ${go.length}…` : 'Nothing was pushed.') : go.length ? `${go.length - asks} merged by Laki${asks ? `, ${asks} agent${asks === 1 ? '' : 's'} asked` : ''} · nothing is pushed` : ''}</span>
          {did && !busy ? <button type="button" className="btn" onClick={onClose}>Close</button> : <button type="button" className="btn primary" disabled={!go.length || busy} onClick={() => void update()}>{go.length ? `Update all (${go.length})` : 'Update all'}</button>}
        </div>
      </div>
    </Modal>
  )
}
