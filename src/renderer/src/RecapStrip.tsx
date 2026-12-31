// F123: over the prompt box of a workspace you come back to after a day: what you asked last, what that turn did, what came
// since, and its next step (daemon/recap.ts). Gone for good with its ×, its button or your next message
import { useEffect, useRef, useState } from 'react'
import type { Recap, TabView } from '../../shared/types'
import type { Step } from '../../shared/nextStep'
import { ago } from '../../shared/widget'
import { Icon, IconButton } from './ui'

export function RecapStrip({ tab, call, step, onStep, onTurn }: { tab: TabView; call: (seen?: true) => Promise<Recap | null>; step?: Step; onStep: (s: Step) => void; onTurn: (n: number) => void }) {
  const [r, setR] = useState<Recap | null>(null)
  const began = useRef(tab.runAt)
  const gone = () => (setR(null), void call(true).catch((e: Error) => console.warn('recap', e.message)))
  useEffect(() => void call().then(setR, (e: Error) => console.warn('recap', e.message)), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void (tab.runAt && tab.runAt !== began.current && ((began.current = tab.runAt), r && document.hasFocus() && gone())), [tab.runAt]) // your next message: a turn begun while you're here (a scheduled one while you're away leaves it)
  if (!r || tab.status === 'waiting') return null
  const { files, add, del, check, n } = r.did
  return (
    <div className="queue-strip show-strip" data-dock="bottom" role="region" aria-label="Where you left off">
      <div className="queue-head">
        <Icon name="clock" size={13} />
        <span className="queue-what">You were here {ago(r.at)}</span>
        {step && !step.busy && <button type="button" className="primary" data-tip={step.tip} onClick={() => (gone(), onStep(step))}>{step.label}</button>}
        <IconButton icon="x" title="Close" onClick={gone} />
      </div>
      <div className="show-text">
        {r.asked && <div><b>You asked</b> {r.asked}</div>}
        <div><b>It did</b> <button type="button" className="link" onClick={() => onTurn(n)}>{files} file{files === 1 ? '' : 's'} +{add} −{del}</button>{check && `, its check ${check}`}</div>
        <div><b>Since then</b> {r.since.join(' · ') || 'nothing new'}</div>
      </div>
    </div>
  )
}
