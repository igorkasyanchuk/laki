// F127: a step's gates at work (an extension's check before a ship, a merge or an archive): how long, of the most they may
// take, and Cancel: the step isn't done
import { useEffect, useState } from 'react'
import type { Gating } from '../../shared/types'
import { api } from './api'

const mmss = (ms: number) => (s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)(Math.max(0, Math.round(ms / 1000)))
export function GateTime({ ws, g }: { ws: string; g?: Gating }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!g) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [!!g])
  if (!g) return <>Checking…</>
  return (
    <span className="gate-time">
      Checking… {mmss(now - g.at)} / {mmss(g.ms)}{' '}
      {!api.answerOnly && <button type="button" className="link small" data-tip="Stops the check: nothing is sent" onClick={e => (e.stopPropagation(), void api.call('gateStop', { ws, step: g.step }).catch(() => {/* it ended just now */}))}>Cancel</button>}
    </span>
  )
}
