// A workflow run's money (workflow.ts): what its agents' turns cost (W2: claude's and codex's transcripts, meters.ts
// chatCost), the one under way and a parallel's too; costNow is what the page and a block's span show, budgetNow what its
// $ budget compares: with what models with no price are counted at (A88)
import type { Tab } from '../shared/types.ts'
import type { FlowRun } from '../shared/workflow.ts'
import { state } from './core.ts'
import { chatCost, chatCostBefore } from './meters.ts'

const tabOf = (id?: string) => state.tabs.find(t => t.id === id)
export const parTabs = new Map<string, Set<string>>() // a parallel's agents at work, by run
// a chat's cost as a turn starts: its priced models' (from), and with its unpriced ones' guess (fromAll: the budget's, A88)
export const turnFrom = (tab: Tab) => ({ from: chatCost(tab, true), fromAll: chatCost(tab, false, true) })
// the turn under way: what it cost so far (undefined: unknown, an agent Laki can't price); guard: with that guess in it
export function turnCost(r: FlowRun, look = false, guard = false) {
  const m = r.meter
  const t = m && tabOf(m.tab)
  if (!m || !t) return
  const now = chatCost(t, look, guard)
  if (now === undefined) return
  const k = guard ? 'fromAll' : 'from'
  m[k] ??= chatCostBefore(t, m.since, guard)
  return m[k] === undefined ? undefined : Math.max(0, now - m[k])
}
const parCost = (r: FlowRun, guard = false) => [...(parTabs.get(r.id) ?? [])].reduce((n, id) => n + ((t => (t && chatCost(t, false, guard)) ?? 0)(tabOf(id))), 0)
// what it spent: its AI calls', decisions' and agents' ended turns', and the one under way
export const costNow = (r: FlowRun) => (r.cost ?? 0) + (turnCost(r) ?? 0) + parCost(r) // a parallel's agents' turns under way too
// its budget's: with what models with no price are counted at (A88); a span and the page show costNow
export const budgetNow = (r: FlowRun) => (r.cost ?? 0) + (r.costGuess ?? 0) + (turnCost(r, false, true) ?? 0) + parCost(r, true)
// a parallel's agent's whole chat as it ends: its cost, and its unpriced models' guess
export function chatSpent(id: string) {
  const t = tabOf(id)
  const cost = t && chatCost(t, true)
  const guess = ((t && chatCost(t, false, true)) ?? 0) - (cost ?? 0)
  return { ...(cost !== undefined && { cost }), ...(guess > 1e-9 && { guess }) }
}
