// Second opinion (API 273, daemon verify.ts runSecondOpinion): another agent reads a workspace's diff, read-only, and
// lists problems, on demand: the Review tab's head, a Reader turn's card. A run is its workspace's (kept here, not in
// the button), so either place shows the one under way; its findings open in a sheet, each ticked, and Send gives the
// ticked ones to the workspace's agent (never on their own). The daemon keeps the last one (API 280, opinionLast):
// read back as either place opens, greyed once the diff changed since, the ones you sent marked
import type { PartsRead } from '../../shared/reviewParts'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { AREAS_MAX, findingsText } from '../../shared/opinion'
import type { Finding, OpinionArea } from '../../shared/opinion'
import { Modal } from './panels'
import { Icon } from './ui'

export type OpinionResult = { agent: 'claude' | 'codex'; lgtm: boolean; findings: Finding[]; empty?: true; read?: PartsRead; areas?: OpinionArea[] }
export type OpinionKept = OpinionResult & { at: number; stale: boolean; sent?: number[]; uncommitted?: true }
type Run = { busy?: true; res?: OpinionResult; err?: string; stale?: boolean; sent?: number[]; unc?: true } // unc: a kept one of the uncommitted changes
const runs = new Map<string, Run>()
const subs = new Set<() => void>()
const put = (ws: string, r: Run) => (runs.set(ws, r), subs.forEach(f => f()))
const on = (f: () => void) => (subs.add(f), () => void subs.delete(f))
const WHO = { claude: 'Claude Code', codex: 'Codex' }

// ask: the daemon's secondOpinion for this workspace; send: to its agent (none: Copy); open: a finding's file and line;
// last: the daemon's kept one (sent: mark those sent; none: an older daemon)
export function OpinionButton({ ws, areas, ask, send, to, open, small, last }: { ws: string; areas?: boolean /* U373: it takes things to check */; ask: (rest?: boolean /* R301: the files the last one left */, areas?: string[]) => Promise<OpinionResult>; send?: (text: string) => Promise<unknown>; to?: string; open?: (path: string, line?: number) => void; small?: boolean; last?: (sent?: number[]) => Promise<OpinionKept | null> }) {
  const run = useSyncExternalStore(on, () => runs.get(ws))
  // the kept one, as it was left (stale: read again each time the sheet opens); never over one under way or just asked
  const reread = (sent?: number[]) =>
    last?.(sent).then(
      k => k && !runs.get(ws)?.busy && put(ws, { res: k, stale: k.stale, sent: k.sent, ...(k.uncommitted && { unc: true as const }) }),
      () => {},
    )
  useEffect(() => void (!runs.get(ws) && reread()), [ws]) // eslint-disable-line react-hooks/exhaustive-deps
  const [shown, setShown] = useState(false)
  const [off, setOff] = useState<Set<number>>(new Set()) // the unticked ones
  const [giveErr, setGiveErr] = useState('') // a failed Send or Copy's, in the sheet
  const [naming, setNaming] = useState<string | null>(null) // U373: what to check in the next run, as typed; null: its field shut. For that run only
  const go = (rest?: boolean) => {
    const named = (rest ? '' : naming ?? '').split('\n').map(x => x.trim()).filter(Boolean)
    setNaming(null)
    setOff(new Set())
    setShown(true)
    put(ws, { busy: true })
    ask(rest, named.length ? named : undefined).then(
      res => put(ws, { res }),
      e => put(ws, { err: (e as Error).message }),
    )
  }
  const res = run?.res
  const sent = new Set(run?.sent)
  const picked = res?.findings.flatMap((f, i) => (off.has(i) ? [] : [{ f, i }])) ?? []
  const give = (how: 'send' | 'copy') => {
    const text = findingsText(WHO[res!.agent], picked.map(x => x.f))
    setGiveErr('')
    void (how === 'send' ? send!(text) : navigator.clipboard.writeText(text)).then(() => (setShown(false), how === 'send' && reread(picked.map(x => x.i))), (e: Error) => setGiveErr(e.message || `Couldn't ${how}`))
  }
  const show = () => (setGiveErr(''), setOff(new Set(run?.sent)), setShown(true), run?.res && !run.busy && reread()) // the ones sent before start unticked
  return (
    <>
      <button type="button" className={`${small ? '' : 'ghost '}opinion-btn${run?.busy ? ' ai-shimmer' : ''}${run?.stale ? ' stale' : ''}`} onClick={() => (run ? show() : (setGiveErr(''), go()))} data-tip={run?.busy ? 'Another agent reads the diff' : run?.stale ? 'Its findings, from before the diff changed' : res ? 'Its findings' : "Another agent (not this workspace's) reads the diff, read-only, and lists problems: you send the ones you pick"}>
        <Icon name="users" size={12} /> {run?.busy ? 'Asking…' : res && !res.lgtm ? `Second opinion · ${res.findings.length}` : 'Second opinion'}
      </button>
      {areas && !run && (
        <button type="button" className={`${small ? '' : 'ghost '}opinion-btn`} aria-label="Second opinion on…" data-tip="Name what it checks first, then ask" onClick={() => (setNaming(''), setShown(true))}>
          <Icon name="chevron" size={12} />
        </button>
      )}
      {shown && (run || naming !== null) && (
        <Modal title={res ? `Second opinion · ${WHO[res.agent]}` : 'Second opinion'} onClose={() => (setShown(false), setNaming(null))}>
          {!run ? null : run.busy ? (
            <p className="muted">Another agent reads the diff (no tools, nothing it can change). It takes a minute or two; you can close this.</p>
          ) : run.err ? (
            <p className="field-err">{run.err}</p>
          ) : res?.empty ? (
            <p className="muted">No changes to read.</p>
          ) : res?.lgtm ? (
            <p className={run.stale ? 'muted' : undefined}>{WHO[res.agent]} found no problem{res.read ? ' in what it read' : ''}.</p>
          ) : (
            <div className={`opinion-list${run.stale ? ' stale' : ''}`}>
              {res!.findings.map((f, i) => (
                <label key={i} className={`opinion-item sev-${f.severity}`}>
                  <input type="checkbox" checked={!off.has(i)} onChange={e => setOff(s => ((n => (e.target.checked ? n.delete(i) : n.add(i), n))(new Set(s))))} />
                  <span className="tag">{f.severity}</span>
                  {sent.has(i) && <span className="tag sent">sent</span>}
                  <span className="grow">
                    {f.file && (
                      <button type="button" className="link mono small" disabled={!open} onClick={e => (e.preventDefault(), open?.(f.file!, f.line), setShown(false))}>
                        {f.file}
                        {f.line ? `:${f.line}` : ''}
                      </button>
                    )}{' '}
                    {f.text}
                  </span>
                </label>
              ))}
            </div>
          )}
          {!run?.busy && !!res?.areas?.length && (
            <ul className="opinion-areas">
              {res.areas.map((a, i) => <li key={i}><b>{a.area}</b>: {a.says ?? <span className="warn-soft">Not verified</span>}</li>)}
            </ul>
          )}
          {naming !== null && !run?.busy && (
            <label>
              What to check, a line each ({AREAS_MAX} at most)
              <textarea autoFocus rows={3} value={naming} placeholder={'Who may delete a project\nWhat happens with no network'} onChange={e => setNaming(e.target.value.split('\n').slice(0, AREAS_MAX).join('\n'))} />
            </label>
          )}
          {run?.unc && !run.busy && <p className="muted small">It read the uncommitted changes only.</p>}
          {run?.stale && !run.busy && <p className="muted small">The diff changed since: Ask again for a fresh read.</p>}
          {giveErr && <p className="field-err">{giveErr}</p>}
          <div className="row opinion-acts">
            {!run?.busy && (
              <button type="button" onClick={() => go()}>
                {run ? 'Ask again' : 'Ask'}
              </button>
            )}
            {areas && run && !run.busy && naming === null && <button type="button" className="link" onClick={() => setNaming('')}>Name what to check</button>}
            {res?.read && ( // R301
              <span className="muted small" data-tip={res.read.left?.slice(0, 200).join('\n')}>
                It read {res.read.files} of {res.read.of} files.{' '}
                <button type="button" className="link" onClick={() => go(true)}>Read the rest</button>
              </span>
            )}
            <span className="grow" />
            {res && !res.lgtm && (
              <>
                <button type="button" disabled={!picked.length} onClick={() => give('copy')}>
                  Copy
                </button>
                {send && (
                  <button type="button" className="primary" disabled={!picked.length} onClick={() => give('send')}>
                    Send {picked.length} to {to ?? 'the agent'}
                  </button>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
