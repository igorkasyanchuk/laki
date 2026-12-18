// The Watch page's tiles (Watch.tsx), pure: one per workspace whose agent asks, failed (its turn ended on an API
// error), works, or finished in the last DONE_STAYS; that one state, the most urgent, asks first, then the longest at
// it first. Tested in test/watch-tiles.test.ts
import { planPair } from '../../shared/todos.ts'
import type { Ask, TabView, View, WorkspaceView } from '../../shared/types'

export type WatchState = 'asking' | 'failed' | 'working' | 'done'
export type WatchTile = { w: WorkspaceView; tab: TabView; state: WatchState; since: number; ask?: string; cost?: number; plan?: [number, number] /* V59: a working one's plan, done of total: its ring (none: no percent) */ }
export const DONE_STAYS = 10 * 60_000
const RANK: Record<WatchState, number> = { asking: 0, failed: 1, working: 2, done: 3 }
// an ask's whole text: its question (and what it wants to run), else its choices
export const askText = (a?: Ask) => (a && ([a.question, a.what].filter(Boolean).join('\n') || a.options.map(o => o.label).join(' / '))) || 'It waits for you'

export function watchTiles(v: Pick<View, 'workspaces' | 'tabs'>, now = Date.now()): WatchTile[] {
  const out: WatchTile[] = []
  for (const w of v.workspaces) {
    if (w.archived) continue
    const ag = v.tabs.filter(t => t.workspace === w.id && t.kind === 'agent')
    const asking = ag.find(t => t.status === 'waiting')
    const failed = ag.find(t => t.failed)
    const working = ag.find(t => t.status === 'running')
    const done = ag.find(t => t.done && t.status !== 'running' && t.needAt !== undefined && now - t.needAt < DONE_STAYS)
    const [state, tab, since]: [WatchState, TabView | undefined, number | undefined] = asking
      ? ['asking', asking, asking.needAt ?? asking.ask?.at]
      : failed
        ? ['failed', failed, failed.needAt]
        : working
          ? ['working', working, working.runAt]
          : ['done', done, done?.needAt]
    if (!tab) continue
    out.push({ w, tab, state, since: since ?? now, ...(state === 'asking' && { ask: askText(tab.ask) }), ...(state === 'working' && planPair(tab.plan) && { plan: planPair(tab.plan) }), ...(w.cost?.usd !== undefined && { cost: w.cost.usd }) })
  }
  return out.sort((a, b) => RANK[a.state] - RANK[b.state] || a.since - b.since)
}
