// A333: a workflow's blocks that ask a model without an agent's tab (an AI call, a decision, a bot, a consult) while
// today's spend is past the daily cap (cap.ts dayOver): the block waits where it is, its clock and the run's working time
// stopped, and goes on tomorrow or as you raise it. An agent block's prompt waits in its tab's queue (R8)
import type { Block, FlowRun } from '../shared/workflow.ts'
import { dayOver, dayRoom } from './cap.ts'

export const DAY_WAITS = "waits: today's spend cap is reached"
const asksModel = (b: Block) => b.kind === 'llm' || b.kind === 'decide' || b.kind === 'bot' || (b.kind === 'agent' && !!b.consult)
// a parallel block waits whole when all that's left of it does
export const dayHolds = (r: FlowRun, b: Block) =>
  dayOver() && (asksModel(b) || (b.kind === 'parallel' && (kids => kids.length > 0 && kids.every(asksModel))((b.children ?? []).filter(c => !r.par?.[b.id]?.[c.id]))))

// a parallel block's one of several: the others go on meanwhile. The run's working time stands still once all at work wait
const waiting = new Map<string, number>()
export async function dayKid(r: FlowRun, c: Block, stop: AbortSignal, say: (line: string) => void) {
  if (!asksModel(c) || !dayOver()) return
  say(DAY_WAITS)
  waiting.set(r.id, (waiting.get(r.id) ?? 0) + 1)
  try {
    await dayRoom(stop)
  } finally {
    const n = waiting.get(r.id)! - 1
    n ? waiting.set(r.id, n) : waiting.delete(r.id)
  }
}
export const dayStill = (r: FlowRun) => (n => !!n && n === (r.spans ?? []).filter(s => s.parent === r.cur && s.end === undefined).length)(waiting.get(r.id))

// a Bot block's timeout: it stands still while its ask waits for the bot past the cap (not begun). Ends as abortAfter's
export function dayClock(ms: number, stop: AbortSignal) {
  const ctl = new AbortController()
  let began = false
  let left = ms
  let at = Date.now()
  let t: ReturnType<typeof setTimeout>
  const look = () => {
    const now = Date.now()
    if (began || !dayOver()) left -= now - at
    at = now
    if (left <= 0) return over(new DOMException('took too long', 'TimeoutError'))
    t = setTimeout(look, began ? left : Math.min(left, 1000))
  }
  const over = (why: unknown) => (clearTimeout(t), stop.removeEventListener('abort', stopped), ctl.abort(why))
  const stopped = () => over(stop.reason)
  if (stop.aborted) ctl.abort(stop.reason)
  else stop.addEventListener('abort', stopped, { once: true }), look()
  return { signal: ctl.signal, began: () => void (began = true), end: () => (clearTimeout(t), stop.removeEventListener('abort', stopped)) }
}
