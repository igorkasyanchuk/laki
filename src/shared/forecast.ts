// A plan limit's forecast: from a window's last readings (daemon/usage.ts keeps FORECAST_KEEP per account and window,
// in memory), the pace and the minutes until it's at 100%. Undefined with fewer than 2 readings since its last reset (a
// drop in used, or a new resets time), a pace of zero or less, or a reset that comes first. The status bar's ring says
// "~25 min left" under FORECAST_WARN (Usage.tsx)
export type Reading = { at: number; used: number; resets?: number }
export const FORECAST_KEEP = 6
export const FORECAST_WARN = 45 // minutes

export function forecast(rs: Reading[], now = Date.now()): number | undefined {
  // since the last reset: where used went down, or its resets time moved on
  let from = 0
  for (let i = 1; i < rs.length; i++) if (rs[i].used < rs[i - 1].used || (rs[i].resets && rs[i - 1].resets && rs[i].resets! > rs[i - 1].resets! + 60_000)) from = i
  const r = rs.slice(from)
  if (r.length < 2) return
  const a = r[0]
  const b = r[r.length - 1]
  const mins = (b.at - a.at) / 60_000
  if (mins <= 0) return
  const pace = (b.used - a.used) / mins // % a minute
  if (!(pace > 0)) return
  const left = Math.max(0, (100 - b.used) / pace - Math.max(0, now - b.at) / 60_000)
  if (b.resets && now + left * 60_000 >= b.resets) return // it resets before it's full
  return Math.round(left)
}

// a reading kept: a new one only (its time or number moved), the newest FORECAST_KEEP
export const keep = (rs: Reading[], r: Reading) => (rs.length && rs[rs.length - 1].at === r.at && rs[rs.length - 1].used === r.used ? rs : [...rs, r].slice(-FORECAST_KEEP))
