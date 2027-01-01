// F273: what the view (core.ts view) asks the disk for each project and workspace, up to thirty times a second while agents
// work: kept FRESH ms, as promptFiles does. Laki's own writes of one drop it at once (freshDrop), so what you change in
// Laki shows at once and what another program wrote FRESH ms later. And what building the view costs, for laki doctor.
// Imports nothing: core.ts and its modules use it
export const FRESH = Number(process.env.LAKI_VIEW_FRESH_MS ?? 2000) // the tests'
const KEYS = 10_000
const kept = new Map<string, { at: number; v: unknown }>()
// whether a kept answer went out since the last ask: changed() then builds one more view once it is old, so a quiet window
// never stays on it (what it saves of a project's memory is the whole list it shows)
let served = false
export const servedKept = () => (was => ((served = false), was))(served)
export function fresh<T>(key: string, ms: number, read: () => T, now = Date.now()): T {
  const had = kept.get(key)
  if (had && now >= had.at && now - had.at < ms) return (served = true), had.v as T
  const v = read()
  if (kept.size >= KEYS) kept.clear() // removed projects' and workspaces' too
  kept.set(key, { at: now, v })
  return v
}
export const keptOf = (key: string) => kept.get(key)?.v
// a project's by its folder (`<path>|…`), a workspace's setup by `setup|<id>`
export const freshDrop = (prefix: string) => {
  for (const k of kept.keys()) if (k.startsWith(prefix)) kept.delete(k)
}

// how long each of the last VIEWS views took
const VIEWS = 600
const took: { at: number; ms: number }[] = []
export function viewTook(ms: number, now = Date.now()) {
  took.push({ at: now, ms })
  if (took.length > VIEWS) took.shift()
}
export function viewCost(): { n: number; perMin: number; median: number; p95: number } | undefined {
  if (took.length < 2) return
  const ms = took.map(x => x.ms).sort((a, b) => a - b)
  const at = (q: number) => Math.round(ms[Math.min(ms.length - 1, Math.floor(ms.length * q))] * 10) / 10
  return { n: ms.length, perMin: Math.round((took.length - 1) / Math.max(1 / 60, (took.at(-1)!.at - took[0].at) / 60_000)), median: at(0.5), p95: at(0.95) }
}
