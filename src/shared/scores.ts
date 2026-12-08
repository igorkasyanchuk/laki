// The Usage page's Models (P22): what each project's agents and models got done, from what Laki saw (meters.ts
// outcomeAdd, never an agent's words): a Done check's end (passed, its failures sent back before it; or over, CHECK_TRIES
// in a row) and a PR's merge (its workspace's whole cost, priced). The daemon sums them by day (scoreDays: usageDays'
// models), the page by its range (scoresOf)
export type Outcome = { at: number; project: string; agent: string; model: string; pass?: boolean; retries?: number; cost?: number } // pass set: a check's; else a merge's (cost: none when a token had no price)
export type ScoreDay = { day: string; project: string; agent: string; model: string; runs: number; first: number; retries: number; merged: number; costs: number[] }
export type ModelScore = { project: string; agent: string; model: string; runs: number; first?: number; retries?: number; merged: number; cost?: number } // first: the share of checks passed on the first try (0–1); retries: their mean; cost: the middle merged PR's

const day = (t: number) => (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date(t)) // this Mac's, as usageDays' rows
export const median = (ns: number[]) => (s => (s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : undefined))([...ns].sort((a, b) => a - b))

function sum<T extends { project: string; agent: string; model: string }>(xs: T[], key: (x: T) => string, add: (g: ScoreDay, x: T) => void, d: (x: T) => string) {
  const by = new Map<string, ScoreDay>()
  for (const x of xs) {
    const k = `${key(x)}\t${x.project}\t${x.agent}\t${x.model}`
    add(by.get(k) ?? (by.set(k, { day: d(x), project: x.project, agent: x.agent, model: x.model, runs: 0, first: 0, retries: 0, merged: 0, costs: [] }), by.get(k)!), x)
  }
  return [...by.values()]
}

// the daemon's: one row a day, project, agent and model
export const scoreDays = (list: Outcome[]): ScoreDay[] =>
  sum(list, o => day(o.at), (g, o) => (o.pass === undefined ? (g.merged++, o.cost !== undefined && g.costs.push(o.cost)) : (g.runs++, (g.first += o.pass && !o.retries ? 1 : 0), (g.retries += o.retries ?? 0))), o => day(o.at)).sort((a, b) => a.day.localeCompare(b.day))

// the page's: the days in its range added up, one row a project, agent and model
export const scoresOf = (rows: ScoreDay[]): ModelScore[] =>
  sum(rows, () => '', (g, r) => ((g.runs += r.runs), (g.first += r.first), (g.retries += r.retries), (g.merged += r.merged), g.costs.push(...r.costs)), () => '').map(g => ({
    project: g.project,
    agent: g.agent,
    model: g.model,
    runs: g.runs,
    ...(g.runs && { first: g.first / g.runs, retries: g.retries / g.runs }),
    merged: g.merged,
    ...(g.costs.length && { cost: median(g.costs) }),
  }))
