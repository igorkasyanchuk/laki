// A182: a bot that asks you, a row for each question (Needs you, a notification): its kept card (A130's Inbox), then one a
// chat, with the thread it's in. A daemon from before says one, in the main chat
import type { BotView } from './types.ts'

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
