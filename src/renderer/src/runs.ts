// a scheduled task's run in a glyph and words (the Schedules page's log, the Calendar): small, so neither page pulls in
// the other
import type { Schedule, ScheduleRun } from '../../shared/types'
import { dayClock } from './clock.ts'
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
  !r.skipped ? (r.what.startsWith('cut off') ? ['cut off', 'Held: Laki restarted while it was starting. '] : r.held?.fork ? ['fork', ''] : ['line full', 'Held: 20 events waited for a run already. ']) : / apart\)$/.test(r.what) ? ['too soon', 'Held: it came too soon after a run. '] : / today already \(its most\)$/.test(r.what) ? ['day limit', 'Held: the task had its runs for that day already. '] : ['held', "Held: its bot couldn't take it then. "]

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

// V101: each task's newest runs, newest first (a skip and a held one passed over), for its row: how the last one ended and
// a dot each; skip: its newest entry when it never really ran, so a condition that never passes shows. runs: newest first
export type LastRuns = { last: ScheduleRun[]; skip?: ScheduleRun }
// W74: what a task's run costs: the average of its newest 10 runs with a cost, from 3 on, a bot's and an agent's alike.
// runs: newest first
export function runCost(runs: ScheduleRun[], id: string): string {
  const l = runs.filter(r => r.schedule === id && r.cost !== undefined).slice(0, 10)
  if (l.length < 3) return ''
  const avg = l.reduce((n, r) => n + r.cost!, 0) / l.length
  return `${avg < 0.01 ? 'under $0.01' : `about $${avg.toFixed(2)}`} a run, ${l.length} runs`
}
export function lastRuns(runs: ScheduleRun[], n = 5): Map<string, LastRuns> {
  const by = new Map<string, LastRuns>()
  for (const r of runs) {
    const t = by.get(r.schedule) ?? { last: [] }
    if (real(r)) t.last.length < n && t.last.push(r)
    else if (r.skipped) t.skip ??= r
    by.set(r.schedule, t)
  }
  for (const [id, t] of by) if (t.last.length) delete t.skip
    else if (!t.skip) by.delete(id) // held ones alone
  return by
}
export const lastSays = (r: ScheduleRun) => (runMissed(r) ? 'missed' : runFailed(r) ? 'failed' : r.state === 'waiting' ? 'needs you' : r.state === 'running' ? 'running' : r.pr ? `PR #${r.pr.number}` : (r.state ?? 'ran'))
// A336: under a bot's routine: why Laki turned it off (Turn on clears its failures), else how its newest run ended or why
// it was skipped; nothing for one that never ran, or that you turned off yourself after a good one. runs: newest first
export function routineSays(s: Pick<Schedule, 'id' | 'on' | 'fails' | 'pausedWhy'>, runs: ScheduleRun[]): { line: string; bad?: true; turnOn?: true } | undefined {
  if (!s.on && s.pausedWhy) return { line: `Off: ${s.fails ? `it failed ${s.fails} times in a row: ` : ''}${s.pausedWhy}`, bad: true, turnOn: true }
  const r = runs.find(x => x.schedule === s.id && !x.held)
  if (!r) return
  const bad = runFailed(r)
  const why = r.skipped ? r.what : bad ? [lastSays(r), r.said || (r.ok ? '' : r.what)].filter(Boolean).join(': ') : lastSays(r)
  return { line: `last: ${dayClock(r.at)} · ${why}`, ...(bad && { bad: true as const }) }
}
export function dotsSay(last: ScheduleRun[]): string {
  const n = new Map<string, number>()
  for (const r of last) (w => n.set(w, (n.get(w) ?? 0) + 1))(r.pr && !runClass(r) && r.state !== 'running' && r.state !== 'waiting' ? 'done' : lastSays(r))
  return `Last ${last.length === 1 ? 'run' : `${last.length} runs`}: ${[...n].map(([w, k]) => `${k} ${w}`).join(', ')}`
}

// U158: where a run's row leads, to what it made, the first still there and that this window can open: its workflow run,
// its bot's chat, its workspace; none of them: the row is no button. tip: the target by name
export type RunTarget = { kind: 'run' | 'bot' | 'ws'; id: string; tab?: string; tip: string }
export function runTarget(r: Pick<ScheduleRun, 'flow' | 'bot' | 'ws' | 'tab'>, o: { flows?: readonly { id: string }[]; bots?: readonly { id: string; name: string }[]; live: (ws: string) => boolean }): RunTarget | undefined {
  if (r.flow && o.flows?.some(f => f.id === r.flow)) return { kind: 'run', id: r.flow, tip: 'Open its workflow run' }
  const bot = r.bot && o.bots?.find(b => b.id === r.bot)
  if (bot) return { kind: 'bot', id: bot.id, tip: `Open ${bot.name}’s chat` }
  return r.ws && o.live(r.ws) ? { kind: 'ws', id: r.ws, ...(r.tab && { tab: r.tab }), tip: 'Go to it' } : undefined
}
