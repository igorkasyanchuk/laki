// A36: an agent that ended its turn to be woken later (laki wait-on --until, daemon/wakeOn.ts): what for, and till when; ×: not any more
import type { TabView } from '../../shared/types'
import { Icon, IconButton } from './ui'
import { clock } from './text'

export function WakeStrip({ tab, onOff }: { tab: TabView; onOff: () => void }) {
  const w = tab.wakeOn
  if (!w) return null
  return (
    <div className="queue-strip show-strip" data-dock="bottom" role="region" aria-label={`${tab.name} waits`}>
      <div className="queue-head">
        <Icon name="clock" size={13} />
        <span className="queue-what" data-tip="Laki sends it one message as that comes; your own message calls it off">
          Waits on <b>{w.text}</b>, then goes on
        </span>
        <span className="muted small">since {clock(w.at)}, a day at most</span>
        <IconButton icon="x" title="Don't wake it" onClick={onOff} />
      </div>
    </div>
  )
}
