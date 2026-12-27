// Nudge an agent that stops with open to-dos (settings.todoNudge, on unless false): its turn ends cleanly while its own
// list (shared/todos.ts) still has open items, so Laki sends one line that names them: finish them, or say what each one
// waits on. The end isn't told meanwhile (no done, Done check, notification or scheduled run's end): it's the same turn
// going on, and its next end is the one told, whatever the list says then. Once per prompt of yours. Not sent when:
// an item says what it waits on, or its answer asks you or waits (the list is right as it is); it asks you something, is
// in plan mode, a workflow's or a goal's (they check their own ends), at a limit or over a spend cap; something is
// queued or typed there for it; its background work still runs
import { secretHolds } from '../shared/ask.ts'
import { BUSY } from '../shared/screens.ts'
import { asksYou, NUDGE_MARK, nudgeText, openTodos, planWaits, type TabPlan } from '../shared/todos.ts'
import type { Tab } from '../shared/types.ts'
import { bgBusy } from './bgHold.ts'
import { capOver } from './cap.ts'
import { changed, halfTyped, log, presetOf, type Runtime, send, sentSince, sessions, state, turn, wsLog } from './core.ts'
import { goalOf, meterRead, meterView } from './meters.ts'
import { safeOn } from './safe.ts'

const NUDGE_MS = Number(process.env.LAKI_NUDGE_MS) || 800 // after the hook returned: the agent draws its prompt again
const TAKEN_MS = Number(process.env.LAKI_NUDGE_TAKEN_MS) || 20_000 // none taken by then, the end is told after all: claude, opencode and pi say as they take one; another's screen shows it at work
const works = (tab: Tab) => (s => !!s && !s.exited && (!!BUSY[tab.preset ?? '']?.test(`${s.title}\n${s.screenText(15)}`) || Date.now() - s.lastOutput < Math.min(3000, TAKEN_MS / 2)))(sessions.get(tab.id))

const SAYS = new Set(['claude', 'opencode', 'pi', 'cursor']) // a hook of theirs says as a prompt is taken
const planOf = (tab: Tab, r: Runtime): TabPlan | undefined => {
  if (tab.preset === 'codex') meterRead(tab, true) // its list is in its transcript
  return r.plan ?? meterView(tab).plan
}
// as a turn ends (core's turn): true, the end held and the nudge on its way
export function nudgeHold(tab: Tab, r: Runtime, p: Parameters<typeof turn>[0]): boolean {
  const pl = p.payload ?? {}
  const last = pl.last_assistant_message ?? pl['last-assistant-message']
  if (r.nudged) {
    r.nudgeTaken = true
    if (tab.preset !== 'claude') r.nudged = undefined // no hook says their next prompt: this end was the nudge's
    return false
  }
  if (state.settings?.todoNudge === false || p.state === 'failed' || r.escAt || secretHolds(r) || r.elicit || safeOn()) return false
  if (tab.flow || tab.goalRun?.state === 'working' || goalOf(tab)?.state === 'working' || tab.queue?.length || tab.draft || halfTyped(tab.id)) return false
  if ((r.mode ?? tab.perm ?? presetOf(tab)?.perm) === 'plan' || bgBusy(pl.background_tasks) || capOver(tab.workspace)) return false
  if (typeof last !== 'string' || !last.trim() || asksYou(last)) return false // none: a limit, a sign-out
  const plan = planOf(tab, r)
  if (!plan || plan.stale || !openTodos(plan).length || planWaits(plan)) return false
  const at = (r.nudged = Date.now())
  r.status = 'running'
  r.done = false
  const settle = () => {
    if (r.nudged !== at || r.nudgeTaken || !state.tabs.includes(tab) || r.status === 'waiting' || r.status === 'exited') return
    if (!SAYS.has(tab.preset!) && works(tab)) return void setTimeout(settle, TAKEN_MS).unref() // at work on it: its own end tells
    turn(p)
  }
  setTimeout(() => {
    if (!state.tabs.includes(tab) || r.nudged !== at || r.status !== 'running') return
    if (tab.queue?.length || tab.draft || halfTyped(tab.id) || (r.escAt ?? 0) >= at) return void ((r.escAt = undefined), turn(p)) // you got there first, or stopped it (Esc, ⌃C): the end as it was
    try {
      // yours went meanwhile: its turn is the one now, told as it ends
      if (!sentSince(tab.id, at)) send({ target: tab.id, text: nudgeText(plan) }), wsLog({ id: tab.workspace }, `${tab.name} stopped with ${openTodos(plan).length} of ${plan.items.length} to-dos open: nudged`)
      setTimeout(settle, TAKEN_MS).unref()
    } catch (e) {
      log(`nudge ${tab.id}: ${(e as Error).message}`)
      turn(p) // not sent: the end as it was
    }
  }, NUDGE_MS).unref()
  changed()
  return true
}
// a prompt claude took: the nudge's own (the turn goes on), or another's (a turn of its own, that may be nudged again)
export function nudgeTaken(r: Runtime, prompt: unknown): boolean {
  if (r.nudged && typeof prompt === 'string' && prompt.trimStart().startsWith(NUDGE_MARK.trim())) return (r.nudgeTaken = true)
  r.nudged = r.nudgeTaken = undefined
  return false
}
