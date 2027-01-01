// phone pushes (push.ts builds them): a turn that waits or is done, a workflow's questions, and the taps that answer
// from the phone. core.ts imports it, and its users import it directly.

import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { writeAtomic } from '../shared/conn.ts'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { botCant, denyOf, groupAsks, secretText, type WaitKind, waitKind } from '../shared/ask.ts'
import type { Ask } from '../shared/types.ts'
import { badgeOf } from '../shared/nextStep.ts'
import { plainLines } from '../shared/island.ts'
import { botIn, followOf } from '../shared/botLive.ts'
import { ALERT_WAIT, answerOk, type Bot, botsOn, type PopupView, type PushFail, pushOn, type Tab, type TabView, type Webhook, type Workspace } from '../shared/types.ts'
import type { RiskLine } from '../shared/walk.ts'
import { answered } from './askStreak.ts'
import { adopted, answer, changed, checks, clients, log, rtOf, save, sessions, state, statusOf, tabView, touched, view } from './core.ts'
import { dir } from './dir.ts'
import { stats } from './files.ts'
import { type Push, pushTo, replies, type Tap, tapOf, type Vapid, vapidNew, webPush } from './push.ts'
import { flowHooks } from './schedule.ts'
import { saysNo } from './rpcGates.ts'
import { redact } from './share.ts'
import { scrub, telegramTest as tgTest, tgAnswers, tgAgain, tgAsksLook, tgDone, tgOn, tgPush } from './telegram.ts'
import { type SlackRef, slackAgain, slackDone, slackOn, slackPush, slackScrub } from './slack.ts'
import { risky } from '../shared/ask.ts'
import { register } from './ticks.ts'
import { unansweredHeard } from './unanswered.ts'
import { guardFor, guardLine } from './tempGuards.ts'
import { asksLater, asksSettled, type KeptAsk, keyHash, late } from './phoneAsks.ts'
import { POPUP_TAPS } from '../shared/popupTaps.ts'

// a push to your phone (push.ts, telegram.ts) for a turn that waits or is done: once per state change of a tab (pushed: what went
// since it last ran; view() clears it), never for a muted tab or workspace, nor a private one in Recording mode
// (hidden: a phone on the desk is on camera too). ponytail: a turn that starts and ends
// within the 30 ms before a view is built looks like the same one, and its end isn't pushed
export const pushed = new Map<string, string>()
export const hidden = (ws?: Workspace) => !!ws && !!state.settings?.recording && (!!ws.private || !!state.projects.find(p => p.id === ws.project)?.private)
// #1: where you are, by the app's powerMonitor (main's presence, every 15 s and as the Mac locks): at the Mac is unlocked
// with input in the last settings.pushIdle seconds (120). Nothing heard for a minute (the app quit, laki serve): away
let presence: { idle: number; locked: boolean; at: number } | undefined
export function presenceSet(p: { idle?: unknown; locked?: unknown }) {
  presence = { idle: Math.max(0, Number(p.idle) || 0), locked: p.locked === true, at: Date.now() }
  return { atMac: atMac() }
}
// what the app last said (idle: seconds of no input as of at), for ticks' idle too (main.ts); undefined: never heard
export const presenceNow = () => presence
export const atMac = (now = Date.now()) => !!presence && now - presence.at < 60_000 && !presence.locked && presence.idle + (now - presence.at) / 1000 < (state.settings?.pushIdle ?? 120)
// Settings › Phone pushes › When I'm at the Mac: Hold pushes (unset) or Push anyway
export const holding = () => state.settings?.pushAtMac !== 'push' && atMac()
// each tab's latest wait, numbered from one count for all (none comes twice): a held push for an earlier one is dropped,
// not sent for this one; the latest's timer takes its entry out
const waits = new Map<string, number>()
let waitN = 0
// U8: Do not disturb holds every push but an important workspace's ask (ask: a wait for you)
export const quiet = (ws?: Workspace, ask = false) => (state.dnd?.until ?? 0) > Date.now() && !(ask && ws?.important)
// where a push goes: the webhook (Settings › Phone pushes) and Telegram (Settings › Telegram), each by its own When
// (any: a workflow's, remote access's: not a turn's); bell: T16's one-time bell, whatever they say. Telegram's Only when
// I ask (pushOff): none, but a bell and the workspace you talk to there: its asks and its turns' ends (ws: the push's)
type To = { hook?: Webhook; tg: boolean; sl?: boolean /* X9: Slack: an agent's asks, its turns' ends with Progress on */ }
// a wait's row for the webhook (Settings › Notifications: permission, question, plain wait), unset: its old waiting
export const rowOf = (t: To, wk: WaitKind): To => (t.hook && !(t.hook.waits?.[wk] ?? t.hook.waiting !== false) ? { ...t, hook: undefined } : t)
export function to(kind: 'waiting' | 'done' | 'any', bell = false, ws?: string): To {
  const w = state.settings?.webhook
  const t = state.telegram
  const on = (waiting?: boolean, done?: boolean) => bell || kind === 'any' || (kind === 'waiting' ? waiting !== false : !!done)
  const asked = !t?.pushOff || bell || (kind !== 'any' && !!ws && t.focus === ws)
  // the webhook's waits, on while one of its rows is (phone's waitKind picks the row as the menu is drawn)
  return { hook: pushOn(w) && on(w.waiting !== false || Object.values(w.waits ?? {}).some(Boolean), w.done === true) ? w : undefined, tg: tgOn() && asked && on(t?.waiting, t?.done !== false), sl: slackOn() && (kind === 'waiting' || (kind === 'done' && !!state.slack?.progress)) }
}
// M38: each way out as its pushes went: the last that got there, how many failed in a row since and why the last did (no
// address, token or chat in it). FAILS of them: in the view (pushFails), till one gets there, its address changes or it's
// turned off. ponytail: in memory, a restart counts from none
const FAILS = 3
type Went = { key: string; n: number; why: string; ok?: number }
const went: Partial<Record<PushFail['to'], Went>> = {}
const hookKey = (w?: Webhook) => `${w?.format ?? 'ntfy'} ${w?.url ?? ''}`
// whose it is now: another bot or person paired starts from none
const wentKey = (to: PushFail['to']) => (to === 'webhook' ? hookKey(state.settings?.webhook) : to === 'telegram' ? `${state.telegram?.bot?.id} ${state.telegram?.user?.id}` : `${state.slack?.team} ${state.slack?.users?.map(u => u.id).join()}`)
function pushWent(to: PushFail['to'], key: string, e?: Error) {
  const w = went[to]?.key === key ? went[to]! : (went[to] = { key, n: 0, why: '' })
  const said = w.n >= FAILS
  if (e) {
    const code = (e.cause as { code?: string } | undefined)?.code // fetch failed: why, in its cause alone
    w.n++, (w.why = redact(slackScrub(scrub(`${e.message}${code ? ` (${code})` : ''}`))).replace(/https?:\/\/\S+/g, 'its address').slice(0, 160))
  } else (w.n = 0), (w.ok = Date.now())
  if (said || w.n >= FAILS) changed()
}
export function pushFails(): PushFail[] {
  const on = { webhook: pushOn(state.settings?.webhook), telegram: tgOn(), slack: slackOn() }
  return (Object.keys(on) as PushFail['to'][]).flatMap(to => {
    if (!on[to]) delete went[to] // turned off: from none once it's on again
    const w = went[to]
    return w && w.n >= FAILS && w.key === wentKey(to) ? [{ to, n: w.n, why: w.why, ...(w.ok && { ok: w.ok }) }] : []
  })
}
// a push to each: buttons (a nonce, kept in awaiting with what it asks) where taps come back (ask), Telegram's message
// id kept with it for tgDone. tgTaps false: none on Telegram (remote access's Keep: never from Telegram)
export function send(t: To, p: Push, ask?: Pick<Awaits, 'bot' | 'tab' | 'flow' | 'brk' | 'keep' | 'key' | 'held' | 'popup' | 'group' | 'goOn' | 'tool' | 'batch'>, o: { ms?: number; what?: string; tgTaps?: boolean; tg?: Partial<Push>; slTaps?: boolean; sl?: Partial<Push> } = {}) {
  const hook = !!t.hook && hookAnswers(t.hook)
  const tg = t.tg && tgAnswers() && o.tgTaps !== false
  const sl = !!t.sl && !!(ask?.tab || ask?.flow || ask?.popup || ask?.tool || ask?.batch || ask?.bot) && o.slTaps !== false // X9: an agent's ask, never a risky command's or one with a secret in it; M11: a run's harmless one (quickWait), never a confirm
  const nonce = ask && p.options?.length && (hook || tg || sl) ? randomBytes(8).toString('hex') : undefined
  if (nonce) awaiting.set(nonce, { ...ask!, until: Date.now() + (o.ms ?? 864e5), hook, tg, sl, push: p }), asksKeep(), hook && listen(t.hook!)
  const what = o.what ?? p.tab
  if (t.hook) pushTo(t.hook, { ...p, ...(nonce && hook ? { nonce, key: tapKey() } : ask?.held !== undefined && { options: undefined, note: undefined }) }) // M12: no tap comes back: no Keep to read as one
     .then(() => pushWent('webhook', hookKey(t.hook)), e => (pushWent('webhook', hookKey(t.hook), e), log(`push ${what}: ${e.message}`)))
  const [tgKey, slKey] = [wentKey('telegram'), wentKey('slack')]
  if (t.tg)
    tgPush({ ...p, ...o.tg, ...(nonce && tg && { nonce }) }).then(
      msg => (pushWent('telegram', tgKey), void (nonce && msg && (a => a && ((a.msg = msg), asksKeep()))(awaiting.get(nonce)))),
      e => (pushWent('telegram', tgKey, e), log(`telegram ${what}: ${e.message}`)),
    )
  if (t.sl)
    slackPush({ ...p, ...o.sl, ...(nonce && sl && { nonce }), taps: o.slTaps !== false }).then(
      refs => (pushWent('slack', slKey), void (nonce && sl && refs.length && (a => (a ? ((a.slMsg = refs), asksKeep()) : slackDone(refs, p, 'Answered in Laki')))(awaiting.get(nonce)))), // answered before its cards were up: their buttons gone at once
      e => (pushWent('slack', slKey, e), log(`slack ${what}: ${e.message}`)),
    )
}
// X49: a tab at its plan limit, told whoever opened its workspace: when it resets, and a button that goes on with the
// paired agent in a tab of its own here (main.ts' limitGo: handoff.ts limitGoOn); muted, Quiet or hidden: none; you at
// the Mac (holding): its card there only, as a turn's end; kept for a tap while it's at its limit (stillAsks)
export const limitGo: { fn?: (tab: string) => Promise<{ preset: string }>; pair?: (t: Tab) => string | undefined } = {}
export function limitPhone(tab: Tab, reset?: number) {
  const ws = state.workspaces.find(x => x.id === tab.workspace)
  const t = to('waiting', false, tab.workspace)
  if ((!t.hook && !t.tg && !t.sl) || quiet(ws, false) || tab.muted || delegated(tab) /* A132: its bot is told, and Laki goes on as it resets */ || mutedWs(ws, tab.id) || hidden(ws)) return
  if (holding()) return void log(`push held: ${tab.name} is at its plan limit, you're at the Mac`)
  const pair = limitGo.pair?.(tab)
  const when = reset ? ` until ${new Date(reset).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''
  send(t, { event: 'waiting', workspace: ws?.name || tab.workspace, tab: tab.id, agent: tab.name, question: `At its plan limit${when}.${pair ? ` Go on with ${pair} in a tab of its own here (its changes stay, it asks before it acts)?` : ''}`, ...(pair && { options: [{ n: 1, label: `Continue on ${pair}` }] }) }, pair ? { tab: tab.id, key: `limit:${tab.id}`, goOn: true } : undefined, { slTaps: true })
}
// M19: the tabs whose push of this same ask is still to go (waits: scheduled, not sent), its group's (groupAsks), if any
function groupOf(tab: Tab, a: Ask) {
  const askOf = (t: Tab): Ask | undefined => (s => (m => (m && rtOf(t.id).perm ? { ...m, ...rtOf(t.id).perm } : m))(s && !s.exited ? s.ask() : undefined))(sessions.get(t.id))
  const project = (t: Tab) => state.workspaces.find(w => w.id === t.workspace)?.project ?? ''
  const others = state.tabs.filter(t => t !== tab && waits.has(t.id) && rtOf(t.id).status === 'waiting' && !t.muted && !mutedWs(state.workspaces.find(w => w.id === t.workspace), t.id))
  const cards = [{ t: tab, a }, ...others.map(t => ({ t, a: askOf(t) }))].filter(c => c.a && !guardFor(c.a))
  const g = groupAsks(cards, c => ({ project: project(c.t), t: { status: 'waiting', ask: c.a, secret: rtOf(c.t.id).secret, planAsk: rtOf(c.t.id).planAsk } })).find(x => x.items.some(c => c.t === tab))
  return g && { tabs: g.items.filter(c => c.t !== tab).map(c => c.t), choices: g.choices }
}
// a muted workspace, or one of a muted project (Mute project): yours; mutedWs: or one its bot hears (botQuiet)
export const ownMute = (ws?: Workspace) => !!ws && (!!ws.muted || !!state.projects.find(p => p.id === ws.project)?.muted)
export const mutedWs = (ws?: Workspace, tab?: string) => ownMute(ws) || (!!ws && botQuiet(ws, undefined, tab))
export const hearHooks: { hears?: (b: Bot) => boolean } = {} // A90: bots.ts botHears: a bot off, paused, resting or past its spend a day hears nothing
// botBatch.ts: a batch not ended has a step there; W58: a bot's steps at work (a workspace's id, or a name of its own while
// it's being made), and what a bot may start changed: its batches go on
export const batchHooks: { runs?: (ws: string) => boolean; at?: (tab: string) => boolean /* A126: a step's own tab, of a batch not ended */; busy?: (bot: string) => string[]; free?: () => void; held?: (batch: string) => string | undefined /* M42: a held batch as it stands (its steps' tries), so a stale tap finds another */; tap?: (batch: string, n: number) => void } = {}
// a workspace a bot started, or you gave it (W54), and it still follows is muted for you (its Settings' Muted for you, on unless turned off): the
// bot hears its agents' asks and finishes. Not while one of them waits on what that bot can't answer (shared/ask.ts
// botCant), nor once you unmuted it (muted: false) or the bot let it go (stopped, unfollowed, off, deleted, Bots off), nor
// while it hears nothing itself (hearHooks: paused, snoozed, its quiet hours, past its spend a day), nor while a turn of
// it is held (Risk Hold) or an agent there loops. A batch's workspace (unfollowed: the batch alone tells its bot): only for
// its steps' own tabs, another one there is yours (A126). of: the one tab it's asked about
export function botQuiet(ws: Workspace, tabs?: readonly TabView[], of?: string) {
  const fb = followOf(ws)
  if (ws.muted !== undefined || !fb || fb.stopped || (fb.unfollowed && !(fb.batch && batchHooks.runs?.(ws.id))) || !botsOn(state.settings)) return false // a batch's: while it runs, the batch tells its bot
  const b = state.bots?.find(x => x.id === fb.id && !x.off)
  if (!b || !botIn(b, ws.project) /* S86: it hears nothing of it: you do */ || b.muteWs === false || hearHooks.hears?.(b) === false) return false
  // M31: a turn Risk Hold holds, an agent failing the same command: yours to decide, never the bot's
  if (tabs ? tabs.some(t => t.riskHeld || t.loop) : state.tabs.some(t => t.workspace === ws.id && (t.riskHeld || (rtOf(t.id).loop && rtOf(t.id).status === 'running')))) return false
  const yours = (tab: string) => !!fb.unfollowed && !batchHooks.at?.(tab)
  if (of && yours(of)) return false
  const waits = tabs ? tabs.filter(t => t.status === 'waiting') : state.tabs.filter(t => t.workspace === ws.id && statusOf(t) === 'waiting').map(t => tabView(t, 'waiting'))
  // A87: its hook's question whose menu isn't read: drawn after the hook, so the bot's for MENU_MS; not read by then, yours
  const unread = (t: TabView) => !t.ask?.options.length && Date.now() - (rtOf(t.id).waitAt ?? Date.now()) >= MENU_MS
  const answers = !!b.answerAgents && !ws.keptBy // botAnswer.ts: only in a workspace it started
  return !waits.some(t => yours(t.id) ? !of /* asked of a step's own tab: still its bot's */ : (tool => (tool ? tool !== 'AskUserQuestion' || !answers || unread(t) : botCant(t, answers)))(rtOf(t.id).perm?.tool))
}
const MENU_MS = Number(process.env.LAKI_MENU_MS) || 5000 // the env: tests'
// A132: a tab a bot opened (laki_new_tab), till you touch or promote it: its turn's end is that bot's to hear, not yours, in
// any workspace: no done of yours (tabView), no push, no notification (the view's delegated). Kept for it while it's paused
// or resting; not once it's off, deleted or no longer works in that project, nor in a workspace it started and follows no
// more (your Stop following, a batch's: bots.ts followsIn): nobody hears it then but you. Nor while its Done check is over to you
export function delegated(t: Tab) {
  if (!t.byBot || t.userTouched || t.helper === false || !botsOn(state.settings)) return false
  const b = state.bots?.find(x => x.id === t.byBot && !x.off)
  const ws = b && state.workspaces.find(w => w.id === t.workspace)
  const c = ws && checks.get(ws.id)
  return !!ws && botIn(b!, ws.project) && !(ws.fromBot?.id === t.byBot && ws.fromBot.unfollowed) && !(c?.status === 'over' && c.tab === t.id)
}
// A90: the asks a bot's mute kept from the phone (tab: its words and the wait's start, noted as the view has it): one whose bot stops hearing while it
// still waits is pushed then, once (looked at with each view: prune). ponytail: in memory, a restart forgets them
const quietAsks = new Map<string, { text: string; at?: number }>()
function quietOver() {
  for (const [id, a] of quietAsks) {
    const t = state.tabs.find(x => x.id === id)
    const ws = t && state.workspaces.find(w => w.id === t.workspace && !w.archived)
    const at = t && rtOf(id).waitAt
    a.at ??= at
    const over = !ws || !at || at !== a.at
    if (!over && botQuiet(ws, undefined, id)) continue
    quietAsks.delete(id)
    if (!over) phone(t!, 'waiting', a.text)
  }
}
// M7: a finished turn's riskiest changed line (turns.ts, from the diff it reads for the turn's card anyway), waited for at
// most RISK_MS: the push says it when there is one, and never waits longer for it. None: nothing tracks that tab's turns
export const turnRisk: { of?: (tab: string) => Promise<RiskLine | undefined> | undefined } = {}
const RISK_MS = 2000
// X26: a finished turn held until you say (turns.ts). of: undefined: nothing to hold it for; else how its hold ended:
// 'keep' (nothing in it to hold, too), 'undone', 'next' (it works again: that turn's end tells). held: now, while it's read and
// after, till you say: its queue waits (queue.ts deliver)
export type HoldEnd = 'keep' | 'undone' | 'next'
export const riskGate: { of?: (tab: Tab) => Promise<HoldEnd> | undefined; held?: (tab: string) => boolean; keep?: (o: { tab: string; at?: number }) => unknown /* M12: riskKeep */ } = {}
// a turn's end, told on once it's kept: the notification, and what goes on from it (a workflow, a bot, a schedule: R49). A
// turn that ended on an error or a limit is never held (clean false); undone: what you did instead, for who waited
export function unheld(tab: Tab, clean: boolean, go: () => void, undone?: () => void) {
  const held = clean ? riskGate.of?.(tab) : undefined
  if (!held) return go()
  void held.then(how => state.tabs.includes(tab) && (how === 'keep' ? go() : how === 'undone' && undone?.())).catch(e => log(`risk hold ${tab.id}: ${(e as Error).message}`))
}
export const riskTold = (tab: Tab, may: boolean, tell: () => void) => unheld(tab, may, () => (tell(), changed()))
const riskSays = (r?: RiskLine) => (r ? redact(`${r.reason} · ${r.file}: ${r.line.trim()}`).replace(/\s+/g, ' ').slice(0, 240) : '')
export function phone(tab: Tab, kind: 'waiting' | 'done', text: string, bell = false) {
  const ws = state.workspaces.find(x => x.id === tab.workspace)
  if (kind === 'done' && !bell && delegated(tab) && !rtOf(tab.id).signedOut) return // A132: its bot's to hear; signed out: only you can sign in
  if (quiet(ws, kind === 'waiting')) return // U8: Do not disturb: an important workspace's ask only
  const t = to(kind, bell, tab.workspace)
  if (kind === 'waiting' && !bell && ws && !ownMute(ws) && botQuiet(ws, undefined, tab.id)) {
    quietAsks.set(tab.id, { text })
    if (rtOf(tab.id).perm?.tool === 'AskUserQuestion') setTimeout(() => quietAsks.has(tab.id) && (quietOver(), changed()), MENU_MS + 50).unref() // A87: its menu unread then: told once, the mute lifted
  }
  if ((!t.hook && !t.tg && !t.sl) || pushed.get(tab.id) === kind || (!bell && (tab.muted || mutedWs(ws, tab.id))) || hidden(ws)) return
  pushed.set(tab.id, kind)
  // #1: at the Mac a turn's end shows there only; an ask goes to the phone only if it still waits after pushAfter (you
  // answered it on the Mac meanwhile: dropped, never sent late). A bell (T16) is pushed anyway
  const hold = !bell && holding()
  const wait = kind === 'waiting' ? ++waitN : 0
  if (wait) waits.set(tab.id, wait)
  if (hold && kind === 'done') return void log(`push held: ${tab.name} is done, you're at the Mac`)
  // a wait's message; a done turn's last line that asks something; a done one's lines as plain words (U22: no **, no
  // [words](laki://…) on the phone)
  const said = kind === 'done' ? plainLines(text, Infinity, 500) : []
  const question = (kind === 'waiting' ? text : (said.findLast(l => l.endsWith('?')) ?? '')).trim().slice(0, 500)
  // a wait goes a moment later, with its menu (drawn after the hook, often), unless it's over by then
  const go = (risk = '') => {
    const s = sessions.get(tab.id)
    const latest = waits.get(tab.id) === wait
    if (wait && latest) waits.delete(tab.id)
    if (kind === 'waiting' && (rtOf(tab.id).status !== 'waiting' || !s || s.exited || !latest)) return
    if (hold && (quiet(ws, true) || tab.muted || mutedWs(ws, tab.id) || hidden(ws))) return void log(`push held: ${tab.name}'s ask, Quiet, muted or hidden since`) // set while it was held
    const ask = kind === 'waiting' ? s!.ask() : undefined
    // a permission ask's command or file (claude's PermissionRequest), its secrets' shapes masked: it leaves the Mac
    // (Settings' titles only: pushRequest drops it, as any question)
    const perm = kind === 'waiting' ? rtOf(tab.id).perm : undefined
    // its kind's row (Settings › Notifications): a permission, a question, a plain wait; unset, the old waiting's
    const wk = kind === 'waiting' ? waitKind({ ask: perm ? { options: ask?.options ?? [], tool: perm.tool } : ask, planAsk: rtOf(tab.id).planAsk, secret: rtOf(tab.id).secret, elicit: rtOf(tab.id).elicit }, text) : undefined
    const to = wk && !bell ? rowOf(t, wk) : t
    if (!to.hook && !to.tg && !to.sl) return void log(`push not sent: ${tab.name}'s ${wk === 'perm' ? 'permission ask' : wk === 'ask' ? 'question' : 'wait'} is off for the phone`)
    const says = perm ? [secretText(perm), `${perm.tool}: ${redact(perm.what)}`].filter(Boolean).join('\n') : question
    // Telegram's done one: the agent's last line and the workspace's diff (+add −del · files), a reply to it goes back
    const st = kind === 'done' ? stats.get(tab.workspace) : undefined
    const last = said.at(-1) ?? ''
    // Telegram's ask: an Edit's change too (tgDiff; titles only and none drop it, plainPush), its file to number it by
    const file = perm?.diff && ws && !ws.host ? (perm.what.startsWith('~/') ? join(homedir(), perm.what.slice(2)) : isAbsolute(perm.what) ? perm.what : join(ws.path, perm.what)) : undefined
    const tg = kind === 'done' ? { question: [last, st && st.files ? `+${st.add} −${st.del} · ${st.files} file${st.files === 1 ? '' : 's'}` : '', risk].filter(Boolean).join('\n') || undefined } : perm?.diff ? { diff: { text: perm.diff, file } } : undefined
    const no = ask && denyOf(ask) // M14: words go with it
    // S60: a rule of yours for the night holds it: its line first; its buttons Allow anyway (two taps: takeTap) and the no
    const guard = wk === 'perm' ? guardFor({ tool: perm?.tool ?? ask?.tool, what: perm?.what ?? ask?.what, question: ask?.question }) : undefined
    const nay = ask && ask.options.length > 1 ? (no || ask.options.at(-1)) : undefined
    const options = guard && ask?.options.length ? [{ n: ask.options[0].n, label: 'Allow anyway' }, ...(nay ? [nay] : [])] : ask?.options
    const twice = guard ? 'Allow anyway takes two taps.' : ''
    // M19: the same safe ask in other tabs whose push is still to go (groupAsks' key: the project, the command's kind,
    // the very command, its choices; never a risky, chained, secret or ruled one): one push for them all, the label the
    // workspaces' names; a tap answers each. Theirs then go no more (waits)
    const mates = wk === 'perm' && ask && perm && !guard ? groupOf(tab, { ...ask, ...perm }) : undefined
    if (mates && ask && perm) {
      for (const m of mates.tabs) waits.delete(m.id)
      const all = [tab, ...mates.tabs]
      const names = all.map(x => (w => w?.name || x.workspace)(state.workspaces.find(w => w.id === x.workspace)))
      return void send(to, { event: kind, workspace: names.join(', '), tab: tab.id, agent: `${all.length} agents`, question: `${all.length} agents ask the same (${names.join(', ')}):\n${says}`, options: mates.choices, group: all.length }, { tab: tab.id, key: JSON.stringify(ask.options), group: all.map(x => x.id) }, { slTaps: !(perm.secrets?.length || (perm.tool === 'Bash' && risky(perm.what))) })
    }
    send(to, { event: kind, workspace: ws?.name || tab.workspace, tab: tab.id, agent: tab.name, question: [guard && guardLine(guard), says, risk].filter(Boolean).join('\n') || undefined, options, ...(no && { deny: no.n }), ...(guard && { guard: true }) }, ask && { tab: tab.id, key: JSON.stringify(ask.options) }, { tg: no ? { ...tg, note: 'Or reply with words: a no, and why.' } : tg, ...((no || guard) && { sl: { note: [no && 'Reply in its thread to say no, and why.', twice].filter(Boolean).join(' ') } }), slTaps: !(perm?.secrets?.length || (perm?.tool === 'Bash' && risky(perm.what))) })
  }
  if (hold) log(`push held: ${tab.name} asks, you're at the Mac: to the phone in ${state.settings?.pushAfter ?? 90} s if it still waits`)
  if (kind === 'waiting') setTimeout(() => go(), hold ? Number(process.env.LAKI_PUSH_HOLD_MS) || (state.settings?.pushAfter ?? 90) * 1000 : Number(process.env.LAKI_PUSH_WAIT_MS) || 800) // tests' shorter
  // its turn's end is heard by turns.ts right after this one (core's turnEnds): asked for a tick later
  else setImmediate(() => (p => (p ? void Promise.race([p, new Promise<undefined>(ok => setTimeout(() => ok(undefined), RISK_MS).unref())]).then(r => go(riskSays(r)), () => go()) : go()))(turnRisk.of?.(tab.id)))
}

// R152: what's over to you once its agent stopped (a Done check failed past its tries, a goal that can't go on): its tab is
// idle, no menu is up, so phone's waiting push would drop it. Told once, nothing to tap, by the plain wait's row. A bot's
// mute doesn't keep it from you: it's yours to decide (yours does). At the Mac it goes only if it still stands after pushAfter
export function phoneOver(tab: Tab, text: string, bell: boolean, still: () => boolean) {
  const go = () => {
    const ws = state.workspaces.find(x => x.id === tab.workspace)
    const t = bell ? to('waiting', true, tab.workspace) : rowOf(to('waiting', false, tab.workspace), 'wait')
    if ((!t.hook && !t.tg && !t.sl) || !still() || (!bell && (tab.muted || ownMute(ws))) || hidden(ws) || quiet(ws, true)) return
    send(t, { event: 'waiting', workspace: ws?.name || tab.workspace, tab: tab.id, agent: tab.name, question: redact(text).slice(0, 500) }, undefined, { slTaps: false })
  }
  if (bell || !holding()) return go()
  log(`push held: ${tab.name}'s is over to you, you're at the Mac: to the phone in ${state.settings?.pushAfter ?? 90} s if it still is`)
  setTimeout(go, Number(process.env.LAKI_PUSH_HOLD_MS) || (state.settings?.pushAfter ?? 90) * 1000).unref()
}

// a turn running too long (turns.ts longTurnTick), or an agent failing the same command (loop: core's loopCount, held
// at the Mac as a turn's end is): told, nothing to tap (Stop is the Mac's: a stray tap ends no turn)
export function phoneLong(tab: Tab, text: string, event: 'long' | 'loop' | 'script' = 'long', question?: string, bell = false) {
  const ws = state.workspaces.find(x => x.id === tab.workspace)
  const t = { ...to('any'), sl: slackOn() } // M30: Slack too, no buttons
  if ((!t.hook && !t.tg && !t.sl) || (!bell && (tab.muted || mutedWs(ws, tab.id))) || hidden(ws) || quiet(ws)) return
  if (event !== 'long' && !bell && holding()) return void log(`push held: ${event === 'loop' ? `${tab.name} loops` : text}, you're at the Mac`)
  send(t, { event, workspace: ws?.name || tab.workspace, tab: tab.id, agent: tab.name, title: text, ...(question && { question }) }, undefined, { slTaps: false }) // question: a loop's command (titles only drops it)
}

// M12: a turn Risk Hold holds (turns.ts hold): its line (masked), Keep where taps come back; not Undo (it writes files: the
// Mac's, or Full access's on its card). Its done push goes once it's kept (riskTold). Slack too
export const UNDO_SAYS = 'Undo in Laki on your Mac'
export const HELD_SAYS = /^(1|keep|undo)\b[.!]*$/i // a reply to its card
export function phoneHeld(tab: Tab, text: string, what: string) {
  const ws = state.workspaces.find(x => x.id === tab.workspace)
  const t = { ...to('any'), sl: slackOn() }
  if ((!t.hook && !t.tg && !t.sl) || !tab.riskHeld || tab.muted || mutedWs(ws) || hidden(ws) || quiet(ws, true)) return
  send(t, { event: 'waiting', workspace: ws?.name || tab.workspace, tab: tab.id, agent: tab.name, title: text, question: what, options: [{ n: 1, label: 'Keep' }], note: `${UNDO_SAYS}.` }, { tab: tab.id, held: tab.riskHeld.at, key: 'held' })
}

// what signs ntfy's taps (push.ts tapSig): Laki's own, in its data folder (0600), never in settings or state.json
let tapKeyIs = ''
function tapKey() {
  if (tapKeyIs) return tapKeyIs
  const f = join(dir, 'tap-key')
  try {
    tapKeyIs = readFileSync(f, 'utf8').trim()
  } catch {}
  if (!/^[0-9a-f]{64}$/.test(tapKeyIs)) {
    tapKeyIs = randomBytes(32).toString('hex')
    try {
      writeAtomic(f, tapKeyIs, 0o600)
    } catch (e) {
      log(`tap-key: ${(e as Error).message}`) // a full disk: this run's key, never a push's timer ending the daemon
    }
  }
  return tapKeyIs
}

// Answer from the phone (webhook.answer, Telegram at answer or control): a push with buttons leaves its nonce here, with
// the tab (or a workflow run, flow) and its choices as pushed, until a tap answers it, the tab or run stops waiting or
// asks something else, or a day goes by. While a webhook's is here, phoneTick asks ntfy for taps every 5 s; none: it
// stops (Telegram's come with its long poll). hook: the webhook's taps answer it; tg: Telegram's (its push had buttons);
// msg: its Telegram message (push: what it said), edited as it goes (gone)
type Awaits = { bot?: { chat: string; id: string } /* M45: a bot's plain question: its card */; batch?: string /* M42: a bot's batch that's held: its id */; tool?: string /* F72: an extension's ask before a tool runs: its req */; goOn?: boolean /* X49: a plan limit's Continue on the paired agent */; group?: string[] /* M19: the tabs of one grouped push: a tap answers each whose ask is still that one */; armed?: { n: number; at: number } /* S60: an Allow anyway tapped once */; popup?: string /* F37: a window's that waits: its id */; held?: number /* M12: a held turn's Keep: its riskHeld.at */; tab?: string; flow?: string; brk?: boolean /* flow: a breakpoint's Continue, Step, Stop */; keep?: boolean; key: string; until: number; hook?: boolean; tg?: boolean; msg?: number; push?: Push; sl?: boolean; slMsg?: SlackRef[] /* X9: Slack's taps answer it; its cards */ }
const awaiting = new Map<string, Awaits>()
export const botAskHooks: { auto?: (chat: string, id: string) => { by: string; timed: boolean; done: boolean } /* M55 */; wait?: (chat: string, id: string) => void; open?: (chat: string, id: string) => boolean; pick?: (chat: string, id: string, n: number /* from 0 */) => Promise<unknown> } = {} // botPhone.ts
// an ask's nonce done with (said: the pick's words, else it moved on): its Telegram message edited, buttons gone
const gone = (k: string, said = 'Answered on the Mac, or it moved on') => {
  const a = awaiting.get(k)
  awaiting.delete(k)
  asksKeep()
  if (a?.msg && a.push) tgDone(a.msg, a.push, said)
  if (a?.slMsg && a.push) slackDone(a.slMsg, a.push, said)
}
// M55: a bot's question with a time: Wait for me, a pause or a nap moved it: its messages say so, its choices still there
function byNow(k: string, a: Awaits) {
  const now = a.bot && a.push?.by !== undefined ? botAskHooks.auto?.(a.bot.chat, a.bot.id) : undefined
  if (!now || now.by === a.push!.by) return
  a.push = { ...a.push!, by: now.by, options: now.timed ? a.push!.options : a.push!.options?.filter(o => o.n !== a.push!.wait) }
  if (a.msg) tgAgain(a.msg, { ...a.push, ...(a.tg && { nonce: k }) })
  if (a.slMsg) slackAgain(a.slMsg, { ...a.push, ...(a.sl && { nonce: k }) })
}
const wentBy = (a: Awaits) => (x => (x?.done ? x.by : undefined))(a.bot && a.push?.by !== undefined ? botAskHooks.auto?.(a.bot.chat, a.bot.id) : undefined)
// M14: the ask a Slack card is, by its message (a reply in its thread)
export const askOfSlack = (channel: string, ts: string) => [...awaiting].flatMap(([nonce, a]) => (a.sl && a.tab && a.slMsg?.some(r => r.channel === channel && r.ts === ts) ? [{ nonce, ...a }] : []))[0]
// M14: words that answer an ask's own card: its no, with them. None: one of its choices by number or words, or anything that
// starts with a yes ("yes, go ahead"): never a no; its buttons are for those
const YES = /^(?:(?:y|yes|yep|yeah|ok|okay|sure|так|да|ок|окей|ага|гаразд|добре|хорошо)(?![\p{L}\p{N}])|(?:fine|go|go ahead|go on|allow|approve|do it|дозволяю|разрешаю)[.!]*$)/iu
export function noOf(a: { tab?: string; key: string; held?: number } | undefined, text: string) {
  const s = a?.tab !== undefined && a.held === undefined ? sessions.get(a.tab) : undefined
  const ask = s && !s.exited && rtOf(a!.tab!).status === 'waiting' ? s.ask() : undefined
  const no = ask && JSON.stringify(ask.options) === a!.key ? denyOf(ask) : undefined
  const t = text.trim()
  return no && t && !YES.test(t) && !ask!.options.some(o => String(o.n) === t.replace(/[.)]$/, '') || o.label.toLowerCase() === t.toLowerCase()) ? no : undefined
}
// the ask a Telegram message is (its buttons', still waiting): its tab and choices as pushed (key); a reply to it may pick one
export const askOfMsg = (msg: number) => [...awaiting].flatMap(([nonce, a]) => (a.msg === msg && a.tab && a.tg ? [{ nonce, ...a }] : []))[0]
// unpaired, another person paired, another bot: Telegram's message ids mean nothing now (another chat's could match);
// the webhook's asks stay
export const tgDrop = () => {
  for (const m of [awaiting, late]) m.forEach((a, k) => (a.hook ? Object.assign(a, { msg: undefined, tg: false }) : m.delete(k)))
  asksKeep()
}
// a tab's pushed ask answered some other way (a Telegram reply's number): its message says what was picked
export const pickedFor = (tab: string, said: string) => awaiting.forEach((a, k) => a.tab === tab && gone(k, said))
// the webhook's taps come back: Answer from the phone where they can (answerOk), never with titles only
const hookAnswers = (w: Webhook) => !!w.answer && answerOk(w) && !w.detail && (w.format === 'webpush' || ((w.format ?? 'ntfy') === 'ntfy' && !!w.replyTopic))
// still asking what it pushed: a tab's menu on screen, a run's wait (workflow.ts' waitKey); remote access's Keep until
// its until (15 minutes)
const stillAsks = (a: { bot?: Awaits['bot']; batch?: string; tool?: string; goOn?: boolean; group?: string[]; popup?: string; held?: number; tab?: string; flow?: string; brk?: boolean; keep?: boolean; key: string }) =>
  !!a.keep || (a.bot ? !!botAskHooks.open?.(a.bot.chat, a.bot.id) : a.batch ? batchHooks.held?.(a.batch) === a.key : a.tool ? toolAsks.has(a.tool) : a.goOn ? !!a.tab && !!rtOf(a.tab).limit && state.tabs.some(t => t.id === a.tab) : a.group ? a.group.some(id => state.tabs.some(t => t.id === id) && rtOf(id).status === 'waiting') : a.popup ? !!popupUp(a.popup) : a.held !== undefined ? state.tabs.some(t => t.id === a.tab && t.riskHeld?.at === a.held) : a.flow ? (a.brk ? flowHooks.holdKey : flowHooks.waitKey)?.(a.flow) === a.key : !!a.tab && state.tabs.some(t => t.id === a.tab) && rtOf(a.tab).status === 'waiting')
// M47: the asks over a restart (phoneAsks.ts): a tab's and a run's with their choices as a hash; a grouped one's, an
// extension's, a held turn's, a popup's and remote access's Keep only as a card to end. A bot's question, its batch and a
// plan limit's Continue aren't kept: each still stands in Laki, its card as it was
const asksKeep = () =>
  asksLater(() =>
    [...awaiting].flatMap(([k, a]): KeptAsk[] => {
      if (a.bot || a.batch || a.goOn || !a.push) return []
      const at = { k, ws: a.push.workspace, agent: a.push.agent, until: a.until, msg: a.msg, slMsg: a.slMsg }
      if (a.group || a.tool || a.popup || a.keep || a.held !== undefined) return a.msg || a.slMsg ? [{ ...at, tab: a.tab, over: true }] : []
      return [{ ...at, tab: a.tab, flow: a.flow, brk: a.brk, h: keyHash(a.key), deny: a.push.deny, guard: a.push.guard, hook: a.hook, tg: a.tg, sl: a.sl }]
    }),
  )
const MOVED = 'It moved on while Laki restarted'
const DRAWN_MS = 60_000 // a kept terminal that hasn't drawn its menu by then has none
// what a kept one asks now, as its key: undefined, nothing any more; null, its terminal not drawn yet
async function keptKey(a: KeptAsk): Promise<string | null | undefined> {
  if (a.over || a.until < Date.now()) return
  if (a.flow) return (a.brk ? flowHooks.holdKey : flowHooks.waitKey)?.(a.flow)
  const s = a.tab !== undefined && adopted.has(a.tab) && state.tabs.some(t => t.id === a.tab) ? sessions.get(a.tab) : undefined
  if (!s || s.exited) return
  await s.flushed()
  if (rtOf(a.tab!).status !== 'waiting') return
  const ask = s.ask()
  return ask ? JSON.stringify(ask.options) : null
}
// as the daemon starts, its terminals taken back: one that asks the same answers a tap as before; another's card says it
// moved on, and a tab that waits on something else now is pushed anew, once
export async function asksBack(end = Date.now() + DRAWN_MS) {
  for (const [nonce, a] of [...late]) {
    const key = await keptKey(a)
    if (!late.has(nonce) || (key === null && Date.now() < end)) continue
    late.delete(nonce)
    const ask = a.tab !== undefined ? sessions.get(a.tab)?.ask() : undefined
    const run = a.flow && !a.brk && key ? (JSON.parse(key) as { q?: string; options: string[] }) : undefined
    const same = !!key && keyHash(key) === a.h
    const nay = ask && (ask.options.find(o => o.n === a.deny) ?? ask.options.at(-1)!)
    const options = !same ? undefined : run ? run.options.map((label, i) => ({ n: i + 1, label })) : a.guard && ask && nay ? [{ n: ask.options[0].n, label: 'Allow anyway' }, ...(nay.n === ask.options[0].n ? [] : [nay])] : ask?.options
    const push: Push = { event: 'waiting', workspace: a.ws, tab: a.tab ?? '', agent: a.agent, ...(same && { question: redact(run?.q ?? ask?.question ?? '').slice(0, 500) || undefined, options, deny: a.deny, guard: a.guard }) }
    awaiting.set(nonce, { tab: a.tab, flow: a.flow, brk: a.brk, key: key ?? '', until: a.until, hook: a.hook ?? false, tg: a.tg ?? false, sl: a.sl ?? false, msg: a.msg, slMsg: a.slMsg, push })
    if (!same) {
      gone(nonce, MOVED)
      const tab = key && a.tab && state.tabs.find(t => t.id === a.tab)
      if (tab) phone(tab, 'waiting', ask?.question ?? '')
      continue
    }
    if (a.tab) pushed.set(a.tab, 'waiting')
    const w = state.settings?.webhook
    if (a.hook && w && hookAnswers(w)) listen(w)
  }
  asksKeep()
  if (late.size) setTimeout(() => void asksBack(end).catch(e => log(`asks from before the restart: ${(e as Error).message}`)), 500).unref()
}
let tapCursor = '' // replies()'s: ntfy's last message (a unix time at first)
let tapStop: (() => void) | undefined // ticks.ts' phoneTick, while any ask waits for a tap
let tapping = false
let tapFailed = '' // the last failure, logged once until a poll works
let tapFor = '' // the webhook tapCursor is for: another one (Settings changed meanwhile) starts over
const tapStart = (w: Webhook) => ((tapFor = `${w.format}|${w.url}`), (tapCursor = String(Math.floor(Date.now() / 1000) - 5)))
// the asks past their day, or no longer on screen as pushed: their taps dropped, Telegram's messages edited (core's
// changed() runs it as the view changes: an ask answered on the Mac says so on the phone at once)
export const prune = () => (quietOver(), tgAsksLook(), awaiting.forEach((a, k) => (a.until < Date.now() || !stillAsks(a) ? gone(k, wentBy(a)) : byNow(k, a))))
function listen(w: Webhook) {
  if (w.format === 'webpush') return prune() // its taps come to /tap: nothing to poll; the stale ones go as each new one comes
  if (tapStop) return
  tapStart(w)
  tapStop = register('phoneTick', 5000, () => void phoneTick())
}
export async function phoneTick() {
  if (tapping) return
  const w = state.settings?.webhook
  prune()
  const off = () => void (tapStop?.(), (tapStop = undefined))
  if (w?.format === 'webpush') return off() // switched to Web Push: its taps come to /tap, its asks kept
  // answers off: the webhook's asks go (one Telegram has too stays Telegram's)
  if (!w?.answer || !w.url) return void (awaiting.forEach((a, k) => a.hook && (a.msg ? (a.hook = false) : awaiting.delete(k))), off())
  if (![...awaiting.values()].some(a => a.hook)) return off()
  if (tapFor !== `${w.format}|${w.url}`) tapStart(w)
  tapping = true
  try {
    const r = await replies(w, tapCursor, tapKey())
    tapCursor = r.cursor
    tapFailed = ''
    for (const tap of r.taps) await takeTap(tap)
  } catch (e) {
    if ((e as Error).message !== tapFailed) log(`answers from the phone: ${(tapFailed = (e as Error).message)}`)
  } finally {
    tapping = false
  }
}

// a tap on a pushed button (Telegram's, ntfy's, a Web Push notification's action): the ask it was for, if it still asks
// the same, answered as a click in Laki would; what it did (Picked: …), else undefined. Telegram's (tg): an agent's ask
// or a run's question its push had buttons for (M6: workflow.ts quickWait, never a confirm: it may merge), Slack's (sl) the same (M11), never remote
// access's Keep (gates.ts TELEGRAM_OK has neither: send says which, tg)
export async function takeTap(tap: Tap, tg = false, sl = false): Promise<string | undefined> {
  if (late.has(tap.nonce) && !(await asksSettled(tap.nonce))) return 'Laki is still starting: tap it again in a moment' // M47
  const a = awaiting.get(tap.nonce)
  const ours = !!(a?.tab || a?.flow || a?.popup || a?.tool || a?.batch || a?.bot)
  if (!a || (tg && (!ours || !a.tg)) || (sl && (!ours || !a.sl))) return // X9, M11: Slack's, an ask it had buttons for
  awaiting.delete(tap.nonce) // taken: a second tap of it finds nothing
  // S60: a rule for the night holds it, so each yes takes a second tap within a minute (a no, one)
  if (a.tab && a.push?.guard && tap.n !== (a.push.deny ?? ((a.push.options?.length ?? 0) > 1 ? a.push.options?.at(-1)?.n : undefined))) { // its no: one tap; an ask with one button has none
    const armed = a.armed && a.armed.n === tap.n && Date.now() - a.armed.at < 60_000
    if (!armed) return (a.armed = { n: tap.n, at: Date.now() }), awaiting.set(tap.nonce, a), 'Your rule holds this one: tap Allow anyway again to allow'
  }
  // its message says what became of it (said: what was picked; none: it moved on, or failed), its buttons gone
  const done = <S extends string | undefined>(said: S) => (awaiting.set(tap.nonce, a), gone(tap.nonce, said), said)
  if (a.keep) return (remoteKeepHook.fn?.(), log('remote access kept on from the phone'), done('Kept on'))
  if (a.tool) {
    // F72: Allow once or Deny, as the window's dialog; answered there meanwhile, or its time ran out: it moved on
    // S88: only a choice its push offered: a yes to one shown with a Deny alone does nothing, and it still waits
    if (!a.push?.options?.some(o => o.n === tap.n)) return void awaiting.set(tap.nonce, a)
    const [pick, label] = [toolAsks.get(a.tool), TOOL_TAPS[tap.n - 1]]
    if (!pick || !label) return done(undefined)
    pick(tap.n === 1 ? 'once' : 'deny')
    log(`extension ask ${a.tool} answered from the phone: ${label}`)
    return done(`Picked: ${label}`)
  }
  if (a.bot) {
    // M45: a bot's plain question, still open: its turn goes on from the pick, not waited for here
    const { chat, id } = a.bot
    if (a.push?.wait !== undefined && tap.n === a.push.wait) {
      // M55: Wait for me: it asks on, with no time; its choices stay
      if (!botAskHooks.open?.(chat, id)) return done(undefined)
      awaiting.set(tap.nonce, a)
      if (botAskHooks.auto?.(chat, id).timed) botAskHooks.wait?.(chat, id) // else it waits already: a second tap, or Wait for me in Laki
      byNow(tap.nonce, a)
      log(`${chat} waits for you, from the phone`)
      return a.push.by
    }
    const label = (JSON.parse(a.key) as string[])[tap.n - 1]
    if (label === undefined || !botAskHooks.open?.(chat, id) || !botAskHooks.pick) return done(undefined)
    void botAskHooks.pick(chat, id, tap.n - 1).catch(e => log(`answer from the phone, ${chat}: ${(e as Error).message}`))
    if (botAskHooks.open(chat, id)) return void awaiting.set(tap.nonce, a) // not taken (its bot at work): it asks still
    log(`answered ${chat} from the phone: ${label}`)
    return done(`Picked: ${label}`)
  }
  if (a.batch) {
    // M42: what its push offered, while the batch is held as it was then
    const label = a.push?.options?.find(o => o.n === tap.n)?.label
    if (!label || batchHooks.held?.(a.batch) !== a.key || !batchHooks.tap) return done(undefined)
    try {
      batchHooks.tap(a.batch, tap.n)
      log(`batch ${a.batch} from the phone: ${label}`)
      return done(`Picked: ${label}`)
    } catch (e) {
      return void (log(`batch ${a.batch} from the phone: ${(e as Error).message}`), done(undefined))
    }
  }
  if (a.popup) {
    // F37: a window's choice, as its button's (alerts.ts popupAnswer checks it); answered in Laki meanwhile: it moved on
    const label = (JSON.parse(a.key) as string[])[tap.n - 1]
    try {
      if (label === undefined || !popupUp(a.popup) || !popupHooks.pick?.(a.popup, tap.n - 1, label)) return done(undefined)
      log(`popup ${a.popup} answered from the phone`)
      return done(`Picked: ${label}`)
    } catch (e) {
      return void (log(`popup ${a.popup} from the phone: ${(e as Error).message}`), done(undefined))
    }
  }
  if (a.flow && a.brk) {
    // a run parked at a breakpoint or a step, as pushed: Continue, Step or Stop (flowHold, flowStep, flowStop)
    const label = BRK[tap.n - 1]
    if (flowHooks.holdKey?.(a.flow) !== a.key || !flowHooks.hold) return done(undefined)
    if (!label) return
    try {
      flowHooks.hold({ id: a.flow, n: tap.n })
      log(`run ${a.flow} from the phone: ${label}`)
      return done(label === 'Stop' ? 'Stopped' : label === 'Step' ? 'Stepped one block' : 'Went on')
    } catch (e) {
      return void (log(`${label} from the phone, run ${a.flow}: ${(e as Error).message}`), done(undefined))
    }
  }
  if (a.flow) {
    // a run's choice: its wait as pushed (0-based in flowAnswer)
    if (flowHooks.waitKey?.(a.flow) !== a.key || !flowHooks.answer) return done(undefined)
    const label = (JSON.parse(a.key) as { options: string[] }).options[tap.n - 1]
    if (label === undefined) return
    return flowHooks.answer({ id: a.flow, n: tap.n - 1 }).then(
      () => (log(`answered run ${a.flow} from the phone: ${label}`), done(`Picked: ${label}`)),
      e => void (log(`answer from the phone, run ${a.flow}: ${(e as Error).message}`), done(undefined)),
    )
  }
  if (!a.tab) return
  if (a.held !== undefined) {
    // M12: a held turn: Keep, as riskKeep's. Undo writes files: never from here (turnUndo: the Mac, or Full access)
    if (tap.n !== 1) return awaiting.set(tap.nonce, a), UNDO_SAYS
    try {
      riskGate.keep!({ tab: a.tab, at: a.held })
      log(`held turn of ${a.tab} kept from the phone`)
      return done('Kept')
    } catch (e) {
      return void (log(`Keep from the phone, ${a.tab}: ${(e as Error).message}`), done(undefined))
    }
  }
  if (a.goOn) {
    // X49: a plan limit's Continue on the paired agent: a tab of its own in the same workspace, never a new workspace
    if (!rtOf(a.tab).limit || !limitGo.fn) return done(undefined)
    return limitGo.fn(a.tab).then(
      r => (log(`limit of ${a.tab}: going on with ${r.preset} from the phone`), done(`Going on with ${r.preset}`)),
      e => void (log(`limit from the phone ${a.tab}: ${(e as Error).message}`), done(undefined)),
    )
  }
  if (a.group) {
    // M19: each tab of the group whose ask is still the one pushed, the same choice; one gone on: left out
    const picked: string[] = []
    for (const id of a.group) {
      const g = sessions.get(id)
      const at = g && !g.exited && rtOf(id).status === 'waiting' ? g.ask() : undefined
      const o = at && JSON.stringify(at.options) === a.key ? at.options.find(x => x.n === tap.n) : undefined
      if (!o) continue
      const perm = rtOf(id).perm
      unansweredHeard(id)
      await answer({ tab: id, n: o.n, label: o.label }).then(
        r => (answered(state.tabs.find(t => t.id === id)?.workspace, perm, r.picked), touched(id), picked.push(r.picked)),
        e => log(`answer from the phone ${id}: ${(e as Error).message}`),
      )
    }
    log(`answered ${picked.length} of ${a.group.length} grouped asks from the phone`)
    return done(picked.length ? `Picked: ${picked[0]} for ${picked.length}` : undefined)
  }
  const s = sessions.get(a.tab)
  const now = s && !s.exited && rtOf(a.tab).status === 'waiting' ? s.ask() : undefined
  const o = now && JSON.stringify(now.options) === a.key ? now.options.find(x => x.n === tap.n) : undefined
  if (!o) return done(undefined) // it moved on
  const say = tap.say?.trim()
  const no = say ? saysNo({ tab: a.tab, n: o.n, label: o.label, say }) : '' // M14: words with a no only
  if (no) return void (awaiting.set(tap.nonce, a), log(`answer from the phone ${a.tab}: not taken: ${no}`))
  const perm = rtOf(a.tab).perm // the ask as it was, for F15's count (askStreak.ts), as main.ts' answer does
  unansweredHeard(a.tab) // answered: not a question it moved past (unanswered.ts), as main.ts' answer does
  return answer({ tab: a.tab, n: o.n, label: o.label, ...(say && { say }) }).then(
    r => (answered(state.tabs.find(t => t.id === a.tab)?.workspace, perm, r.picked), touched(a.tab), log(`answered ${a.tab} from the phone: ${o.label}`), done(`Picked: ${r.picked}${say ? `: “${redact(say).slice(0, 80)}”` : ''}`)), // touched: yours, as main.ts' answer has it
    e => void (log(`answer from the phone ${a.tab}: ${e.message}`), done(undefined)),
  )
}

// R82: a bot's Done: its workspaces still contradict (an agent waits for you, checks or a Done check still running…): the
// one line, where an agent's wait goes (its row in Settings: a plain wait), no buttons; Quiet or you at the Mac: none
// (its chat in Laki says it)
export function botPhone(name: string, text: string, how = 'not done yet') {
  const t = rowOf(to('waiting'), 'wait')
  if ((!t.hook && !t.tg && !t.sl) || quiet() || holding()) return
  send(t, { event: 'waiting', workspace: 'Laki', tab: '', agent: name, title: `${name}: ${how}`, question: text.slice(0, 500) }, undefined, { what: `bot ${name}` })
}
// a workflow's notify with phone: yes (workflow.ts): a push like an agent's done one, when Settings has phone pushes
// what: how it says it (shows you, is done, failed). M23: to Slack too, paired (no buttons: no ask)
export function flowPhone(name: string, ws: string | undefined, what: string, text: string, kind = 'Workflow') {
  const t = { ...to('any'), sl: slackOn() }
  if ((t.hook || t.tg || t.sl) && !quiet()) send(t, { event: 'done', workspace: ws ?? 'Laki', tab: '', agent: `${kind} ${name}`, title: `${kind} ${name}${ws ? ` in ${ws}` : ''} ${what}`, question: redact(text).slice(0, 500) }, undefined, { what: name, slTaps: false })
}
// a workflow's Ask you, confirm, stuck or unsure decision (workflow.ts' ask, unsure): a waiting push like a tab's, its
// choices as text, and buttons with Answer from the phone (a tap is flowHooks.answer; ntfy's past 3: the first 2 and
// More, opening remote access's page: remotePage, its plain address); typed words ({{answer}}) only in the app. An
// agent's question in a run isn't one: its tab pushed it
// remote access's page, while it runs and isn't open to anyone with the link (remote.ts sets it): its origin only, never
// the link's token or key, nor a PIN
export const remotePage: { fn?: () => string | undefined } = {}
export function flowAsk(run: { id: string; name: string; ws?: string; quick?: boolean /* quickWait: Telegram and Slack may answer it */ }, question: string, options: string[], show?: string) {
  const ws = run.ws ? state.workspaces.find(x => x.id === run.ws) : undefined
  const t = rowOf(to('waiting', false, run.ws), 'ask') // a workflow's ask or stop: a question; Only when I ask: in the workspace you talk to there
  if ((!t.hook && !t.tg && !t.sl) || ownMute(ws) /* a bot's mute aside: it can't answer a workflow's ask */ || hidden(ws) || quiet(ws, true)) return
  const key = flowHooks.waitKey?.(run.id) // its block, question and choices, as phoneTick checks them
  const where = ws ? ws.name || ws.id : undefined
  send(t, { event: 'waiting', workspace: where ?? 'Laki', tab: '', agent: `Workflow ${run.name}`, title: `Workflow ${run.name}${where ? ` in ${where}` : ''} asks you`, question: [question, show].filter(Boolean).join('\n').slice(0, 500), options: options.map((label, i) => ({ n: i + 1, label })), ...((u => u && { url: u })(remotePage.fn?.())) }, key ? { flow: run.id, key } : undefined, { what: run.name, tgTaps: run.quick === true, slTaps: run.quick === true, tg: { url: undefined } }) // Telegram: buttons for a quick one (M6); the rest, a confirm's among them, its choices as text
}
// F36: a window an agent, a bot or a script put up that waits for your answer (alerts.ts popupShow): pushed once, as an ask
// is (its row in Settings; Quiet, a muted tab or workspace, Recording mode: none; at the Mac: after pushAfter, if it still
// waits). F37: its choices, or its form's one field's (taps: POPUP_TAPS at most), are buttons where an ask's are: the
// webhook's Answer from the phone, Telegram at Answer, Slack; anything else (a longer form, a live page, a choice with a
// secret's shape in it): answered on the Mac
export { POPUP_TAPS } // M22: shared/popupTaps.ts', Needs you's buttons keep to the same count
export const popupHooks: { view?: () => PopupView[]; pick?: (id: string, n: number, label: string) => boolean /* n: from 0; label: as pushed */ } = {}
const popupUp = (id: string) => popupHooks.view?.().find(p => p.id === id)
export const ON_MAC = 'Open Laki on your Mac to answer.'
export function phonePopup(p: { id: string; from: string; title: string; text: string; tab?: string; ws?: string /* a workflow's window (W36): no tab */; taps: string[] }) {
  const tab = state.tabs.find(t => t.id === p.tab)
  const ws = state.workspaces.find(x => x.id === (tab?.workspace ?? p.ws))
  const t = rowOf(to('waiting', false, ws?.id), 'ask')
  if (!t.hook && !t.tg && !t.sl) return
  const no = () => !!tab?.muted || ownMute(ws) || hidden(ws) || quiet(ws, true) || !!popupUp(p.id)?.hid // a bot's mute aside: a window waits for you, not it
  if (no()) return
  const go = () => {
    if (!popupUp(p.id) || no()) return // answered, closed or hidden since
    const taps = p.taps.length <= POPUP_TAPS && p.taps.every(l => redact(l) === l) ? p.taps : []
    const question = [p.title, p.text !== p.title && p.text, !taps.length && ON_MAC].filter(Boolean).join('\n')
    send(t, { event: 'waiting', workspace: ws ? ws.name || ws.id : 'Laki', tab: tab?.id ?? '', agent: p.from, title: `${p.from}${ws ? ` in ${ws.name || ws.id}` : ''} asks you`, question: redact(question).slice(0, 500), ...(taps.length && { options: taps.map((label, i) => ({ n: i + 1, label })) }), ...((u => u && { url: u })(remotePage.fn?.())) }, taps.length ? { popup: p.id, key: JSON.stringify(taps) } : undefined, { what: `popup ${p.id}`, ms: ALERT_WAIT, ...(taps.length && !tgAnswers() && { tg: { note: ON_MAC } }) })
  }
  if (!holding()) return go()
  log(`push held: popup ${p.id} waits, you're at the Mac: to the phone in ${state.settings?.pushAfter ?? 90} s if it still does`)
  setTimeout(go, Number(process.env.LAKI_PUSH_HOLD_MS) || (state.settings?.pushAfter ?? 90) * 1000)
}
// M42: a bot's batch that stopped for you (botBatch.ts): its reason and the choices that are safe from a phone; what a step
// changed outside its plan is allowed on the Mac alone. As a window's (phonePopup): Quiet, a private project in Recording
// mode, a muted workspace: none; at the Mac: after pushAfter, if it's still held. Its buttons go as it goes on (stillAsks)
export function phoneBatchHeld(p: { batch: string; bot: string; title: string; project: string; why: string; options: string[]; ws?: string /* none: its step failed before it had one */ }) {
  const ws = state.workspaces.find(x => x.id === p.ws)
  const no = () => (pr => ownMute(ws) || hidden(ws) || quiet(ws, true) || !!pr?.muted || (!!state.settings?.recording && !!pr?.private))(state.projects.find(x => x.id === p.project))
  const t = rowOf(to('waiting', false, ws?.id), 'ask')
  const key = batchHooks.held?.(p.batch)
  if ((!t.hook && !t.tg && !t.sl) || !key) return
  const go = () => {
    if (batchHooks.held?.(p.batch) !== key || no()) return
    send(t, { event: 'waiting', workspace: p.title, tab: '', agent: p.bot, title: `${p.bot}'s batch is held: ${p.title}`, question: redact(p.why).slice(0, 500), options: p.options.map((label, i) => ({ n: i + 1, label })) }, { batch: p.batch, key }, { what: `batch ${p.batch}` })
  }
  if (!holding()) return go()
  log(`push held: batch ${p.batch}, you're at the Mac`)
  setTimeout(go, Number(process.env.LAKI_PUSH_HOLD_MS) || (state.settings?.pushAfter ?? 90) * 1000)
}
// F72: an extension's ask before a tool runs (widgetTools.ts answered: an agent's call, its own agent's permission): the
// permission row's push, Allow once and Deny as its taps, never Always (that's the window's). Its input masked and cut.
// can: with no window open, a phone could answer it, so it's asked there; else it's refused at once, as ever
const TOOL_TAPS = ['Allow once', 'Deny']
const TOOL_HOLD_S = 30 // held at the Mac this long at most: it ends by itself after 2 minutes (widgetTools.ts toolWait), 90 s of them the phone's
const toolAsks = new Map<string, (allow: 'once' | 'deny') => void>() // the ones that wait, by req
const wsAt = (id?: string) => state.workspaces.find(w => w.id === id)
const toolTo = (ws?: Workspace) => (ownMute(ws) || hidden(ws) || quiet(ws, true) ? undefined : rowOf(to('waiting', false, ws?.id), 'perm'))
export const phoneToolCan = (ws?: string) => (t => !!t && ((!!t.hook && hookAnswers(t.hook)) || (t.tg && tgAnswers()) || !!t.sl))(toolTo(wsAt(ws)))
export function phoneToolAsk(p: { req: string; name: string; action: string; description: string; input?: unknown; ws?: string; pick: (allow: 'once' | 'deny') => void }) {
  toolAsks.set(p.req, p.pick)
  const ws = wsAt(p.ws)
  const go = () => {
    const t = toolAsks.has(p.req) ? toolTo(ws) : undefined // answered, muted or hidden since
    if (!t || (!t.hook && !t.tg && !t.sl)) return
    const input = Object.entries(p.input && typeof p.input === 'object' ? p.input : {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n')
    const said = [p.description, input].filter(Boolean).join('\n')
    const safe = redact(said)
    const cut = safe.length > 500
    // S88: never allowed there unseen or by a slip: one cut, with a secret masked, or risky: Deny only, on every channel
    const why = cut ? "cut: allow it in Laki, where it's whole" : safe !== said ? 'a secret in it is hidden here: allow it in Laki' : risky(said) ? 'risky: allow it in Laki' : ''
    send(t, { event: 'waiting', workspace: ws ? ws.name || ws.id : 'Laki', tab: '', agent: p.name, title: `${p.name}${ws ? ` in ${ws.name || ws.id}` : ''} asks to run ${p.action}`, question: why ? `${cut ? `${safe.slice(0, 420)}…` : safe} (${why})` : safe, options: TOOL_TAPS.map((label, n) => ({ n: n + 1, label })).slice(why ? 1 : 0) }, { tool: p.req, key: p.req }, { what: `extension ${p.name}` })
  }
  if (!clients.size || !holding()) return go() // no window: nothing on the Mac to answer it at
  const hold = Math.min(state.settings?.pushAfter ?? 90, TOOL_HOLD_S)
  log(`push held: ${p.name} asks to run ${p.action}, you're at the Mac: to the phone in ${hold} s if it still waits`)
  setTimeout(go, Number(process.env.LAKI_PUSH_HOLD_MS) || hold * 1000)
}
export function phoneToolDone(req: string, how: string) {
  toolAsks.delete(req)
  for (const [k, a] of awaiting) if (a.tool === req) gone(k, how === 'none' ? 'No answer in time: not run' : undefined)
}
// a run parked at a breakpoint or a step (workflow.ts park): a waiting push, what it's parked before and a few of its
// variables (masked: the caller's), Continue, Step and Stop as the webhook's taps and Telegram's (M6: not when what's
// next is an action others see). Quiet, a muted workspace and Recording mode's private ones: none
const BRK = ['Continue', 'Step', 'Stop']
export function flowBreakPush(run: { id: string; name: string; ws?: string; project?: string; quick?: boolean }, before: string, vars: string) {
  const ws = run.ws ? state.workspaces.find(x => x.id === run.ws) : undefined
  const t = rowOf(to('waiting', false, run.ws), 'ask') // as flowAsk's
  const veiled = hidden(ws) || (!!state.settings?.recording && !!state.projects.find(p => p.id === run.project)?.private)
  if ((!t.hook && !t.tg && !t.sl) || ownMute(ws) || veiled || quiet(ws, true)) return
  const key = flowHooks.holdKey?.(run.id)
  const where = ws ? ws.name || ws.id : undefined
  send(t, { event: 'waiting', workspace: where ?? 'Laki', tab: '', agent: `Workflow ${run.name}`, title: `Workflow ${run.name}${where ? ` in ${where}` : ''} paused before ${before}`, question: vars.slice(0, 500), options: BRK.map((label, n) => ({ n: n + 1, label })), ...((u => u && { url: u })(remotePage.fn?.())) }, key ? { flow: run.id, brk: true, key } : undefined, { what: run.name, tgTaps: run.quick === true, slTaps: run.quick === true, tg: { url: undefined } })
}
// D4: remote access's link to your phone (settings.remotePush, off unless set): as it starts, moves to a new address,
// stops on its own (why) or pairs a new device. Never with *anyone with the link* (open): the webhook's host sees the
// link, so the page must ask for more (a PIN, an email, the tailnet). Never the PIN, never to Telegram
export function phoneRemote(title: string, o: { url?: string; open?: boolean } = {}) {
  const t = { ...to('any'), tg: false } // never to Telegram: the link holds remote access's token and key, and Settings › Remote access names only the webhook's host
  if (state.settings?.remotePush !== true || (!t.hook && !t.tg) || o.open) return
  send(t, { event: 'remote', workspace: '', tab: '', agent: 'Laki', title, ...(o.url && { url: o.url }) }, undefined, { what: 'remote access' })
}
// T10: remote access about to turn itself off: a push (with remote pushes or not: the webhook's host sees no link here)
// with Keep where taps come back (its tap: remoteKeepHook, remote.ts' remoteKeep); never on Telegram (remote access isn't
// Telegram's to keep on)
export const remoteKeepHook: { fn?: () => void } = {}
export function phoneRemoteIdle(text: string) {
  const t = { ...to('any'), sl: slackOn() } // M30: Slack too, a plain warning (its Keep is the Mac's or the phone's)
  if (t.hook || t.tg || t.sl) send(t, { event: 'remote', workspace: '', tab: '', agent: 'Laki', title: text, options: [{ n: 1, label: 'Keep' }] }, { keep: true, key: 'keep' }, { ms: 15 * 60_000, what: 'remote access', tgTaps: false, tg: { options: undefined }, slTaps: false, sl: { options: undefined } })
}
// F90: the Mac low on battery while agents work: a plain warning, no buttons; none under Quiet, or with you at the Mac (its notice is there)
export function phoneBattery(title: string) {
  phoneNote(`${title}: plug the Mac in, or stop them`, 'battery')
}
// F174: a line with no tab and no buttons, under the same rules as the battery's
export function phoneNote(title: string, what: string) {
  const t = { ...to('any'), sl: slackOn() }
  if ((t.hook || t.tg || t.sl) && !quiet() && !holding()) send(t, { event: 'remote', workspace: '', tab: '', agent: 'Laki', title }, undefined, { what })
}
// Settings' Send test: the webhook as the page has it, answered (not fired and forgotten)
// M40: Telegram's and Slack's Send test, the same: one that gets there ends that way's failures
export const telegramTest = () => tgTest().then(() => (pushWent('telegram', wentKey('telegram')), true))
export async function slackTest() {
  if (!slackOn()) throw new Error(state.slack?.users?.length ? 'turned off: turn it on first' : 'pair someone first (step 2)')
  await slackPush({ event: 'test', workspace: '', tab: '', agent: 'Laki' })
  pushWent('slack', wentKey('slack'))
  return true
}
export const webhookTest = (w: Webhook) => pushTo(w ?? {}, { event: 'test', workspace: '', tab: '', agent: 'Laki' }).then(() => (pushWent('webhook', hookKey(w)), true))

// M4: Web Push's taps (the service worker's action, POST /tap: main.ts), signed as ntfy's are
export async function tapIn(body: string) {
  const [first, ...rest] = body.split('\n') // M14: the notification's reply field: why not
  const t = tapOf(first, tapKey())
  if (!t) throw new Error('not a tap')
  const say = rest.join('\n').trim()
  await takeTap({ ...t, ...(say && { say }) })
}
// Web Push: this Mac's VAPID keys (<data>/vapid.json, 0600, made once), the paired devices' subscriptions (remote.ts
// keeps one on each device: unexpired ones only), one the push service says is gone dropped
let vapidIs: Vapid | undefined
export function vapid(): Vapid {
  if (vapidIs) return vapidIs
  const f = join(dir, 'vapid.json')
  try {
    const v = JSON.parse(readFileSync(f, 'utf8')) as Vapid
    if (/^[\w-]{87}$/.test(v.pub) && v.key.includes('PRIVATE KEY')) return (vapidIs = v)
  } catch {}
  writeAtomic(f, JSON.stringify((vapidIs = vapidNew())), 0o600)
  return vapidIs
}
webPush.vapid = vapid
webPush.badge = () => badgeOf(view()) // the remote page's icon count, as each push goes
webPush.devices = () => (state.remoteDevices ?? []).filter(d => d.push && d.until > Date.now()).map(d => d.push!)
webPush.gone = endpoint => {
  for (const d of state.remoteDevices ?? []) if (d.push?.endpoint === endpoint) delete d.push, log(`push: ${d.name}'s notifications are gone (its push service says so)`)
  save()
  changed()
}
