// A194: why a bot's turns ran, in words (its Settings' Limits, laki bot cost --by)
import type { TurnWhy } from './types.ts'

export const WHY_WORDS: Record<TurnWhy, string> = { you: 'Your messages', routine: 'Routines', event: 'Events', wake: 'Wake-ups', checkin: 'Check-ins', bot: 'Other bots', client: 'Agents and clients', other: 'Not known' }
