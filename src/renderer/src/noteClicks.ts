// U138: what a notification with no tab of its own opens as it's clicked (a bot, a workflow run, a stuck PR, a reminder):
// main sends back the id it was given where a tab's would go (CLICK, the window's load and a number), and its callback runs, once
import { CLICK } from '../../shared/island.ts'

const KEPT = 50 // main keeps as many notifications (cards.ts notes)
const clicks = new Map<string, () => void>()
const load = Math.random().toString(36).slice(2, 10) // this load of the window's: main still has the notifications of the one before, whose ids must not be a new one's
let n = 0
export function keepClick(f: () => void): string {
  const id = `${CLICK}${load}-${++n}`
  clicks.set(id, f)
  if (clicks.size > KEPT) clicks.delete(clicks.keys().next().value!)
  return id
}
// one it doesn't know (the window was loaded again, or it ran already): nothing
export function runClick(id: string) {
  const f = clicks.get(id)
  clicks.delete(id)
  f?.()
}
