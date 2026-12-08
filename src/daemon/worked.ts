// When each workspace's agents worked, out of core.ts (CORE_MAX): changed() calls worked() with whether an agent of it
// runs, load() busyLoad(), pr.ts agentSaid(). In core's cycle: nothing here reads another module's binding as it loads.
import { save, state } from './core.ts'

// when each workspace's agents worked (the last 50 stretches): comments under your name made then are the agent's.
// The last one is kept on the workspace (ws.busy, saved as it opens and closes; load() reads it back, one still open
// closed at the last save), so a comment the agent left just before a restart doesn't start a review round.
// ponytail: only the last stretch outlives a restart; older ones' comments were seen (fix.mine) before it, unless Laki was down then
const busy = new Map<string, { from: number; to?: number }[]>()
export function worked(ws: string, on: boolean) {
  const w = busy.get(ws) ?? []
  const open = w.length > 0 && w.at(-1)!.to === undefined
  if (on && !open) busy.set(ws, [...w.slice(-49), { from: Date.now() }])
  else if (!on && open) w.at(-1)!.to = Date.now()
  else return
  const x = state.workspaces.find(x => x.id === ws)
  if (x) (x.busy = { ...busy.get(ws)!.at(-1)! }), save()
}
export const busyLoad = (savedAt: number) => {
  for (const w of state.workspaces) if (w.busy) busy.set(w.id, [{ from: w.busy.from, to: (w.busy.to ??= savedAt) }])
}
const SKEW = Number(process.env.LAKI_PR_SKEW_MS) || 10_000 // GitHub's clock and ours, and a gh call that ends as a permission prompt's wait does (tests' knob)
export const agentSaid = (ws: string, at: string) => {
  const t = Date.parse(at)
  return (busy.get(ws) ?? []).some(b => t >= b.from - SKEW && t <= (b.to ?? Infinity) + SKEW)
}
