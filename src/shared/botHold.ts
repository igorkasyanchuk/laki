// A131: why what's given to a bot waits before its turn: its spend a day is spent (till local midnight), or its spend a month (A143: till the 1st), its backend's plan
// limit (till its reset), or both (till the later). Pure: test/bot-hold.test.ts; kept and delivered by daemon/bots.ts
export type Hold = { why: 'budget' | 'plan' | 'both'; until: number; words: string }
export type HoldFacts = { day?: number /* A333: your daily cap, reached: everyone's */; spent: number; cap?: number; month?: true /* its Spend a month (A143): spent and cap are the month's */; guess?: boolean; plan?: { name: string; until: number } }
// A181: its backend at its plan's limit with nothing to go on with (Bot.limited, no on): till when what comes waits
type Limited = { backend: string; until: number; on?: number }
export const limitedTill = (l: Limited | undefined, own: string, now: number) => (l && l.on === undefined && l.backend === own && l.until > now ? l.until : undefined)
export const limitWords = (l: Limited | undefined, name: (backend: string) => string, now: number) => (l && l.on === undefined && l.until > now ? `${name(l.backend)} is at its limit: goes on at ${hm(l.until, now)}` : '')
const HOUR = 3600e3
// marked as its turn hits one: the soonest reset of the backends it tried (one said to the minute: a minute later, or one
// asked in that minute would say the next day's), else an hour, then twice as long each time, 6 hours at most. The same
// limit as before is told once (said)
export function limitedNext<L extends Limited & { n?: number; said?: true }>(was: L | undefined, own: L['backend'], resets: (number | undefined)[], now: number) {
  const known = resets.filter((x): x is number => x !== undefined)
  const held = was && was.on === undefined ? was : undefined
  const n = known.length ? undefined : (held?.n ?? 0) + 1
  const until = n ? now + Math.min(HOUR * 2 ** (n - 1), 6 * HOUR) : Math.max(now + 1000, Math.min(...known.map(t => (t % 60_000 ? t : t + 60_000))))
  const same = !!held?.said && (n ? n > 1 : Math.abs(until - held.until) < 5 * 60_000)
  return { backend: own, until, ...(n && { n }), ...(same && { said: true as const }) }
}
export const HELD_MAX = 20 // waiting at once, a bot

// the next local midnight, whatever the night's length (a day the clocks change)
export const midnight = (now: number) => new Date(now).setHours(24, 0, 0, 0)
export const nextMonth = (now: number) => (d => new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime())(new Date(now)) // A143: a month's cap ends then
export const hm = (t: number, now = t) => {
  const d = new Date(t)
  const at = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return t - now > 25 * 3600e3 ? `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${at}` : at
}
// a cap of 0 holds nothing: that bot takes nothing at all (bots.ts botMay refuses, as before)
export function holdOf(f: HoldFacts, now: number): Hold | undefined {
  const own = !!f.cap && f.spent >= f.cap
  const budget = own || !!f.day
  const plan = f.plan && f.plan.until > now ? f.plan : undefined
  if (!budget && !plan) return
  const until = Math.max(budget ? (own && f.month ? nextMonth : midnight)(now) : 0, plan?.until ?? 0)
  const spent = own ? `its $${f.cap} for ${f.month ? 'this month' : 'today'} is spent${f.guess ? ' (about)' : ''}` : `the user's daily cap of $${f.day} is reached`
  if (!plan) return { why: 'budget', until, words: `${spent}, next try at ${hm(until, now)}` }
  if (!budget) return { why: 'plan', until, words: `${plan.name}’s plan limit, resets at ${hm(until, now)}` }
  return { why: 'both', until, words: `${spent}, and ${plan.name}’s plan limit is reached: next try at ${hm(until, now)}` }
}
// what a task's text names, open as it was given: over since, the task isn't needed any more
export type About = { ws?: string; pr?: string; task?: string; name: string }
// a link or an id as a word of its own in the text, never a part of a longer one
const PART = /[\w/-]/
export function names(text: string, ref: string) {
  for (let i = ref ? text.indexOf(ref) : -1; i >= 0; i = text.indexOf(ref, i + 1)) if (!PART.test(text[i - 1] ?? ' ') && !PART.test(text[i + ref.length] ?? ' ')) return true
  return false
}
