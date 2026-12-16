// What works while you look elsewhere, from the view alone (no RPC): a bot's background work over its chat's box
// (botLiveWork: BotLiveStrip, Bots.tsx) and a workspace's other tabs (workspacePulse: the status bar's pill, the
// Reader's line). Pure: test/bot-live.test.ts, test/workspace-pulse.test.ts
import type { Bot, BotView, BotWaitOn, TabView, WorkspaceView } from './types.ts'

type LiveTab = Pick<TabView, 'id' | 'workspace' | 'name' | 'status' | 'kind'> & Partial<Pick<TabView, 'runAt' | 'needAt' | 'last' | 'preset'>>
const atWork = (t: Pick<TabView, 'status'>) => t.status === 'waiting' || t.status === 'running'
const since = (t: LiveTab) => (t.status === 'waiting' ? (t.needAt ?? t.runAt) : t.runAt)
// what waits on you first, then what works, then what's held; each by the longest at it, one whose start isn't known last
const RANK: Record<string, number> = { waiting: 0, held: 2 }
const order = (a: { status: string; since?: number }, b: { status: string; since?: number }) => (RANK[a.status] ?? 1) - (RANK[b.status] ?? 1) || (a.since ?? Infinity) - (b.since ?? Infinity) || 0

export type LiveItem = { key: string; kind: 'tab' | 'proc' | 'task'; status: 'waiting' | 'running' | 'held' /* a task that waits, not on you */; name: string; since?: number; last?: string; ws?: string; tab?: string; preset?: string; pid?: number; on?: BotWaitOn; task?: string /* a task's id */; quiet?: true /* waits on its agent, and none is at work in its workspaces */ }
type LiveBot = Pick<Bot, 'id' | 'tasks'> & Pick<BotView, 'procs'>
type LiveView = { workspaces: (Pick<WorkspaceView, 'id'> & Partial<Pick<WorkspaceView, 'name' | 'fromBot' | 'archived'>>)[]; tabs: LiveTab[] }
// agents' tabs at work in the workspaces it started (or a task of its names), its commands running, and its tasks that
// wait with none of those at work. A side thread's: its own workspaces alone (commands and tasks are the bot's). One you
// moved elsewhere (unfollowed) isn't its any more
export function botLiveWork(bot: LiveBot, view: LiveView, thread?: string): LiveItem[] {
  const linked = new Set((bot.tasks ?? []).flatMap(t => t.ws ?? []))
  const mine = new Map(
    view.workspaces.flatMap(w => {
      const own = w.fromBot?.id === bot.id
      if (w.archived || (own && w.fromBot!.unfollowed) || !(own || linked.has(w.id)) || (thread && !(own && w.fromBot!.thread === thread))) return []
      return [[w.id, w] as const]
    }),
  )
  const tabs = view.tabs
    .filter(t => t.kind === 'agent' && atWork(t) && mine.has(t.workspace))
    .map((t): LiveItem => ({ key: `t:${t.id}`, kind: 'tab', status: t.status as LiveItem['status'], name: mine.get(t.workspace)!.name || t.name, since: since(t), last: t.last, ws: t.workspace, tab: t.id, preset: t.preset }))
  if (thread) return tabs.sort(order)
  const busy = new Set(tabs.map(t => t.ws))
  const procs = (bot.procs ?? []).filter(p => p.exit === undefined).map((p): LiveItem => ({ key: `p:${p.pid}:${p.at}`, kind: 'proc', status: 'running', name: p.cmd, since: p.at, pid: p.pid }))
  const tasks = (bot.tasks ?? []).filter(t => t.state === 'waiting' && !t.ws?.some(w => busy.has(w))).map((t): LiveItem => ({ key: `k:${t.id}`, kind: 'task', status: t.waitOn === 'you' ? 'waiting' : 'held', name: t.text, since: t.waitAt, last: t.waitNote, on: t.waitOn, task: t.id, ...(t.waitOn === 'agent' && t.ws?.length && { quiet: true as const }) }))
  return [...tabs, ...tasks, ...procs].sort(order)
}

// a workspace's other tabs at work or waiting on you
export const workspacePulse = <T extends LiveTab>(tabs: T[], ws: string, active?: string): T[] =>
  tabs
    .filter(t => t.workspace === ws && t.id !== active && atWork(t))
    .map(t => ({ t, status: t.status, since: since(t) }))
    .sort(order)
    .map(x => x.t)
