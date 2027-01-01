// A342: a time a bot's task is due by (its own word in laki_bot_tasks, or yours on its row): told to the bot once, a day before
// (2 hours, when it was set inside that day; half the way, inside two hours), late if it was off then; overdue is worked out
// from it, never kept: red in its list and a row in Needs you (stuckTask.ts stuckOf, the same one). Moved: told again.
// One given to another bot goes with its time: that bot's to be told
import type { Bot, BotTask } from '../shared/types.ts'
import { now } from '../shared/clock.ts'
import { ageOf, parseAt } from '../shared/when.ts'
import { botReport } from './bots.ts'
import { state } from './core.ts'

const HOUR = 3600e3, DAY = 24 * HOUR
// as typed ('' none: 0); a time to come
export function dueOf(v: unknown): number {
  if (v === '' || v === null) return 0
  const at = parseAt(typeof v === 'number' ? v : String(v), now())
  if (typeof at !== 'number') throw new Error(`due: ${at.error}`)
  if (at <= now()) throw new Error('due: a time to come')
  return at
}
export const setDue = (x: BotTask, due: number) => void Object.assign(x, { due: due || undefined, dueSet: due ? now() : undefined, dueTold: undefined, hushTill: undefined })
export const overdue = (x: BotTask, t = now()) => !!x.due && x.due <= t && x.state !== 'done' && !x.gave
const lead = (x: BotTask) => (span => (span > DAY ? DAY : span > 2 * HOUR ? 2 * HOUR : span / 2))(x.due! - (x.dueSet ?? x.at))
export const dueSays = (due: number, t = now()) => `${due > t ? `due in ${ageOf(due - t)}` : `was due ${ageOf(t - due)} ago`} (${new Date(due).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })})`
const seen = new Set<string>() // the overdue ones the view was sent. ponytail: a moved one's stays (a few words each)
// botWork.ts botsTick, each bot; whether something changed
export function dueTick(b: Bot, t: number): boolean {
  let moved = false
  for (const x of b.tasks ?? []) {
    if (!x.due || x.state === 'done' || x.gave) continue
    const k = `${b.id}:${x.id}:${x.due}`
    if (overdue(x, t) && !seen.has(k)) seen.add(k), (moved = true)
    if (x.dueTold || x.due - t > lead(x)) continue
    const thread = (f => (f?.id === b.id ? f.thread : undefined))(state.workspaces.find(w => w.id === x.ws?.[0])?.fromBot)
    if (botReport(b.id, `Your task “${x.text}” (${x.id}) ${x.due > t ? 'is ' : ''}${dueSays(x.due, t)}`, undefined, thread)) (x.dueTold = true), (moved = true) // off: once it's on
  }
  return moved
}
