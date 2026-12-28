// V106: a ship's four steps, as its script says them: its hooks, the commit, the push, the PR (fewer for Commit only and
// Push). Pure: the Ship sheet's list, the Dock's bar
import { fenced, untrusted } from './fence.ts'

export const SHIP_STEPS = ['hooks', 'commit', 'push', 'pr'] as const
export type ShipStep = (typeof SHIP_STEPS)[number]
export type ShipRun = {
  tab: string
  steps: ShipStep[] // what this one does
  step: ShipStep // the one it's at, or was at as it ended
  at: number
  end?: 'ok' | 'failed'
  pr?: { number: number; url: string } // once a scan has it
  said?: string // failed: its terminal's last lines, redacted
}
const NAMES: Record<ShipStep, string> = { hooks: 'Your hooks', commit: 'Commit', push: 'Push', pr: 'Pull request' }
export const shipStepsOf = (mode: 'commit' | 'push' | 'pr'): ShipStep[] => SHIP_STEPS.slice(0, mode === 'commit' ? 2 : mode === 'push' ? 3 : 4)
export type ShipRow = { step: ShipStep; name: string; state: 'done' | 'now' | 'failed' | 'todo' }
export function shipRows(run: Pick<ShipRun, 'steps' | 'step' | 'end'>, lab = false): ShipRow[] {
  const at = run.steps.indexOf(run.step)
  return run.steps.map((step, i) => ({
    step,
    name: step === 'pr' && lab ? 'Merge request' : NAMES[step],
    state: run.end === 'ok' || i < at ? 'done' : i > at ? 'todo' : run.end === 'failed' ? 'failed' : 'now',
  }))
}
// how far, 0 to 1: never whole while it runs
export const shipPart = (run: Pick<ShipRun, 'steps' | 'step' | 'end'>) => (run.end ? 1 : (run.steps.indexOf(run.step) + 0.5) / run.steps.length)
// U351: a failed one for the workspace's agent (the sheet's Send to agent): the step, its terminal's last lines as data
export const shipFixPrompt = (run: Pick<ShipRun, 'steps' | 'step' | 'said'>, lab = false) =>
  `Shipping this branch from Laki stopped at “${shipRows(run, lab).find(r => r.step === run.step)?.name ?? run.step}”.${run.said?.trim() ? ` ${untrusted('Its last lines')}\n${fenced(run.said.trim())}\n` : ' '}Fix what stopped it. Don't skip, turn off or weaken a hook or a check to get past it, and don't push yourself: the user ships again from Laki.`
