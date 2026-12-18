// C8: Hide a workspace (its row menu's Hide for…, Hide until it asks): out of the sidebar and its counts for some hours
// (till), or until one of its tabs asks (untilAsk), or whichever comes first; never archived, its agents go on. The
// user's alone (gates.ts AGENT_NO). hideTick (main.ts, 2 s; hookTick's now in tests) clears one whose time passed or
// whose tab waits (shared/nextStep.ts hiddenNow)
import { hiddenNow } from '../shared/nextStep.ts'
import { changed, findWs, rtOf, save, state, tabsOf } from './core.ts'

export function wsHide(p: { ws?: unknown; hours?: unknown; untilAsk?: unknown }) {
  const w = findWs(String(p.ws ?? ''))
  const h = p.hours === undefined || p.hours === null ? undefined : Number(p.hours)
  if (h !== undefined && !(h > 0 && h <= 24 * 7)) throw new Error('hours: more than 0, a week at most')
  if (h === undefined && p.untilAsk !== true) throw new Error('hide it for some hours, or until it asks (or both)')
  w.hidden = { ...(h !== undefined && { till: Date.now() + Math.round(h * 3600e3) }), ...(p.untilAsk === true && { untilAsk: true as const }) }
  save()
  changed()
  return { hidden: w.hidden }
}
export function wsShow(p: { ws?: unknown }) {
  const w = findWs(String(p.ws ?? ''))
  if (!w.hidden) return {}
  delete w.hidden
  save()
  changed()
  return {}
}
export function hideTick(now = Date.now()) {
  let n = 0
  for (const w of state.workspaces) if (w.hidden && !hiddenNow(w, tabsOf(w.id).some(t => rtOf(t.id).status === 'waiting'), now)) delete w.hidden, n++
  if (n) save(), changed()
}
