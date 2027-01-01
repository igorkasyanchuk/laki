// F284: a bot's chat as a far client gets it (remote access: a phone, another browser): each tool line by its tool's name,
// without its arguments or what it did (botSteps.ts farLine). main.ts puts a call's answer and an `ai` event through here
import { farLine } from '../shared/botSteps.ts'
import type { ChatEv } from '../shared/aiPartial.ts'
import type { AiMsg } from '../shared/types.ts'

const botChat = (id: unknown) => typeof id === 'string' && id.startsWith('bot:')
const CHATS = new Set(['aiState', 'aiEarlier'])
export function farAnswer<R>(method: string, params: unknown, r: R): R {
  const chat = (r as { chat?: unknown } | undefined)?.chat
  const bots = method === 'botChats' /* its previous chats and closed threads, by its id */ || (CHATS.has(method) && botChat((params as { chat?: unknown } | undefined)?.chat))
  return bots && Array.isArray(chat) ? { ...r, chat: (chat as AiMsg[]).map(farLine) } : r
}
export function farEvent<E>(msg: E): E {
  const e = msg as (ChatEv & { ev?: unknown; of?: unknown }) | undefined
  if (e?.ev !== 'ai' || !botChat(e.of) || !(e.chat || e.delta)) return msg
  return { ...msg, ...(e.chat && { chat: e.chat.map(farLine) }), ...(e.delta && { delta: { ...e.delta, add: e.delta.add.map(farLine) } }) }
}
