// F17: a paused rebase's, merge's, cherry-pick's or revert's conflicts resolved by hand (the status bar's ⚠, the card
// over the agent's prompt, ⌘K): its conflicted files, each place with Mine, Theirs, Both, Edit, or that one to the
// agent; a file with every place picked is written and git added (daemon conflicts.ts), and Continue goes on once none
// is left. Mine is always your branch, in a rebase too
import { useEffect, useMemo, useRef, useState } from 'react'
import type { GitOp } from '../../shared/types'
import { conflictDrafts, type ConflictFile as File, editTyped, parseConflict, type Place, placesIn, type Take, takeParts, takeText } from '../../shared/conflict'
import { opLeft, opWords } from '../../shared/nextStep'
import type { AppCtx } from './appCtx'
import { hiddenChips, localStore } from './Diff'
import { highlight } from './highlight'
import { Modal } from './panels'
import { markTokens, pairSides, type SideLine } from './text'
import { Icon, useRoving } from './ui'
import './conflicts.css'

const WHOLE = { gone: 'One side deleted this file, the other changed it.', binary: 'Not text: one side whole.', big: 'Over 512 KB: one side whole, or edit it in your editor.', markers: 'Its conflict markers can’t be read for sure: one side whole, or edit it in your editor.' }
const NEAR = 3 // lines shown around a place

export function Conflicts({ app, ws: id, onClose }: { app: AppCtx; ws: string; onClose: () => void }) {
  const { call, gitOpAct, toast, view } = app
  const ws = view.workspaces.find(w => w.id === id)
  const op = ws?.gitOp
  const [gone, setGone] = useState<string[]>([]) // resolved here: out of the list before the view says so
  const [path, setPath] = useState('')
  const [n, setN] = useState(0) // read again
  const [count, setCount] = useState<Record<string, number>>({}) // U86: places left in each file read so far, on its tab
  const left = (op?.conflicts ?? []).filter(p => !gone.includes(p))
  const at = left.includes(path) ? path : (left[0] ?? '')
  const tabs = useRoving(left.length, left.indexOf(at), i => setPath(left[i])) // U70: arrows, Home and End, as a tablist's
  useEffect(() => (setGone([]), setCount({})), [op?.conflicts.join('\0')]) // a new stop: its files read again, their counts too
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (op || !ws) return
    const t = setTimeout(() => drafts.drop(id), 30_000) // aborted or done: nothing to come back to. Not at once: a daemon just started hasn't looked yet
    return () => clearTimeout(t)
  }, [!op, !ws, id])
  // R52: the ones resolved already, each with Reopen; its picks come back with it (drafts, kept till the whole is over)
  const done = (op?.resolved ?? []).filter(p => !left.includes(p))
  const reopen = (p: string) => (setBusy(true), void call('conflictReopen', { ws: id, path: p }).then(() => (setGone(g => g.filter(x => x !== p)), setPath(p), setN(x => x + 1)), (e: Error) => toast(e.message)).finally(() => setBusy(false)))
  // a rebase may stop again on the same file: read as new
  const go = () => (setBusy(true), void gitOpAct(ws!, 'continue').finally(() => (setBusy(false), setGone([]), setCount({}), setN(x => x + 1))))
  return (
    <Modal title={op ? `${opWords(op)}: ${left.length ? opLeft({ ...op, conflicts: left }) : 'no conflicts left'}` : 'Conflicts'} onClose={onClose} wide className="cf">
      {!op && <p className="muted">Nothing is paused here any more.</p>}
      {left.length > 1 && (
        <div className="cf-files" role="tablist" aria-label="Conflicted files" onKeyDown={tabs.onKeyDown}>
          {left.map((p, i) => (
            <button type="button" role="tab" key={p} aria-selected={p === at} tabIndex={tabs.tabIndex(i)} className={`cf-file mono small ${p === at ? 'on' : ''}`} onClick={() => setPath(p)}>
              {p}
              {count[p] !== undefined && <span className="cf-left"> · {count[p]} left</span>}
            </button>
          ))}
        </div>
      )}
      {op && at && <ConflictFile key={`${at}#${n}`} ws={id} path={at} op={op} call={call} again={() => setN(x => x + 1)} done={() => setGone(g => [...g, at])} toast={toast} left={k => setCount(c => (c[at] === k ? c : { ...c, [at]: k }))} />}
      {op && !left.length && <p>Every conflict is resolved. Continue finishes the {op.kind}{op.kind === 'rebase' && ', or stops at the next commit that conflicts'}.</p>}
      {op && done.length > 0 && (
        <ul className="cf-resolved" aria-label="Resolved files">
          {done.map(p => (
            <li key={p} className="small">
              <Icon name="check" size={12} /> <span className="mono">{p}</span>
              <button type="button" className="link small" disabled={busy} aria-label={`Reopen ${p}`} data-tip="Puts its conflict back: the other files stay as they are" onClick={() => reopen(p)}>
                Reopen
              </button>
            </li>
          ))}
        </ul>
      )}
      {op && (
        <div className="row">
          <button type="button" className="primary" disabled={busy || left.length > 0} onClick={go}>
            Continue
          </button>
          {left.length > 0 && <span className="muted small">{left.length} file{left.length === 1 ? '' : 's'} left</span>}
          <span className="grow" />
          <button type="button" className="link" onClick={() => void gitOpAct(ws!, 'abort')}>
            Abort…
          </button>
        </div>
      )}
    </Modal>
  )
}

// R51: each file's picks and Edit's text till it's saved: another tab, the sheet closed (Esc, ×) or a reload keeps them
const drafts = conflictDrafts({ read: () => localStore('laki.conflicts'), write: s => void localStore('laki.conflicts', s) })
function ConflictFile({ ws, path, op, call, again, done, toast, left }: { ws: string; path: string; op: GitOp; call: AppCtx['call']; again: () => void; done: () => void; toast: AppCtx['toast']; left: (n: number) => void }) {
  const [f, setF] = useState<File | null>(null)
  const [err, setErr] = useState('')
  const [takes, setTakes] = useState<(Take | undefined)[]>([])
  const [sent, setSent] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [before, setBefore] = useState(false) // its picks came back from an earlier look
  useEffect(() => {
    let on = true
    call<File>('conflictRead', { ws, path }).then(r => on && (setF(r), (t => t && (setTakes(t), setBefore(true)))(drafts.get(ws, path, r.was))), (e: Error) => on && setErr(e.message))
    return () => void (on = false)
  }, [ws, path])
  const take = (f2: (x: (Take | undefined)[]) => (Take | undefined)[]) => setTakes(x => (n => (drafts.set(ws, path, { was: f!.was, takes: n }), n))(f2(x)))
  const parts = useMemo(() => (f?.text === undefined ? undefined : parseConflict(f.text, f.swap, f.own)), [f])
  const open = parts ? placesIn(parts).filter((_, i) => !takes[i]).length : undefined
  useEffect(() => void (open !== undefined && left(open)), [open])
  const alive = useRef(true) // U86: still drawn (an Undo after another file's tab: its draft instead)
  useEffect(() => ((alive.current = true), () => void (alive.current = false)), [])
  if (!f) return err ? <Failed err={err} again={again} /> : <p className="muted">Loading…</p>
  const places = parts ? placesIn(parts) : []
  const apply = (o: { text?: string; side?: 'mine' | 'theirs' }) => (setBusy(true), setErr(''), void call('conflictApply', { ws, path, was: f.was, ...o }).then(done, (e: Error) => (setErr(e.message), setBusy(false))))
  const pick = (i: number, t?: Take) => take(x => Object.assign([...x], { [i]: t }))
  // U86: Edit's Undo, maybe after another file's tab was opened: this one gone, its draft takes it
  const undo = (i: number, t: Take) => (alive.current ? pick(i, t) : f && drafts.set(ws, path, { was: f.was, takes: Object.assign([...(drafts.get(ws, path, f.was) ?? [])], { [i]: t }) }))
  const send = (p: Place) => void call('conflictAsk', { ws, path, line: p.line }).then(() => (setSent(s => [...s, p.line]), toast('Its agent has this one: read the file again once it is done')), (e: Error) => setErr(e.message))
  let i = -1
  return (
    <>
      <div className="small">
        <span className="mono">{path}</span> · <b>Mine</b> is {f.labels.mine}, <b>Theirs</b> is {f.labels.theirs}
      </div>
      {before && takes.some(Boolean) && (
        <div className="small muted">
          Kept from before.{' '}
          <button type="button" className="link small" onClick={() => (take(() => []), setBefore(false))}>
            Start over
          </button>
        </div>
      )}
      {f.lock && <div className="small warn">A lock file: take one side, then let your package manager write it again (its install command) before you go on.</div>}
      {f.whole ? (
        <div className="cf-place">
          <p className="small">{WHOLE[f.whole]}</p>
          <div className="row">
            {(['mine', 'theirs'] as const).map(s => (
              <button type="button" key={s} disabled={busy} className={f[s] ? '' : 'danger'} onClick={() => apply({ side: s })}>
                {f[s] ? `Keep ${s === 'mine' ? 'mine' : 'theirs'}` : `Delete it, as ${s === 'mine' ? 'mine' : 'theirs'} did`}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="cf-places">
          {parts!.map((p, k) => {
            if (typeof p === 'string') return <Around key={k} text={p} first={k === 0} last={k === parts!.length - 1} />
            const n = ++i
            return <PlaceCard key={k} p={p} path={path} take={takes[n]} pick={t => pick(n, t)} undo={t => undo(n, t)} sent={sent.includes(p.line)} send={() => send(p)} what={op.kind} toast={toast} />
          })}
          {!places.length && <p className="small">No conflict markers are left in it.</p>}
        </div>
      )}
      {err && <Failed err={err} again={again} />}
      {!f.whole && (
        <div className="row">
          <button type="button" className={open ? undefined : 'primary'} disabled={busy || !!open} onClick={() => apply({ text: takeParts(parts!, takes)! })}>
            {open ? `${open} of ${places.length} to pick` : 'Save and mark resolved'}
          </button>
          {places.length > 1 && !!open && (['mine', 'theirs'] as const).map(s => (
            <button type="button" key={s} className="link small" onClick={() => take(x => places.map((_, j) => x[j] ?? s))}>
              {s === 'mine' ? 'Mine' : 'Theirs'} for the rest
            </button>
          ))}
        </div>
      )}
    </>
  )
}

const Failed = ({ err, again }: { err: string; again: () => void }) => (
  <div className="err small" role="alert">
    {err}{' '}
    <button type="button" className="link small" onClick={again}>
      Read again
    </button>
  </div>
)
// the lines between two places: the nearest few of each end
function Around({ text, first, last }: { text: string; first: boolean; last: boolean }) {
  const ls = text.replace(/\r?\n$/, '').split(/\r?\n/)
  const cut = ls.length > (first || last ? NEAR : 2 * NEAR + 1)
  return <pre className="cf-near muted">{(cut ? [...(first ? [] : ls.slice(0, NEAR)), '…', ...(last ? [] : ls.slice(-NEAR))] : ls).join('\n')}</pre>
}
// its lines as code, each in the file's colors, the words that differ from the other side's marked; a character you
// wouldn't see as its code (S46)
function Code({ path, lines, max, diff }: { path: string; lines: SideLine[]; max?: number; diff?: boolean /* a side: the lines the other hasn't, tinted */ }) {
  const toks = useMemo(() => highlight(path, lines.map(l => l.text).join('\n')), [path, lines])
  return (
    <>
      {lines.slice(0, max).map((l, i) => (
        <div key={i} className={diff && !l.same ? 'cf-diff' : undefined}>
          {hiddenChips(l.text) ?? (l.text ? markTokens(toks[i] ?? [], l.words).map(([c, t, on], k) => (on ? <mark key={k} className={`wd wd-add ${c}`}>{t}</mark> : <span key={k} className={c || undefined}>{t}</span>)) : ' ')}
        </div>
      ))}
      {max !== undefined && lines.length > max && <div className="muted">{`… ${lines.length - max} more line${lines.length - max === 1 ? '' : 's'}`}</div>}
    </>
  )
}
const plain = (t: string): SideLine[] => (t ? t.replace(/\r?\n$/, '').split(/\r?\n/).map(text => ({ text })) : [])
const RESULT = 8 // lines of the result shown
function PlaceCard({ p, path, take, pick, undo, sent, send, what, toast }: { p: Place; path: string; take?: Take; pick: (t?: Take) => void; undo: (t: Take) => void; sent: boolean; send: () => void; what: string; toast: AppCtx['toast'] }) {
  const edit = typeof take === 'object'
  const sides = useMemo(() => pairSides(p.mine, p.theirs), [p])
  const result = useMemo(() => (take === 'both' || typeof take === 'object' ? plain(takeText(p, take)) : undefined), [p, take])
  const [before, setBefore] = useState(false)
  const was = useMemo(() => plain(p.base ?? ''), [p])
  const side = (s: 'mine' | 'theirs', says: string) => (
    <figure className={`cf-side ${take === s || take === 'both' ? 'on' : ''}`}>
      <figcaption className="small muted">{says}</figcaption>
      <pre>{p[s] ? <Code path={path} lines={sides[s]} diff /> : <i className="muted">nothing: deleted here</i>}</pre>
    </figure>
  )
  return (
    <section className={`cf-place ${take ? 'done' : ''}`} aria-label={`The conflict at line ${p.line}`}>
      {before && (
        <figure className="cf-side">
          <figcaption className="small muted">Before both changes</figcaption>
          <pre>{was.length ? <Code path={path} lines={was} /> : <i className="muted">nothing: both added it</i>}</pre>
        </figure>
      )}
      {edit ? (
        <textarea className="mono" aria-label="The text to keep" spellCheck={false} autoFocus value={take.text} rows={Math.min(20, take.text.split('\n').length + 1)} onChange={e => pick({ text: e.target.value })} />
      ) : (
        <div className="cf-two">
          {side('mine', 'Mine')}
          {side('theirs', 'Theirs')}
        </div>
      )}
      {result && (
        <figure className="cf-side cf-result">
          <figcaption className="small muted">Result</figcaption>
          <pre>{result.length ? <Code path={path} lines={result} max={RESULT} /> : <i className="muted">nothing: the lines go</i>}</pre>
        </figure>
      )}
      <div className="row">
        <span className="seg" role="group" aria-label="What to keep">
          {([['mine', 'Mine'], ['theirs', 'Theirs'], ['both', 'Both']] as const).map(([k, words]) => (
            <button type="button" key={k} className={take === k ? 'on' : ''} aria-pressed={take === k} onClick={() => pick(take === k ? undefined : k)}>
              {words}
            </button>
          ))}
          <button type="button" className={edit ? 'on' : ''} aria-pressed={edit} onClick={() => (edit ? (pick(undefined), editTyped(p, take) && toast('Your edit is cleared', () => undo(take!), 'Undo')) : pick({ text: takeText(p, take ?? 'both') }))}>
            Edit
          </button>
        </span>
        {p.base !== undefined && (
          <button type="button" className="link small" aria-pressed={before} onClick={() => setBefore(x => !x)}>
            {before ? 'Hide before' : 'Before'}
          </button>
        )}
        <span className="grow" />
        <button type="button" className="link small" disabled={sent} data-tip={`Asks this workspace's agent to resolve this one alone; the ${what} stays paused`} onClick={send}>
          <Icon name="agent" size={12} /> {sent ? 'Sent to the agent' : 'Send this one to agent'}
        </button>
      </div>
    </section>
  )
}
