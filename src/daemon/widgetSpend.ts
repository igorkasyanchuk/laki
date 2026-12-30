// F135: what an extension's agent runs (an AI source's, an AI action's) cost in a day, kept whether it keeps a log or not, and
// the limit you set on it: none unless you do (as every spend limit: R367). Past it they wait for tomorrow
import { dayKey } from '../shared/day.ts'

export type Spent = { day: string; usd: number; runs: number; noCost?: number /* runs whose agent named no price */ }
type Has = { spent?: Spent; capUsd?: number }
export const CAP = { min: 0.05, max: 100 } as const
export const spentOn = (s: Has, now = Date.now()): Spent => (d => (s.spent?.day === d ? s.spent : { day: d, usd: 0, runs: 0 }))(dayKey(new Date(now)))
export const spentMore = (s: Has, cost: number | undefined, now = Date.now()): Spent => (x => ({ ...x, usd: x.usd + (cost ?? 0), runs: x.runs + 1, ...(cost === undefined && { noCost: (x.noCost ?? 0) + 1 }) }))(spentOn(s, now))
// U244: the events its full queue dropped today
export const droppedOn = (s: { dropped?: { day: string; n: number } }, now = Date.now()) => (s.dropped?.day === dayKey(new Date(now)) ? s.dropped.n : 0)
const usd = (n: number) => `$${n.toFixed(2)}`
export const capSays = (s: Has, now = Date.now()): string | undefined => (x => (s.capUsd && x.usd >= s.capUsd ? `paused: ${usd(x.usd)} of ${usd(s.capUsd)} a day: runs again tomorrow` : undefined))(spentOn(s, now))
// as typed: '' or null none
export function capOk(v: unknown): number | undefined {
  if (v === null || v === '' || v === 0) return
  const n = Number(v)
  if (!Number.isFinite(n) || n < CAP.min || n > CAP.max) throw new Error(`Spend a day: $${CAP.min} to $${CAP.max}, or empty for none`)
  return Math.round(n * 100) / 100
}
