// LIMITS: every turn Laki stops is stopped here: who and why go on its tab (Tab.stopped) before the Esc, which alone leaves
// only the agent's own "Interrupted" on the screen; its strip (StopStrip.tsx) says them. Your own Esc in its terminal isn't
// Laki's: no words. Kept over a restart, gone as its next turn begins; one stopped to be sent a message (sent) keeps them
// through the turn that message starts. A leaf: core's queue.ts imports it, so nothing here runs as it loads
import { agentTab, changed, input, rtOf, save, state } from './core.ts'
import { type StopCap, type Tab, wsShown } from '../shared/types.ts'

export function stopSaid(id: string, why: string, o: { sent?: true; cap?: StopCap } = {}) {
  const t = state.tabs.find(x => x.id === id)
  if (t?.kind !== 'agent' || !['running', 'waiting'].includes(rtOf(id).status)) return
  t.stopped = { at: Date.now(), why, ...o }
  ended.delete(id)
  save()
  changed()
}
export function stopTurn(id: string, why: string, o?: Parameters<typeof stopSaid>[2]) {
  stopSaid(id, why, o)
  input(id, '\x1b')
}
// who asked for it: main.ts' own word on a bot's or Laki AI's call, an agent by its tab
export function stopBy(p: { from?: unknown; by?: unknown; byBot?: unknown }) {
  const b = typeof p.byBot === 'string' && state.bots?.find(x => x.id === p.byBot)
  if (b) return `your bot ${b.name}`
  if (p.by === 'ai') return 'Laki AI'
  const t = agentTab(p.from)
  const w = t && state.workspaces.find(x => x.id === t.workspace)
  return t ? `the agent ${t.alias ? `@${t.alias}` : t.name}${w ? ` in ${wsShown(w)}` : ''}` : 'you'
}
// an agent's own Esc into another's terminal (main.ts input)
export const escBy = (p: { tab?: unknown; data?: unknown; from?: unknown }) => void (p.data === '\x1b' && agentTab(p.from) && stopSaid(String(p.tab), `${stopBy(p)}: it pressed Esc there`))
// core's sweep (every agent), queue.ts as what it types starts a turn, and turnStarts (one shorter than a sweep): its next turn is
// one that runs after it was seen stopped, or that began a second past the Esc (sooner: the stopped turn's own hook, late)
const ended = new Set<string>()
export function stopScan(t: Tab, r: { status: string; since?: number; turnFrom?: number }) {
  const s = t.stopped
  if (!s) return void ended.delete(t.id)
  if (r.status !== 'running') ended.add(t.id)
  const next = r.status === 'running' && (ended.has(t.id) || Math.max(r.since ?? 0, r.turnFrom ?? 0) > s.at + 1000)
  if (s.sent ? s.began && r.status !== 'running' : next) delete t.stopped, save(), changed()
  else if (next && !s.began) (s.began = true), save()
}
