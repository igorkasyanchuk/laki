// W111: a scheduled task's starts under way, kept on it (Schedule.starting) from the save that takes what started them (its
// time, its place in line, its catch-up, the run before it, an event it heard) until the one its run is logged in. So a
// restart in between (an update, a crash) loses none: the first tick after it starts each again, once, unless the start
// got as far as its workspace (its extension's action): then the log says it was cut off; its workflow's run goes on by
// itself (flowResume), its row with it. Never twice
import { randomUUID } from 'node:crypto'
import { FLOW_ENDED } from '../shared/flowWords.ts'
import type { RunState, Schedule } from '../shared/types.ts'
import { log, state } from './core.ts'
import { afterEnded, heldOn, logRun, runName } from './schedule.ts'
import { save } from './stateSave.ts'

export type StartMark = NonNullable<Schedule['starting']>[number]
const mine = new Set<string>() // this daemon's own: under way, or already seen to
export function startMark(s: Schedule, m: Pick<StartMark, 'at' | 'late' | 'ev' | 'waited'>): StartMark {
  const x: StartMark = { id: randomUUID().slice(0, 8), since: Date.now(), ...m }
  ;(s.starting ??= []).push(x)
  mine.add(x.id)
  save()
  return x
}
// logged, in line or a catch-up now: in the same save as that
export function startDone(task: string, m?: StartMark) {
  const s = m && state.schedules?.find(x => x.id === task)
  if (!s?.starting) return
  s.starting = s.starting.filter(x => x !== m && x.id !== m?.id)
  if (!s.starting.length) delete s.starting
  save()
}
// one the daemon before left, not seen to yet: its line waits for startsLeft (a run's end may come before the first tick)
export const startLeft = (s: Schedule) => !!s.starting?.some(m => !mine.has(m.id))
// those the daemon before left: to start now; one that got somewhere, or was cut off once already, only gets its row. One
// still in its line (waited, W49) goes on from there, one taken out of its gap's (W112) is first in it again, due now
export function startsLeft(): { s: Schedule; m: StartMark }[] {
  return (state.schedules ?? []).flatMap(s => (s.starting ?? []).filter(m => !mine.has(m.id)).map(m => ({ s, m }))).filter(({ s, m }) => {
    mine.add(m.id)
    const ws = state.workspaces.find(w => w.schedule === s.id && w.created >= m.since && !state.runs?.some(r => r.ws === w.id))
    const flow = s.workflow ? state.flows?.find(f => f.trigger === `schedule ${s.id}` && f.started >= m.since && !state.runs?.some(r => r.flow === f.id)) : undefined
    const cut = !!ws || !!flow || m.ran || m.again
    if (!cut && !m.waited) return (m.again = true), save(), true
    if (cut) {
      if (ws && s.ws === 'same') s.sameWs = ws.id // its next runs go there, as its first's would
      if (ws || flow || m.ran) s.ranAt = m.since // W51: something started
      if (s.again?.events && m.waited) {
        s.again.events = s.again.events.filter(x => x.run !== m.waited)
        if (!s.again.events.length) delete s.again // an empty line would start a run with no event (againGo)
      }
      const tab = ws && state.tabs.find(t => t.workspace === ws.id && t.kind === 'agent')?.id
      const r = logRun({ id: m.id, schedule: s.id, project: s.project, name: runName(s, m.at), at: m.at, ...((ws || flow?.ws) && { ws: ws?.id ?? flow!.ws }), ...(tab && { tab }), ...(m.ev && { event: m.ev.words }), ...(flow ? { ok: true, what: `started a run of ${s.workflow} (${flow.id}), Laki restarted as it began`, flow: flow.id, state: FLOW_ENDED.includes(flow.status) ? (flow.status as RunState) : 'running' } : { ok: false, what: 'cut off by a restart while it was starting', ...(m.ev && { held: heldOn(s, m.ev) }) }) })
      log(`scheduled task ${s.id}: ${r.what}`)
      afterEnded(r) // T9: a failed start is an end (any); a workflow's run that goes on tells its own (scheduleFlowEnded)
    } else if (m.ev && !s.again?.events?.some(x => x.run === m.waited)) s.again = { at: 0, why: 'gap', events: [{ run: m.waited!, ev: m.ev }, ...(s.again?.events ?? [])] }
    startDone(s.id, m)
    return false
  })
}
