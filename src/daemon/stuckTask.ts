// R12, A196: a bot's task that waits with nothing to bring it back (no check-in about it, no workspace of its it follows).
// After WAIT_CHECK its bot is asked once (checkedAt); as long again and still stuck, the user has it (toldAt): the view's
// BotView.stuck, a row in Needs you and in laki next, no push and nothing to a model. One that waits on the user: theirs at
// the first WAIT_CHECK; one of a bot that can't be asked (off, paused, past its spend): at the second. I'll wait: a week on.
// Its state changed or a check-in set: it isn't stuck, so the row goes
import type { Bot, BotStuck, BotTask } from '../shared/types.ts'
import { botWorkspacesOf } from '../shared/botLive.ts'
import { now } from '../shared/clock.ts'
import { botMay, botReport, botsPaused, findBot } from './bots.ts'
import { botTask } from './botWork.ts'
import { changed, save, state } from './core.ts'
import { hidden } from './phone.ts'
import { dueOf, overdue, setDue } from './taskDue.ts'

const DAY = 86400e3
export const WAIT_CHECK = 3 * DAY
export const checkIn = (b: Bot, x: BotTask) => (text => b.wakes?.find(w => w.note.includes(x.id) || (text.length >= 8 && w.note.toLowerCase().includes(text))))(x.text.toLowerCase())
const from = (x: BotTask) => x.waitAt ?? x.at
const its = (x: BotTask) => state.workspaces.filter(w => x.ws?.includes(w.id))
export const stuckTask = (b: Bot, x: BotTask, t = Infinity) => // t: as of then; none: however long it waits
  x.state === 'waiting' &&
  t - from(x) >= WAIT_CHECK &&
  !(x.gave && !state.bots?.find(y => y.id === x.gave!.bot)?.off) &&
  !checkIn(b, x) &&
  !botWorkspacesOf(b, its(x).filter(w => !w.archived), state.tabs).some(({ ws, why }) => (why === 'started' ? !ws.fromBot!.stopped && !ws.fromBot!.unfollowed : state.tabs.some(y => y.workspace === ws.id && y.follows?.some(f => f.bot === b.id && f.state !== 'told'))))

const ask = (b: Bot, x: BotTask, t: number) => {
  x.checkedAt = t
  const thread = (f => (f?.id === b.id ? f.thread : undefined))(state.workspaces.find(w => w.id === x.ws?.[0])?.fromBot)
  return botReport(b.id, `Your task “${x.text}” (${x.id}) has waited ${Math.floor((t - from(x)) / DAY)} days with nothing to bring it back: set a check-in for it (laki_bot_wake), open it again, or mark it done (laki_bot_tasks)`, undefined, thread)
}
// botWork.ts botsTick, each bot; whether something changed
export function stuckTick(b: Bot, t: number): boolean {
  const may = !botsPaused() && (() => { try { return botMay(b), true } catch { return false } })()
  let moved = false
  for (const x of b.tasks ?? []) {
    if (x.toldAt || (x.hushTill ?? 0) > t || !stuckTask(b, x, t)) continue
    if (x.waitOn !== 'you' && !x.checkedAt && may) ask(b, x, t), (moved = true) // first, however long it waited (Laki closed for a week)
    else if (x.waitOn === 'you' || t - (x.checkedAt ?? from(x) + WAIT_CHECK) >= WAIT_CHECK) (x.toldAt = t), (moved = true)
  }
  return moved
}
export const stuckOf = (b: Bot): BotStuck[] | undefined => (l => (l?.length ? l : undefined))(b.tasks?.filter(x => ((x.toldAt && stuckTask(b, x)) || (overdue(x) && (x.hushTill ?? 0) <= now())) && !its(x).some(hidden)).sort((x, y) => from(x) - from(y)).map(x => ({ id: x.id, text: x.text.slice(0, 200), ...(overdue(x) && { due: x.due }), since: from(x), ...(x.checkedAt && { asked: x.checkedAt }) })))
// its row's buttons, the user's alone: Ask it again, I'll wait, Close it
export function botTaskStuck(o: { id?: unknown; task?: unknown; act?: unknown; due?: unknown }) {
  const b = findBot(o.id)
  const x = b.tasks?.find(y => y.id === o.task && (y.state === 'waiting' || overdue(y)))
  if (!x) throw new Error("that task doesn't wait any more")
  const t = now()
  if (o.act === 'ask') botMay(b), delete x.toldAt, ask(b, x, t)
  else if (o.act === 'wait') delete x.toldAt, (x.hushTill = t + 7 * DAY)
  else if (o.act === 'close') botTask({ id: b.id, op: 'done', task: x.id }) // as its Tasks tab's: what waited on it, and who gave it, told
  else if (o.act === 'due') setDue(x, dueOf(o.due)) // A342: Move…
  else throw new Error('act: ask, wait, due or close')
  save(), changed()
}
