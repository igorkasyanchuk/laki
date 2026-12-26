// A131: why what's given to a bot waits before its turn: its spend a day is spent (till local midnight), its backend's plan
// limit (till its reset), or both (till the later). Pure: test/bot-hold.test.ts; kept and delivered by daemon/bots.ts
export type Hold = { why: 'budget' | 'plan' | 'both'; until: number; words: string }
export type HoldFacts = { spent: number; cap?: number; guess?: boolean; plan?: { name: string; until: number } }
export const HELD_MAX = 20 // waiting at once, a bot

// the next local midnight, whatever the night's length (a day the clocks change)
export const midnight = (now: number) => new Date(now).setHours(24, 0, 0, 0)
export const hm = (t: number, now = t) => {
  const d = new Date(t)
  const at = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return t - now > 25 * 3600e3 ? `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${at}` : at
}
// a cap of 0 holds nothing: that bot takes nothing at all (bots.ts botMay refuses, as before)
export function holdOf(f: HoldFacts, now: number): Hold | undefined {
  const budget = !!f.cap && f.spent >= f.cap
  const plan = f.plan && f.plan.until > now ? f.plan : undefined
  if (!budget && !plan) return
  const until = Math.max(budget ? midnight(now) : 0, plan?.until ?? 0)
  const spent = `its $${f.cap} for today is spent${f.guess ? ' (about)' : ''}`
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
