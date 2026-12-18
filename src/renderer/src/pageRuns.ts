// R77: a bot thread's live pages (BotPage.tsx PageRuns), RUNS at most. A Run with room, or of one running already, runs
// it; with none it asks which running one to stop, never stopping one unasked. ponytail: by count, not by what each
// page costs (a heavy one counts as one)
export const RUNS = 2
export type PageRun = { k: string; name: string }
export const runOrAsk = (on: readonly PageRun[], r: PageRun, max = RUNS): { on: PageRun[] } | { ask: PageRun[] } =>
  on.some(x => x.k === r.k) || on.length < max ? { on: [...on.filter(x => x.k !== r.k), r] } : { ask: [...on] }
// the one picked stopped, this one run
export const runInstead = (on: readonly PageRun[], stop: string, r: PageRun) => [...on.filter(x => x.k !== stop && x.k !== r.k), r]
