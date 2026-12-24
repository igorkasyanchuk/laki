// U138: what a notification with no tab of its own opens as it's clicked (a bot, a workflow run, a stuck PR, a reminder):
// main sends back the id it was given where a tab's would go (CLICK and a number), and its callback runs, once
import { CLICK } from '../../shared/island.ts'

const KEPT = 50 // main keeps as many notifications (cards.ts notes)
const clicks = new Map<string, () => void>()
let n = 0
export function keepClick(f: () => void): string {
  const id = `${CLICK}${++n}`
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
