// M52: the bots' day in one message (daemon/botsDaily.ts sends it): a line a bot with what it did, the first thing it said
// was done, then who waits for you. Empty: nothing happened. Pure; no question's text is an ask to answer there
import { type BotDigest, hmOk, type Settings } from './types.ts'

const BOTS = 6
const LINES = 10
const MAX = 1500
const cut = (s: string, n: number) => (t => (t.length > n ? `${t.slice(0, n - 1)}…` : t))(s.replace(/\s+/g, ' ').trim())
// a bot's dollars, ~ when some are a guess
export const usd = (r: { spend: number; guess?: true }) => `${r.guess ? '~' : ''}$${r.spend.toFixed(2)}`
export type DailyAsk = { text: string; ask?: string }
export function dailyText(d: Pick<BotDigest, 'rows' | 'spend'>, asks: DailyAsk[], o: { spend?: boolean; redact?: (s: string) => string } = {}): string {
  const mask = o.redact ?? (s => s)
  const row = (r: BotDigest['rows'][number]) => {
    const did = ([['merged', r.merged], ['shipped', r.shipped], ['archived', r.archived], ['other', r.other], ['failed', r.failed]] as const).filter(x => x[1]).map(([w, n]) => `${n} ${w}`).join(', ')
    const first = r.done.find(x => !x.bad) ?? r.done[0]
    return `• ${cut(r.name, 40)}: ${[did, o.spend && r.spend > 0 && usd(r), first && cut(mask(first.text.replace(/^\s*Done:\s*/i, '')), 120)].filter(Boolean).join(' · ') || 'at work'}`
  }
  const most = o.spend && d.spend > 0 && asks.length > 1 ? BOTS - 1 : BOTS // room for the sum under those who wait
  const bots = d.rows.slice(0, most).map(row)
  if (d.rows.length > most) bots.push(`…and ${d.rows.length - most} more`)
  if (!bots.length && !asks.length) return ''
  const room = LINES - bots.length - 1 - (o.spend && d.spend > 0 ? 1 : 0)
  const shown = asks.length > room - 1 ? asks.slice(0, Math.max(1, room - 2)) : asks
  const lines = [
    ...bots,
    ...(asks.length ? [`Waits for you (answer in Laki):`, ...shown.map(a => `• ${cut(a.text, 60)}${a.ask ? `: ${cut(mask(a.ask), 120)}` : ''}`), ...(shown.length < asks.length ? [`…and ${asks.length - shown.length} more`] : [])] : []),
    ...(o.spend && d.spend > 0 ? [`Spent in all: ${usd({ spend: d.spend, guess: d.rows.find(r => r.guess)?.guess })}`] : []),
  ].slice(0, LINES)
  const text = mask(lines.join('\n'))
  return text.length > MAX ? `${text.slice(0, MAX - 1)}…` : text
}
// the last time it was due: today at its hour, or yesterday's when that's yet to come (ms, local time)
export function dailyDue(at: string, now: number): number {
  const [h, m] = at.split(':').map(Number)
  const d = new Date(now)
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime()
  return today <= now ? today : new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, h, m).getTime()
}
// settingsSet's: kept as asked, or refused
export const botsDailyOk = (v: Settings['botsDaily']): Settings['botsDaily'] => {
  if (!v) return undefined
  if (!hmOk(v.at) || (v.to !== 'telegram' && v.to !== 'slack')) throw new Error('the daily summary: at as HH:MM, to telegram or slack')
  return { at: v.at, to: v.to, ...(v.spend === true && { spend: true as const }) }
}
