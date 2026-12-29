// A184: a bot's plain question with a default and a time (laki_ask's default and by): no answer by then, and Laki picks
// that option and tells the bot so, once, in a turn that isn't the user's (t.own false: a merge of another's workspace
// still asks). Never a card Laki acts on, a permission, looks or several questions. An answer, any words of yours or Wait
// for me first drops it; while the bot is off, paused, quiet or past its spend, it waits and the card says why. The
// question's auto is in the chat's own file, so a restart goes on with it. A347: its time gone by while the Mac slept or
// Laki wasn't running: GRACE first, of time awake, so it isn't gone with before you saw it
import type { AskAuto } from '../shared/askAuto.ts'
import { now } from '../shared/clock.ts'
import { type AiAsk, type AiMsg, askOpen, asksLive, type Bot, restTill } from '../shared/types.ts'
import { atOrThrow } from '../shared/when.ts'
import { aiWake, changed, thread } from './ai.ts'
import { botIdOf, botReport, botsPaused, botThreadOf } from './bots.ts'
import { botOver, dayOver } from './cap.ts'
import { state } from './core.ts'
import { sleptIn } from './flowSleep.ts'

const [SOON, LATE] = [10 * 60_000, 24 * 3600_000]
const GRACE = Number(process.env.LAKI_ASK_GRACE_MS) || 10 * 60_000 // tests' shorter
// what hid its time from you: this daemon started after it, or it fell in a nap (flowSleep.ts; main.ts' scheduleTick notes one just over first)
const missed = (at: number): AskAuto['slept'] => (at < now() - process.uptime() * 1000 ? 'laki' : sleptIn(at - 1000, at + 1000) > 0 ? 'mac' : undefined)
const waiting = new Map<string, string>() // an ask's id → its chat
const botOfChat = (chat: string) => state.bots?.find(b => b.id === botIdOf(chat))

// laki_ask's default and by, checked before the question is put
export function autoOf(chat: string, p: { default?: unknown; by?: unknown }, options: string[], plain: boolean): AskAuto | undefined {
  if ([p.default, p.by].every(x => x == null || x === '')) return // a model's every field filled: none
  if (!botOfChat(chat)) throw new Error("default and by: a bot's question only")
  if (!plain) throw new Error('default and by: a plain question only, never what needs their yes')
  const n = options.indexOf(String(p.default ?? '').trim().slice(0, 200))
  if (n < 0) throw new Error('default: one of its options, word for word')
  const by = String(p.by ?? '').trim()
  const at = by ? atOrThrow(/^\d+\s*[mh]\w*$/i.test(by) ? `in ${by}` : by) : NaN
  if (!(at - now() >= SOON - 60_000 && at - now() <= LATE + 60_000)) throw new Error('by: 10 minutes to 24 hours from now (2h, 10:00)')
  return { n, at }
}
export const autoPut = (chat: string, ask: AiAsk) => void (ask.auto && waiting.set(ask.id, chat))
export const autoSeen = (chat: string, msgs: AiMsg[]) => msgs.forEach(m => m.ask?.auto && !m.ask.auto.done && askOpen(m) && waiting.set(m.ask.id, chat)) // as the daemon starts

const heldWhy = (b: Bot, at: number) => (b.off || state.settings?.bots !== true ? `${b.name} is off` : botsPaused() ? 'bots are paused' : (till => till && `it's quiet till ${till}`)(restTill(b, at)) || (botOver(b) || dayOver() ? 'its spend is at its limit' : undefined))
// botWork.ts botsTick
export function autoTick(at = now()) {
  for (const [id, chat] of [...waiting]) {
    const b = botOfChat(chat)
    const t = b && thread(chat)
    const m = t?.chat.find(x => x.ask?.id === id)
    const a = m?.ask?.auto
    if (!b || !t || !a || !askOpen(m!) || !asksLive(t.chat)(m!, t.chat.indexOf(m!))) {
      waiting.delete(id)
      continue
    }
    if (a.at > at || aiWake.active(b.id)) continue
    const why = heldWhy(b, at)
    if (why) {
      if (a.held !== why) (a.held = why), changed(t)
      continue
    }
    delete a.held
    const hid = missed(a.at) // the grace's own time too: a Mac that wakes for a minute at night hasn't shown you anything
    if (hid) {
      Object.assign(a, { at: at + GRACE, slept: hid })
      changed(t)
      continue
    }
    waiting.delete(id)
    a.done = at
    m!.ask!.picked = m!.ask!.options[a.n]
    changed(t)
    botReport(b.id, `The user did not answer your question “${m!.text.replace(/\s+/g, ' ').slice(0, 300)}” in time. You said you would go with “${m!.ask!.picked}”: go on with it. This is not the user's approval of anything: what needs their yes still does`, undefined, botThreadOf(chat))
  }
}
// Wait for me: the question stays, with no time
export function botAskWait(o: { chat: string; id: string }) {
  const t = thread(String(o.chat ?? ''))
  const m = t.chat.find(x => x.ask?.id === o.id)
  if (!botOfChat(t.id) || !m?.ask?.auto || !askOpen(m)) throw new Error('no such question waits')
  delete m.ask.auto
  waiting.delete(m.ask.id)
  changed(t)
}
