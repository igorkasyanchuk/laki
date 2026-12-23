// A36: an agent that ended its turn to be woken later (laki wait-on --until, daemon/wakeOn.ts): what for, and till when; ×: not any more
import type { TabView } from '../../shared/types'
import { Icon, IconButton } from './ui'
import { clock } from './text'

const DAY_MS = 86_400_000 // wakeOn.ts' WAKE_TTL
const left = (ms: number) => (ms >= 3_600_000 ? `${Math.floor(ms / 3_600_000)}h` : `${Math.max(1, Math.ceil(ms / 60_000))}m`)
// at: where what it waits on is (its PR's page, the other workspaces: A79, the first few), while it's there (U55)
const SHOWN = 3
export function WakeStrip({ tab, at, onOff, onStart }: { tab: TabView; at: { name: string; go: () => void }[]; onOff: () => void; onStart: () => void }) {
  const w = tab.wakeOn
  if (!w) return null
  if (w.came)
    return (
      <div className="queue-strip show-strip" data-dock="bottom" role="region" aria-label={`${tab.name} isn't running`}>
        <div className="queue-head">
          <Icon name="clock" size={13} />
          <span className="queue-what" data-tip="What it waited on came while it wasn't running">
            <b>{w.came.said}</b> · agent stopped
          </span>
          <button type="button" className="link small" onClick={onStart}>
            Start and tell it
          </button>
          <IconButton icon="x" title="Don't tell it" onClick={onOff} />
        </div>
      </div>
    )
  return (
    <div className="queue-strip show-strip" data-dock="bottom" role="region" aria-label={`${tab.name} waits`}>
      <div className="queue-head">
        <Icon name="clock" size={13} />
        <span className="queue-what" data-tip="Laki sends it one message as that comes; your own message calls it off">
          Waits on <b>{w.text}</b>, then goes on
        </span>
        {at.slice(0, SHOWN).map((x, i) => (
          <button key={i} type="button" className="link small" onClick={x.go}>
            {x.name}
          </button>
        ))}
        {at.length > SHOWN && <span className="muted small" data-tip={at.slice(SHOWN).map(x => x.name).join(', ')}>+{at.length - SHOWN}</span>}
        <span className="muted small">since {clock(w.at)}, {left(w.at + DAY_MS - Date.now())} left</span>
        <IconButton icon="x" title="Don't wake it" onClick={onOff} />
      </div>
    </div>
  )
}
