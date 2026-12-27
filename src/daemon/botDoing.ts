// U167: a bot's tool calls as they start and end, for its line in the window (shared/botDoing.ts: what may be said of them).
// In memory only: a key, a workspace's id it may see, and times; never an argument, a name or a result. By chat and call
// id; the last 3 finished kept a bot
import { type BotDoing, type DoingRec, doingKey } from '../shared/botDoing.ts'
import { now } from '../shared/clock.ts'
import { changed, state } from './core.ts'
import { botIdOf, botThreadOf } from './bots.ts'
import { silentTool, silentTools } from './botSilent.ts'
import { stepEnded, stepsOver, stepStart } from './botSteps.ts'

const active = new Map<string, Map<string, DoingRec>>() // chat → call id → what it does
const past = new Map<string, DoingRec[]>() // bot → the last 3
const LAST = 3
// the workspace a call is about: only one there is, in the bot's projects
export function wsOf(bot: string, args: unknown) {
  const a = args && typeof args === 'object' ? (args as { ws?: unknown; target?: unknown }) : {}
  const id = typeof a.ws === 'string' ? a.ws.split('/')[0] : typeof a.target === 'string' ? a.target.split('/')[0] : undefined
  const w = id ? state.workspaces.find(x => x.id === (state.tabs.find(t => t.id === id)?.workspace ?? id)) : undefined
  const its = state.bots?.find(b => b.id === bot)?.projects
  return w && (!its?.length || its.includes(w.project)) ? w.id : undefined
}
export function doingStart(chat: string, id: string, name: unknown, args: unknown) {
  silentTool(chat, id, true), stepStart(chat, id, name, args) // U169: every tool's, not the list's alone
  const bot = botIdOf(chat)
  const key = bot && doingKey(name, args)
  if (!key || active.get(chat)?.has(id)) return
  const ws = wsOf(bot, args)
  const thread = botThreadOf(chat)
  active.set(chat, (active.get(chat) ?? new Map<string, DoingRec>()).set(id, { key, ...(ws && { ws }), ...(thread && { thread }), at: now() }))
  changed()
}
export function doingEnd(chat: string, id: string, failed = false, result?: unknown /* U169: read for ids, numbers and why it failed; never kept */) {
  silentTool(chat, id, false), stepEnded(chat, id, failed, result)
  const r = active.get(chat)?.get(id)
  if (!r) return // not one of the list, or its turn is over
  active.get(chat)!.delete(id)
  const bot = botIdOf(chat)!
  past.set(bot, [{ ...r, end: now(), ...(failed && { failed: true as const }) }, ...(past.get(bot) ?? [])].slice(0, LAST))
  changed()
}
// a turn's end (its answer, a Stop, an error): what had no end is dropped, never called finished. An ACP agent that says no
// end of a call: at its next words or call
export function doingOver(chat: string) {
  stepsOver(chat), silentTools(chat)
  if (active.get(chat)?.size) changed()
  active.delete(chat)
}
export function doingOf(bot: string): BotDoing | undefined {
  const at = [...active].filter(([chat, m]) => m.size && botIdOf(chat) === bot).map(([, m]) => [...m.values()].at(-1)!).sort((a, b) => b.at - a.at)
  const last = past.get(bot)
  return at.length || last ? { ...(at.length && { now: at }), ...(last && { last }) } : undefined
}
