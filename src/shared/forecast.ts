// A plan limit's forecast: from a window's last readings (daemon/usage.ts keeps FORECAST_KEEP per account and window,
// in memory), the pace and the minutes until it's at 100%. Undefined with fewer than 2 readings since its last reset (a
// drop in used, or a new resets time), readings over less than FORECAST_SPAN (a whole-number percent's one step in a
// minute read as 3% a minute: a week at 80% "~6 min left"), a pace of zero or less, or a reset that comes first. The
// status bar's ring says "~25 min left" under FORECAST_WARN (Usage.tsx)
export type Reading = { at: number; used: number; resets?: number }
export const FORECAST_KEEP = 6
export const FORECAST_WARN = 45 // minutes
export const FORECAST_SPAN = 5 // minutes: a pace from readings over less says nothing
export const FORECAST_GAP = 2 * 60_000 // kept readings this far apart at least, the newest aside

export function forecast(rs: Reading[], now = Date.now()): number | undefined {
  // since the last reset: where used went down, or its resets time moved on
  let from = 0
  for (let i = 1; i < rs.length; i++) if (rs[i].used < rs[i - 1].used || (rs[i].resets && rs[i - 1].resets && rs[i].resets! > rs[i - 1].resets! + 60_000)) from = i
  const r = rs.slice(from)
  if (r.length < 2) return
  const a = r[0]
  const b = r[r.length - 1]
  const mins = (b.at - a.at) / 60_000
  if (mins < FORECAST_SPAN) return
  const pace = (b.used - a.used) / mins // % a minute
  if (!(pace > 0)) return
  const left = Math.max(0, (100 - b.used) / pace - Math.max(0, now - b.at) / 60_000)
  if (b.resets && now + left * 60_000 >= b.resets) return // it resets before it's full
  return Math.round(left)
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
