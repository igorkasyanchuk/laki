// V110: what Compare says of each racer from what Laki has: its Done check, its turns' time, its cost, the size of its diff and the
// files only it changed; and per row the one that did better, where that's fair: a pass over a fail, less time, less cost (a
// size is never better). A tie, a value one of them lacks or an agent still at work (its time and cost grow): nobody. Pure
import type { CheckRun } from './types.ts'

export type RacerIn = { id: string; busy?: boolean /* its agent works */; check?: Pick<CheckRun, 'status' | 'steps' | 'review'>; time?: number /* ms */; cost?: number; files?: { path: string; add?: number; del?: number }[] /* none: not read yet */ }
export type RaceFact = { check: 'passed' | 'failed' | 'running' | 'none'; failed: number /* steps, its review among them */; time?: number; cost?: number; files?: number; add: number; del: number; onlyHere: string[] }
export type RaceRow = 'check' | 'time' | 'cost'

const CHECK: Record<CheckRun['status'], RaceFact['check']> = { checking: 'running', passed: 'passed', failed: 'failed', over: 'failed', unchecked: 'none' }
export function raceFacts(racers: RacerIn[]): { of: Map<string, RaceFact>; best: Partial<Record<RaceRow, string>> } {
  const seen = new Map<string, number>()
  for (const r of racers) for (const p of new Set(r.files?.map(f => f.path))) seen.set(p, (seen.get(p) ?? 0) + 1)
  const all = racers.every(r => r.files) // one not read yet: nobody's file is known to be only there
  const sum = (r: RacerIn, k: 'add' | 'del') => (r.files ?? []).reduce((n, f) => n + (f[k] ?? 0), 0)
  const of = new Map(
    racers.map((r): [string, RaceFact] => [
      r.id,
      {
        check: r.check ? CHECK[r.check.status] : 'none',
        failed: r.check && CHECK[r.check.status] === 'failed' ? r.check.steps.filter(s => s.state === 'fail').length + (r.check.review?.state === 'fail' ? 1 : 0) : 0,
        time: r.time || undefined,
        cost: r.cost,
        files: r.files?.length,
        add: sum(r, 'add'),
        del: sum(r, 'del'),
        onlyHere: all && racers.length > 1 ? r.files!.map(f => f.path).filter(p => seen.get(p) === 1) : [],
      },
    ]),
  )
  // the one with the least, when everyone has a number and it's alone there
  const least = (n: (r: RacerIn) => number | undefined) => {
    const l = racers.map(r => ({ id: r.id, n: n(r) }))
    if (l.length < 2 || l.some(x => x.n === undefined)) return undefined
    const low = Math.min(...l.map(x => x.n!))
    const at = l.filter(x => x.n === low)
    return at.length === 1 ? at[0].id : undefined
  }
  const done = (n?: number) => (racers.some(r => r.busy) ? undefined : n)
  const rows: [RaceRow, string | undefined][] = [
    ['check', least(r => (c => (c === 'passed' ? 0 : c === 'failed' ? 1 : undefined))(of.get(r.id)!.check))],
    ['time', least(r => done(of.get(r.id)!.time))],
    ['cost', least(r => done(r.cost))],
  ]
  return { of, best: Object.fromEntries(rows.filter(([, id]) => id)) }
}
