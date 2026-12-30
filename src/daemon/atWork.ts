// R368: Laki's own work with no agent's tab to show it: a bot's or Laki AI's turn, a bot's background command, a workflow
// run that computes. core.ts keepAwake and When everything is done ask; ai.ts and botWork.ts say theirs (core imports
// neither of them)
import type { State } from '../shared/types.ts'

export const workHooks: { ai?: () => boolean; procs?: () => boolean } = {}
// a wait that computes nothing: for a time, for today's cap to lift, for a slot (as one queued: what it waits behind counts
// itself while it computes), or for your answer
const RESTS = new Set(['timer', 'slot', 'day', 'ask', 'confirm', 'stuck', 'sim', 'decide'])
export const lakiBusy = (flows: State['flows'] = []) =>
  !!workHooks.ai?.() || !!workHooks.procs?.() || flows.some(r => !r.sim && (r.status === 'running' || (r.status === 'waiting' && !RESTS.has(r.wait?.kind ?? ''))))
