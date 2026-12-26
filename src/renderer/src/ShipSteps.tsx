// V106: the Ship sheet while its ship runs: four steps, the terminal a click away; how it ended: the PR, or what failed
import { useEffect, useRef } from 'react'
import { type ShipRun, shipRows } from '../../shared/shipSteps'
import { openExternal } from './api'
import { Glyph } from './Glyph'
import { Icon } from './ui'
import { prNo } from './text'

const CLOSES = 6000 // went well: it closes by itself, not under the mouse
export function ShipSteps({ run, lab, onShow, onBack, onClose }: { run?: ShipRun /* none yet: asked for */; lab?: boolean; onShow: () => void; onBack: () => void; onClose: () => void }) {
  const over = useRef(false)
  const ok = run?.end === 'ok'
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
        {run?.end === 'failed' && <button type="button" className="primary" onClick={onBack}>Back to the form</button>}
        <button type="button" onClick={onShow}>Show output</button>
      </div>
    </div>
  )
}
