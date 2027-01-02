// A plan limit's forecast (R380): minutes until a window is at 100%, only when that comes before its reset. Its pace is what's
// used over the part of the window that has passed; a window of 5 hours or less takes its recent pace (daemon/usage.ts
// keeps the last FORECAST_KEEP readings per account and window, in memory) when that's faster. None without the window's
// length or reset, too early in it (EARLY) or with nothing used
import type { UsageWindow } from './types.ts'

export type Reading = { at: number; used: number; resets?: number }
export const FORECAST_KEEP = 6
export const FORECAST_WARN = 45 // minutes: the ring says it, from FORECAST_USED on
export const FORECAST_USED = 60 // %
const FORECAST_SPAN = 15 // minutes: a recent pace from readings over less, or from fewer than 3, is one burst's
const FORECAST_SHORT = 300 // minutes: the longest window that takes its recent pace
export const FORECAST_GAP = 4 * 60_000 // kept readings this far apart at least, the newest aside: six span FORECAST_SPAN
const ON_PACE = 2 // points either way

type Window = Pick<UsageWindow, 'used' | 'mins' | 'resets'>
// the minutes of it that passed; none when they say too little: under 3% of it, 1% of a week (whole percents on a short base)
function passed(w: Window, now: number) {
  if (!w.mins || !w.resets || w.resets <= now) return
  const gone = w.mins - (w.resets - now) / 60_000
  return gone >= w.mins * (w.mins >= 7 * 24 * 60 ? 0.01 : 0.03) ? gone : undefined
}
// what's used beside what passed of the window: points in reserve (over 0) or in deficit
export function reserve(w: Window, now = Date.now()): number | undefined {
  const gone = passed(w, now)
  return gone === undefined ? undefined : Math.round((gone / w.mins!) * 100 - w.used)
}
export const paceText = (w: Window, now = Date.now()) => (r => (r === undefined ? undefined : Math.abs(r) <= ON_PACE ? 'On pace' : r > 0 ? `${r}% in reserve` : `${-r}% in deficit`))(reserve(w, now))

export function forecast(rs: Reading[], mins?: number, now = Date.now()): number | undefined {
  const b = rs.at(-1)
  const gone = b && passed({ used: b.used, mins, resets: b.resets }, now)
  if (!b || gone === undefined || b.used <= 0 || b.used >= 100) return
  let left = (100 - b.used) / (b.used / gone)
  // a week never uses the recent pace: a whole percent or two in a busy quarter of an hour would be read as the pace of days
  if (mins! <= FORECAST_SHORT) {
    // since the last reset: where used went down, or its resets time moved on
    let from = 0
    for (let i = 1; i < rs.length; i++) if (rs[i].used < rs[i - 1].used || (rs[i].resets && rs[i - 1].resets && rs[i].resets! > rs[i - 1].resets! + 60_000)) from = i
    const r = rs.slice(from)
    const span = (b.at - r[0].at) / 60_000
    const pace = (b.used - r[0].used) / span // % a minute
    if (r.length >= 3 && span >= FORECAST_SPAN && pace > 0) left = Math.min(left, Math.max(0, (100 - b.used) / pace - Math.max(0, now - b.at) / 60_000))
  }
  return now + left * 60_000 >= b.resets! ? undefined : Math.max(1, Math.round(left)) // it resets before it's full
}

// a reading kept: a new one only (its time or number moved), the newest FORECAST_KEEP. The newest takes the last one's
// place till that one is FORECAST_GAP past the one before it (a drop, a reset, always added): the status line says its
// numbers every turn, and six of a busy minute had no span to take a pace from
export function keep(rs: Reading[], r: Reading): Reading[] {
  const l = rs[rs.length - 1], p = rs[rs.length - 2]
  if (l && l.at === r.at && l.used === r.used) return rs
  if (p && l.at - p.at < FORECAST_GAP && r.used >= l.used) return [...rs.slice(0, -1), r]
  return [...rs, r].slice(-FORECAST_KEEP)
}
