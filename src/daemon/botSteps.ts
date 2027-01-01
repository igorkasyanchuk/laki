// U169: the steps of a bot's chat (shared/botSteps.ts: what may be in one), each on its tool line in the chat, so it's
// stored, sent and moved with it. botDoing.ts calls these as a call starts, ends and as its turn is over; the work a step
// gave (an agent's tab, a bot, a batch, a run) is linked from the ids in its result that Laki's own state confirms, and
// its end written once, from the state too. A call's arguments stay in memory while it runs, to find who it was for
import { createHash } from 'node:crypto'
import { now } from '../shared/clock.ts'
import { type BotStep, fit, GIVES, idsIn, resultText, type StepOut, type StepState, type StepTo, stepEnd, stepLeft, stepOf } from '../shared/botSteps.ts'
import type { AiMsg, BotSent, Tab, Workspace } from '../shared/types.ts'
import { changed as chatChanged, thread } from './ai.ts'
import { batchIs } from './botBatch.ts'
import { wsOf } from './botDoing.ts'
import { followHooks } from './botFollow.ts'
import { botChat, botIdOf, botThreadOf } from './bots.ts'
import { checkEnds, presets, prOf, state, turnEnds } from './core.ts'
import { scanStats, stats } from './files.ts'
import { redact } from './share.ts'

type Going = { step?: BotStep /* till its line is said */; args: unknown; had: Set<string> /* the workspaces and tabs there were */ }
const going = new Map<string, Map<string, Going>>() // chat → call → it
const next = new Map<string, BotStep>() // chat → the step of the tool line about to be said (ai.ts say)
const hash = (id: string) => createHash('sha1').update(id).digest('hex').slice(0, 8)
const stateOf = (bot: string): StepState => ({
  ...(state.settings?.ai?.stepSay !== false && { clean: redact }), // F284
  ws: args => wsOf(bot, args),
  project: ref => (p => { const its = state.bots?.find(b => b.id === bot)?.projects; return p && (!its?.length || its.includes(p.id)) ? p.id : undefined })(typeof ref === 'string' && ref ? state.projects.find(x => x.id === ref || x.name === ref) : undefined),
  preset: name => (typeof name === 'string' ? presets().find(p => p.name === name)?.name : undefined),
  facts: id => {
    const pr = prOf(id)
    const s = stats.get(id)
    return { ...(pr && { pr: pr.number, prState: pr.state, ...(pr.checks && { checks: pr.checks }) }), ...(s?.files && { files: s.files, add: s.add, del: s.del }) }
  },
})
// this turn's line of a call (codex names its calls item_1, item_2… in each turn: never an older one's)
function lineOf(chat: string, call: string): (AiMsg & { step: BotStep }) | undefined {
  const t = thread(chat)
  return t.chat.findLast((m): m is AiMsg & { step: BotStep } => m.step?.call === call && !m.step.how && m.at >= (t.turnAt ?? 0))
}
export function stepStart(chat: string, id: string, name: unknown, args: unknown) {
  const bot = botIdOf(chat)
  if (!bot) return
  const call = hash(id)
  const step = stepOf(name, args, call, stateOf(bot))
  const all = going.get(chat) ?? new Map<string, Going>()
  const was = all.get(call)
  going.set(chat, all.set(call, { args, had: was?.had ?? new Set([...state.workspaces, ...state.tabs].map(x => x.id)) }))
  if (!was) return void next.set(chat, step)
  const m = lineOf(chat, call) // its update names it better (an ACP agent's)
  if (m && JSON.stringify(m.step) !== JSON.stringify(step)) (m.step = step), chatChanged(thread(chat))
}
export function stepTake(chat: string) {
  const step = next.get(chat)
  next.delete(chat)
  return step && { step }
}
export function stepEnded(chat: string, id: string, failed: boolean, result: unknown) {
  const call = hash(id)
  const g = going.get(chat)?.get(call)
  going.get(chat)?.delete(call)
  const m = g && lineOf(chat, call)
  if (!m) return // its turn is over: a late end says nothing more
  const text = resultText(result)
  const s = stepEnd(m.step, { failed, error: text, text, at: now() }, stateOf(botIdOf(chat)!))
  m.step = failed ? s : linked(s, chat, g, text, m.at)
  chatChanged(thread(chat))
}
// a turn's end (its answer, a Stop, an error), or an ACP agent that says no call's end at its next call or words
export function stepsOver(chat: string) {
  if (!going.get(chat)?.size) return
  going.delete(chat)
  next.delete(chat)
  const t = thread(chat)
  let any = false
  for (const m of t.chat) if (m.step && !m.step.how && m.at >= (t.turnAt ?? 0)) (m.step = stepLeft(m.step, !!t.signal?.aborted)), (any = true)
  if (any) chatChanged(t)
}
// a chat read back: what the daemon before this one was at isn't known, nor how work ended whose agent is gone
export function stepsBack(chat: string, list: AiMsg[]) {
  if (!botIdOf(chat)) return
  for (const m of list) {
    if (!m.step) continue
    if (!m.step.how) m.step = stepLeft(m.step, false, true)
    for (const d of m.step.to ?? []) if (!d.out && d.kind === 'tab' && !tabOf(d) && (d.tab || !state.workspaces.some(w => w.id === d.ws))) d.out = { how: 'unknown', at: d.at }
  }
}

// R173: the keys of what a chat did since then
export const stepsSince = (chat: string, at: number) => thread(chat).chat.flatMap(m => (m.role === 'tool' && m.at >= at ? [m.step?.key ?? 'other'] : []))

// ---------- the work a step gave
const tabOf = (d: StepTo) => state.tabs.find(t => (d.tab ? t.id === d.tab : t.workspace === d.ws && t.kind === 'agent'))
const same = (a?: string, b?: string) => (a ?? '') === (b ?? '')
const itsWs = (w: Workspace | undefined, bot: string) => w?.fromBot?.id === bot
const itsTab = (t: Tab, bot: string) => t.byBot === bot || !!t.follows?.some(f => f.bot === bot) || itsWs(state.workspaces.find(w => w.id === t.workspace), bot)
// a tab as an argument names it: its id, its @name, its workspace's id or name, workspace/tab
function named(t: Tab, ref: unknown) {
  if (typeof ref !== 'string' || !ref) return false
  const [ws, tab] = ref.split('/')
  const w = state.workspaces.find(x => x.id === t.workspace)
  return ref === t.id || (!!t.alias && ref === `@${t.alias}`) || ((ws === t.workspace || (!!w?.name && ws === w.name)) && (!tab || tab === t.id || tab === t.name))
}
function linked(s: BotStep, chat: string, g: Going, text: string, from: number): BotStep {
  const kind = Object.hasOwn(GIVES, s.key) ? GIVES[s.key] : undefined
  if (!kind) return s
  const bot = botIdOf(chat)!
  const thr = botThreadOf(chat)
  const args = (g.args && typeof g.args === 'object' ? g.args : {}) as Record<string, unknown>
  const ids = new Set(idsIn(text))
  const at = now()
  let to: StepTo[] = []
  if (s.key === 'start') {
    const its = state.workspaces.filter(w => !g.had.has(w.id) && itsWs(w, bot) && ids.has(w.id)) // F16: a router's has a lane of its own, not this chat
    const made = state.workspaces.filter(w => !g.had.has(w.id) && itsWs(w, bot) && same(w.fromBot!.thread, thr))
    to = (its.length ? its : ids.size || made.length !== 1 ? [] : made).map(w => ({ kind, ws: w.id, ...(t => t && { tab: t.id })(state.tabs.find(t => t.workspace === w.id && t.kind === 'agent')), at }))
  } else if (s.key === 'tab') {
    const its = state.tabs.filter(t => ids.has(t.id) && itsTab(t, bot)) // reuse: one that was there
    const made = state.tabs.filter(t => !g.had.has(t.id) && t.byBot === bot)
    to = (its.length ? its : ids.size || made.length !== 1 ? [] : made).map(t => ({ kind, ws: t.workspace, tab: t.id, at }))
  } else if (kind === 'tab') {
    // who it was for: the tab that waits on this chat's message, else the only one it names
    const refs = Array.isArray(args.targets) && args.targets.length ? args.targets : [args.target]
    for (const ref of refs) {
      const all = state.tabs.filter(t => t.kind === 'agent' && named(t, ref) && itsTab(t, bot))
      const t = all.length > 1 ? all.filter(x => x.follows?.some(f => f.bot === bot && same(f.thread, thr) && f.at >= from - 1000)).at(-1) : all[0]
      if (t && !to.some(d => d.tab === t.id)) to.push({ kind, ws: t.workspace, tab: t.id, at })
    }
  } else if (kind === 'bot') {
    const k = String(args.to ?? '').trim()
    const b = state.bots?.find(x => x.id === k) ?? state.bots?.find(x => x.name.toLowerCase() === k.toLowerCase())
    if (b && b.id !== bot) to = [{ kind, bot: b.id, at: from /* one waited for worked meanwhile */, ...(/^\s*\{"from":.*"answer":/s.test(text) && { out: { how: 'done' as const, at } }) }] // it waited for the answer
  } else if (kind === 'flow') to = (state.flows ?? []).filter(r => ids.has(r.id) && r.fromBot?.id === bot).map(r => ({ kind, id: r.id, ...(r.ws && { ws: r.ws }), at }))
  else to = [...ids].filter(id => batchIs(bot, id)).map(id => ({ kind, id, at }))
  // over before it was linked (an agent asked and waited for): its end is known already
  for (const d of to) (o => o && !d.out && o.at >= from && !waitsStill(d, bot) && (d.out = o))(ends.get(`${d.kind}:${d.tab ?? d.bot ?? d.id}`))
  if (!to.length) return s.key === 'message' || s.key === 'ask' || typeof args.cancel === 'string' ? s : { ...s, lost: true }
  return fit({ ...s, to })
}
const waitsStill = (d: StepTo, bot: string) => !!state.tabs.find(t => t.id === d.tab)?.follows?.some(f => f.bot === bot && f.state !== 'told')

// ---------- how that work ended: once, on the steps that gave it and have no end yet
const ends = new Map<string, StepOut>() // the last end of each, for a step linked just after
const ENDS_MAX = 200
// sent: a bot's message, when it was given: with others to it still going (waits), the step it's from alone has this end
export function workEnds(kind: StepTo['kind'], id: string, chats: Iterable<string>, out: StepOut, waits = 0, sent?: number) {
  const k = `${kind}:${id}`
  ends.delete(k), ends.set(k, out)
  if (ends.size > ENDS_MAX) ends.delete(ends.keys().next().value!)
  for (const chat of new Set(chats)) {
    if (!state.bots?.some(b => b.id === botIdOf(chat))) continue
    const t = thread(chat)
    const open = t.chat.flatMap(m => m.step?.to?.filter(d => !d.out && d.kind === kind && (kind === 'tab' ? d.tab === id || (!d.tab && tabOf(d)?.id === id) : (d.bot ?? d.id) === id)) ?? [])
    const over = sent !== undefined && waits ? [open.findLast(d => d.at <= sent) ?? open[0]].filter(Boolean) : open.slice(0, Math.max(0, open.length - waits)) // the ones whose message still waits in its queue: not yet
    for (const d of over) (d.out = { ...out }), kind === 'tab' && (d.tab = id)
    if (over.length) chatChanged(t)
  }
}
// the chats whose work a tab may be: who waits on it, who started its workspace or opened it, and each one's main chat
// (a router's lane is started from there, F16)
const chatsOf = (tab: Tab) => {
  const f = state.workspaces.find(w => w.id === tab.workspace)?.fromBot
  const by = [...(tab.follows ?? []).map(x => [x.bot, x.thread]), ...(f ? [[f.id, f.thread]] : []), ...(tab.byBot ? [[tab.byBot, undefined]] : [])] as [string, string?][]
  return [...new Set(by.flatMap(([bot, thread]) => [botChat(bot, thread), botChat(bot)]))]
}
const numbers = (ws: string): Partial<StepOut> => {
  const s = stats.get(ws)
  const pr = prOf(ws)?.number
  return { ...(s?.files && { files: s.files, add: s.add, del: s.del }), ...(pr && { pr }) }
}
function tabEnds(tab: Tab, how: StepOut['how']) {
  const chats = chatsOf(tab)
  if (!chats.length) return
  workEnds('tab', tab.id, chats, { how, at: now(), ...numbers(tab.workspace) }, tab.follows?.filter(f => f.state === 'queued').length)
  // its files counted again now, and once more past the scan that may be running
  const again = () => amend(tab, chats, numbers(tab.workspace))
  void scanStats(tab.workspace, new Set([tab.workspace])).then(again)
  setTimeout(again, 12_000).unref()
}
// the newest end of this tab's, brought up to date: its numbers, its Done check
function amend(tab: Tab, chats: string[], o: Partial<StepOut>) {
  for (const chat of new Set(chats)) {
    if (!state.bots?.some(b => b.id === botIdOf(chat))) continue
    const t = thread(chat)
    const d = t.chat.flatMap(m => m.step?.to?.filter(x => x.kind === 'tab' && x.tab === tab.id) ?? []).at(-1)
    if (!d?.out || Object.entries(o).every(([k, v]) => d.out![k as keyof StepOut] === v)) continue
    Object.assign(d.out, o)
    chatChanged(t)
  }
}
// bots.ts botsWire, once every module is loaded
export function stepsWire() {
  turnEnds.add((tab, o) => void (o.limit || o.again || tabEnds(tab, o.failed ? 'failed' : 'done')))
  followHooks.over = (tab, how) => tabEnds(tab, how)
  checkEnds.add((ws, tab, status) => void (['passed', 'failed', 'over'].includes(status) && amend(tab, chatsOf(tab), { check: status === 'passed' ? 'passed' : 'failed', ...numbers(ws.id) })))
}
// C62: a file its call sent to the phone: on that call's line in its chat (the turn's newest one of laki_show or of
// laki phone), so it's no message and the model hears nothing of it; no such line: one of its own
export function phoneSaid(chat: string, sent: BotSent) {
  const t = thread(chat)
  const from = t.chat.findLastIndex(m => m.role === 'user')
  const its = t.chat.findLast((m, i) => i > from && m.role === 'tool' && !m.laki && /laki_show|phone/.test(m.text))
  if (its) its.sent = [...(its.sent ?? []), sent]
  else t.chat.push({ role: 'tool', text: 'phone', at: sent.at, sent: [sent] })
  chatChanged(t)
}
