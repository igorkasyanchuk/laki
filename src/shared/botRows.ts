// A182: a bot that asks you, a row for each question (Needs you, a notification): its kept card (A130's Inbox), then one a
// chat, with the thread it's in. A daemon from before says one, in the main chat
import { batchMay } from './batchCard.ts'
import type { BotAskCard, BotView } from './types.ts'

export type BotRow = { id: string; text?: string; thread?: string; in?: string /* the thread's title */ }
export function botRows(b: Pick<BotView, 'state' | 'ask' | 'asks' | 'cards' | 'last'>): BotRow[] {
  if (b.state !== 'asks') return []
  const cards = b.cards ?? []
  const qs = (b.asks ?? (b.ask ? [b.ask] : [])).filter(q => !cards.some(c => c.id === q.id))
  const rows = [
    ...cards.slice(0, 1).map(c => ({ id: c.id, text: `${c.text} Until ${new Date(c.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.${cards.length > 1 ? ` And ${cards.length - 1} more.` : ''}`, thread: c.thread })),
    ...qs.map(q => ({ id: q.id, text: q.text, thread: q.thread?.id, in: q.thread?.title })),
  ]
  return rows.length ? rows : [{ id: '?', text: b.last }]
}
// U350: what of a bot's question is pressed outside its chat (the Bots board, its row in Needs you): each option with its
// place in the question's own list, less what this window may not pick (a batch's on a phone: batchCard.ts); none for a
// secret or one with more to read: chat says what its chat is for then. No question here (a kept card): its chat alone
export type AskPress = { options: { n: number; label: string }[]; more?: number; chat: string }
export function askPress(q: Pick<BotAskCard, 'options' | 'more' | 'vault' | 'open' | 'batch'> | undefined, bridge: boolean, answerOnly: boolean): AskPress {
  if (!q || q.vault || q.open) return { options: [], chat: q?.vault ? 'Type it in its chat' : q?.open ? 'Read it in its chat' : 'Open its chat' }
  return { options: q.options.map((label, n) => ({ n, label })).filter(o => q.batch === undefined || batchMay(q.batch, o.n, bridge, answerOnly)), ...(q.more && { more: q.more }), chat: 'Open chat' }
}
