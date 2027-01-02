// A workspace's spend cap (Workspace.cap; unset: its first agent's profile's, else its project's): its agent tabs'
// meters summed, the status bar's numbers (meters.ts meterView: dollars of a priced chat, tokens of an unpriced one). At
// 80% one notice; at 100% Workspace.capOver, one push and one notice with three choices. A354: a turn under way then ends
// first, its tab says so (capHold: Raise the limit); one begun after (typed in its terminal), and with settings.capStop or a
// bot's Spend a day or month (as its own turns: A348) one under way too, gets Stop's Esc as its tool call ends (claude's
// PostToolUse; another agent's at the next tick); sends wait in its tabs' queues while
// it's over (core's send and deliver). Only you raise or remove one: an agent may lower it (main.ts' agentNo), remote
// access at Answer only can't change it (wsSet's keys) nor pick a choice that raises it (alerts.ts' mac). A workflow's
// own budget holds in its runs too: whichever ends first stops it. core.ts imports it; capTick runs after meterTick.
// A closed tab's cost stays in the sum (Workspace.spentClosed, noneClosed: core.ts closeTab).
// A88: a model with no price never counts as free: every cap here adds its guess (costGuess: prices.ts guardPrice, the
// dearest of its family), shown as ~, and one notice a model asks for its price (priceTick)
// Settings.cap: the cap of a workspace with none of its own, its profile's or its project's. Settings.dayCap: today's
// spend of every agent (meters.ts todayView) and of Laki's own calls (A333: aiDay.ts) past it marks each workspace with a turn running over (capDay) and holds
// every send, until tomorrow or you add to today's (wsCapRaise, the notice's choice). wsCapRaise: Needs you's Raise and
// Continue, the user's alone (gates.ts)
// ponytail: a host's tabs aren't metered
import { spenderOf } from '../shared/botLive.ts'
import type { DayParts, DaySpend, View } from '../shared/types.ts'
import { type TabHold, type Cap, type CapView, capSpent, capText, COST_WARN, type CostLevel, type CostWarn, type Bot, dayPartsSaid, type Project, type StopCap, type Tab, type TabView, type Workspace } from '../shared/types.ts'
import { aiDay, aiDayHooks, aiTaken } from './aiDay.ts'
import { alertShow } from './alerts.ts'
import { hm, midnight, nextMonth } from '../shared/botHold.ts'
import { now as clock } from '../shared/clock.ts'
import { followWhy } from './botFollow.ts'
import { broadcast, changed, findWs, log, presetOf, queueResume, rtOf, save, send, sessions, state, wsLog } from './core.ts'
import { botToday, meterRead, meterView, todayView } from './meters.ts'
import { dayOf, meterCost } from './share.ts'
import { netHolds } from './offline.ts'
import { batchHooks, flowPhone, hidden } from './phone.ts'
import { stopTurn } from './stopWhy.ts'

const WARN = 0.8
const TOOL_WAIT = 60e3 // a tool call under way that long: stopped anyway
const agents = (w: { id: string }) => state.tabs.filter(t => t.workspace === w.id && t.kind === 'agent')
const some = (c?: Cap) => !!c && !!(c.usd || c.tokens)

// what a call says: a number or "$5" (dollars), "2M tokens" / "500k tokens", { usd, tokens }; null, '', 'none': no cap
export function capParse(v: unknown): Cap {
  if (v == null || v === '' || v === 'none') return {}
  const usd = (n: number) => {
    if (!(n >= 0.01 && n <= 100000)) throw new Error('a spend cap? dollars, 0.01 to 100000 ($5), or tokens (2M tokens)')
    return Math.round(n * 100) / 100
  }
  const tokens = (n: number) => {
    if (!(n >= 1000 && n <= 1e11)) throw new Error('a token cap? 1k to 100000M tokens')
    return Math.round(n)
  }
  if (typeof v === 'number') return { usd: usd(v) }
  if (typeof v === 'string') {
    const t = v.trim().toLowerCase()
    const d = /^\$?\s*(\d+(?:\.\d+)?)$/.exec(t)
    if (d) return { usd: usd(Number(d[1])) }
    const k = /^(\d+(?:\.\d+)?)\s*([km])?\s*tokens?$/.exec(t)
    if (k) return { tokens: tokens(Number(k[1]) * (k[2] === 'm' ? 1e6 : k[2] === 'k' ? 1e3 : 1)) }
    throw new Error(`a spend cap of ${v.slice(0, 40)}? $5, or 2M tokens`)
  }
  if (typeof v === 'object') {
    const o = v as { usd?: unknown; tokens?: unknown }
    return { ...(o.usd != null && { usd: usd(Number(o.usd)) }), ...(o.tokens != null && { tokens: tokens(Number(o.tokens)) }) }
  }
  throw new Error('a spend cap? $5, or 2M tokens')
}

// the cap that holds: its own ({}: none), its first agent's profile's, its project's
export function capOf(w: Workspace, tabs?: readonly (Tab | TabView)[], proj?: Project): Cap | undefined {
  const list = tabs ? tabs.filter(t => t.kind === 'agent') : agents(w)
  const c = w.cap ?? list.map(t => presetOf(t)?.cap).find(some) ?? (proj ?? state.projects.find(p => p.id === w.project))?.cap ?? state.settings?.cap
  return some(c) ? c : undefined
}
// what its agents spent against it; share: the larger part of it spent (none: nothing measured against it)
export function capView(w: Workspace, tabs?: readonly TabView[], proj?: Project): CapView | undefined {
  const cap = capOf(w, tabs, proj)
  if (!cap) return
  let usd = w.spentClosed ?? 0
  let tokens = 0
  let priced = usd > 0
  let counted = false
  const none = new Set<string>() // models with no price: at a guess (A88; the tip says so)
  let guess = 0
  for (const by of Object.values(w.noneClosed ?? {})) {
    const c = meterCost(by)
    if (c.priced) (usd += c.cost), (priced = true) // one you set since
    guess += c.guess
    for (const m of Object.keys(c.none)) none.add(m)
  }
  for (const t of tabs ? tabs.filter(x => x.kind === 'agent') : agents(w)) {
    const u = tabs ? (t as TabView).usage : meterView(t).usage
    if (u?.cost !== undefined) (usd += u.cost), (priced = true)
    else if (u?.tokens) (tokens += u.tokens), (counted = true)
    guess += u?.costGuess ?? 0
    for (const m of u?.unpriced ?? []) none.add(m)
  }
  if (guess && cap.usd) (usd += guess), (priced = true)
  const parts = [cap.usd && priced ? usd / cap.usd : undefined, cap.tokens && counted ? tokens / cap.tokens : undefined].filter((x): x is number => x !== undefined)
  return { cap, ...(priced && { usd: Math.round(usd * 100) / 100 }), ...(guess > 0 && cap.usd && { guess: Math.round(guess * 100) / 100 }), ...(counted && (cap.tokens || !guess) && { tokens }), measured: parts.length > 0, ...(parts.length && { share: Math.max(...parts) }), ...(none.size && { unpriced: [...none] }) }
}
export const capOver = (ws?: string) => !!ws && (!!state.workspaces.find(w => w.id === ws)?.capOver || dayOver() || burnOver(ws))
const today = () => dayOf(clock())
// a bot's Spend a day (Bot.cap): its own asks (bots.ts botSpend) and its workspaces' agents today (meters.ts botToday:
// the ledger's, a deleted workspace's too); at: with today's raise
export const botSpent = (b: Bot) => botSpendToday(b).usd
// guess: some of it a guess (A88)
export function botSpendToday(b: Bot) {
  const t = botToday(b.id)
  return { usd: Math.round(((b.spent?.day === today() ? b.spent.usd : 0) + t.usd + t.guess) * 100) / 100, guess: t.guess > 0 }
}
const about = (usd: number, guess: unknown) => `${guess ? '~' : ''}$${usd.toFixed(2)}`
// A143: its Spend a month (Bot.capMonth), from the 1st: the days before today (spentMonth.before, kept as each day ends,
// read once a day from the ledgers: monthRoll) and today's, so a check costs no scan
const monthOf = (day: string) => day.slice(0, 7)
const daysBefore = (b: Bot) => (m => (!m || monthOf(m.day) !== monthOf(today()) ? 0 : m.day === today() ? m.before : m.before + m.last))(b.spentMonth)
export const botSpendMonth = (b: Bot) => (t => ({ usd: Math.round((daysBefore(b) + t.usd) * 100) / 100, guess: t.guess }))(botSpendToday(b))
export const monthHooks: { before?: (bot: string, day: string) => Promise<number> } = {} // botWork.ts: its days of this month before that one, both ledgers'
export function monthRoll(b: Bot) {
  const day = today()
  const { usd } = botSpendToday(b)
  if (b.spentMonth?.day === day) return b.spentMonth.last === usd ? undefined : ((b.spentMonth.last = usd), save())
  const m = (b.spentMonth = { day, before: Math.round(daysBefore(b) * 100) / 100, last: usd })
  save()
  void monthHooks.before?.(b.id, day).then(n => n > m.before && ((m.before = Math.round(n * 100) / 100), save(), changed())).catch(e => log(`bot ${b.id}: its month's spend: ${(e as Error).message}`))
}
// what it spent past its Spend a month or, else, its Spend a day; until: when it's lifted by itself
export function botOver(b: Bot): { why: 'month' | 'day'; spent: number; cap: number; guess: boolean; until: number } | undefined {
  const m = b.capMonth === undefined ? undefined : botSpendMonth(b)
  if (m && m.usd >= b.capMonth!) return { why: 'month', spent: m.usd, cap: b.capMonth!, guess: m.guess, until: nextMonth(clock()) }
  const cap = botCapToday(b)
  const d = botSpendToday(b)
  return cap !== undefined && d.usd >= cap ? { why: 'day', spent: d.usd, cap, guess: d.guess, until: midnight(clock()) } : undefined
}
// A332: what is left of them, the smaller; none: no cap
export type BotLeft = { usd: number; why: 'day' | 'month'; cap: number }
export function botLeft(b: Bot): BotLeft | undefined {
  const [day, month] = [botCapToday(b), b.capMonth]
  const l: BotLeft[] = [...(day === undefined ? [] : [{ usd: day - botSpendToday(b).usd, why: 'day' as const, cap: day }]), ...(month === undefined ? [] : [{ usd: month - botSpendMonth(b).usd, why: 'month' as const, cap: month }])]
  return l.sort((x, y) => x.usd - y.usd)[0]
}
export const botCapToday = (b: Bot) => (b.cap === undefined ? undefined : b.cap + (b.capToday?.day === today() ? (b.capToday.add ?? 0) : 0))
export const dayOver = () => !!state.capDay?.over && state.capDay.day === today()
// X48: a swarm's burn. Each meter tick, a workspace's spend today that moved is a record ({ at, usd, ws }); burnOf sums
// the last BURN_MS of them. Past Settings.burnCap (unset or 0: off) with the turns that ended, new turns pause
// everywhere (burnOver: capOver's, so sends wait in their queues), each running turn is stopped as its tool call ends
// (capBurn: dayTick's way), one push and one notice. A workspace whose turn still runs is in flight: its spend shows
// (View.burn, the menu bar's line) but pauses the rest only once it alone takes the sum past twice the cap. Lifted as
// the 10 minutes pass under the cap, or by the notice's Go on (its records forgotten).
// U241: a project or a bot may have a cap of its own (Project.burnCap, Bot.burnCap: the user's alone): its workspaces' spend is
// then summed apart, a bot's before its project's, and past it only they stop; everything else is in the global one ('')
// W69: kept over a restart (state.burn: the records, one a workspace a minute, and which scopes are paused since when): burnLoad
// takes back what's inside the 10 minutes before anything asks burnOver; the notice isn't said again.
// ponytail: a deleted workspace's records don't say whose it was after one: the global cap's then
export const BURN_MS = 10 * 60e3
export type Burn = { at: number; usd: number; ws: string; guess?: boolean; of?: Workspace /* as it was then: deleted since, it's still its bot's or its project's spend */ }
export const burnOf = (evs: readonly Pick<Burn, 'at' | 'usd'>[], now: number) => Math.round(evs.reduce((n, e) => (e.at > now - BURN_MS && e.at <= now ? n + e.usd : n), 0) * 100) / 100
export const burnPause = (done: number, all: number, cap: number) => cap > 0 && (done >= cap || all >= cap * 2)
// who spent it: a bot's workspaces together, else each on its own; the three that spent most
export function topOf(evs: readonly Pick<Burn, 'at' | 'usd' | 'ws'>[], now: number, who: (ws: string) => { key: string; name: string }): { name: string; usd: number }[] {
  const by = new Map<string, { name: string; evs: Pick<Burn, 'at' | 'usd'>[] }>()
  for (const e of evs) (({ key, name }) => (by.get(key) ?? (by.set(key, { name, evs: [] }), by.get(key)!)).evs.push(e))(who(e.ws))
  return [...by.values()].map(x => ({ name: x.name, usd: burnOf(x.evs, now) })).filter(x => x.usd > 0).sort((a, b) => b.usd - a.usd).slice(0, 3)
}
const topSaid = (top: { name: string; usd: number }[] | undefined) => (top?.length ? ` Most of it: ${top.map(x => `${x.name} $${x.usd.toFixed(2)}`).join(', ')}.` : '')
const botIdOf = (w?: Workspace) => w?.keptBy?.id ?? (w?.fromBot && !w.fromBot.unfollowed ? w.fromBot.id : undefined) // R390: the one it was given to first
type Scope = { key: string; cap: number; name?: string; link: string }
const GLOBAL_LINK = 'laki://settings/notifications?spot=Spend%20cap%20for%2010%20minutes'
export function burnScope(w?: Pick<Workspace, 'project' | 'fromBot' | 'keptBy'>): Scope {
  const b = state.bots?.find(x => x.id === botIdOf(w as Workspace))
  if (b?.burnCap) return { key: `bot:${b.id}`, cap: b.burnCap, name: b.name, link: `laki://bots/${encodeURIComponent(b.id)}?tab=settings` }
  const p = state.projects.find(x => x.id === w?.project)
  if (p?.burnCap) return { key: `project:${p.id}`, cap: p.burnCap, name: hidden({ project: p.id } as Workspace) ? 'a private project' : p.name, link: `laki://settings/${encodeURIComponent(`project:${p.id}`)}?spot=Spend%20cap%20for%2010%20minutes` }
  return { key: '', cap: state.settings?.burnCap ?? 0, link: GLOBAL_LINK }
}
const wsOf = (id: string) => state.workspaces.find(w => w.id === id)
// A333: Laki's own calls are records too, a bot's by it (`bot:<id>`: never a workspace's id), the rest as `ai`
const callBot = (ws: string) => (ws.startsWith('bot:') ? ({ keptBy: { id: ws.slice(4) } } as Workspace) : undefined)
const scopeOf = (e: Burn) => burnScope(callBot(e.ws) ?? wsOf(e.ws) ?? e.of)
const whose = (id: string) => {
  if (id === 'ai') return { key: id, name: 'Laki AI and workflows' }
  if (callBot(id)) return { key: id, name: state.bots?.find(x => `bot:${x.id}` === id)?.name ?? 'a deleted bot' }
  const w = wsOf(id)
  const b = state.bots?.find(x => x.id === botIdOf(w))
  return b ? { key: `bot:${b.id}`, name: b.name } : { key: id, name: !w ? 'a deleted workspace' : hidden(w) ? 'a private workspace' : nameOf(w) }
}
let burns: Burn[] = []
const spentWs = new Map<string, number>()
const burnAt = new Map<string, number>() // by scope: since when it's paused
const burnHeld = new Set<string>() // the workspaces it held at the last tick, idle ones too: their queues go as it lets go, their scope another since or not
let burnSeen: View['burn']
let burnLoaded = false
function burnLoad(now = Date.now()) {
  if (burnLoaded) return
  burnLoaded = true
  const kept = state.burn
  burns = (kept?.evs ?? []).filter(e => e.at > now - BURN_MS && e.at <= now)
  if (burns.length) for (const [k, at] of Object.entries(kept?.at ?? {})) burnAt.set(k, at)
}
// kept as it changes, not on every tick
function burnKeep() {
  const by = new Map<string, { at: number; usd: number; ws: string; guess?: boolean }>()
  for (const e of burns) {
    const k = `${e.ws} ${Math.floor(e.at / 60e3)}`
    const x = by.get(k)
    by.set(k, { at: e.at, usd: Math.round(((x?.usd ?? 0) + e.usd) * 1e4) / 1e4, ws: e.ws, ...((x?.guess || e.guess) && { guess: true }) })
  }
  const next = by.size ? { evs: [...by.values()], at: Object.fromEntries(burnAt) } : undefined
  if (JSON.stringify(next) === JSON.stringify(state.burn)) return
  state.burn = next
  save()
}
export const burnOver = (ws?: string) => (burnLoad(), burnAt.size > 0) && burnAt.has(burnScope(ws === undefined ? undefined : wsOf(ws)).key)
export const burnView = () => burnSeen
const burnWords = (s: Scope, b: NonNullable<View['burn']>, guess: boolean) => `${s.name ? `${s.name}'s own cap: its` : 'Global cap: all'} agents${burns.some(e => e.ws === 'ai' || callBot(e.ws)) ? ' and AI calls' : ''} spent ${about(b.usd, guess)} in 10 minutes, ${s.name ? 'its' : 'your'} cap is $${b.cap}.`
const seenNow = new Map<string, NonNullable<View['burn']>>() // by scope: past its cap, or paused
export function burnTick(now = Date.now(), rows: { ws: string; cost: number; costGuess?: number }[] = todayView(true)?.ws ?? []) { // rows: a test's
  burnLoad(now)
  for (const w of rows) {
    const was = spentWs.get(w.ws)
    const usd = w.cost + (w.costGuess ?? 0)
    if (was !== undefined && usd > was) burns.push({ at: now, usd: usd - was, ws: w.ws, of: wsOf(w.ws), ...(w.costGuess && { guess: true }) })
    spentWs.set(w.ws, usd)
  }
  for (const c of aiTaken()) burns.push({ at: now, usd: c.usd, ws: c.bot ? `bot:${c.bot}` : 'ai', ...(c.guess && { guess: true }) })
  burns = burns.filter(e => e.at > now - BURN_MS)
  const flying = new Set(state.workspaces.filter(w => agents(w).some(t => rtOf(t.id).status === 'running')).map(w => w.id))
  const was = JSON.stringify(burnSeen)
  const scopes = new Map<string, Scope & { evs: Burn[] }>([['', { ...burnScope(), evs: [] }]])
  for (const e of burns) (s => (scopes.get(s.key) ?? (scopes.set(s.key, { ...s, evs: [] }), scopes.get(s.key)!)).evs.push(e))(scopeOf(e))
  seenNow.clear()
  for (const k of [...burnAt.keys()]) if (!scopes.has(k)) burnLift(k) // its cap taken away, or its records past
  for (const s of scopes.values()) {
    const all = burnOf(s.evs, now)
    const done = burnOf(s.evs.filter(e => !flying.has(e.ws)), now)
    const guess = s.evs.some(e => e.guess)
    if (burnAt.has(s.key) && (s.cap <= 0 || all < s.cap)) burnLift(s.key) // under it again, or the cap turned off while paused
    const pause = !burnAt.has(s.key) && burnPause(done, all, s.cap)
    if (pause) burnAt.set(s.key, now)
    const at = burnAt.get(s.key)
    if (!(s.cap > 0 && (at || all >= s.cap))) continue
    const b = { usd: all, cap: s.cap, ...(at && { over: at }), ...(all > done && { flying: Math.round((all - done) * 100) / 100 }), top: topOf(s.evs, now, whose), ...(s.name && { of: s.name }) }
    seenNow.set(s.key, b)
    if (!pause) continue
    log(`the last 10 minutes' spend $${all.toFixed(2)}: past the burn cap${s.key && ` of ${s.key}`} ($${s.cap}), new turns paused`)
    const [go, change] = ['Go on', 'Change the cap']
    const text = `${burnWords(s, b, guess)}${topSaid(b.top)} New turns wait till it's under that again; ${hard() ? 'running ones stop as their tool call ends' : 'the ones at work end first'}.`
    flowPhone('Laki', undefined, 'paused a fast burn', text, 'Workspace')
    void Promise.resolve(alertShow({ text, choices: [go, change, LEAVE] }, 'notice', 'Laki', undefined, [go]))
      .then(a => {
        if (!a || !('choice' in a)) return
        if (a.choice === change) broadcast({ ev: 'ui', do: 'link', link: s.link })
        else if (a.choice === go && burnAt.get(s.key) === now) burnLift(s.key, true) // its own pause's only: one lifted since and paused again isn't this notice's
      })
      .catch(e => log(`the burn cap's notice: ${(e as Error).message}`))
  }
  burnSeen = seenFirst()
  burnKeep()
  if (JSON.stringify(burnSeen) !== was) changed()
  for (const w of state.workspaces) {
    const at = burnAt.get(burnScope(w).key)
    if (at) burnHeld.add(w.id)
    else if (w.capBurn || burnHeld.has(w.id)) unburn(w) // a restart's left mark, or its scope changed
    if (at && !w.archived && !w.capOver && agents(w).some(t => rtOf(t.id).status === 'running')) (w.capOver = at), (w.capBurn = true), save(), changed()
    if (w.capBurn && w.capOver) stopTurns(w)
  }
}
// the view's: the global one's, else a paused one of its own
const seenFirst = () => seenNow.get('') ?? [...seenNow.values()].find(x => x.over)
function unburn(w: Workspace) {
  burnHeld.delete(w.id)
  if (w.capBurn) {
    w.capOver = undefined
    w.capBurn = undefined
    for (const t of agents(w)) stopped.delete(t.id)
  }
  if (!capOver(w.id)) for (const t of agents(w)) if (t.queue?.length && !t.queueHeld) queueResume(t.id)
  save(), changed()
}
// under it again, or Go on (forget: its records too): each workspace it marked lifted, and the queues it held go
function burnLift(key: string, forget = false) {
  burnAt.delete(key)
  seenNow.delete(key)
  if (forget) burns = burns.filter(e => scopeOf(e).key !== key)
  burnKeep()
  burnSeen = seenFirst()
  for (const w of state.workspaces) if (burnScope(w).key === key) unburn(w)
  log(`the burn cap${key && ` of ${key}`} lifted`)
  save()
  changed()
}
// R8: a new chat's first prompt while its workspace is over its spend cap, or today's spend is over the daily one: it
// waits first in the tab's queue, as one sent then would (core's send), and the agent starts without it (core's
// spawnTab: every start comes through there, a scheduled task's, a workflow block's, laki new's; a resume keeps its own
// rule); typed in as the cap is raised, removed or the day ends (capSet, dayEnd: queueResume).
// ponytail: typed as the cap lifts whether or not an agent with no hooks is ready (deliver's rule for any queue)
export function promptWaits(tab: Tab, prompt: string) {
  const over = capOver(tab.workspace)
  if (!over && !netHolds(tab)) return false // R373: or offline
  tab.queue = [prompt, ...(tab.queue ?? [])]
  save()
  wsLog({ id: tab.workspace }, `${tab.name}: its first prompt waits: ${!over ? 'this Mac is offline' : `over ${dayOver() ? "today's spend cap" : 'its spend cap'}`}`)
  return true
}

const nameOf = (w: Workspace) => w.name || w.id
// Laki's own notice in its window (alerts.ts; Recording mode hiding the workspace refuses it: logged)
const tell = (w: Workspace, text: string, choices?: string[], mac?: string[]) => {
  try {
    return Promise.resolve(alertShow({ text, to: w.id, ...(choices && { choices }) }, 'notice', 'Laki', undefined, mac))
  } catch (e) {
    log(`ws ${w.id}: its cap's notice: ${(e as Error).message}`)
  }
}

// #3: a workspace's cost warning. Its agents' priced chats summed (a claude chat's subagents and a codex chat's spawned threads in its meter) (the status bar's tabs' meters; none priced: none);
// the amounts its project sets (on: false, none there), else Settings' when on, else none. Past yellow its cost shows
// yellow, past red red; each amount is told once, as its cost goes past it while Laki watches: one passed while Laki
// was off (a restart's first read) is marked told, never told late. A changed amount tells again.
export function wsUsd(w: { id: string; spentClosed?: number }, tabs?: readonly TabView[]) {
  let usd = w.spentClosed ?? 0
  let priced = usd > 0
  for (const t of tabs ? tabs.filter(x => x.kind === 'agent') : agents(w)) {
    const c = tabs ? (t as TabView).usage?.cost : meterView(t).usage?.cost
    if (c !== undefined) (usd += c), (priced = true)
  }
  return priced ? Math.round(usd * 100) / 100 : undefined
}
const amount = (v: unknown) => (typeof v === 'number' && v >= 0.01 && v <= 100000 ? Math.round(v * 100) / 100 : undefined)
// what a call says for one (Settings' or a project's): its amounts, on; null or {}: none
export function costWarnParse(v: unknown): CostWarn | undefined {
  if (v == null || typeof v !== 'object') return
  const o = v as Record<string, unknown>
  for (const k of ['yellow', 'red'] as const) if (o[k] != null && amount(o[k]) === undefined) throw new Error(`a cost warning's ${k}: dollars, 0.01 to 100000`)
  const c: CostWarn = { ...(typeof o.on === 'boolean' && { on: o.on }), ...(amount(o.yellow) && { yellow: amount(o.yellow) }), ...(amount(o.red) && { red: amount(o.red) }) }
  return Object.keys(c).length ? c : undefined
}
export function costWarnOf(w: Workspace, proj?: Project): CostWarn | undefined {
  const own = (proj ?? state.projects.find(p => p.id === w.project))?.costWarn
  const all = state.settings?.costWarn
  if (own?.on === false) return
  const mine = !!(amount(own?.yellow) || amount(own?.red))
  if (!mine && all?.on !== true) return
  const pick = (k: CostLevel) => (mine ? amount(own?.[k]) : (amount(all?.[k]) ?? COST_WARN[k]))
  const warn = { yellow: pick('yellow'), red: pick('red') }
  return warn.yellow || warn.red ? warn : undefined
}
export function wsCost(w: Workspace, tabs?: readonly TabView[], proj?: Project) {
  const usd = wsUsd(w, tabs)
  if (usd === undefined) return
  const warn = costWarnOf(w, proj)
  const level: CostLevel | undefined = warn?.red && usd >= warn.red ? 'red' : warn?.yellow && usd >= warn.yellow ? 'yellow' : undefined
  return { usd, ...(level && { level }), ...(warn && { warn }) }
}
const costSeen = new Map<string, number>() // a workspace's cost at the last tick: a crossing is one seen live
let costRead = false // the first tick read every chat there was: a workspace priced only since starts at $0
function costTick(w: Workspace) {
  const usd = wsUsd(w)
  if (usd === undefined) return
  const was = costSeen.get(w.id) ?? (costRead ? 0 : undefined)
  costSeen.set(w.id, usd)
  const warn = costWarnOf(w)
  if (!warn) return
  let told = false
  for (const k of ['red', 'yellow'] as const) { // past both at once: red's told, yellow's marked
    const at = warn[k]
    if (!at || usd < at || w.costTold?.[k] === at) continue
    w.costTold = { ...w.costTold, [k]: at }
    save()
    changed()
    if (was === undefined || was >= at || told) continue
    told = true
    wsLog(w, `its agents passed $${at} (the cost warning's ${k})`)
    void tell(w, `${nameOf(w)} has cost $${usd.toFixed(2)} so far, past your ${k} amount of $${at}.`)
  }
}

// every meter tick: the 80% notice, the 100% stop; while over, a turn that started anyway (typed in its terminal) stopped
export function capTick() {
  for (const w of state.workspaces) {
    if (w.archived) continue
    costTick(w)
    const v = capView(w)
    if (!v?.share) continue
    if (v.share >= 1 && !w.capOver) over(w, v)
    else if (v.share >= WARN && !w.capTold && !w.capOver) {
      w.capTold = true
      save()
      void tell(w, `${nameOf(w)} has spent ${capSpent(v)} of its ${capText(v.cap)} spend cap.`)
    }
    if (w.capOver) stopTurns(w)
  }
  dayTick()
  burnTick()
  botTick()
  priceTick()
  costRead = state.settings?.contextMeter !== false || state.settings?.costs !== false // both off: meterTick read nothing, so turning one on later is a first read too
}

// A88: a model with no price an agent used today while a cap holds: one notice, ever, with Set price. Once you set it the
// real one counts at the next tick (meterCost, rowCost read it now)
const PRICE = 'Set price'
function priceTick() {
  const s = state.settings
  if (!(s?.burnCap || s?.dayCap || state.projects.some(p => p.burnCap) || state.bots?.some(b => b.cap !== undefined || b.capMonth !== undefined || b.burnCap) || state.workspaces.some(w => !w.archived && capOf(w)?.usd))) return
  for (const { model } of todayView()?.unpriced ?? []) {
    if (!model || model === 'unknown' || state.priceTold?.includes(model)) continue
    state.priceTold = [...(state.priceTold ?? []), model].slice(-200)
    save()
    log(`no price for ${model}: the caps count it at a dear one's`)
    void Promise.resolve(alertShow({ title: 'A model with no price', text: `Laki has no price for ${model}, so your spend caps count it at the dearest price of its kind. Set its price and they count that.`, choices: [PRICE, 'Later'] }, 'notice', 'Laki', undefined, [PRICE]))
      .then(a => a && 'choice' in a && a.choice === PRICE && broadcast({ ev: 'ui', do: 'link', link: 'laki://settings/usage?spot=Model%20prices' }))
      .catch(e => log(`${model}'s price notice: ${(e as Error).message}`))
  }
}

// A354: whether a turn at work there is stopped for the cap it's over; else it ends first
const hard = (w?: Workspace) => state.settings?.capStop === true || !!w?.capBot
// (the earlier of the two: a restart starts runAt anew for a turn still at work, turnFrom is kept)
const cuts = (w: Workspace, r: { runAt?: number; turnFrom?: number }) => hard(w) || Math.min(r.runAt ?? 0, r.turnFrom ?? Infinity) > w.capOver!
const FIRST = 'a turn at work ends first'
const stopped = new Map<string, number>() // tab → the capOver its Esc was for: once each
function stopTurns(w: Workspace, now = Date.now()) {
  for (const t of agents(w)) {
    const r = rtOf(t.id)
    if (r.status !== 'running') stopped.delete(t.id) // its Esc took: a turn it starts anyway (typed in its terminal) is stopped too
    if (r.status !== 'running' || !sessions.get(t.id) || sessions.get(t.id)!.exited || stopped.get(t.id) === w.capOver) continue
    if (!cuts(w, r)) continue
    if (r.inTool && now - r.inTool < TOOL_WAIT) continue // its tool call ends first (capToolEnd)
    stop(t, w)
  }
}
// the cap that holds it, what was spent of it and where it's changed: its tab's strip (stopWhy.ts)
function capHit(w: Workspace): { why: string; cap: StopCap } {
  const at = (usd: number, cap: number, guess: unknown) => ({ spent: capSpent({ cap: { usd: cap }, usd, measured: true, ...(guess ? { guess: usd } : {}) }), max: capText({ usd: cap }) })
  const b = state.bots?.find(x => x.id === w.capBot)
  if (b) {
    const [o, d] = [botOver(b), botSpendToday(b)]
    const own = { id: b.id, link: `laki://bots/${encodeURIComponent(b.id)}?tab=settings` }
    return o?.why === 'month' ? { why: `${b.name}'s spend a month`, cap: { of: 'botMonth', ...own, ...at(o.spent, o.cap, o.guess) } } : { why: `${b.name}'s spend a day`, cap: { of: 'bot', ...own, ...at(d.usd, botCapToday(b) ?? 0, d.guess) } }
  }
  if (w.capDay || (!w.capOver && dayOver())) return (d => ({ why: 'your daily spend cap', cap: { of: 'day' as const, link: 'laki://settings/notifications?spot=Daily%20spend%20cap', ...at(d.usd, dayCapNow(), d.guess) } }))(daySpent())
  const s = w.capBurn || (!w.capOver && burnOver(w.id)) ? burnScope(w) : undefined
  const bs = s && seenNow.get(s.key)
  if (bs) return { why: `${s.name ? `${s.name}'s` : 'your'} spend cap for 10 minutes`, cap: { of: '10min', id: s.key, link: s.link, ...at(bs.usd, bs.cap, burns.some(e => e.guess)) } }
  const v = capView(w)
  return { why: "this workspace's spend cap", cap: { of: 'ws', spent: v ? capSpent(v) : '', max: v ? capText(v.cap) : '' } }
}
// A103: the same for a bot that waits on its agent, in its words
function whichCap(w: Workspace) {
  const { why, cap: c } = capHit(w)
  const spent = `${c.spent} of ${c.max}`
  if (c.of === 'day') return `the user's daily cap, ${spent}${partsIn(daySpent().parts)}`
  const bs = c.of === '10min' ? seenNow.get(c.id ?? '') : undefined
  if (bs) return `the user's ${bs.of ? `cap for ${bs.of}` : 'global cap'} on 10 minutes of spend, ${spent}${topSaid(bs.top).replace(/^ Most of it: /, ', most of it by ').replace(/\.$/, '')}`
  return c.of === 'ws' ? `its workspace's${c.max && `, ${spent}`}` : `${why}, ${spent}`
}
// the tabs a cap stopped, by the over it was (Workspace.capOver): wsCapRaise's go sends Continue to this over's only
const held = new Map<string, number>()
function stop(t: Tab, w: Workspace) {
  stopped.set(t.id, w.capOver!)
  held.set(t.id, w.capOver!)
  followWhy(t.id, `was stopped by a spend cap before it finished: ${whichCap(w)}. Only the user can raise it; messages to it wait until then`)
  const { why, cap } = capHit(w)
  stopTurn(t.id, why, { cap })
  wsLog(w, `${t.name} stopped: over its spend cap`)
}
// A354: a tab a cap holds, not stopped: its turn ends first, or what you sent waits: its strip (StopStrip.tsx)
export function capHold(t: Tab): TabHold | undefined {
  if (t.kind !== 'agent' || t.stopped?.cap || !capOver(t.workspace) || (rtOf(t.id).status !== 'running' && !t.queue?.length)) return
  const w = state.workspaces.find(x => x.id === t.workspace)
  return w && capHit(w)
}
// claude's PostToolUse (core's hook): a turn of a workspace over its cap stops as the tool call ends
export function capToolEnd(t: Tab) {
  const w = state.workspaces.find(x => x.id === t.workspace)
  if (w?.capOver && rtOf(t.id).status === 'running' && cuts(w, rtOf(t.id)) && stopped.get(t.id) !== w.capOver) stop(t, w)
}

const ADD = (c: Cap) => `Add ${capText(c)} again`
const LEAVE = 'Leave it stopped'
const REMOVE = 'Remove the cap'
function over(w: Workspace, v: CapView) {
  w.capOver = Date.now()
  w.capTold = true
  save()
  changed()
  const text = `${nameOf(w)} spent ${capSpent(v)} of its ${capText(v.cap)} spend cap: ${hard(w) ? 'its agents are stopped' : FIRST}, and what you send waits.`
  log(`ws ${w.id}: over its spend cap (${capText(v.cap)})`)
  stopTurns(w)
  flowPhone(nameOf(w), undefined, 'is over its spend cap', text, 'Workspace')
  const add = ADD(v.cap)
  const at = w.capOver
  tell(w, text, [add, LEAVE, REMOVE], [add, REMOVE])
    ?.then(a => {
      const cur = state.workspaces.find(x => x.id === w.id)
      if (!cur || cur.capOver !== at || !a || !('choice' in a)) return
      if (a.choice === add) capSet(cur, { usd: v.cap.usd && Math.round(v.cap.usd * 200) / 100, tokens: v.cap.tokens && v.cap.tokens * 2 })
      else if (a.choice === REMOVE) capSet(cur, {})
    })
    .catch(e => log(`ws ${w.id}: its cap's notice: ${(e as Error).message}`))
}

// Settings.dayCap against today's spend: over, each workspace with a turn running is marked (capDay) and stopped, a notice
// with a choice and a push; a new day, a raise past it or the cap gone lifts it
// A333: with Laki's own calls. What it starts by itself then waits too: a bot's turns (bots.ts, botHold.ts), a workflow's
// blocks that ask a model (flowDay.ts); your own message to a bot or Laki AI is refused (dayMay: ai.ts aiAsk)
// ponytail: small helpers of its own (a next prompt's guess, a chat's summary) count but aren't held
const cents = (n: number) => Math.round(n * 100) / 100
function daySpent() {
  const [t, own] = [todayView(), aiDay()]
  const agents = (t?.cost ?? 0) + (t?.costGuess ?? 0)
  const p = own.parts
  return { read: own.read, usd: cents(agents + p.bots + p.ai + p.workflows + p.checks), guess: !!t?.costGuess || own.guess, parts: { agents: cents(agents), bots: cents(p.bots), ai: cents(p.ai), workflows: cents(p.workflows), checks: cents(p.checks) } }
}
const partsIn = (p: DayParts) => (p.bots || p.ai || p.workflows || p.checks ? ` (${dayPartsSaid(p)})` : '')
const dayCapNow = () => cents((state.settings?.dayCap ?? 0) + (state.capDay?.day === today() ? (state.capDay.add ?? 0) : 0))
let daySeen: DaySpend | undefined
export const dayView = () => daySeen
export const dayHooks: { lifted?: () => void } = {} // main.ts: the bots' wake-ups go
export const dayWhy = () => (s => `Today's spend cap of $${dayCapNow()} is reached (${about(s.usd, s.guess)}${s.parts.agents === s.usd ? '' : `: ${dayPartsSaid(s.parts)}`})`)(daySpent())
export function dayMay() {
  if (dayOver()) throw new Error(`${dayWhy()}. More tomorrow, from 00:00, or add $${state.settings?.dayCap} to today's.`)
}
// what waits for room under today's cap (flowDay.ts): goes as it lifts, or ends with its signal
const rooms = new Set<() => void>()
export const dayRoom = (stop: AbortSignal) =>
  new Promise<void>((ok, no) => {
    if (stop.aborted) return no(stop.reason)
    if (!dayOver()) return ok()
    const off = () => (rooms.delete(go), stop.removeEventListener('abort', end))
    const go = () => (off(), ok())
    const end = () => (off(), no(stop.reason))
    rooms.add(go), stop.addEventListener('abort', end, { once: true })
  })
aiDayHooks.added = () => { // at once: the next block or turn it starts already waits
  if (!state.settings?.dayCap) return
  try {
    dayTick()
  } catch (e) {
    log(`the daily cap: ${(e as Error).message}`) // the call's answer is never lost for it; looked at again at the next tick
  }
}
function dayTick() {
  const day = today()
  const cap = state.settings?.dayCap
  if (!cap) daySeen = undefined
  if (state.capDay && (state.capDay.day !== day || !cap)) return dayLift()
  if (!cap) return
  const { usd, guess, parts, read } = daySpent()
  const at = cap + (state.capDay?.add ?? 0)
  if (!read && usd < at) return // the old log can only add to what we know
  const d = (state.capDay ??= { day })
  const seen = JSON.stringify(daySeen)
  daySeen = { usd, cap: cents(at), parts, ...(guess && { guess: true as const }), ...(usd >= at && { over: true as const }) }
  if (JSON.stringify(daySeen) !== seen) changed()
  if (!d.over && usd >= at) {
    d.over = Date.now()
    save()
    changed()
    log(`today's spend ${about(usd, guess)}: over the daily cap ($${at})`)
    const add = `Add $${cap} today`
    const text = parts.agents === usd ? `Agents spent ${about(usd, guess)} today, your daily cap of $${at}: ${hard() ? 'their turns are stopped' : FIRST}, and what you send waits.` : `Laki spent ${about(usd, guess)} today${partsIn(parts)}, your daily cap of $${at}: ${hard() ? "agents' turns are stopped" : FIRST}, and what you send agents and what Laki starts by itself wait.`
    flowPhone('Laki', undefined, 'is over its daily cap', text, 'Workspace')
    void Promise.resolve(alertShow({ text, choices: [add, LEAVE] }, 'notice', 'Laki', undefined, [add]))
      .then(a => a && 'choice' in a && a.choice === add && dayOver() && dayRaise(cap))
      .catch(e => log(`the daily cap's notice: ${(e as Error).message}`))
  }
  if (!d.over) return
  if (usd < at) return (d.over = undefined), dayEnd(), save(), changed() // Settings' daily cap raised past today's spend
  for (const w of state.workspaces)
    if (!w.archived && !w.capOver && agents(w).some(t => rtOf(t.id).status === 'running')) (w.capOver = d.over), (w.capDay = true), save(), changed()
  for (const w of state.workspaces) if (w.capDay && w.capOver) stopTurns(w)
}
function dayLift() {
  state.capDay = undefined
  dayEnd()
  save()
  changed()
}
function dayRaise(usd: number) {
  const d = (state.capDay ??= { day: today() })
  d.add = Math.round(((d.add ?? 0) + usd) * 100) / 100
  const spent = daySpent()
  if (spent.read && spent.usd < (state.settings?.dayCap ?? 0) + d.add) (d.over = undefined), dayEnd()
  save()
  changed()
}
// under today's cap again (dayOver false first): each workspace it marked lifted, and every queue it held goes, any
// workspace's (capOver held them all) but one over its own cap; a queue you held (queueHeld: Stop all) stays held
function dayEnd() {
  for (const w of state.workspaces) {
    if (w.capDay) {
      w.capOver = undefined
      w.capDay = undefined
      for (const t of agents(w)) stopped.delete(t.id)
    }
    if (!w.capOver) for (const t of agents(w)) if (t.queue?.length && !t.queueHeld) queueResume(t.id)
  }
  for (const go of [...rooms]) go()
  dayHooks.lifted?.()
}
// the user's Add on a refused message (gates.ts: theirs alone)
export function dayMore(p: { usd: number }) {
  const usd = Number(p.usd)
  if (!(usd >= 1 && usd <= 10000)) throw new Error('add how much? dollars, 1 to 10000')
  if (!dayOver()) throw new Error("today's spend cap isn't reached")
  dayRaise(usd), dayTick()
  return { over: dayOver() }
}
// a bot's Spend a day: at 80% one notice; at 100% bots.ts botMay refuses its asks, and its workspaces are held as one
// over its own cap (capOver, capBot: turns stopped, sends wait), one notice: Add for today (and Continue them), or leave
// it; a new day, a raise past it or its cap gone lifts it. Its Spend a month (A143) the same way, till the 1st or its
// field raised: today's raise doesn't help. Needs you's Raise on one of its workspaces raises the bot's
function botTick() {
  const day = today()
  for (const w of state.workspaces) if (w.capBot && (spenderOf(w) !== w.capBot || !state.bots?.some(b => b.id === w.capBot))) wsLift(w), lifted() // its bot deleted, or R390: another's now, or yours: let go
  for (const b of state.bots ?? []) {
    if (b.capMonth !== undefined && !b.off) monthRoll(b)
    const over = b.off ? undefined : botOver(b)
    const ended = (b.capToday && b.capToday.day !== day) || (b.capMonthNow && b.capMonthNow.month !== monthOf(day))
    if (b.capToday && b.capToday.day !== day) b.capToday = undefined
    if (b.capMonthNow && b.capMonthNow.month !== monthOf(day)) b.capMonthNow = undefined
    if (ended) over || botLift(b.id), save()
    const at = botCapToday(b)
    if (!over) {
      const was = b.capToday?.over || b.capMonthNow?.over
      if (was) {
        if (b.capToday) b.capToday.over = undefined
        if (b.capMonthNow) b.capMonthNow.over = undefined
        botLift(b.id, !b.off && (at !== undefined || b.capMonth !== undefined))
        save()
        changed()
        continue
      }
      if (b.off) continue
      const { usd, guess } = botSpendToday(b)
      if (at !== undefined && usd >= at * WARN && !b.capToday?.told) (b.capToday = { ...b.capToday, day, told: true }), save(), botTell(b, `${b.name} has spent ${about(usd, guess)} of its $${at} a day (its asks and its workspaces' agents).`)
      const m = b.capMonth === undefined ? undefined : botSpendMonth(b)
      if (m && m.usd >= b.capMonth! * WARN && !b.capMonthNow?.told) (b.capMonthNow = { month: monthOf(day), told: true }), save(), botTell(b, `${b.name} has spent ${about(m.usd, m.guess)} of its $${b.capMonth} a month (its asks and its workspaces' agents).`)
      continue
    }
    const { spent: usd, guess } = over
    const d = b.capToday
    if (over.why === 'day' && b.capMonthNow?.over) (b.capMonthNow.over = undefined), save(), changed() // its month's raised: the day's alone holds it
    if (over.why === 'month' && !b.capMonthNow?.over) {
      b.capMonthNow = { month: monthOf(day), told: true, over: Date.now() }
      save()
      changed()
      log(`bot ${b.id}: over its spend a month ($${over.cap})`)
      const text = `${b.name} spent ${about(usd, guess)} of its $${over.cap} a month: it answers no more till ${hm(over.until, clock())}, its workspaces' agents are stopped, and what you send them waits. Raise Spend a month in its Settings to let it go on.`
      flowPhone(b.name, undefined, 'is over its spend a month', text, 'Workspace')
      botTell(b, text)
    } else if (over.why === 'day' && !d?.over) {
      const over = Date.now()
      b.capToday = { ...d, day, told: true, over }
      save()
      changed()
      log(`bot ${b.id}: over its spend a day ($${at})`)
      const add = `Add $${b.cap} today`
      const text = `${b.name} spent ${about(usd, guess)} of its $${at} a day: it answers no more today, its workspaces' agents are stopped, and what you send them waits.`
      flowPhone(b.name, undefined, 'is over its spend a day', text, 'Workspace')
      botTell(b, text, [add, LEAVE], [add], a => a === add && botRaise(b.id, b.cap!, true))
    }
    for (const w of state.workspaces)
      if (spenderOf(w) === b.id && !w.archived && !w.capOver) (w.capOver = b.capMonthNow?.over ?? b.capToday!.over), (w.capBot = b.id), save(), changed()
    for (const w of state.workspaces) if (w.capBot === b.id && w.capOver) stopTurns(w)
  }
}
const botTell = (b: Bot, text: string, choices?: string[], mac?: string[], then?: (choice: string) => unknown) =>
  void Promise.resolve(alertShow({ text, title: b.name, ...(choices && { choices }) }, 'notice', 'Laki', undefined, mac))
    .then(a => a && 'choice' in a && a.choice && then?.(a.choice))
    .catch(e => log(`bot ${b.id}: its spend a day's notice: ${(e as Error).message}`))
// today's raise (the notice's, Needs you's on one of its workspaces): under it again, its workspaces go on
export function botRaise(id: string, usd: number, go?: boolean) {
  const b = state.bots?.find(x => x.id === id)
  if (b && !b.off && botOver(b)?.why === 'month') throw new Error(`${b.name} spent its $${b.capMonth} a month: raise Spend a month in its Settings`) // A143
  if (!b || b.cap === undefined) return botLift(id, go) // its bot gone, or its cap: nothing holds them
  const d = (b.capToday = b.capToday?.day === today() ? b.capToday : { day: today() })
  d.add = Math.round(((d.add ?? 0) + usd) * 100) / 100
  if (d.over && botSpent(b) < botCapToday(b)!) (d.over = undefined), botLift(id, go)
  save()
  changed()
}
// its workspaces let go: their queues go, and with go Continue to each agent it stopped
function botLift(id: string, go?: boolean) {
  for (const w of state.workspaces) if (w.capBot === id) wsLift(w, go)
  lifted()
}
const lifted = () => (batchHooks.free?.() /* W58 */, save(), changed())
function wsLift(w: Workspace, go?: boolean) {
  const was = agents(w).filter(t => held.get(t.id) === w.capOver)
  w.capOver = undefined
  w.capBot = undefined
  for (const t of agents(w)) stopped.delete(t.id)
  if (capOver(w.id)) return
  for (const t of agents(w)) if (t.queue?.length && !t.queueHeld) queueResume(t.id)
  if (go) for (const t of was) held.delete(t.id), send({ target: t.id, text: 'Continue' })
}
// Needs you's Raise +$n and Continue (the user's alone: gates.ts): today's cap when it's that one, else the workspace's
// own in dollars; go: Continue to each agent its cap stopped, once it's under
export function wsCapRaise(p: { ws: string; usd: number; go?: boolean }) {
  const w = findWs(String(p.ws ?? ''))
  const usd = Number(p.usd)
  if (!(usd >= 1 && usd <= 10000)) throw new Error('raise it by how much? dollars, 1 to 10000')
  const was = agents(w).filter(t => w.capOver && held.get(t.id) === w.capOver) // kept till a raise gets it under
  if (w.capDay && dayOver()) dayRaise(usd) // today's cap only from a workspace it stopped; one over its own: its own
  if (w.capBot) botRaise(w.capBot, usd) // its bot's Spend a day: lifted with it, Continue below
  else if (w.capOver && !w.capDay) {
    const c = capOf(w)
    if (!c?.usd) throw new Error(`its spend cap is ${c ? capText(c) : 'gone'}: change it in its Spend cap…`)
    capSet(w, { ...c, usd: Math.round((c.usd + usd) * 100) / 100 })
  }
  if (p.go && !capOver(w.id)) for (const t of was) held.delete(t.id), send({ target: t.id, text: 'Continue' })
  const v = capView(w)
  return { over: capOver(w.id), ...(v && { spend: v }) }
}
// the strip of a turn Laki stopped (stopWhy.ts, StopStrip.tsx), the user's alone: Continue (go) or its ×. A cap's: once more
// as much as it was, past what's spent (one taken away meanwhile, Remove limit: nothing to add), then Continue to this tab
export function stopGo(p: { tab?: unknown; go?: unknown }) {
  const t = state.tabs.find(x => x.id === p.tab)
  const stopped = t?.stopped
  const hold = t && !stopped ? capHold(t) : undefined // A354: Raise the limit: what waits goes
  const c = stopped?.cap ?? hold?.cap
  if (!t || (!stopped && !hold)) throw new Error('its turn goes on already')
  if (p.go === true) {
    const w = findWs(t.workspace)
    if (c && capOver(w.id)) capMore(w, c)
    if (capOver(w.id)) throw new Error(`another spend cap still holds it${w.capOver ? `: ${capHit(w).why}` : dayOver() ? ': your daily one' : ''}`)
    held.delete(t.id)
  }
  delete t.stopped
  save(), changed()
  if (p.go === true && stopped) send({ target: t.id, text: 'Continue' })
}
function capMore(w: Workspace, c: StopCap) {
  const more = (cap: number, at: number, spent: number) => cap * (Math.floor(Math.max(0, spent - at) / cap) + 1)
  const day = state.settings?.dayCap
  if (c.of === '10min') return burnAt.has(c.id ?? '') && burnLift(c.id ?? '', true), burnTick()
  if (c.of === 'day') return dayTick(), day && dayOver() && dayRaise(more(day, dayCapNow(), daySpent().usd))
  if (c.of === 'ws') return agents(w).forEach(t => meterRead(t)) /* a restart's: not read yet */, (v => v && w.capOver && capSet(w, { usd: v.cap.usd && v.cap.usd + more(v.cap.usd, v.cap.usd, v.usd ?? 0), tokens: v.cap.tokens && v.cap.tokens + more(v.cap.tokens, v.cap.tokens, v.tokens ?? 0) }))(capView(w))
  botTick()
  const b = state.bots?.find(x => x.id === c.id)
  if (b?.cap && botOver(b)) botRaise(b.id, more(b.cap, botCapToday(b)!, botSpent(b))) // a month's: refused, its Settings raise it
}
// U241: a project's or a bot's own cap for 10 minutes: null, '' or 0: none (it's in the global one)
export function burnParse(v: unknown): number | undefined {
  if (v == null || v === '' || v === 0) return undefined
  const n = Number(v)
  if (!(n >= 1 && n <= 10000)) throw new Error('a cap for 10 minutes? dollars, 1 to 10000, or empty for none')
  return Math.round(n * 100) / 100
}
// the settings' own: a cost warning's dollars, the default cap, the daily one (settingsSet's, before it saves)
export function capSettings<T extends { costWarn?: unknown; cap?: unknown; dayCap?: unknown; burnCap?: unknown }>(o: T): T {
  if ('burnCap' in o) {
    const n = o.burnCap == null || o.burnCap === '' ? 0 : Number(o.burnCap) // cleared: off
    if (!(n === 0 || (n >= 1 && n <= 10000))) throw new Error('a cap for 10 minutes? dollars, 1 to 10000, or empty for none')
    o = { ...o, burnCap: Math.round(n * 100) / 100 }
  }
  if ('costWarn' in o) o = { ...o, costWarn: costWarnParse(o.costWarn) } // #3: dollars, or refused
  if ('cap' in o) o = { ...o, cap: o.cap == null || (typeof o.cap === 'string' && /^(none)?$/i.test(o.cap.trim())) ? undefined : (c => (some(c) ? c : undefined))(capParse(o.cap)) } // null, '' or none: no default cap (Settings' field cleared)
  if (!('dayCap' in o)) return o
  if (o.dayCap == null || o.dayCap === '' || o.dayCap === 0) return { ...o, dayCap: undefined }
  const n = Number(o.dayCap)
  if (!(n >= 1 && n <= 100000)) throw new Error('a daily cap? dollars, 1 to 100000')
  return { ...o, dayCap: Math.round(n * 100) / 100 }
}

// a cap set (wsSet's, the notice's choices, Needs you's Raise): its 80% told again; one it's under now lets its turns and
// queues go on, but a queue you held (queueHeld: Stop all) stays held
export function capSet(w: Workspace, c: Cap) {
  w.cap = { ...(c.usd && { usd: c.usd }), ...(c.tokens && { tokens: c.tokens }) }
  delete w.capTold
  const v = capView(w)
  if (w.capOver && !(v?.share !== undefined && v.share >= 1)) {
    delete w.capOver
    for (const t of agents(w)) stopped.delete(t.id)
    save()
    for (const t of agents(w)) if (t.queue?.length && !t.queueHeld) queueResume(t.id)
  }
  save()
  changed()
  wsLog(w, `spend cap: ${capText(w.cap)}`)
  return w
}

// an agent's wsSet: a cap it may set is a lower one (never none, never more of either part than holds now)
export function capRaises(ws: unknown, v: unknown) {
  const w = findWs(String(ws ?? ''))
  const was = capOf(w)
  const next = capParse(v)
  if (!some(next)) return !!was
  if (!was) return false
  return (['usd', 'tokens'] as const).some(k => was[k] !== undefined && !(next[k] !== undefined && next[k]! <= was[k]!))
}
