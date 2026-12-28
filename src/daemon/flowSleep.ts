// W24: the Mac asleep (its lid closed) is nobody's time: not a workflow agent's silence, nor a block's or a run's working
// time (workflow.ts' stall clock, usedOf, sample), a wait block's hour (W113: waitTick), nor a bot's
// routine's minutes (schedule.ts timeTick). Main's powerMonitor says when it slept as it wakes (presence's slept:
// flowSlept); and a tick of flowTick's that comes a minute or more late with next to no CPU used meanwhile (all there is
// off a Mac: Linux) says so itself (napTick). Kept merged, the newest NAPS. ponytail: a run's spent is sampled each tick: a
// nap told after that tick isn't taken off it; a sync child's wait of a minute (a Keychain prompt) burns no CPU of ours
// either, so it reads as a nap (main.ts' loop monitor's limit)
const NAPS = 50
let naps: { from: number; to: number }[] = []
// W30: kept across a daemon restart (workflow.ts: State.flowNaps, read back before the first tick)
export const napsGet = () => naps.map(x => ({ ...x }))
export const napsSet = (l: unknown) => void (naps = (Array.isArray(l) ? l : []).filter((x): x is { from: number; to: number } => !!x && typeof x.from === 'number' && typeof x.to === 'number' && x.from < x.to).slice(-NAPS))
export const sleptIn = (from: number, to: number) => naps.reduce((n, x) => n + Math.max(0, Math.min(to, x.to) - Math.max(from, x.from)), 0)
export const wokeAt = (from: number) => naps.findLast(x => x.to > from)?.to ?? 0 // W113: when the last sleep since then ended (0: none)
export const awake = (from: number, to: number) => Math.max(0, to - from - sleptIn(from, to))
// a nap from..to, merged with the others: the minutes it added (0: known already, or no nap)
export function napAdd(from: unknown, to = Date.now()) {
  if (typeof from !== 'number' || !Number.isFinite(from) || !(from < to)) return 0
  const was = sleptIn(from, to)
  naps = [...naps, { from, to }].sort((a, b) => a.from - b.from).reduce<typeof naps>((l, x) => ((p => (p && x.from <= p.to ? ((p.to = Math.max(p.to, x.to)), l) : [...l, { ...x }]))(l.at(-1))), []).slice(-NAPS)
  return Math.round((sleptIn(from, to) - was) / 60000)
}
// the ticker's own tick (every 5 s): one a minute late or more with next to no CPU of ours since was asleep; its start
let last: { at: number; cpu: number } | undefined
export function napTick(now: number) {
  const cpu = (u => u.user + u.system)(process.cpuUsage()) / 1000
  const from = last && now - last.at > 60_000 && cpu - last.cpu < (now - last.at) / 50 ? last.at + 5000 : undefined
  last = { at: now, cpu }
  return from
}
