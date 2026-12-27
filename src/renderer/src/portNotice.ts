// F87: Run on a port something else holds: who, and what may be done about it. Loaded only then
import { busySays, type PortBusy } from '../../shared/portBusy'
import type { TabView } from '../../shared/types'
import { choose } from './ui'

type Call = <T>(method: 'run' | 'runPort', params: object) => Promise<T>
export async function portNotice(ws: string, b: PortBusy, call: Call, goTab: (t: TabView) => void) {
  const acts = [
    { label: `Run on :${b.next}`, primary: true, go: () => call<TabView>('runPort', { ws, how: 'move' }) },
    ...(b.ws ? [{ label: 'Stop it there', go: () => call<TabView>('runPort', { ws, how: 'stop' }) }] : []),
    { label: 'Run anyway', go: () => call<TabView>('run', { ws, anyway: true }) },
  ]
  const i = await choose(`Port ${b.port} is taken`, `${busySays(b)}. A new port is this workspace's from now on, with a LAKI_DB_SUFFIX and COMPOSE_PROJECT_NAME of its own (run its setup again if it uses them): its open terminals keep the old ones.`, acts.map(({ go: _, ...o }) => o))
  if (i !== undefined && acts[i]) goTab(await acts[i].go())
}
