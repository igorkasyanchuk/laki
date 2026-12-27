// A134: a bot's turn that went silent: nothing from its agent and no tool of its at work. SAID on: one line in its chat,
// one push, the chat's strip (the view's silent); ENDED on, a turn Laki started itself (a wake-up, a routine, another
// bot's message) is ended with silentWhy, never as your Stop, so its events come again (bots.ts retrySplit); yours never
// is. A tool at work (TOOL at most), a permission or question that waits on you and the Mac's sleep are no silence. In
// memory only, by chat; ai.ts and botDoing.ts tell it of each sign: its start, a line, an update, a tool's start and end
import { hm } from '../shared/botHold.ts'
import { awake } from './flowSleep.ts'

const [SAID, ENDED, TOOL] = process.env.LAKI_BOT_SILENT_MS?.split(',').map(Number) ?? [10 * 60_000, 20 * 60_000, 30 * 60_000]
export const SILENT_TICK = Math.min(30_000, SAID / 2)
type Turn = { by: string; bot: string; yours: boolean; sign: number; tools: Map<string, number>; said?: true; shown?: true }
const turns = new Map<string, Turn>()
let changed = () => {} // core's: the view goes out again (main.ts)
export const silentWire = (f: () => void) => void (changed = f)
export type SilentHooks = { waits: (chat: string) => boolean; end: (chat: string, why: string) => void; note: (chat: string, text: string) => void; push: (bot: string, text: string, how: string) => void }

export const silentWhy = `Stopped after ${Math.round(ENDED / 60_000)} min of silence` // the turn's error, and how bots.ts knows it
export const silentStart = (chat: string, t: Pick<Turn, 'by' | 'bot' | 'yours'>) => void turns.set(chat, { ...t, sign: Date.now(), tools: new Map() })
export const silentOver = (chat: string) => void turns.delete(chat)
export function silentSign(chat: string, at = Date.now()) {
  const t = turns.get(chat)
  if (!t) return
  t.sign = at
  if (t.shown) delete t.shown, changed() // it spoke again: its strip goes
}
export function silentTool(chat: string, id: string, on: boolean) {
  silentSign(chat)
  if (on) turns.get(chat)?.tools.set(id, Date.now())
  else turns.get(chat)?.tools.delete(id)
}
// an ACP agent that says no call's end: its last ones are over by its next words
export const silentTools = (chat: string) => void turns.get(chat)?.tools.clear()
// the strip's: the chat and since when
export const silentOf = (chats: (chat: string) => boolean) => [...turns].flatMap(([chat, t]) => (t.shown && chats(chat) ? [{ chat, at: t.sign, by: t.by }] : []))
// Keep waiting: the 10 minutes start over; the line and the push stay said once a turn
export function silentKeep(chat: string) {
  if (!turns.has(chat)) throw new Error('that turn is over')
  silentSign(chat)
  return { ok: true }
}
let last = 0
export function silentTick(h: SilentHooks, now = Date.now()) {
  const woke = last > 0 && now - last > 60_000 + 3 * SILENT_TICK // the Mac slept: its nap may not be told yet (flowSleep.ts)
  last = now
  if (woke) return
  for (const [chat, t] of turns) {
    if (h.waits(chat) || [...t.tools.values()].some(at => now - at < TOOL)) {
      silentSign(chat, now)
      continue
    }
    const quiet = awake(t.sign, now)
    if (quiet < SAID) continue
    if (!t.yours && quiet >= ENDED) {
      h.end(chat, silentWhy)
      continue
    }
    if (!t.shown) (t.shown = true), changed()
    if (t.said) continue
    t.said = true
    const text = `Nothing from ${t.by} for ${Math.round(SAID / 60_000)} min (since ${hm(t.sign, now)}).${t.yours ? ' Stop ends the turn.' : ` Laki stops it after ${Math.round(ENDED / 60_000)}, and what it was told comes again.`}`
    h.note(chat, `[Laki] ${text}`)
    h.push(t.bot, text, 'went silent')
  }
}
