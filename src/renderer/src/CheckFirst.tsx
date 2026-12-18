// Scheduled tasks' Check first (an agent's, a workflow's or a bot's task): its script, Test check (scheduleTestCheck: run
// now, nothing started or logged) and what a run would do with its answer: run, skip, fail
import { useEffect, useRef, useState } from 'react'
import { Icon } from './ui'

export type CheckTest = { would: 'run' | 'skip' | 'fail'; code?: number | 'timeout'; out: string; err?: string; why?: string }
const WOULD = { run: 'Would run', skip: 'Would skip', fail: 'Failed' } as const
const codeSays = (c?: number | 'timeout') => (c === undefined ? '' : c === 'timeout' ? 'Over 60 s · ' : `Exit ${c} · `)

export function CheckFirst({ id, project, check, prompt, kind, set, test, onTrust }: { id?: string; project: string; check: string; prompt: string; kind: 'agent' | 'workflow' | 'bot'; set: (o: { check?: string; prompt?: string }) => void; test?: (o: { id?: string; project: string; check: string }) => Promise<CheckTest>; onTrust?: () => void }) {
  const [tried, setTried] = useState<'busy' | CheckTest>()
  const [copied, setCopied] = useState(false)
  const n = useRef(0) // an answer for a script changed since isn't shown
  useEffect(() => (n.current++, setTried(undefined)), [check, project, id])
  const go = () => {
    const mine = ++n.current
    const said = (v: CheckTest) => mine === n.current && setTried(v)
    setTried('busy')
    test!({ id, project, check }).then(said, e => said({ would: 'fail', out: '', why: (e as Error).message }))
  }
  const typed = !!check.trim()
  const said = tried && tried !== 'busy' ? tried : undefined
  return (
    <section className="sched-field">
      <h4>Check first</h4>
      <div className="nw-chips">
        <span className="nw-chip sched-when">
          <Icon name="terminal" />
          <input className="nw-chip-input mono" data-field="check" value={check} aria-label="Check first" placeholder={'A script (optional): gh pr list --search "review-requested:@me"'} spellCheck={false} onChange={e => set({ check: e.target.value })} />
          {typed && test && (
            <button type="button" className="link small" disabled={tried === 'busy'} data-tip="Run it now in the project's folder: nothing starts, nothing is logged" onClick={go}>
              {tried === 'busy' ? 'Testing…' : 'Test check'}
            </button>
          )}
        </span>
      </div>
      {said && (
        <>
          <div className={said.would === 'fail' ? 'field-err' : 'schedule-preview'} role="status">
            <Icon name={said.would === 'run' ? 'check' : said.would === 'skip' ? 'minus' : 'alertCircle'} /> {codeSays(said.code)}{WOULD[said.would]}{said.would !== 'run' && said.why ? `: ${said.why}` : ''}
            {/trust it first/.test(said.why ?? '') && onTrust && <button type="button" className="link small" onClick={onTrust}>Look at it…</button>}
          </div>
          {(said.out || said.err) && <pre className="sched-out">{[said.out, said.would === 'fail' && said.err].filter(Boolean).join('\n')}</pre>}
        </>
      )}
      {typed && (
        <div className="schedule-preview muted">
          <span>
            What it prints is <code>{'{{check.output}}'}</code> in {kind === 'workflow' ? 'the workflow’s blocks (or {{check_output}}): ' : kind === 'bot' ? 'what the bot is asked' : 'the prompt'}
            {kind === 'workflow' && <button type="button" className="link small" data-tip="Copies it: paste it into a block's prompt" onClick={() => void navigator.clipboard.writeText('{{check.output}}').then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy'}</button>}
            {prompt.includes('{{check.output}}') || kind === 'workflow' ? '' : <> (it isn't there yet: <button type="button" className="link small" onClick={() => set({ prompt: `${prompt.trimEnd()}${prompt.trim() ? '\n\n' : ''}{{check.output}}` })}>Add it</button>)</>}. Nothing printed, or exit 78: {kind === 'workflow' ? 'no run' : kind === 'bot' ? 'the bot isn’t woken' : 'no agent starts'}.
          </span>
        </div>
      )}
    </section>
  )
}
