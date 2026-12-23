// What works while you look elsewhere, from the view alone (no RPC): a bot's background work over its chat's box
// (botLiveWork: BotLiveStrip, Bots.tsx) and a workspace's other tabs (workspacePulse: the status bar's pill, the
// Reader's line). Pure: test/bot-live.test.ts, test/workspace-pulse.test.ts
import type { Bot, BotView, BotWaitOn, TabView, Workspace, WorkspaceView } from './types.ts'

// W54: what a workspace is followed by: the bot you gave it to, else the one that started it. Events, wakes and the mute
// read this; what a bot may do there reads fromBot alone (ai.ts mine)
export const followOf = (w?: Pick<Workspace, 'fromBot' | 'keptBy'>): NonNullable<Workspace['fromBot']> | undefined => w?.keptBy ?? w?.fromBot

// A44: the workspaces a bot works in, each once, and why: it started it; you gave it to it (given); one of its tasks names it; it opened a tab there
// (byBot); it messaged an agent there and waits on that turn, or just heard its end (follows). tabs: its part of one it
// didn't start (the tabs it opened or messaged; none named: the task's, all of it). Only in its projects. It says where a bot
// works, never what it may do there: merge, ship and archive are for the ones it started (ai.ts mine)
export type BotWhy = 'started' | 'given' | 'task' | 'tab' | 'messaged'
type InBot = Pick<Bot, 'id' | 'tasks'> & Partial<Pick<Bot, 'projects'>>
type InWs = Pick<WorkspaceView, 'id'> & Partial<Pick<WorkspaceView, 'fromBot' | 'keptBy' | 'project'>>
type InTab = Pick<TabView, 'id' | 'workspace'> & Partial<Pick<TabView, 'byBot' | 'follows'>>
export function botWorkspacesOf<W extends InWs>(bot: InBot, workspaces: W[], tabs: InTab[]): { ws: W; why: BotWhy; tabs?: string[] }[] {
  const linked = new Set((bot.tasks ?? []).flatMap(t => t.ws ?? []))
  return workspaces.flatMap((ws): { ws: W; why: BotWhy; tabs?: string[] }[] => {
    if (ws.fromBot?.id === bot.id) return [{ ws, why: 'started' }]
    if (ws.keptBy?.id === bot.id) return [{ ws, why: 'given' }]
    if (bot.projects?.length && !bot.projects.includes(ws.project ?? '')) return []
    if (linked.has(ws.id)) return [{ ws, why: 'task' }]
    const opened = tabs.filter(t => t.workspace === ws.id && t.byBot === bot.id)
    const told = tabs.filter(t => t.workspace === ws.id && t.follows?.some(f => f.bot === bot.id))
    const its = [...new Set([...opened, ...told].map(t => t.id))]
    return its.length ? [{ ws, why: opened.length ? 'tab' : 'messaged', tabs: its }] : []
  })
}

type LiveTab = Pick<TabView, 'id' | 'workspace' | 'name' | 'status' | 'kind'> & Partial<Pick<TabView, 'runAt' | 'needAt' | 'last' | 'preset' | 'byBot' | 'follows'>>
const atWork = (t: Pick<TabView, 'status'>) => t.status === 'waiting' || t.status === 'running'
const since = (t: LiveTab) => (t.status === 'waiting' ? (t.needAt ?? t.runAt) : t.runAt)
// what waits on you first, then what works, then what's held; each by the longest at it, one whose start isn't known last
const RANK: Record<string, number> = { waiting: 0, held: 2 }
const order = (a: { status: string; since?: number }, b: { status: string; since?: number }) => (RANK[a.status] ?? 1) - (RANK[b.status] ?? 1) || (a.since ?? Infinity) - (b.since ?? Infinity) || 0

export type LiveItem = { key: string; kind: 'tab' | 'proc' | 'task'; status: 'waiting' | 'running' | 'held' /* a task that waits, not on you */; name: string; since?: number; last?: string; ws?: string; wsName?: string /* U45: its workspace, where name is the tab's and several workspaces are at work */; tab?: string; preset?: string; pid?: number; on?: BotWaitOn; task?: string /* a task's id */; quiet?: true /* waits on its agent, and none is at work in its workspaces */ }
type LiveBot = InBot & Pick<BotView, 'procs'>
type LiveView = { workspaces: (Pick<WorkspaceView, 'id'> & Partial<Pick<WorkspaceView, 'name' | 'fromBot' | 'keptBy' | 'archived' | 'project'>>)[]; tabs: LiveTab[] }
// a tab's own name says more than its workspace's: not just its preset's, as a new one's is (claude, claude 2)
const ownName = (t: LiveTab) => !!t.name && !(t.preset && (t.name === t.preset || (t.name.startsWith(`${t.preset} `) && /^\d+$/.test(t.name.slice(t.preset.length + 1)))))
// tabs at work (agents' and shells') in the workspaces it works in (botWorkspacesOf; in one of yours, its own part), its commands running, and its tasks that
// wait with none of those at work. A side thread's: its own workspaces alone (commands and tasks are the bot's). One you
// moved elsewhere (unfollowed) isn't its any more
export function botLiveWork(bot: LiveBot, view: LiveView, thread?: string): LiveItem[] {
  const its = botWorkspacesOf(bot, view.workspaces, view.tabs).filter(({ ws, why }) => !ws.archived && !(why === 'started' && ws.fromBot!.unfollowed) && (!thread || (why === 'started' && ws.fromBot!.thread === thread)))
  const mine = new Map(its.map(x => [x.ws.id, x.ws]))
  const part = new Map(its.flatMap(x => (x.tabs ? [[x.ws.id, x.tabs] as const] : []))) // yours: what it opened or messaged there alone
  const live = view.tabs.filter(t => (t.kind === 'agent' || t.kind === 'shell') && atWork(t) && mine.has(t.workspace) && (part.get(t.workspace)?.includes(t.id) ?? true))
  const at = new Map<string, number>() // how many in each workspace
  for (const t of live) at.set(t.workspace, (at.get(t.workspace) ?? 0) + 1)
  const named = (t: LiveTab) => {
    const ws = mine.get(t.workspace)!.name
    const name = !ws || t.kind === 'shell' || at.get(t.workspace)! > 1 || ownName(t) ? t.name || ws || '' : ws
    return { name, ...(at.size > 1 && ws && ws !== name && { wsName: ws }) }
  }
  const tabs = live
    .map((t): LiveItem => ({ key: `t:${t.id}`, kind: 'tab', status: t.status as LiveItem['status'], ...named(t), since: since(t), last: t.last, ws: t.workspace, tab: t.id, preset: t.preset }))
  if (thread) return tabs.sort(order)
  const busy = new Set(live.filter(t => t.kind === 'agent').map(t => t.workspace))
  const procs = (bot.procs ?? []).filter(p => p.exit === undefined).map((p): LiveItem => ({ key: `p:${p.pid}:${p.at}`, kind: 'proc', status: 'running', name: p.cmd, since: p.at, pid: p.pid }))
  const tasks = (bot.tasks ?? []).filter(t => t.state === 'waiting' && !t.ws?.some(w => busy.has(w))).map((t): LiveItem => ({ key: `k:${t.id}`, kind: 'task', status: t.waitOn === 'you' ? 'waiting' : 'held', name: t.text, since: t.waitAt, last: t.waitNote, on: t.waitOn, task: t.id, ...(t.waitOn === 'agent' && t.ws?.length && { quiet: true as const }) }))
  return [...tabs, ...tasks, ...procs].sort(order)
}

// U48: an ask a small card can show and answer whole (AskPop.tsx): a menu read off it; a secret to type, a server's form
// and a plan to change are answered in its tab
export const asksHere = (t: Pick<TabView, 'status' | 'ask' | 'planAsk' | 'elicit' | 'secret'>) => t.status === 'waiting' && !!t.ask?.options.length && !t.planAsk && !t.elicit && !t.secret
// a workspace's other tabs at work or waiting on you
export const workspacePulse = <T extends LiveTab>(tabs: T[], ws: string, active?: string): T[] =>
  tabs
    .filter(t => t.workspace === ws && t.id !== active && atWork(t))
    .map(t => ({ t, status: t.status, since: since(t) }))
    .sort(order)
    .map(x => x.t)
// U113: the answers a bot's Board card has room for; more: how many it leaves for the chat (a question has up to 6)
export const cardOpts = (options: string[], max = 4) => ({ options: options.slice(0, max), ...(options.length > max && { more: options.length - max }) })
