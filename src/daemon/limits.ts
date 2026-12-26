// Usage limits: "You've hit your limit · resets 3pm (Europe/Kyiv)", codex: "Try again at 3:04 PM.", Grok's "You hit your weekly limit"
// limitReset finds the agent's last such notice in text and when it resets (ported from wb's limits.go).

const lineRe = /^[\s⎿■•●▪⚠│>*-]*(you(?:['’]ve)? hit your\b.*limit|you['’]ve hit the credit limit|usage limit reached)/i // Grok's: You hit your weekly limit, You've hit the credit limit (not any 'you hit the … limit' in an answer)
const whenRe = /\b(?:resets|try again|continuing automatically)(?:\s+(?:at|in))?\s+([^·\n]+)/i
const durRe = /(\d+)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi
const timeRe = /^(?:([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?,?\s+)?(\d{1,2})(?::(\d{2}))?\s*([ap]m)?$/i
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec'

// R16: a plan's limit said anywhere in text (a bot's failed turn: ai.ts runWith), its reset known or not. A181: after the
// backend's own prefix too (codex: You've…); never so on an agent's screen (limitReset), where an answer may quote one
const bare = (l: string) => l.replace(/^(?:[\w .-]{1,24}:\s+){1,2}/, '')
export const limitHit = (text: string) => text.split('\n').some(l => lineRe.test(l) || lineRe.test(bare(l)))
export const limitTill = (text: string, now: Date) => limitReset(text.split('\n').map(l => (lineRe.test(l) ? l : bare(l))).join('\n'), now)?.getTime()
export function limitReset(text: string, now: Date): Date | null {
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lineRe.test(lines[i])) continue
    // the reset time is on that line, or wraps to the next
    for (const s of [lines.slice(i, i + 2).join(' '), lines[i]]) {
      const m = whenRe.exec(s)
      const t = m && parseReset(m[1], now)
      if (t) return t
    }
    return null
  }
  return null
}

// offset (ms) of a time zone from UTC at a moment
function tzOffset(tz: string, at: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(at)
      .map(x => [x.type, Number(x.value)]),
  )
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at.getTime() / 1000) * 1000
}

export function parseReset(s: string, now: Date): Date | null {
  s = s.trim().replace(/\.$/, '')
  let tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const z = s.match(/\(([^)]+)\)/)
  if (z) {
    try {
      tzOffset(z[1], now)
      tz = z[1]
    } catch {}
    s = s.replace(z[0], '').trim()
  }
  if (!/\d\s*[ap]m\b/i.test(s) && !s.includes(':')) {
    let ms = 0
    for (const m of s.matchAll(durRe)) ms += Number(m[1]) * ({ d: 86400, h: 3600, m: 60, s: 1 }[m[2][0].toLowerCase() as 'd'] ?? 0) * 1000
    return ms > 0 ? new Date(now.getTime() + ms) : null
  }
  const m = s.replace(/\s+/g, ' ').match(timeRe)
  if (!m) return null
  let h = Number(m[4])
  const min = Number(m[5] ?? 0)
  if (m[6]) h = (h % 12) + (m[6].toLowerCase() === 'pm' ? 12 : 0)
  if (h > 23 || min > 59) return null
  // "now" as wall-clock fields in that zone
  const off = tzOffset(tz, now)
  const w = new Date(now.getTime() + off)
  let y = w.getUTCFullYear()
  let mo = w.getUTCMonth()
  let d = w.getUTCDate()
  if (m[1]) {
    const i = MONTHS.indexOf(m[1].toLowerCase())
    if (i < 0 || i % 3) return null
    mo = i / 3
    d = Number(m[2])
    if (m[3]) y = Number(m[3])
  }
  const at = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm, dd, h, min) - off)
  let t = at(y, mo, d)
  if (!m[1] && t.getTime() < now.getTime() - 12 * 3600e3) t = at(y, mo, d + 1) // long gone today: tomorrow's
  else if (!m[1] && t.getTime() > now.getTime() + 12 * 3600e3) t = at(y, mo, d - 1) // late last night, read past midnight: yesterday's (the caller makes a long-gone one tomorrow's)
  if (m[1] && !m[3] && t.getTime() < now.getTime() - 86400e3) t = at(y + 1, mo, d) // a date without a year: the next one
  return t
}

// ---------- a model the installed claude is too old for (accounts.ts modelRefused): the API's claude_code_version_too_old

// a before b: 2.1.99 before 2.1.280
export function older(a: string, b: string) {
  const [x, y] = [a, b].map(v => v.split('.').map(Number))
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] || 0) < (y[i] || 0)
  return false
}
// a claude_code_version_too_old error: the version it needs (its highest: the one it has is older), the one it has
// when it says, and the model it names
export function tooOld(text: string): { need: string; have?: string; model?: string } | undefined {
  if (!/claude_code_version_too_old/.test(text)) return
  const [need, have] = [...new Set([...text.matchAll(/\b(\d+\.\d+\.\d+)\b/g)].map(m => m[1]))].sort((a, b) => (older(a, b) ? 1 : older(b, a) ? -1 : 0))
  if (!need) return
  const model = /\b(claude-(?!code\b)[a-z0-9][a-z0-9.-]*[a-z0-9](?:\[1m\])?)/i.exec(text)?.[1]
  return { need, ...(have && { have }), ...(model && { model }) }
}
