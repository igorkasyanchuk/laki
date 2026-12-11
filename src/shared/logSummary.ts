// R9: daemon.log's last 24 hours by shape, for laki doctor and Copy diagnostics (core.ts doctor, diagnostics): each
// line's message with its numbers, addresses, ports, ids and paths made placeholders, so the same trouble counts as one;
// a "…: N more in the last minute" line (wsGuard.ts', main.ts' refusals) adds N to its shape (the one its words start,
// else its own); the 5 most repeated, a shape at 100 or more flagged. Read on demand from the log's tail, no timer.
// Pure: test/log-summary.test.ts
export type LogShape = { shape: string; count: number; firstAt: number; lastAt: number; flagged?: true }
export const LOG_DAY = 86_400_000
const STAMP = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z) (.*)$/
const MORE = /^(.*?):? (\d+) more in the last minute\b/

// a message's shape: what stays the same each time it's logged
export function logShape(msg: string): string {
  return msg
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b|\[[0-9a-f:]+\]/gi, '<ip>')
    .replace(/:\d{2,5}\b/g, ':<port>')
    .replace(/(^|[\s(=,'"])~?\/[^\s'",)]+/g, '$1<path>')
    .replace(/\b(?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{6,}\b/gi, '<id>')
    .replace(/\d+(?:\.\d+)*/g, '<n>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160)
}

export function summarizeLog(text: string, now: number, o: { windowMs?: number; top?: number; warnAt?: number } = {}): LogShape[] {
  const { windowMs = LOG_DAY, top = 5, warnAt = 100 } = o
  const shapes = new Map<string, LogShape>()
  const add = (shape: string, at: number, n: number) => {
    const s = shapes.get(shape) ?? { shape, count: 0, firstAt: at, lastAt: at }
    shapes.set(shape, s)
    s.count += n
    s.firstAt = Math.min(s.firstAt, at)
    s.lastAt = Math.max(s.lastAt, at)
  }
  const mores: [string, number, number][] = []
  for (const line of text.split('\n')) {
    const t = STAMP.exec(line)
    if (!t) continue // a stack's lines, a torn one
    const at = Date.parse(t[1])
    if (!(at > now - windowMs && at <= now + 60_000)) continue
    const more = MORE.exec(t[2])
    if (more) mores.push([logShape(more[1]), at, Number(more[2])])
    else add(logShape(t[2]), at, 1)
  }
  // after: its shape whichever came first in the log
  for (const [p, at, n] of mores) add([...shapes.keys()].find(k => k === p || k.startsWith(`${p}:`) || k.startsWith(`${p} `)) ?? p, at, n)
  return [...shapes.values()]
    .filter(s => s.count > 1)
    .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt)
    .slice(0, top)
    .map(s => (s.count >= warnAt ? { ...s, flagged: true as const } : s))
}

// a line each: ● for a flagged one, its count, its shape, when it was first and last (UTC)
const hm = (t: number) => new Date(t).toISOString().slice(11, 16)
export const logSummaryText = (s: LogShape[]) => (s.length ? s.map(x => `${x.flagged ? '●' : '·'} ${x.count}× ${x.shape} (${hm(x.firstAt)} to ${hm(x.lastAt)} UTC)`).join('\n') : '(nothing repeated)')
