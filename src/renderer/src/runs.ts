// a scheduled task's run in a glyph and words (the Schedules page's log, the Calendar): small, so neither page pulls in
// the other
import type { ScheduleRun } from '../../shared/types'
import type { IconName } from './ui'

// T1: a run's end in a glyph and words: what started it (T4's event), its state (the agent's last line, its PR, cost,
// diff), else how it started; a held one (a fork's) waits
const STATE_ICON: Record<string, IconName> = { running: 'activity', done: 'check', waiting: 'alertCircle', failed: 'x', stopped: 'stop' }
export const runIcon = (r: ScheduleRun): IconName => (r.skipped ? 'minus' : !r.ok ? 'x' : r.held ? 'alertCircle' : (r.retry !== undefined && !r.state) || (r.goesOn && !r.goesOn.on) ? 'clock' : (STATE_ICON[r.state ?? ''] ?? 'check'))
const when = (t: number) => new Date(t).toLocaleString([], { ...(t - Date.now() > 20 * 3600e3 && { weekday: 'short' }), hour: '2-digit', minute: '2-digit', hour12: false })
export const runLine = (r: ScheduleRun) =>
  r.state && r.state !== 'running'
    ? [r.event, r.state === 'waiting' ? 'needs you' : r.state, r.said && `“${r.said}”`, r.pr && `PR #${r.pr.number}`, r.diff && r.diff.files > 0 && `+${r.diff.add} −${r.diff.del}`, r.cost !== undefined && `$${r.cost.toFixed(2)}`].filter(Boolean).join(' · ')
    : r.goesOn && !r.goesOn.on
      ? `Waiting ${r.goesOn.why === 'limit' ? 'for the plan limit' : 'after an API error'}, goes on at ${when(r.goesOn.at)}`
      : r.what
