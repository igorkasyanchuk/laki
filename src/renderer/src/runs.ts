// a scheduled task's run in a glyph and words (the Schedules page's log, the Calendar): small, so neither page pulls in
// the other
import type { ScheduleRun } from '../../shared/types'
import type { IconName } from './ui'
import { startSays } from '../../shared/runStart.ts'

// T1: a run's end in a glyph and words: what started it (T4's event), its state (the agent's last line, its PR, cost,
// diff), else how it started; a held one (a fork's) waits
const STATE_ICON: Record<string, IconName> = { running: 'activity', done: 'check', waiting: 'alertCircle', failed: 'x', stopped: 'stop' }
export const runIcon = (r: ScheduleRun): IconName => (r.skipped ? 'minus' : r.start?.is === 'lost' && r.state === 'running' ? 'alertCircle' : runMissed(r) ? 'clock' : !r.ok ? 'x' : r.held ? 'alertCircle' : (r.retry !== undefined && !r.state) || (r.goesOn && !r.goesOn.on) ? 'clock' : (STATE_ICON[r.state ?? ''] ?? 'check'))
const when = (t: number) => new Date(t).toLocaleString([], { ...(t - Date.now() > 20 * 3600e3 && { weekday: 'short' }), hour: '2-digit', minute: '2-digit', hour12: false })
export const runLine = (r: ScheduleRun) => [how(r), startSays(r.start, r.state === 'running')].filter(Boolean).join(' · ') // R173: whether it really began
const how = (r: ScheduleRun) =>
  r.state && r.state !== 'running'
    ? [r.event, r.state === 'waiting' ? 'needs you' : r.state, r.said && `“${r.said}”`, r.pr && `PR #${r.pr.number}`, r.diff && r.diff.files > 0 && `+${r.diff.add} −${r.diff.del}`, r.cost !== undefined && `$${r.cost.toFixed(2)}`].filter(Boolean).join(' · ')
    : r.goesOn && !r.goesOn.on
      ? `Waiting ${r.goesOn.why === 'limit' ? 'for the plan limit' : 'after an API error'}, goes on at ${when(r.goesOn.at)}`
      : r.what.replace(/^missed:/, 'Missed:')

// a held run's tag and why (its Run it's tip), by its row's words (schedule.ts): inside its gap, past its runs a day, its bot
// couldn't take it (W65: paused, off, past its spend), a fork's, past the line
export const heldSays = (r: ScheduleRun): [tag: string, why: string] =>
  !r.skipped ? (r.held?.fork ? ['fork', ''] : ['line full', 'Held: 20 events waited for a run already. ']) : / apart\)$/.test(r.what) ? ['too soon', 'Held: it came too soon after a run. '] : / today already \(its most\)$/.test(r.what) ? ['day limit', 'Held: the task had its runs for that day already. '] : ['held', "Held: its bot couldn't take it then. "]

// C26: what needs a retry: each task's newest run (a skip and a held one passed over), when that failed or was missed
// (the Mac asleep: schedule.ts missedRun's words). runs: newest first, as the view has them; a gone or archived task's: none;
// dismissed (U111): that run's row put away, the task's next failure shows
export const runMissed = (r: ScheduleRun) => !r.ok && r.what.startsWith('missed:')
// V87: a run's row by how it went: a miss (the Mac asleep) isn't a failure
export const runClass = (r: ScheduleRun) => (r.skipped ? 'skipped' : runMissed(r) ? 'missed' : !r.ok || r.state === 'failed' ? 'failed' : '')
const real = (r: ScheduleRun) => !r.skipped && !r.held
export const runFailed = (r: ScheduleRun) => real(r) && !runMissed(r) && (!r.ok || r.state === 'failed')
export function needsRetry(runs: ScheduleRun[], tasks: { id: string; archived?: number }[], dismissed: string[] = []): ScheduleRun[] {
  const seen = new Set<string>()
  const newest = runs.filter(r => real(r) && !seen.has(r.schedule) && !!seen.add(r.schedule))
  return newest.filter(r => (runMissed(r) || runFailed(r)) && !dismissed.includes(r.id) && tasks.some(t => t.id === r.schedule && !t.archived))
}
