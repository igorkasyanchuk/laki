// U163: the Bots Board's cards you closed, in this window only (laki.botsBoardClosed): each with the answer and the
// question it had, so a new one brings it back. Pure: test/bots-board.test.ts
import type { BotView } from '../../shared/types'

type Card = Pick<BotView, 'id' | 'at'> & { ask?: { id: string } }
export type Closed = Record<string, string>
export const cardKey = (b: Card) => `${b.at ?? 0} ${b.ask?.id ?? ''}`
export const isClosed = (b: Card, closed: Closed) => closed[b.id] === cardKey(b)
// one closed (or put back: on false); a bot that's gone leaves the list with it
export const closeCard = (closed: Closed, bots: Card[], id: string, on = true): Closed =>
  Object.fromEntries(bots.filter(b => (b.id === id ? on : isClosed(b, closed))).map(b => [b.id, cardKey(b)]))
