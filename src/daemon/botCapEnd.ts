// A332: a turn of a bot's that reached its Spend a day or month while it ran: claude ended it at the budget it was given
// (--max-budget-usd, a claude that has it: agentCli.ts), OpenRouter's loop asks for a summary after the round that passed it;
// codex exec and an older claude are looked at every 20 s (A348, capWatch.ts); an ACP agent's turn as it ends. No failure: no error line, no retry, no fallback. Your own
// turn ends with the reason and Add $n today and go on (the same chat's session), or Leave it; one Laki started (a
// wake-up, a routine, another bot's ask) waits in its line like everything past the cap (botHold.ts): tomorrow, or as you raise it
import { type Bot } from '../shared/types.ts'
import { aiCardNow, aiWake, routeInner } from './ai.ts'
import { botChat } from './bots.ts'
import type { BotLeft } from './cap.ts'
import { state } from './core.ts'

export type Capped = { capped: BotLeft }
export const cappedOf = (e: unknown) => (e as Partial<Capped> | undefined)?.capped
const cappedErr = (left: BotLeft) => Object.assign(new Error(`its $${left.cap} a ${left.why} is spent`), { capped: left })
export const AGAIN = '[You began this and stopped as your spend limit was reached: what you did is above. Go on from there, not from the start.]\n'

// its last words are in the chat already (ai.ts aiAsk); waits: thrown to who asked, which keeps it (bots.ts)
export function cappedEnd(b: Bot, chat: string, left: BotLeft, waits: boolean) {
  capSay(b, chat, left, waits)
  if (waits) throw cappedErr(left)
}
function capSay(b: Bot, chat: string, left: BotLeft, waits: boolean) {
  const text = `I stopped here: my $${left.cap} a ${left.why} is spent.${waits ? ` I go on with this ${left.why === 'day' ? 'tomorrow' : 'next month'}, or once you raise it.` : ''}`
  const add = b.cap
  if (left.why === 'month' || !add || b.never) return aiWake.say(chat, `${text}${left.why === 'month' ? ' Spend a month is in my Settings.' : ''}`)
  aiCardNow(chat, text, [`Add $${add} today and go on`, 'Leave it'], { kind: 'follow', id: b.id, ids: [`cap:${add}`, waits ? 'waits' : 'go', chat], label: b.name })
}
// its card's pick (botGiveUp.ts giveUpPick), through its caller's rpc: the raise is the user's alone
export async function capPick(bot: string, ids: string[], n: number, rpc: (method: string, params: unknown) => Promise<unknown>): Promise<string> {
  const b = state.bots?.find(x => x.id === bot)
  if (!b) return 'That bot is gone.'
  if (n !== 0) return 'Left: I go on tomorrow, or once you raise my Spend a day.'
  const usd = Number(ids[0].slice(4))
  const chat = ids[2] ?? botChat(bot)
  await rpc('botSet', { id: bot, capAdd: usd })
  if (ids[1] === 'go') setTimeout(() => void routeInner.ask({ chat, text: 'Go on from where you stopped.' }).catch((e: Error) => aiWake.say(chat, `Not gone on: ${e.message}`)), 0) // its card closed by then
  return `$${usd} more today: on with it.`
}
