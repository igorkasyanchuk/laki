// When a scheduled task runs, from a line of English (the daemon schedules with it, the form previews it):
//   every day at 2am except weekends · weekdays at 9:00 · mon, wed and fri at 18:30 · every 2 hours from 9am to 6pm
//   every 30 minutes · hourly on weekends · at 9am and 5pm · tomorrow at 7am · once at 23:00
//   weekdays at 9am; fri at 4pm · weekdays at 9am and fridays at 16:00 (several times: a part each)
// A rule is the days of the week (0 Sunday … 6) and the times on them (minutes after midnight), in the Mac's time zone, or
// in tz's (an IANA name: a task pinned to New York's 9:00 keeps it wherever the Mac is, and as either's clocks change);
// also: more such parts, each its own days and times (a time two parts share runs once); once: it runs one time, at
// the first of them.
// Or a cron expression (parseCron: the five fields, @hourly…): kept whole as cron, its days every weekday it may run
// on and its times each minute of the day it runs at (what partsOf's readers count: a missed run's catch-up)
import { DAY_LABEL, MONTHS, stamp } from './stamp.ts'

export { stamp }
export type Part = { days: number[]; times: number[] }
export type Cron = { expr: string; minute: number[]; hour: number[]; day: number[]; month: number[]; weekday: number[]; anyDay: boolean; anyWeekday: boolean }
export type Rule = Part & { once?: boolean; also?: Part[]; cron?: Cron; tz?: string }
export const partsOf = (r: Rule): Part[] => [{ days: r.days, times: r.times }, ...(r.also ?? [])]

export const MIN_EVERY = 5 // minutes: the shortest interval

// ---------- a day and a time in a zone (none: the Mac's own). Intl's, not Temporal: the CLI runs on node 22 too
type Day = { y: number; m: number; d: number; dow: number } // m: 0-11
const DAY_MS = 86400e3
const zones = new Map<string, Intl.DateTimeFormat>()
// what the zone's clock is ahead of UTC by at t, in ms
function ahead(t: number, tz: string): number {
  let f = zones.get(tz)
  if (!f) zones.set(tz, (f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })))
  const p = Object.fromEntries(f.formatToParts(t).map(x => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000
}
const dayOf = (t: number, tz?: string): Day => {
  const d = tz ? new Date(t + ahead(t, tz)) : new Date(t)
  return tz ? { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay() } : { y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), dow: d.getDay() }
}
// i days on, by the calendar (never 24 h: a day a clock changes on has 23 or 25)
const dayOn = (a: Day, i: number): Day => (d => ({ y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay() }))(new Date(Date.UTC(a.y, a.m, a.d + i)))
// the moments (ms) of a day's times (minutes after its midnight). A time the clocks skip (02:30 as they go forward) is an
// hour later, one they repeat its first: what Date does for the Mac's own
function* momentsOf(a: Day, times: number[], tz?: string) {
  if (!tz) {
    for (const t of times) yield new Date(a.y, a.m, a.d, Math.floor(t / 60), t % 60).getTime()
    return
  }
  const midnight = Date.UTC(a.y, a.m, a.d)
  const [was, is] = [ahead(midnight - DAY_MS, tz), ahead(midnight + 2 * DAY_MS, tz)] // the same on both sides: no change that day
  for (const t of times) {
    const wall = midnight + t * 60e3
    yield was === is || ahead(wall - was, tz) === was ? wall - was : ahead(wall - is, tz) === is ? wall - is : wall - was
  }
}
// the zone a person names: its IANA name (any case), or a city of one (new york, London); undefined: none such
export function zoneOf(text: string): string | undefined {
  const said = text.trim().replace(/\s+/g, '_').toLowerCase()
  if (!said) return undefined
  const all = Intl.supportedValuesOf('timeZone')
  const hit = all.find(z => z.toLowerCase() === said) ?? all.find(z => z.toLowerCase().endsWith(`/${said}`))
  if (hit) return hit
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: said }).resolvedOptions().timeZone // UTC, an older name (US/Eastern)
  } catch {
    return undefined
  }
}
// in words: New York, Buenos Aires, UTC
export const zoneName = (tz: string) => tz.split('/').pop()!.replaceAll('_', ' ')
// a moment as the zone's clock says it and as this one's does: 9:00 New York · 16:00 here (one of them when they agree);
// hour: how this one's is said on the same day there and here (the day said once)
export function bothClocks(t: number, tz: string | undefined, say: (t: number, tz?: string) => string, hour = say): string {
  const here = say(t)
  return !tz || say(t, tz) === here ? here : `${say(t, tz)} ${zoneName(tz)} · ${dayOf(t).d === dayOf(t, tz).d ? hour(t) : here} here`
}

const NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const DAY = '(sun|mon|tue|wed|thu|fri|sat)[a-z]*'
const TIME = String.raw`(\d{1,2})(?::(\d{2}))?\s*(am|pm)?`
const ALL = [0, 1, 2, 3, 4, 5, 6]
const DAY_WORD = '(?:week ?days?|work ?days?|weekends?|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*)'
// except weekends · but not on fri · excluding mon and tue: only the days, so what follows them (at 2am) still counts
const EXCEPT = new RegExp(`\\b(?:except|but not|excluding|not on|not|no|skip(?:ping)?)(?: on)? (${DAY_WORD}(?:(?: , | and | or | ?[-–] ?| to | through | thru )${DAY_WORD})*)\\b`, 'g')

// "2am" → 120, "14:30" → 870, "noon" → 720; null for a time that can't be
function minutes(h: string, m = '0', ap = ''): number | null {
  let hour = Number(h)
  const min = Number(m)
  if (min > 59) return null
  if (ap) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (ap.startsWith('p') ? 12 : 0)
  } else if (hour > 23) return null
  return hour * 60 + min
}

function daysIn(s: string): number[] {
  const out = new Set<number>()
  if (/\b(every ?day|daily|each day|all days)\b/.test(s)) ALL.forEach(d => out.add(d))
  if (/\b(week ?days?|work ?days?)\b/.test(s)) [1, 2, 3, 4, 5].forEach(d => out.add(d))
  if (/\bweekends?\b/.test(s)) [0, 6].forEach(d => out.add(d))
  const rest = s.replace(new RegExp(`\\b${DAY}\\s*(?:-|–|to|through|thru)\\s*${DAY}`, 'g'), (_, a: string, b: string) => {
    for (let d = NAMES.indexOf(a); ; d = (d + 1) % 7) {
      out.add(d)
      if (d === NAMES.indexOf(b)) break
    }
    return ' '
  })
  for (const m of rest.matchAll(new RegExp(`\\b${DAY}\\b`, 'g'))) out.add(NAMES.indexOf(m[1]))
  return [...out].sort()
}

const tidy = (text: string) => ` ${text.toLowerCase().replace(/\b([ap])\.m\.?/g, '$1m').replace(/(\d)\.(\d\d)(?!\d)/g, '$1:$2').replace(/[,;&]/g, ' , ').replace(/[.!?]/g, ' ').replace(/\s+/g, ' ')} `

// several times in one line: split at ";" (a comma would read as a list of days or times), or at " and " when what's
// before it has a time and what's after starts with days (weekdays at 9am and fri at 4pm; never at 9 and 17:30); a
// part that then reads as nothing (at 9am on mondays and fridays: "fridays" has no time) reads its ";" bit whole
const SPLIT = new RegExp(`\\s+and\\s+(?=(?:on\\s+|every\\s+|each\\s+)?(?:${DAY_WORD}|every ?day|daily|tomorrow)\\b)`, 'i')
const andsOf = (b: string) => {
  const out: string[] = []
  let rest = b
  for (let m = SPLIT.exec(rest); m; m = SPLIT.exec(rest)) {
    const head = rest.slice(0, m.index)
    if (!new RegExp(`\\b${TIME}`).test(head.replace(new RegExp(`\\b${DAY_WORD}\\b`, 'gi'), ' ')) || !/\d|noon|midnight|hourly|every/i.test(head)) break
    out.push(head)
    rest = rest.slice(m.index + m[0].length)
  }
  return [...out, rest]
}
// T9: "after <task name>": as that task's run ends done; "…, any" / "…, either way" / "after <name> ends": however it
// ended. The name is the task's name or id, found by the caller (schedule.ts' scheduleSet, the page's form)
export function parseAfter(text: string): { name: string; when: 'done' | 'any' } | undefined {
  const m = /^\s*after\s+(.+?)\s*$/i.exec(text)
  if (!m) return undefined
  const either = /(?:(?:,\s*|\s+)(?:either way|any|done or not)|\s+ends)$/i // its own word: Company isn't Comp, any
  const name = m[1].replace(either, '').replace(/,?\s+(?:is\s+)?done$/i, '').replace(/^["'“]|["'”]$/g, '').trim()
  return name ? { name, when: either.test(m[1]) ? 'any' : 'done' } : undefined
}
// English first, then a cron expression; an error in the words of the one it looks like
// tz: its days and times are that zone's (tomorrow too)
export function parseWhen(text: string, now = Date.now(), tz?: string): Rule | { error: string } {
  const r = parseLine(text, now, tz)
  return tz && !('error' in r) ? { ...r, tz } : r
}
function parseLine(text: string, now: number, tz?: string): Rule | { error: string } {
  if (/^\s*@/.test(text)) return parseCron(text, now) // @hourly…: cron's, never words
  const en = parseEnglish(text, now, tz)
  if (!('error' in en)) return en
  const c = parseCron(text, now)
  return 'error' in c && !looksCron(text) ? en : c
}
function parseEnglish(text: string, now: number, tz?: string): Rule | { error: string } {
  const bits = text.split(';').filter(b => b.trim())
  const rules: Rule[] = []
  for (const b of bits) {
    const ands = andsOf(b).map(x => parseOne(x, now, tz))
    const rs = ands.length > 1 && ands.some(r => 'error' in r) ? [parseOne(b, now, tz)] : ands
    for (const r of rs) {
      if ('error' in r) return bits.length > 1 ? { error: `${b.trim()}: ${r.error}` } : r
      rules.push(r)
    }
  }
  if (rules.length < 2) return rules[0] ?? parseOne(text, now, tz)
  const [first, ...more] = rules
  return { days: first.days, times: first.times, ...(rules.some(r => r.once) ? { once: true } : {}), also: more.map(r => ({ days: r.days, times: r.times })) }
}
function parseOne(text: string, now: number, tz?: string): Rule | { error: string } {
  let s = tidy(text)
  s = s.replace(/\b(\d{1,2}(?::\d\d)?) (?:in the )?(morning|afternoon|evening)\b/g, (_, t: string, w: string) => `${t}${w === 'morning' ? 'am' : 'pm'}`) // at 3 in the afternoon
  if (/\bevery (\d+ |other )(days?|weeks?)\b|\bevery (\d+ )?(months?|years?)\b|\b(monthly|yearly)\b/.test(s)) return { error: 'Every few days isn’t a choice: name the days (mon and thu at 9am)' }
  let once = /\b(?:once|one time)\b(?! (?:a|per|each|every) )/.test(s) // not once a day
  let days: number[] | undefined
  if (/\btomorrow\b/.test(s)) {
    once = true
    days = [(dayOf(now, tz).dow + 1) % 7]
  }
  let skipped = ''
  s = s.replace(EXCEPT, (_, d: string) => ((skipped += ` ${d}`), ' '))
  if (/\b(?:except|but not|excluding|not on|skip(?:ping)?)\b/.test(s)) return { error: 'Except which days? (except weekends, but not fri)' }
  const skip = daysIn(skipped)
  days ??= daysIn(s)
  if (!days.length) days = ALL
  days = days.filter(d => !skip.includes(d))
  if (!days.length) return { error: 'That leaves no days to run on' }

  // every 30 minutes · every 2 hours from 9am to 6pm · hourly
  s = s.replace(/\bnoon\b/g, '12pm').replace(/\bmidnight\b/g, '12am')
  let times: number[] = []
  const every = /\bevery (\d+ )?(minutes?|mins?|hours?|hrs?)\b|\b(hourly)\b|\bevery (half an? hour)\b/.exec(s)
  if (every) {
    const n = Number(every[1] ?? 1)
    const step = every[3] ? 60 : every[4] ? 30 : /^h/.test(every[2]) ? n * 60 : n
    if (step < MIN_EVERY) return { error: `At most every ${MIN_EVERY} minutes` }
    s = s.replace(every[0], ' ')
    let [from, to] = [0, 24 * 60 - 1]
    const span = new RegExp(`\\b(?:from|between) ${TIME} (?:to|and|until|till|-) ${TIME}`).exec(s)
    if (span) {
      const a = minutes(span[1], span[2], span[3])
      const b = minutes(span[4], span[5], span[6])
      if (a === null || b === null || b <= a) return { error: 'From when to when? (from 9am to 6pm)' }
      ;[from, to] = [a, b]
      s = s.replace(span[0], ' ')
    }
    for (let t = from; t <= to; t += step) times.push(t)
  }
  // at 2am · at 9 and 17:30 · noon · midnight: a bare number only after at / and / a comma
  for (const m of s.matchAll(new RegExp(`\\b${TIME}(?![\\d:])`, 'g'))) {
    if (!m[2] && !m[3] && !/(?:\bat|\band|,|@)\s*$/.test(s.slice(0, m.index))) continue
    const t = minutes(m[1], m[2], m[3])
    if (t === null) return { error: `${m[0].trim()} isn’t a time` }
    if (every) return { error: 'From when to when? (from 9am to 6pm)' } // "until 5pm": a bound it would ignore
    times.push(t)
  }
  times = [...new Set(times)].sort((a, b) => a - b)
  if (!times.length) return { error: 'At what time? (every day at 9am)' }
  return { days, times, ...(once ? { once } : {}) }
}

// the first time the rule says after `after` (ms), or undefined (no days or times; a cron rule's none in 5 years)
export function nextRun(r: Rule, after: number): number | undefined {
  if (r.cron) return cronNext(r.cron, after, r.tz)
  if (r.also?.length) return partsOf(r).map(p => nextRun({ ...p, tz: r.tz }, after)).reduce<number | undefined>((a, b) => (a === undefined ? b : b === undefined ? a : Math.min(a, b)), undefined)
  const d = dayOf(after, r.tz)
  for (let i = 0; i <= 7; i++) {
    const day = dayOn(d, i)
    if (!r.days.includes(day.dow)) continue
    for (const at of momentsOf(day, r.times, r.tz)) if (at > after) return at
  }
}

// a reminder's moment (Calendar): ms, a date (2026-10-20: 9am that day; 2026-10-20 14:30; an ISO time), a length from now
// (in 30m, in 2 hours, in 3 days, in 1w) or a day and time parseWhen reads (tomorrow at 9am, fri at 5pm, at 18:30): its
// next time after now
// tz: the zone its day and time are in (W17)
export function parseAt(text: string | number, now = Date.now(), tz?: string): number | { error: string } {
  const say = { error: 'When? (tomorrow at 9am, in 2h, fri at 5pm, 2026-10-20 14:30)' }
  if (typeof text === 'number') return Number.isFinite(text) ? text : say
  const s = String(text ?? '').trim().toLowerCase()
  const rel = /^in (\d+(?:\.\d+)?) ?(m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?)$/.exec(s)
  if (rel) return now + Number(rel[1]) * { m: 60000, h: 3600000, d: 86400000, w: 604800000 }[rel[2][0] as 'm' | 'h' | 'd' | 'w']
  const day = /^(\d{4})-(\d{2})-(\d{2})(?:[ t](\d{1,2}):(\d{2}))?$/.exec(s)
  if (day) {
    const on = dayOn({ y: +day[1], m: +day[2] - 1, d: +day[3], dow: 0 }, 0)
    return on.m === +day[2] - 1 && on.d === +day[3] && (!day[4] || (+day[4] < 24 && +day[5] < 60)) ? momentsOf(on, [(day[4] ? +day[4] : 9) * 60 + (day[5] ? +day[5] : 0)], tz).next().value! : say // no 2026-02-31
  }
  if (/^\d{4}-\d{2}-\d{2}t/.test(s) && !Number.isNaN(Date.parse(text))) return Date.parse(text)
  const r = parseWhen(s, now, tz)
  if ('error' in r) return { error: `${r.error.replace(/\(.*\)/, '').trim()} (tomorrow at 9am, in 2h, 2026-10-20 14:30)` }
  return nextRun(r, now) ?? say
}

// a reminder's when that repeats: words that say again and again (every weekday at 9am, mondays at 5pm, daily at 8:30)
export const REPEATS = /\b(every|each|daily|hourly|nightly|week ?days|work ?days|weekends|(?:sun|mon|tues|wednes|thurs|fri|satur)days)\b/i
// a reminder's when, in words: a repeating rule (REPEATS: parseWhen's, its next time; every: the words) or one moment
// (parseAt)
export function whenOf(text: string, now = Date.now()): { at: number; every?: string } | { error: string } {
  const s = String(text ?? '').trim()
  if (!REPEATS.test(s)) return (at => (typeof at === 'number' ? { at } : at))(parseAt(s, now))
  const r = parseWhen(s, now)
  if ('error' in r) return r
  const at = nextRun(r, now)
  return at === undefined ? { error: 'When? (every weekday at 9am)' } : r.once ? { at } : { at, every: s }
}

// parseAt's time, or its words as an error: ms as digits too (laki new --at, MCP's start_at)
export function atOrThrow(v: unknown) {
  const t = parseAt(typeof v === 'number' || /^\d+$/.test(String(v)) ? Number(v) : String(v))
  if (typeof t !== 'number') throw new Error(t.error)
  return t
}

// widgets' working hours (Settings › Widgets): 9am-9pm · weekdays 8:00 to 18:30 · 22:00-6:00 except weekends. to before
// from: across midnight (the night belongs to the day it starts on). Empty: always
export type Hours = { days: number[]; from: number; to: number }
export function parseHours(text: string): Hours | { error: string } {
  let s = tidy(text).replace(/\bnoon\b/g, '12pm').replace(/\bmidnight\b/g, '12am')
  const span = new RegExp(`\\b${TIME}\\s*(?:-|–|to|until|till|and)\\s*${TIME}(?![\\d:])`).exec(s)
  if (!span) return { error: 'From when to when? (9am-9pm weekdays)' }
  let from = minutes(span[1], span[2], span[3])
  let to = minutes(span[4], span[5], span[6])
  if (from !== null && to !== null && !span[3] && span[6] === 'pm' && from + 720 < to) from += 720 // 1-5pm: 13:00
  if (from !== null && to !== null && !span[6] && to < from && from <= 720 && to < 720) to += 720 // 9-5, 9am-5, noon-6: to 17:00, 18:00
  if (from === null || to === null || from === to) return { error: 'From when to when? (9am-9pm weekdays)' }
  s = s.replace(span[0], ' ')
  let skipped = ''
  s = s.replace(EXCEPT, (_, d: string) => ((skipped += ` ${d}`), ' '))
  if (/\b(?:except|but not|excluding|skip(?:ping)?)\b/.test(s)) return { error: 'Except which days? (except weekends)' }
  const skip = daysIn(skipped)
  const named = daysIn(s)
  const days = (named.length ? named : ALL).filter(d => !skip.includes(d))
  if (!days.length) return { error: 'That leaves no days' }
  return { days, from, to }
}
// is it within them now
export function inHours(h: Hours, now = Date.now()) {
  const d = new Date(now)
  const t = d.getHours() * 60 + d.getMinutes()
  if (h.from < h.to) return h.days.includes(d.getDay()) && t >= h.from && t < h.to
  return (h.days.includes(d.getDay()) && t >= h.from) || (h.days.includes((d.getDay() + 6) % 7) && t < h.to)
}

// W9, W17: when a day's working hours (from, to: minutes after midnight, on those days) begin next ('work') or today's end
// ('off'), by tz's clock (none: the Mac's); now when it's so already; undefined: no such day
export function hoursEdge(h: Hours, want: 'work' | 'off', now: number, tz?: string): number | undefined {
  const at = (a: Day, t: number) => momentsOf(a, [t], tz).next().value as number
  const d = dayOf(now, tz)
  const inside = h.days.includes(d.dow) && now >= at(d, h.from) && now < at(d, h.to)
  if ((want === 'work') === inside) return now
  if (want === 'off') return at(d, h.to)
  for (let i = 0; i < 8; i++) {
    const day = dayOn(d, i)
    if (h.days.includes(day.dow) && at(day, h.from) > now) return at(day, h.from)
  }
}

const hhmm = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`

// Schedules' near mark: each task on whose next time is within 5 minutes of another of its project's (their agents and
// worktrees start together), with those. ponytail: next times only, not every time two rules share
export const NEAR_MS = 5 * 60e3
export function nearTimes<T extends { id: string; project: string; on: boolean; next?: number; archived?: unknown }>(tasks: T[]): Map<string, T[]> {
  const on = tasks.filter(t => t.on && !t.archived && t.next !== undefined)
  const out = new Map<string, T[]>()
  for (const a of on) {
    const near = on.filter(b => b !== a && b.project === a.project && Math.abs(b.next! - a.next!) <= NEAR_MS)
    if (near.length) out.set(a.id, near)
  }
  return out
}

// "Weekdays at 02:00", "Mon, Wed, Fri every 30 min from 09:00 to 17:30", "Once: Sat at 07:00"
export function describe(r: Rule): string {
  if (r.tz) return `${describe({ ...r, tz: undefined })} ${r.tz.includes('/') ? `${zoneName(r.tz)} time` : r.tz}`
  if (r.cron) return cronWords(r.cron)
  if (r.also?.length) return (r.once ? 'Once, the first of: ' : '') + partsOf(r).map(p => describe(p)).join('; ')
  const k = r.days.join()
  const days = k === '0,1,2,3,4,5,6' ? 'Every day' : k === '1,2,3,4,5' ? 'Weekdays' : k === '0,6' ? 'Weekends' : r.days.map(d => DAY_LABEL[d]).join(', ')
  const t = r.times
  const step = t.length > 3 ? t[1] - t[0] : 0
  const even = step > 0 && t.every((x, i) => !i || x - t[i - 1] === step)
  const times = even ? `every ${step % 60 ? `${step} min` : step === 60 ? 'hour' : `${step / 60} hours`} from ${hhmm(t[0])} to ${hhmm(t[t.length - 1])}` : `at ${t.map(hhmm).join(', ')}`
  return r.once ? `Once, ${days === 'Every day' ? '' : `${days} `}${times}` : `${days} ${times}`
}

// the minutes of the day (sorted) a rule runs at on the day that holds `day` (ms): the Calendar's, in the Mac's time (a
// zone's: of its day before, that day and the one after, the moments that fall on this one here)
export function minutesOn(r: Rule, day: number): number[] {
  const on = (d: Day) => (r.cron ? (cronDay(r.cron, d) ? r.times : []) : partsOf(r).flatMap(p => (p.days.includes(d.dow) ? p.times : [])))
  const d = dayOf(day)
  const mins = !r.tz ? on(d) : [-1, 0, 1].flatMap(i => (z => [...momentsOf(z, on(z), r.tz)])(dayOn(d, i))).filter(t => (x => x.y === d.y && x.m === d.m && x.d === d.d)(dayOf(t))).map(t => (x => x.getHours() * 60 + x.getMinutes())(new Date(t)))
  return [...new Set(mins)].sort((a, b) => a - b) // a time two parts share: once
}

// ---------- cron: minute hour day-of-month month day-of-week, as cron has them: numbers, lists (1,15), ranges (9-17),
// steps (*/20, 0-30/10, 5/15), names (jan-dec, sun-sat; 7 is Sunday too), @hourly @daily @weekly @monthly. Not seconds,
// ? or L, W and #: an error names the field. Day-of-month and day-of-week both set: either one (cron's OR); one of
// them starting with * (*/2 too, as Vixie cron has it): both hold. In the Mac's time zone (or the rule's tz), a DST day as the English rules have it (nextRun's)
const CRON_FIELDS: { name: string; min: number; max: number; names?: readonly string[]; from?: number }[] = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], from: 1 },
  { name: 'day of week', min: 0, max: 7, names: NAMES, from: 0 },
]
const AT_CRON: Record<string, string> = { '@hourly': '0 * * * *', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@weekly': '0 0 * * 0', '@monthly': '0 0 1 * *' }
const looksCron = (t: string) => /^@\w+$/.test(t.trim()) || (/^[\d*]/.test(t.trim()) && t.trim().split(/\s+/).length >= 5 && /^[\w*,\-/?#\s]+$/.test(t.trim()))
export function parseCron(text: string, now = Date.now()): Rule | { error: string } {
  const raw = text.trim().toLowerCase()
  const expr = AT_CRON[raw] ?? raw
  if (raw.startsWith('@') && !AT_CRON[raw]) return { error: `${raw}? @hourly, @daily, @weekly or @monthly` }
  const parts = expr.split(/\s+/)
  if (parts.length === 6) return { error: 'Six fields: seconds aren’t a choice (minute hour day month weekday)' }
  if (parts.length !== 5) return { error: 'Five fields: minute hour day month weekday (*/20 9-17 * * 1-5)' }
  const sets: number[][] = []
  for (const [i, f] of CRON_FIELDS.entries()) {
    const said = parts[i]
    if (/[?lw#]/.test(said.replace(/[a-z]{3}/g, m => (f.names?.includes(m) ? '' : m)))) return { error: `The ${f.name} field: ?, L, W and # aren’t a choice` }
    const num = (v: string) => {
      const k = f.names?.indexOf(v) ?? -1
      const n = k >= 0 ? k + (f.from ?? 0) : /^\d+$/.test(v) ? Number(v) : NaN
      return n >= f.min && n <= f.max ? n : NaN
    }
    const out = new Set<number>()
    for (const item of said.split(',')) {
      const m = /^(\*|[a-z0-9]+)(?:-([a-z0-9]+))?(?:\/(\d+))?$/.exec(item)
      if (!m) return { error: `The ${f.name} field: ${item}?` }
      const step = m[3] === undefined ? 1 : Number(m[3])
      const a = m[1] === '*' ? f.min : num(m[1])
      const b = m[1] === '*' ? f.max : m[2] !== undefined ? num(m[2]) : m[3] !== undefined ? f.max : a
      if (Number.isNaN(a) || Number.isNaN(b) || !(step >= 1) || b < a || (m[1] === '*' && m[2] !== undefined)) return { error: `The ${f.name} field: ${item}? (${f.min}-${f.max}${f.names ? `, or ${f.names[0]}-${f.names.at(-1)}` : ''})` }
      for (let n = a; n <= b; n += step) out.add(i === 4 && n === 7 ? 0 : n)
    }
    sets.push([...out].sort((x, y) => x - y))
  }
  const [minute, hour, day, month, weekday] = sets
  const times = hour.flatMap(h => minute.map(m => h * 60 + m))
  const gaps = times.map((t, i) => (i ? t - times[i - 1] : t + 1440 - times.at(-1)!))
  if (times.length > 1 && Math.min(...gaps) < MIN_EVERY) return { error: `At most every ${MIN_EVERY} minutes` }
  const cron: Cron = { expr: parts.join(' '), minute, hour, day, month, weekday, anyDay: parts[2].startsWith('*'), anyWeekday: parts[4].startsWith('*') }
  if (cronNext(cron, now) === undefined) return { error: 'It never runs (no such day in 5 years)' }
  const days = day.length === 31 && (cron.anyDay || cron.anyWeekday) ? weekday : ALL // the weekdays it may run on (with a day of the month, all of them)
  return { days, times, cron }
}
// does it run on this day (cron's rule for day-of-month and day-of-week)
function cronDay(c: Cron, d: Day) {
  if (!c.month.includes(d.m + 1)) return false
  const dom = c.day.includes(d.d)
  const dow = c.weekday.includes(d.dow)
  return c.anyDay || c.anyWeekday ? dom && dow : dom || dow
}
// day by day (a day that isn't one is skipped whole), its times in order, as nextRun builds a day's: 5 years at most
function cronNext(c: Cron, after: number, tz?: string): number | undefined {
  const times = c.hour.flatMap(h => c.minute.map(m => h * 60 + m))
  const d0 = dayOf(after, tz)
  for (let i = 0; i <= 366 * 5; i++) {
    const day = dayOn(d0, i)
    if (!cronDay(c, day)) continue
    for (const at of momentsOf(day, times, tz)) if (at > after) return at
  }
}
// in words: the usual shapes plainly (Weekdays every 20 min from 09:00 to 17:40, Day 1 of Jan, Apr, Jul, Oct at
// 07:30), else field by field
function cronWords(c: Cron): string {
  const list = (xs: number[], word: (n: number) => string) => xs.map(word).join(', ')
  const k = c.weekday.join()
  const wd = k === '0,1,2,3,4,5,6' ? '' : k === '1,2,3,4,5' ? 'Weekdays' : k === '0,6' ? 'Weekends' : list(c.weekday, n => DAY_LABEL[n])
  const months = c.month.length === 12 ? '' : list(c.month, n => MONTHS[n - 1])
  const dom = c.day.length === 31 ? '' : `Day ${list(c.day, String)}`
  const on = c.anyDay || c.anyWeekday ? [dom, wd].filter(Boolean).join(', ') : dom && wd ? `${dom} or ${wd}` : '' // cronDay's AND, else its OR (one of them every day: every day)
  const days = [on || 'Every day', months && `${dom && !wd ? 'of' : 'in'} ${months}`].join(' ').trim()
  const t = c.hour.flatMap(h => c.minute.map(m => h * 60 + m))
  const step = t.length > 3 ? t[1] - t[0] : 0
  if (step > 0 && t.every((x, i) => !i || x - t[i - 1] === step)) return `${days} every ${step % 60 ? `${step} min` : step === 60 ? 'hour' : `${step / 60} hours`} from ${hhmm(t[0])} to ${hhmm(t.at(-1)!)}`
  if (t.length <= 6) return `${days} at ${t.map(hhmm).join(', ')}`
  if (c.minute.length === 1) return `${days} at :${String(c.minute[0]).padStart(2, '0')} past ${c.hour.length === 24 ? 'every hour' : `hours ${list(c.hour, String)}`}`
  return `${days}: minute ${list(c.minute, String)} of hour ${c.hour.length === 24 ? 'every' : list(c.hour, String)}`
}

// "Weekdays, 09:00–21:00"
export function describeHours(h: Hours) {
  const k = h.days.join()
  const days = k === '0,1,2,3,4,5,6' ? 'Every day' : k === '1,2,3,4,5' ? 'Weekdays' : k === '0,6' ? 'Weekends' : h.days.map(d => DAY_LABEL[d]).join(', ')
  return `${days}, ${hhmm(h.from)}–${hhmm(h.to)}${h.to < h.from ? ' (the next day)' : ''}`
}

// a scheduled run's new workspace: the task's name with the run's date; no name: the date, then the prompt's first
// words, so each run's workspace is told apart in the sidebar (which cuts long names at their end)
export const wsTitle = (s: { name?: string; prompt: string }, at: number) => stamp(s.name || `{{DD-MM HH:mm}} ${s.prompt.trim().split(/\s+/).slice(0, 4).join(' ')}`, at)

// how long ago, short: 12 min, 3 h, 2 days
export const ageOf = (ms: number) => (m => (m < 90 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`))(Math.round(ms / 60_000))
// U191: a reminder moved to another day: the same clock time there, a DST day's too (day: some time on it)
export function movedTo(at: number, day: number): number {
  const [t, d] = [new Date(at), new Date(day)]
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), t.getHours(), t.getMinutes(), t.getSeconds(), t.getMilliseconds()).getTime()
}
