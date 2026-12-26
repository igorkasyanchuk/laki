// A130: where the user sees a confirmation a tool of a chat at work asks for: in that chat, or, when its bot has Never ask
// on (no cards there) and the act needs the user's Yes all the same, as one card kept for Needs you and the Inbox till
// it's answered or its time is up (daemon/ownerAsk.ts). A call from a chat not at work is nobody's: refused (ai.ts asking)
import type { AiAct, AiAsk } from './types.ts'

export type Way = 'chat' | 'inbox'
export const INBOX_ACTS: AiAct['kind'][] = ['archive', 'delete', 'tab', 'relay']
export const INBOX_TTL = 4 * 3600e3 // a card's: past it nothing is done
export const INBOX_MAX = 3 // open at once, a bot
// never: the bot's Never ask, which does a card's Yes itself as its turn ends; others: the act would touch a workspace or a
// tab the bot didn't start: never ask doesn't cover it, nor a delete, nor words sent as the user's
export const askWay = (o: { never: boolean; act?: AiAct['kind']; others?: boolean }): Way => (o.never && !!o.act && INBOX_ACTS.includes(o.act) && (o.act === 'delete' || o.act === 'relay' || !!o.others) ? 'inbox' : 'chat')
// the same request again: its act and what it's about, whatever the order
export const askKey = (a: Pick<AiAct, 'kind' | 'id' | 'items' | 'text'>) => [a.kind, ...(a.items ?? [a]).map(i => i.id).toSorted(), ...(a.kind === 'relay' ? [a.text ?? ''] : [])].join(' ')
// a typed answer to an open question: one of its options' words, or a short yes or no (an act's Yes is its first option,
// its No the last); none: -1
const YES = new Set(['yes', 'y', 'ok', 'okay', 'sure', 'do it', 'yep', 'yeah', 'go', 'go ahead', 'так', 'да', 'sí', 'si', 'oui', 'ja', 'tak'])
const NO = new Set(['no', 'n', 'cancel', 'nope', "don't", 'ні', 'нет', 'non', 'nein', 'nie'])
export function typedPick(a: AiAsk, text: string) {
  const w = text.trim().toLowerCase().replace(/[.!,\s]+$/, '')
  const i = a.options.findIndex(o => o.toLowerCase() === w)
  if (i >= 0) return i
  if (YES.has(w)) return a.act ? 0 : a.options.findIndex(o => /^(yes|ok|sure)\b/i.test(o))
  if (NO.has(w)) return a.act ? a.options.length - 1 : a.options.findIndex(o => /^(no|not|don't|cancel)\b/i.test(o))
  return -1
}
