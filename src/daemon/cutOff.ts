// R303: a turn cut off by a restart (the Mac's, Laki's with its terminals, the pty host's end): its tab keeps cutOff, when it
// began and what was asked, so Needs you names it with what it had changed (turns.ts: its changes card and Undo turn come
// back too). Nothing is sent by itself: Continue tells its agent, once it can take a message; Dismiss, a new prompt or a
// new turn takes it off. Not a scheduled run's, a workflow's or a batch's: those go on, or fail, their own way
import type { Tab } from '../shared/types.ts'
import { changed, save, send, state } from './core.ts'

const KEEP = 7 * 86_400_000
export const GO_ON = 'Continue: Laki restarted in the middle of your last turn. Look at what is already changed (git status), then finish it.'
export const cutOffHook: { died?: (ts: Tab[]) => void; stopped?: (t: Tab) => void } = {} // turns.ts': the pty host's terminals went (ptyDied.ts), a turn stopped with Esc or ⌃C (botFollow.ts followStopped), both of which core imports: never turns.ts itself
// a run of Laki's own that this turn was part of. ponytail: a workflow's tabs by their id anywhere in its live run
const ownRun = (t: Tab, at: number) =>
  !!state.workspaces.find(w => w.id === t.workspace)?.fromBot?.batch ||
  !!state.runs?.some(r => r.tab === t.id && (r.state === 'running' || r.state === 'waiting' || (r.endedAt ?? 0) >= at)) ||
  !!state.flows?.some(f => JSON.stringify(f).includes(`"tab":"${t.id}"`))
// true: kept, and offered
export function cutOffSet(t: Tab, f: { at: number; asked?: string }) {
  const ws = state.workspaces.find(w => w.id === t.workspace)
  if (!ws || ws.archived || !(Date.now() - f.at < KEEP) || ownRun(t, f.at)) return false
  t.cutOff = { at: f.at, ...(f.asked && { asked: f.asked.slice(0, 200) }) }
  save()
  return true
}
export function cutOffDone(t: Tab) {
  if (!t.cutOff) return
  t.cutOff = undefined
  save()
}
// the card's: Continue (go) or Dismiss, for the ticked ones; the user's alone (gates.ts)
export async function cutOffGo(p: { tabs?: unknown; go?: unknown }) {
  const ts = state.tabs.filter(t => t.cutOff && Array.isArray(p.tabs) && p.tabs.includes(t.id))
  const failed: string[] = []
  for (const t of ts)
    try {
      if (p.go === true) send({ target: t.id, text: GO_ON, whenIdle: true }) // it throws at once: one that isn't running keeps its offer, the rest go on
      cutOffDone(t)
    } catch (e) {
      failed.push(`${t.name}: ${(e as Error).message}`)
    }
  changed()
  if (failed.length) throw new Error(failed.join('; '))
  return { sent: p.go === true ? ts.length : 0 }
}
