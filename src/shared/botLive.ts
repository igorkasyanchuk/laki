// What works while you look elsewhere, from the view alone (no RPC): a bot's background work over its chat's box
// (botLiveWork: BotLiveStrip, Bots.tsx) and a workspace's other tabs (workspacePulse: the status bar's pill, the
// Reader's line). Pure: test/bot-live.test.ts, test/workspace-pulse.test.ts
import { ghRefs } from './markdown.ts'
import { secretsIn } from './secrets.ts'
import type { Bot, BotView, BotWaitOn, TabView, Workspace, WorkspaceView } from './types.ts'

// W54: what a workspace is followed by: the bot you gave it to, else the one that started it. Events, wakes and the mute
// read this; what a bot may do there reads fromBot alone (ai.ts mine)
export const followOf = (w?: Pick<Workspace, 'fromBot' | 'keptBy'>): NonNullable<Workspace['fromBot']> | undefined => w?.keptBy ?? w?.fromBot
// R390: whose its agents' spend is (the ledger, a bot's Spend a day and a month): the bot it was given to (by you or by another
// bot), else the one that started it, one it follows no more or a batch's too: its agents go on, and its cap still holds them
export const spenderOf = (w?: Pick<Workspace, 'fromBot' | 'keptBy'>): string | undefined => followOf(w)?.id

// S86: a workspace's project is one of the bot's (its list empty: every one): outside it it hears nothing, whatever it started
export const botIn = (b: Pick<Bot, 'projects'>, project?: string) => !b.projects?.length || b.projects.includes(project ?? '')

// W55, A114: the bot's task boards that workspaces are on, by thread ('' its main chat): those it started, those you gave it
export const boardsOf = (bot: string, workspaces: Pick<Workspace, 'fromBot' | 'keptBy'>[]) => [...new Set(workspaces.flatMap(w => [w.fromBot, w.keptBy].flatMap(f => (f?.id === bot ? [f.thread ?? ''] : []))))]

// A119: where a bot stands against its own limits, for itself: today's dollars (~: some a guess) of its Spend a day, its
// workspaces with an agent at work of Workspaces at once; tight: which of them is near (80% of the dollars, none free)
export function botRoom(o: { spent: number; cap?: number; guess?: boolean; working: number; wip: number }) {
  const near = [o.cap !== undefined && o.spent >= Math.round(o.cap * 80) / 100 && 'spend', o.working >= o.wip && 'workspaces'].filter(Boolean).join(' and ')
  return { today: `${o.guess ? '~' : ''}$${o.spent.toFixed(2)}${o.cap === undefined ? '' : ` of $${o.cap}`}`, atWork: `${o.working} of ${o.wip}`, ...(near && { tight: near }) }
}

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
    if (!botIn(bot, ws.project)) return []
    if (ws.fromBot?.id === bot.id) return [{ ws, why: 'started' }]
    if (ws.keptBy?.id === bot.id) return [{ ws, why: 'given' }]
    if (linked.has(ws.id)) return [{ ws, why: 'task' }]
    const opened = tabs.filter(t => t.workspace === ws.id && t.byBot === bot.id)
    const told = tabs.filter(t => t.workspace === ws.id && t.follows?.some(f => f.bot === bot.id))
    const its = [...new Set([...opened, ...told].map(t => t.id))]
    return its.length ? [{ ws, why: opened.length ? 'tab' : 'messaged', tabs: its }] : []
  })
}

type LiveTab = Pick<TabView, 'id' | 'workspace' | 'name' | 'status' | 'kind'> & Partial<Pick<TabView, 'runAt' | 'needAt' | 'last' | 'preset' | 'byBot' | 'follows' | 'context' | 'signedOut'>>
// how full its context is, in percent: where its agent says (AGENT_CAPS.context)
export const ctxPct = (c: { used: number; max: number }) => Math.min(100, Math.round((c.used / c.max) * 100))
const out = (t: LiveTab) => !!t.signedOut && t.signedOut.step !== 'in' // C50: only you can sign it in
const atWork = (t: Pick<TabView, 'status'>) => t.status === 'waiting' || t.status === 'running'
const since = (t: LiveTab) => (t.status === 'waiting' ? (t.needAt ?? t.runAt) : t.runAt)
// what waits on you first, then what works, then what's held; each by the longest at it, one whose start isn't known last
const RANK: Record<string, number> = { waiting: 0, held: 2 }
const order = (a: { status: string; since?: number }, b: { status: string; since?: number }) => (RANK[a.status] ?? 1) - (RANK[b.status] ?? 1) || (a.since ?? Infinity) - (b.since ?? Infinity) || 0

export type LiveItem = { out?: 'out' | 'opened' /* C50: signed out; opened: its login's tab is open */; context?: number /* % */; key: string; kind: 'tab' | 'proc' | 'task'; status: 'waiting' | 'running' | 'held' /* a task that waits, not on you */; name: string; since?: number; last?: string; ws?: string; wsName?: string /* U45: its workspace, where name is the tab's and several workspaces are at work */; tab?: string; preset?: string; pid?: number; on?: BotWaitOn; task?: string /* a task's id */; quiet?: true /* waits on its agent, and none is at work in its workspaces */ }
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
  const live = view.tabs.filter(t => (t.kind === 'agent' || t.kind === 'shell') && (atWork(t) || out(t)) && mine.has(t.workspace) && (part.get(t.workspace)?.includes(t.id) ?? true))
  const at = new Map<string, number>() // how many in each workspace
  for (const t of live) at.set(t.workspace, (at.get(t.workspace) ?? 0) + 1)
  const named = (t: LiveTab) => {
    const ws = mine.get(t.workspace)!.name
    const name = !ws || t.kind === 'shell' || at.get(t.workspace)! > 1 || ownName(t) ? t.name || ws || '' : ws
    return { name, ...(at.size > 1 && ws && ws !== name && { wsName: ws }) }
  }
  const tabs = live
    .map((t): LiveItem => ({ key: `t:${t.id}`, kind: 'tab', status: out(t) ? 'waiting' : (t.status as LiveItem['status']), ...named(t), since: out(t) ? t.signedOut!.at : since(t), last: out(t) ? undefined : t.last, ...(out(t) && { out: t.signedOut!.step as 'out' | 'opened' }), ...(t.context && { context: ctxPct(t.context) }), ws: t.workspace, tab: t.id, preset: t.preset }))
  if (thread) return tabs.sort(order)
  const busy = new Set(live.filter(t => t.kind === 'agent').map(t => t.workspace))
  const procs = (bot.procs ?? []).filter(p => p.exit === undefined).map((p): LiveItem => ({ key: `p:${p.pid}:${p.at}`, kind: 'proc', status: 'running', name: p.cmd, since: p.at, pid: p.pid }))
  const tasks = (bot.tasks ?? []).filter(t => t.state === 'waiting' && !t.ws?.some(w => busy.has(w))).map((t): LiveItem => ({ key: `k:${t.id}`, kind: 'task', status: t.waitOn === 'you' ? 'waiting' : 'held', name: t.text, since: t.waitAt, last: t.waitNote, on: t.waitOn, task: t.id, ...(t.waitOn === 'agent' && t.ws?.length && { quiet: true as const }) }))
  return [...tabs, ...tasks, ...procs].sort(order)
}

// U48: an ask a small card can show and answer whole (AskPop.tsx): a menu read off it; a secret to type, a server's form
// and a plan to change are answered in its tab
export const asksHere = (t: Pick<TabView, 'status' | 'ask' | 'planAsk' | 'elicit' | 'secret'>) => t.status === 'waiting' && !!t.ask?.options.length && !t.planAsk && !t.elicit && (!t.secret || !!t.secret.restarted) // R193: a restarted one holds nothing
// a workspace's other tabs at work or waiting on you
export const workspacePulse = <T extends LiveTab>(tabs: T[], ws: string, active?: string): T[] =>
  tabs
    .filter(t => t.workspace === ws && t.id !== active && atWork(t))
    .map(t => ({ t, status: t.status, since: since(t) }))
    .sort(order)
    .map(x => x.t)
// U113: the answers a bot's Board card has room for; more: how many it leaves for the chat (a question has up to 6)
export const cardOpts = (options: string[], max = 4) => ({ options: options.slice(0, max), ...(options.length > max && { more: options.length - max }) })

// U163: what a bot's answer names, for its Board card's chips (daemon bots.ts refsOf): web addresses, laki:// links, PRs
// and issues (#12 on repo), its artifacts (art: the name as its Artifacts tab has it, none when it isn't one), in the
// answer's order, each once. Fenced code and what looks like a secret stay out. Pure: test/bots-board.test.ts
export type BotRef = { label: string; href: string } | { label: string; art: string }
const MD_LINK = /!?\[([^\]\n]*)\]\(<?((?:[^()\s<>]|\([^()\s]*\))+)>?(?:\s+"[^"\n]*")?\)/g
const BARE = /\b(?:https?|laki):\/\/[^\s<>"'`]*[^\s<>"'`.,:;!?)\]}*_~|]/g
const FILE = /(?<![\w./@-])(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.[a-z][a-z0-9]{1,5}\b/gi
const shortUrl = (u: string) => (gh => (gh ? `${gh[1]}#${gh[2]}` : u.replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/$/, '')))(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull|issues)\/(\d+)\/?$/.exec(u))
export function botRefs(md: string, o: { repo?: string; art?: (name: string) => string | undefined } = {}, max = 4): BotRef[] {
  const found: { at: number; ref: BotRef }[] = []
  // each kind's matches, then blanked, so the next kind never reads inside one
  let left = md.slice(0, 20_000).replace(/^\s{0,3}(```|~~~)[\s\S]*?(?:^\s{0,3}\1|$(?![\s\S]))/gm, x => ' '.repeat(x.length))
  const take = (re: RegExp, ref: (m: RegExpExecArray) => BotRef | undefined) => {
    left = left.replace(re, (...a) => {
      const at = a.findIndex((x, i) => i > 0 && typeof x === 'number')
      const m = Object.assign(a.slice(0, at), { index: a[at] }) as unknown as RegExpExecArray
      const r = ref(m)
      if (r) found.push({ at: m.index, ref: r })
      return ' '.repeat(m[0].length)
    })
  }
  const art = (name: string, label = '') => (n => (n ? { label: label || n.split('/').pop()!, art: n } : undefined))(o.art?.(name))
  take(MD_LINK, m => (/^(https?|laki):\/\//i.test(m[2]) ? { label: m[1].replace(/[*_`]/g, '').trim() || shortUrl(m[2]), href: m[2] } : /^[a-z][\w+.-]*:|^#/i.test(m[2]) ? undefined : art(m[2], m[1].replace(/[*_`]/g, '').trim())))
  take(BARE, m => ({ label: shortUrl(m[0]), href: m[0] }))
  for (let at = 0, parts = ghRefs(left, o.repo), i = 0; i < parts.length; i++) {
    const p = parts[i]
    if (typeof p === 'string') at += p.length
    else found.push({ at, ref: { label: /\/\d+$/.test(p.href) && !p.text.includes('#') ? `#${p.text}` : p.text, href: p.href } }), (at += p.text.length)
  }
  if (o.art) take(FILE, m => art(m[0]))
  const seen = new Set<string>()
  return found
    .sort((a, b) => a.at - b.at)
    .map(x => x.ref)
    .filter(r => (k => k.length <= 500 && !seen.has(k) && (seen.add(k), !secretsIn(`${r.label} ${k}`).length && !/^https?:\/\/[^/?#]*@/i.test(k)))('href' in r ? r.href : r.art))
    .slice(0, max)
    .map(r => ({ ...r, label: r.label.length > 40 ? `${r.label.slice(0, 39)}…` : r.label }))
}

// R181: what never outlives a restart (its sender's gates end with its socket), said in its chat as it loads
export function leftSaid(left: unknown) {
  const n = (k: string) => Math.min(99, Math.max(0, Math.floor(Number((left as Record<string, unknown> | null)?.[k]) || 0)))
  const by = [['Telegram', n('telegram')], ['Slack', n('slack')], ['a phone', n('phone')], ['a scheduled task', n('task')]].flatMap(([from, k]) => (k ? [`${k} from ${from}`] : []))
  return by.length ? `[Laki] Messages that waited here when Laki restarted weren't kept: ${by.join(', ')}. Send them again if they still matter.` : ''
}
