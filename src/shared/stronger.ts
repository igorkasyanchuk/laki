// A231: a stronger go at what three tries didn't fix, pure: the next tier up of the agent's models (tier, the cheapest in
// it), at high effort at least; at the top tier already the next effort, never max by itself. undefined: nothing stronger,
// or an agent that can't switch for one turn (turnModel.ts sendWith: Claude alone)
import { tier } from './modelRoute.ts'
import { EFFORTS, MODELS } from './types.ts'

export type Stronger = { model?: string; effort?: string; label: string }
const HIGH = 'high'
const up = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`
// now: the model it answers with (its id, a name; none: not known yet) and its effort (none: it can't be put back, so
// it's left alone); off: models its CLI can't run
export function stronger(agent: string | undefined, now: { model?: string; effort?: string }, off: string[] = []): Stronger | undefined {
  if (agent !== 'claude' || !now.model) return
  const efforts = EFFORTS.claude!
  const at = now.effort ? efforts.indexOf(now.effort) : -1
  const mine = tier(now.model)
  const model = [1, 2].flatMap(t => (t > mine ? (MODELS.claude ?? []).filter(m => tier(m) === t && !off.includes(m)).slice(-1) : []))[0]
  if (model) {
    const effort = at >= 0 && at < efforts.indexOf(HIGH) ? HIGH : undefined
    return { model, ...(effort && { effort }), label: [up(model), effort ?? (at >= 0 ? now.effort : undefined)].filter(Boolean).join(' · ') }
  }
  const effort = at >= 0 ? efforts[at + 1] : undefined
  if (!effort || effort === 'max') return
  return { effort, label: `${effort} effort` }
}
