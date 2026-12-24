// Settings › Agents & profiles › Send at once if the agent supports it (R165), over every profile with no switch of its own
import { capOf } from '../../shared/agentCaps'
import { AGENT_NAMES, AGENTS } from '../../shared/types'
import { Says } from './SettingsKit'
import { Switch } from './ui'

const TAKES = AGENTS.filter(a => capOf(a, 'steer') === true).map(a => AGENT_NAMES[a]).join(' and ')
export const SendAtOnce = ({ s, set }: { s: { steer?: boolean }; set: (p: { steer: boolean }) => void }) => (
  <Switch className="switch-row" on={s.steer !== false} onChange={steer => set({ steer })}>
    <Says title="Send at once if the agent supports it" hint={`Your message goes into the running turn, past Laki's queue: ${TAKES}. The turn goes on, and the agent gets to it when it can. Other agents, or off: it waits in Laki's queue for the turn's end. A profile's own switch wins`} />
  </Switch>
)
