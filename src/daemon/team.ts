// Claude Code's agent teams: a lead's turn ends (its Stop) while teammates still work, and the tab would show done, a
// laki wait return and a workflow's block go on. A Stop's background_tasks lists the team's teammates
// (in_process_teammate: "running" from their start to the team's end, idle or not); claude's TeammateIdle hook (2.1.337:
// teammate_name, team_name) says one went idle, TaskCreated (teammate_name) that one has work again. A Stop with a
// teammate not idle: the tab stays running, "team n/m working" on its row and in Reader, until the last one is idle; then
// that Stop ends the turn. BG_MS (stuck.ts' 20 minutes) at most. Hooks by flags only (core.ts hookFiles); laki hook's
// state "team". In core's cycle: nothing here reads another module's binding as it loads (test/load-order.test.ts).
// ponytail: teammates are counted (the Stop's list names none), the idle ones named by their hook; one woken by a
// message alone (no hook says so) counts idle
import type { Tab } from '../shared/types.ts'
import { changed, rtOf, turn, wsLog } from './core.ts'
import { BG_MS } from './stuck.ts'

type Stop = { tab: string; state: string; payload?: { background_tasks?: unknown; [k: string]: unknown }; at?: number }
const ENDED = /^(completed?|done|failed|killed|stopped|cancell?ed|error)$/i
const mate = (t: { type?: unknown } | null) => /teammate/.test(String(t?.type ?? ''))
const mates = (tasks: unknown) => (Array.isArray(tasks) ? tasks.filter(t => mate(t) && !ENDED.test(String(t?.status ?? ''))).length : 0)

// turn's, at a Stop: held (true) while a teammate works
export function teamHold(tab: Tab, p: Stop) {
  const r = rtOf(tab.id)
  const m = mates(p.payload?.background_tasks)
  if (!m) return void (r.teamIdle = undefined), false // no team (any more): its idle names go
  const n = Math.max(0, m - (r.teamIdle?.length ?? 0))
  if (!n) return false
  r.status = 'running'
  r.team = { n, m }
  r.teamStop = p
  r.bg ??= Date.now()
  wsLog({ id: tab.workspace }, `${tab.name}: its turn ended, team ${n}/${m} working: running until they're idle`)
  return true
}
// laki hook team: TeammateIdle (that one idle) or TaskCreated (that one at work); the last one idle ends the held turn
export function teamHook(tab: Tab, pl: { hook_event_name?: unknown; teammate_name?: unknown }) {
  const name = typeof pl?.teammate_name === 'string' ? pl.teammate_name.slice(0, 100) : ''
  if (!name) return
  const r = rtOf(tab.id)
  const idle = new Set(r.teamIdle)
  if (pl.hook_event_name === 'TeammateIdle') idle.add(name)
  else idle.delete(name)
  r.teamIdle = [...idle].slice(-50)
  if (!r.team) return
  r.team = { ...r.team, n: Math.max(0, r.team.m - idle.size) }
  if (r.team.n) return changed()
  teamEnd(tab, 'the team is idle')
}
// sweepRunning's: a held one past BG_MS ends as its Stop would have; true: the sweep leaves it
export function teamSweep(tab: Tab, now: number) {
  if (now - (rtOf(tab.id).bg ?? now) >= BG_MS) teamEnd(tab, `${Math.round(BG_MS / 60_000)} minutes with its team at work`)
  return true
}
function teamEnd(tab: Tab, why: string) {
  const r = rtOf(tab.id)
  const p = r.teamStop
  r.team = r.teamStop = undefined
  wsLog({ id: tab.workspace }, `${tab.name}: its turn ends: ${why}`)
  // its teammates out of the list; a subagent or shell still running holds it, as on every Stop (bgAgents, bgHold)
  const tasks = p?.payload?.background_tasks
  if (p) turn({ ...p, at: undefined, payload: { ...p.payload, background_tasks: Array.isArray(tasks) ? tasks.filter(t => !mate(t)) : [] } })
  else changed()
}
