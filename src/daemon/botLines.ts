// M50: a bot in Telegram's and Slack's /status and /bots: what it asks, its state and how long, its spend today. Plain
// text, each side's to escape; a question about a project Recording mode hides, or that may be about one, is left out
import { plainLine } from '../shared/island.ts'
import type { BotView } from '../shared/types.ts'
import { ageOf } from '../shared/when.ts'
import { state } from './core.ts'
import { redact } from './share.ts'

type Of = Pick<BotView, 'name' | 'state' | 'off' | 'at' | 'ask' | 'projects' | 'spentDay' | 'spentEst' | 'capDay'>
const ASK = 200
// it works in a private project, or in every one and one is private: which its question is about can't be told
export const mayHide = (b: Pick<Of, 'projects'>) => !!state.settings?.recording && state.projects.some(p => p.private && (!b.projects?.length || b.projects.includes(p.id)))
const age = (b: Of, now: number) => (b.at && now - b.at >= 60_000 ? ` · ${ageOf(now - b.at)}` : '')

export const botsAsking = (bots: Of[] | undefined, titles: boolean, now = Date.now()) =>
  (bots ?? []).filter(b => !b.off && b.state === 'asks').map(b => ({
    dot: '🟡',
    text: `${b.name}${age(b, now)}`,
    ask: !titles && b.ask?.text && !mayHide(b) ? redact((t => (t.length > ASK ? `${t.slice(0, ASK - 1)}…` : t))(plainLine(b.ask.text, ASK + 1))) : undefined,
    code: false,
  }))
// /bots' line: its name's dot, and what follows the name
export function botLine(b: Of, now = Date.now()): { dot: string; says: string } {
  const paused = !!state.settings?.botsPaused
  const does = b.off ? 'off' : paused ? 'paused' : b.state === 'asks' ? `asks you${age(b, now)}` : b.state === 'working' ? 'working' : `idle${age(b, now)}`
  const spent = b.spentDay ? `${b.spentEst ? '~' : ''}$${b.spentDay.toFixed(2)}` : ''
  const spend = b.capDay !== undefined ? ` · ${spent || '$0'} of $${b.capDay} today` : spent ? ` · ${spent} today` : ''
  return { dot: b.off || paused ? '⚪' : b.state === 'asks' ? '🟡' : b.state === 'working' ? '🔵' : '🟢', says: `${does}${spend}` }
}
