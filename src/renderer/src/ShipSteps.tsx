// V106: the Ship sheet while its ship runs: four steps, the terminal a click away; how it ended: the PR, or what failed
import { useEffect, useRef, useState } from 'react'
import { shipFixPrompt, type ShipRun, shipRows } from '../../shared/shipSteps'
import { lockIn } from '../../shared/gitLocked'
import { openExternal } from './api'
import { Glyph } from './Glyph'
import { Icon } from './ui'
import { prNo } from './text'

const CLOSES = 6000 // went well: it closes by itself, not under the mouse
export function ShipSteps({ ws, run, lab, onAgent, onShow, onBack, onClose }: { ws: string; run?: ShipRun /* none yet: asked for */; lab?: boolean; onAgent?: (text: string) => Promise<unknown> /* U351: to the workspace's agent (none: no button); sent: the sheet closes */; onShow: () => void; onBack: () => void; onClose: () => void }) {
  const over = useRef(false)
  const ok = run?.end === 'ok'
  const [sending, setSending] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)), (e: Error) => setErr(`Not copied: ${e.message}`))
  useEffect(() => {
    if (!ok) return
    const t = setInterval(() => over.current || onClose(), CLOSES)
    return () => clearInterval(t)
  }, [ok])
  return (
    <div className="ship-run" onMouseEnter={() => (over.current = true)} onMouseLeave={() => (over.current = false)}>
      <ol className="ship-steps" aria-live="polite">
        {shipRows(run ?? { steps: ['hooks', 'commit', 'push', 'pr'], step: 'hooks' }, lab).map(r => (
          <li key={r.step} data-state={r.state} aria-current={r.state === 'now' ? 'step' : undefined}>
            {r.state === 'now' ? <Glyph s="running" /> : <Icon name={r.state === 'done' ? 'checkCircle' : r.state === 'failed' ? 'alertCircle' : 'minus'} size={13} />}
            {r.name}
            {r.state === 'failed' && ' failed'}
          </li>
        ))}
      </ol>
      {run?.end === 'failed' && run.said && <pre className="ship-said">{run.said}</pre>}
      <div className="ship-run-foot">
        {ok && <span>{run.pr ? prNo({ number: run.pr.number, ...(lab && { forge: 'gitlab' as const }) }) : run.steps.includes('push') ? 'Pushed' : 'Committed'}</span>}
        {ok && run.pr && <button type="button" className="primary" onClick={() => (openExternal(run.pr!.url), onClose())}>Open</button>}
        {ok && run.pr && <button type="button" onClick={() => copy(run.pr!.url)}>{copied ? 'Copied' : 'Copy link'}</button>}
        {err && <span className="warn small">{err}</span>}
        {run?.end === 'failed' && onAgent && (
          <button type="button" className="primary" disabled={sending} onClick={() => (setSending(true), setErr(''), void onAgent(shipFixPrompt(run, lab)).catch((e: Error) => (setErr(e.message), setSending(false))))}>
            Send to agent
          </button>
        )}
        {run?.end === 'failed' && lockIn(run.said ?? '') && <button type="button" className="primary" onClick={() => void import('./GitLock').then(m => m.lockAsk(ws, run.said!)).then(y => y && onBack(), (e: Error) => setErr(e.message))}>Look at the lock</button>}
        {run?.end === 'failed' && <button type="button" className={onAgent ? undefined : 'primary'} onClick={onBack}>Back to the form</button>}
        {run?.end === 'failed' && run.said && <button type="button" onClick={() => copy(run.said!)}>{copied ? 'Copied' : 'Copy'}</button>}
        <button type="button" onClick={onShow}>Show output</button>
      </div>
    </div>
  )
}
