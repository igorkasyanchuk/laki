// An important alert (laki alert "<text>" [--choice A]…, MCP's laki_alert): an agent or a script puts a card on your
// screen, the app's cards on screen (main's addCard: bottom right, over every app, until you close it). With choices it
// waits for your pick (or ×, or ALERT_WAIT) and the caller gets it, so an agent can ask you a question that can't be
// missed. main.ts imports it. A caller that goes while it waits (its process killed, a command's timeout: its socket
// closes, main.ts' call says so through gone) takes its card with it: laki mcp's laki_alert its agent cancelled too
// (cli/mcp.ts aborts the call on notifications/cancelled). A69: a card from an agent's tab outlives its caller instead: its
// answer goes to that tab's queue as Laki's line (`toTab`), and wait: false does so from the start (the call returns its
// id at once); a popup with stay: true stays up past an action (a ui control's, a page's laki.action): the answer goes
// to the call (open: true), the window says Updating till laki_show with its id changes it or closes it
// A notice (laki notice, MCP's laki_alert where window; laki_notice its old name, A70) is the same card inside Laki's window instead: bottom right over whatever
// page is open, kept here until it's answered or closed, so a window that opens or connects later shows it too
// (noticesTo); --to names the session it's about, its Open button goes there.
// Kept across a restart (an update, a crash) in <data>/alerts.json (0600; alertsLoad, as the daemon starts): the notices
// up, KEPT_DAYS at most, and what an alert or notice was waiting for, which comes back as a notice that says the daemon
// restarted while it waited (its caller got an error then), Open going to its tab. None from or about a workspace
// Recording mode hides as it's written; none of Laki's own waits (their caller asks again)
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { secretLabel } from '../shared/env.ts'
import { ALERT_WAIT, HIDDEN, POPUP_RATE, type PopupView, type Tab } from '../shared/types.ts'
import { SHOWN_MAX } from '../shared/workflow.ts'
import { dir } from './dir.ts'
import { elicitContent, type ElicitField } from '../shared/elicit.ts'
import { showValue } from '../shared/showBridge.ts'
import type { ShowWhat } from '../shared/showQueue.ts'
import { alertImage, pastAdd, pastSet, refOf, type ShowAsk, type ShowBy, showKeep, showWhat } from './showWhat.ts'
import { agentCaller, broadcast, changed, clients, findWs, log, resolveTarget, send, shown, state, type Conn } from './core.ts'
import { fenced } from '../shared/fence.ts'
import { aiMayAlert, aiOwnTurn } from './ai.ts'
import { botOf } from './bots.ts'
import { dndOn } from './queue.ts'
import { hidden, phonePopup, POPUP_TAPS, popupHooks } from './phone.ts'

const CHOICES = 6
const picId = (id: string) => `${id}-pic` // an alert's picture, as popupFile reads it: no popup's id, so closing its window answers nothing
type Answer = { opened?: true /* closed: they opened its tab instead */; open?: true /* A69: a stay window's: it's still up */; id: string; choice?: string; note?: string /* U57: your words with the pick */; values?: Record<string, string | number | boolean> /* a form's */; value?: unknown /* a live page's, a ui control's */; action?: string /* the ui control's */; closed?: true; timedOut?: true }
const waits = new Map<string, { settle: (a: Answer) => void /* A69: answered, the window kept */; choices: string[]; finish: (a: Answer) => void; mac?: string[]; ev: Ev; own?: boolean; note?: true }>()
type Ev = Record<string, unknown> & { id: string; title: string; text: string; tab?: string; to?: { ws: string; tab?: string; name: string } }
// what it says as you'd read it: nothing HIDDEN (a direction or zero-width character would make a choice look like another)
const UNSEEN = new RegExp(HIDDEN.source, 'gu')
const clean = (v: unknown, max: number) => String(v ?? '').replace(UNSEEN, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, max)
// a few a minute from each tab (or from outside one): an agent's real questions, never a wall of cards over your apps.
// ponytail: in memory, a minute's window
const RATE = Number(process.env.LAKI_ALERTS_A_TAB) || 5 // (the env: test:sheet's)
const RATE_ALL = Number(process.env.LAKI_ALERTS_A_MINUTE) || 8 // U56: and from all of them together: eight agents at once aren't 40 cards a minute (the env: tests')
const sent = new Map<string, number[]>()
// the notices up (their events, as sent), oldest first; born: when each was (alerts.json's KEPT_DAYS), the newest NOTICES
const notices = new Map<string, Record<string, unknown>>()
const born = new Map<string, number>()
const NOTICES = 20
// the alerts up that only tell (no choices), from a tab: id → that tab. A focused window showing the tab closes them
// (alertsSeen): you're where it was sent from. ponytail: in memory, the newest TOLD
const tells = new Map<string, string>()
const TOLD = 50
// --to: as laki send's target (a tab, @name, <workspace>[/<tab>]); a workspace without an agent: the workspace
const about = (ref: string): { ws: string; tab?: Tab } => {
  try {
    const tab = resolveTarget(ref)
    return { ws: tab.workspace, tab }
  } catch (e) {
    if (/[/@]/.test(ref)) throw e
    return { ws: findWs(ref).id }
  }
}
const wsName = (id: string) => state.workspaces.find(w => w.id === id)?.name ?? id
const named = (tab: { workspace: string; name: string }) => `${wsName(tab.workspace)} · ${tab.name}`
const hides = (ws?: string) => hidden(state.workspaces.find(w => w.id === ws))
const MD_LINK = /!?\[([^\]]*)\]\([^)]*\)/g
// S10: who sent it, by the daemon, never the caller's words: the card's fixed first line, so an alert can't pass for
// Laki's own ask (a permission prompt's card)
function originOf(tab: Tab | undefined, by: unknown) {
  if (by === 'ai') return 'message from Laki AI'
  if (!tab) return "message from a script (in no Laki tab)"
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  const proj = state.projects.find(p => p.id === ws?.project)
  return `message from ${tab.kind === 'agent' ? 'agent' : 'a terminal'} · ${[proj?.name ?? proj?.id, ws?.name ?? ws?.id, tab.name].filter(Boolean).join(' › ')}`
}

// U57: how far along it is: 60, "60%", "60 Uploading"; past either end, the end
export function alertProgress(v: unknown): { at: number; label?: string } | undefined {
  if (v === undefined || v === null || v === '') return undefined
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*%?(?:\s+(.*))?$/s.exec(String(v))
  if (!m) throw new Error('progress: a number from 0 to 100, then a few words: "60 Uploading"')
  const label = clean(m[2], 80)
  return { at: Math.round(Math.min(100, Math.max(0, Number(m[1])))), ...(label && { label }) }
}
export const NOTE_MAX = 500
// own: Laki's own notice (the daemon's, never an RPC's: api passes no third argument), its origin line; limit: who it
// counts against, a few a minute (an extension's: widgets.ts tell), Laki's own counting against none
export function alertShow(o: { wait?: unknown; text?: unknown; title?: unknown; choices?: unknown; image?: unknown; progress?: unknown; note?: unknown; to?: unknown; notify?: boolean; from?: { tab?: string; ws?: string }; by?: unknown; chat?: unknown; gone?: unknown; hold?: { tab: string; file: string; reason: string } /* B11: Laki's own: a held turn's, said out loud */ }, kind: 'alert' | 'notice' = 'alert', own?: string, limit?: string, mac?: string[]) { // mac: choices only you pick on the Mac (a spend cap's raise: cap.ts), never remote access at Answer only
  // Laki AI's (aiRpc's by and chat): only when you asked for one, or allowed it
  if (kind === 'alert' && o.by === 'ai' && !aiMayAlert(typeof o.chat === 'string' ? o.chat : undefined)) throw new Error("not sent: Laki AI puts an important alert on the user's screen only when they ask for one (or Settings › AI › Important alerts on its own is on). Say it in the chat instead")
  const text = clean(o.text, 600)
  if (!text) throw new Error(`what should it say? laki ${kind} "Deploy is ready: ship it?" --choice Ship --choice Wait`)
  const choices = [...new Set((Array.isArray(o.choices) ? o.choices : []).map(c => clean(c, 60)).filter(Boolean))]
  if (choices.length > CHOICES) throw new Error(`${CHOICES} choices at most`)
  if (kind === 'alert' && !clients.size) throw new Error("Laki's app isn't open: the card shows there (open Laki)") // a notice waits for it
  const tab = state.tabs.find(t => t.id === o.from?.tab)
  const to = kind === 'notice' && o.to ? about(String(o.to)) : undefined
  if (o.wait === false && tab?.kind !== 'agent') throw new Error('wait: false is for an agent in a Laki tab: its answer goes to its queue') // A69, before anything shows
  if (hides(tab?.workspace)) throw new Error(`Recording mode hides this workspace: no ${kind} from it while that is on`) // its words would show on screen
  if (hides(to?.ws)) throw new Error('Recording mode hides that workspace: no notice about it while that is on')
  // U57: an alert's picture, its progress, and whether you may add words to your pick
  const me = agentCaller(o.from)
  const by: ShowBy = me ? { ws: me } : o.by === 'ai' ? { chat: typeof o.chat === 'string' ? o.chat : '' } : { you: true }
  const pic = kind === 'alert' && o.image !== undefined && o.image !== '' ? alertImage(by, o.image) : undefined
  const progress = kind === 'alert' ? alertProgress(o.progress) : undefined
  const note = kind === 'alert' && o.note === true && choices.length > 0
  const now = Date.now()
  if (!own) botShows(o, kind)
  if (!own || limit) rate(limit ?? tab?.id ?? '') // Laki's own count against no one
  const id = randomUUID().slice(0, 8)
  const title = clean(String(o.title ?? '').replace(MD_LINK, '$1'), 80) || (tab ? named(tab) : 'Laki') // S10: a link's words only: no link to click in a title
  const ev: Ev = { ev: kind, id, title, text, choices, ...(pic && { image: refOf(pic) }), ...(progress && { progress }), ...(note && { note }), origin: own ? `message from ${clean(own.replace(/\s+/g, ' '), 100)}` : originOf(tab, o.by), ...(tab && { tab: tab.id }), ...(own && o.hold && { hold: o.hold }), ...(to && { to: { ws: to.ws, ...(to.tab && { tab: to.tab.id }), name: to.tab ? named(to.tab) : wsName(to.ws) } }), ...(own && o.notify === true && { notify: true }) } // notify: Laki's own, a notification too while the window's away
  if (kind === 'notice') {
    // past NOTICES, the oldest that only tell go: one that waits stays (its caller would hear a close you never
    // made); its wait ends by ALERT_WAIT anyway
    const told = [...notices.keys()].filter(k => !waits.has(k))
    for (const old of told.slice(0, Math.max(0, notices.size + 1 - NOTICES))) close(old)
    notices.set(id, ev)
    born.set(id, now)
  }
  if (kind === 'alert' && !choices.length && tab) {
    tells.set(id, tab.id)
    if (tells.size > TOLD) tells.delete(tells.keys().next().value!)
  }
  if (pic) showKeep(picId(id), by, [pic])
  broadcast(ev)
  log(`${kind} ${id}${tab ? ` from ${tab.id}` : ''}${to ? ` about ${to.tab?.id ?? to.ws}` : ''}: ${text.slice(0, 80)}`)
  if (!choices.length) return keep(), { id, shown: true }
  if (o.wait === false) return void waitOn(id, choices, ev, kind, o.gone, own, mac, note, ev.tab ?? ''), { id, waits: true } // A69: its answer to its tab's queue
  return Object.assign(waitOn(id, choices, ev, kind, o.gone, own, mac, note), { id }) // A83: its id, for Laki's own to close
}
// A69: an answer whose call isn't there (wait: false, or its caller went): Laki's line in the asking tab's queue, the
// answer fenced as data
function toTab(tab: string, a: Answer, ev: Ev) {
  if (a.timedOut || !state.tabs.some(t => t.id === tab)) return
  const { id: _, ...said } = a
  const text = `[Laki] The user's answer to your ${ev.ev === 'popup' ? 'window' : 'card'} ${ev.id} ("${ev.title}")${a.open ? ', still open: laki_show with its id changes or closes it' : ''}:\n${fenced(JSON.stringify(said))}`
  try {
    send({ target: tab, text, whenIdle: true, soon: true, agent: true })
  } catch (e) {
    log(`${String(ev.ev)} ${ev.id}: its answer didn't reach ${tab}: ${(e as Error).message}`)
  }
}
// a card's or a popup's wait for your pick, ALERT_WAIT at most
// detached: the asking tab, whose queue gets the answer (A69: wait false, or once its caller went); '' none
function waitOn(id: string, choices: string[], ev: Ev, kind: string, gone: unknown, own?: string, mac?: string[], note?: boolean, detached?: string) {
  if (detached === '') throw new Error('wait: false is for an agent in a Laki tab: its answer goes to its queue')
  return new Promise<Answer>(ok => {
    const timer = setTimeout(() => finish({ id, timedOut: true }), ALERT_WAIT)
    const settle = (a: Answer) => {
      clearTimeout(timer)
      waits.delete(id)
      keep()
      ok(a)
      if (detached) toTab(detached, a, ev)
    }
    const finish = (a: Answer) => {
      notices.delete(id)
      born.delete(id)
      if (popups.delete(id)) over(id), changed()
      broadcast({ ev: 'alertDone', id }) // its card goes, in every window
      settle(a)
    }
    waits.set(id, { settle, choices, finish, ev, ...(own && { own: true }), ...(mac?.length && { mac }), ...(note && { note: true as const }) })
    keep()
    // its caller gone (main.ts' call: its socket closed): A69: a tab's card stays, its answer to that tab's queue; any
    // other's goes with it, its pick going nowhere
    if (gone instanceof Promise) void gone.then(() => waits.has(id) && !detached && (log(`${kind} ${id}: its caller went`), state.tabs.some(t => t.id === ev.tab && t.kind === 'agent') ? (detached = String(ev.tab)) : finish({ id, closed: true })))
  })
}
// a few a minute from each tab (or from outside one), its own count each
function rate(by: string, look = false /* refused or not, uncounted */) {
  const now = Date.now()
  for (const [k, at] of sent) if (now - at[at.length - 1] >= 60_000) sent.delete(k) // a minute quiet: forgotten (closed tabs')
  const recent = (sent.get(by) ?? []).filter(at => now - at < 60_000)
  if (recent.length >= RATE) throw new Error(`${RATE} alerts or notices a minute at most: wait a minute, or say it in one`)
  if ([...sent.values()].flat().filter(at => now - at < 60_000).length >= RATE_ALL) throw new Error(`${RATE_ALL} alerts, notices or popups a minute at most from all agents together, and the others' came first: wait a minute, then send it again`)
  if (!look) sent.set(by, [...recent, now])
}

// A20: a bot's card or popup (by: 'ai', its chat) on a turn not from the user's own message: as its Settings › Alerts &
// popups says (off: none; notice, the default: notices and popovers; all: alerts and modals too), POPUP_RATE an hour.
// The user's own message's turn: as Laki AI's (aiMayAlert for an alert). ponytail: in memory, an hour's window
const hourly = new Map<string, number[]>()
function botShows(o: { by?: unknown; chat?: unknown }, what: 'alert' | 'notice' | 'modal' | 'popover') {
  if (o.by !== 'ai' || typeof o.chat !== 'string') return
  const b = botOf(o.chat)
  if (!b || aiOwnTurn(o.chat)) return
  const level = b.alerts ?? 'notice'
  if (level === 'off' || (level === 'notice' && (what === 'alert' || what === 'modal'))) throw new Error(`not shown: ${b.name}'s Settings › Alerts & popups ${level === 'off' ? 'is Off' : 'allows notices and popovers only'} on its own. Say it in the chat`)
  const now = Date.now()
  const recent = (hourly.get(b.id) ?? []).filter(at => now - at < 3_600_000)
  if (recent.length >= POPUP_RATE) throw new Error(`${POPUP_RATE} alerts, notices or popups an hour on its own at most: say it in the chat`)
  hourly.set(b.id, [...recent, now])
}

// A20: laki_popup: a report over Laki's window (modal) or a card in its corner (popover), Markdown or HTML (the
// renderer's Shown.tsx frame: sandboxed, no script runs, its CSP lets in pictures only; a <script> is dropped here too),
// SHOWN_MAX at most. choices: its buttons, a wait for your pick as an alert's. Quiet (Do not disturb): a popover, no
// notification. Recording mode: none from Laki AI or a bot (any project's words), nor from a workspace it hides.
// ponytail: a popup that only shows isn't kept for a window that connects later; one that waits is (noticesTo)
// F34, F35, A45: besides or instead of body, what showWhat.ts finds: files (compare), a live page (html), the UI kit's
// ui, a form; one that asks waits as choices do. A name several files have opens nothing: the agent hears which
const SCRIPT = /<script\b[\s\S]*?(?:<\/script\s*>|$)/gi
const popups = new Map<string, Ev>()
// F36: the ones that wait, in the view (core.ts): one Recording mode hides (its workspace, or any chat's: popupShow) says
// only that it waits
const popupHid = (ev: Ev) => hides(ev.ws as string | undefined) || (ev.chat === true && !!state.settings?.recording)
export const popupsView = (): PopupView[] =>
  [...popups.values()].flatMap((ev): PopupView[] => {
    if (!waits.has(ev.id)) return []
    const at = ev.at as number
    if (popupHid(ev)) return [{ id: ev.id, title: '', name: '', at, till: at + ALERT_WAIT, hid: true }]
    const w = waits.get(ev.id)!
    const form = Array.isArray(ev.form) ? (ev.form as ElicitField[]) : []
    const one = form.length === 1 && form[0].type === 'enum' && form[0].options?.length ? form[0] : undefined // B17: a pick by voice
    return [{ id: ev.id, title: ev.title, name: String(ev.name), at, till: at + ALERT_WAIT, ...(ev.tab && { tab: ev.tab }), ...(ev.ws ? { ws: ev.ws as string } : {}), ...(w.choices.length > 0 && { choices: w.choices.slice(0, 8) }), ...(ev.compare === true && { compare: true as const }), ...(one && { pick: { name: one.name, options: one.options!.slice(0, 8) } }) }]
  })
// A46: a window changed while it's up (a build's progress, the next step of a plan): popupShow with its id. Who may: the tab
// (or the bot's chat, or a shell) that opened it, as main.ts knows it, never by a word of the caller's. What you give
// replaces what it had (files, html, ui and form as one), the rest stays; it comes as it is in place, never up again and never
// as a new one in the minute's count. LIVE_MS apart at least: those between go as one, the newest. Closed by you: the caller
// is told, and nothing opens. ponytail: in memory, the last LIVE; a restart forgets them (an update then says so)
const LIVE = 20
const LIVE_MS = 500
type Live = { detached?: string /* A69: wait false: its tab, whose queue gets each answer */; owner: string; by: ShowBy; ev: Ev; what: ShowWhat; asks: boolean; sent: number; timer?: ReturnType<typeof setTimeout>; last: Promise<unknown> /* one change after another */; closed?: true }
const live = new Map<string, Live>()
const ownerOf = (o: { from?: { tab?: string; ws?: string }; by?: unknown; chat?: unknown }) => {
  const tab = state.tabs.find(t => t.id === o.from?.tab)
  return tab ? `tab ${tab.id}` : o.by === 'ai' ? `chat ${String(o.chat ?? '')}` : `ws ${agentCaller(o.from) ?? ''}`
}
const over = (id: string) => void ((l => l && ((l.closed = true), clearTimeout(l.timer)))(live.get(id)))
// R80: a window with no wait left (stay: answered, Updating) closed: out of popups too, else a window that connects
// later (noticesTo) shows it again; gone from every window
const popupGone = (id: string) => (popups.delete(id) && changed(), over(id), broadcast({ ev: 'alertDone', id }))
// R96: a stay window answered (a choice, a form, a page's action): Updating in every window, and in one that connects
// meanwhile (noticesTo sends it so), till its agent's next popupShow with its id
const busy = (id: string) => ((p => p && (p.updating = true))(popups.get(id)), broadcast({ ev: 'popupBusy', id }))
const tell = (l: Live) => {
  clearTimeout(l.timer)
  const go = () => ((l.sent = Date.now()), !l.closed && broadcast({ ...l.ev, update: true, notify: undefined }))
  const wait = l.sent + LIVE_MS - Date.now()
  if (wait <= 0) go()
  else l.timer = setTimeout(go, wait).unref()
}
const bodyOf = (v: unknown) => {
  const body = String(v ?? '').replace(SCRIPT, '').trim()
  if (Buffer.byteLength(body) > SHOWN_MAX) throw new Error(`its body: ${SHOWN_MAX >> 10} KB at most`)
  return body
}
const choicesOf = (v: unknown) => {
  const l = [...new Set((Array.isArray(v) ? v : []).map(c => clean(c, 60)).filter(Boolean))]
  if (l.length > CHOICES) throw new Error(`${CHOICES} choices at most`)
  return l
}
const textOf = (body: string, what: ShowWhat, live: boolean) => clean(body.replace(/<[^>]*>/g, ' '), 300) || clean(live ? '' : what.files?.map(f => f.name).join(', '), 300)
async function popupUpdate(o: PopupAsk) {
  const id = String(o.id)
  const l = live.get(id)
  if (!l || l.owner !== ownerOf(o)) throw new Error(`no window ${id} of yours (Laki restarted, or it was too long ago): show it anew, without id`)
  if (l.closed) return { id, closed: true as const }
  if (o.wait !== undefined) l.detached = o.wait === false ? (state.tabs.find(t => t.id === o.from?.tab)?.id ?? '') : undefined // A69
  if (o.close === true) {
    const w = waits.get(id)
    over(id)
    w ? w.finish({ id, closed: true }) : popupGone(id)
    return { id, closed: true as const }
  }
  if (!clients.size) throw new Error("Laki's app isn't open: a popup shows there (open Laki)")
  const change = l.last.catch(() => {}).then(async () => {
    const [body, choices] = [o.body === undefined ? String(l.ev.body ?? '') : bodyOf(o.body), o.choices === undefined ? (l.ev.choices as string[]) : choicesOf(o.choices)]
    const anew = [o.files, o.html, o.ui, o.form].some(x => x !== undefined)
    const w = anew ? await showWhat(o, l.by, id) : undefined
    if (w && 'found' in w) return { shown: false, ask: `${w.found.length} files match "${w.ask}": nothing changed. Ask the user which, or show one by its file`, candidates: w.found }
    if (l.closed) return { id, closed: true as const }
    const what = w?.what ?? l.what
    const asks = w?.asks ?? l.asks
    if (what.form && choices.length) throw new Error("form or choices, not both: a field's enum or options are its choices")
    const waiting = waits.get(id)
    const wants = choices.length > 0 || asks
    if (waiting && !wants) throw new Error('it waits for an answer: give it choices or a form, or close it (close: true)')
    const title = (o.title === undefined ? '' : clean(String(o.title).replace(MD_LINK, '$1'), 80)) || l.ev.title
    const { files: _f, compare: _c, ui: _u, form: _o, waits: _w, ...rest } = l.ev
    ;(p => p && delete p.updating)(popups.get(id)) // R96: its agent changed it: no longer Updating
    Object.assign(l, { what, asks, ev: { ...rest, title, text: textOf(body, what, false), body, ...what, choices, ...(wants && { waits: true }) } })
    if (w) showKeep(id, l.by, w.refs)
    pastSet(id, { title, body, ...(w && { refs: w.refs.slice(0, what.files?.length ?? 0), compare: what.compare, ui: what.ui, asks: what.form?.map(f => f.title) }) })
    if (waiting) {
      waiting.choices = choices
      Object.assign(waiting.ev, { title, text: l.ev.text, choices })
      popups.set(id, { ...l.ev, at: popups.get(id)?.at, ...('chat' in l.by && { chat: true }) })
      keep(), changed()
    }
    tell(l)
    return wants && !waiting ? undefined : { id, shown: true as const, updated: true as const }
  })
  l.last = change
  return (await change) ?? popupWaits(l, o) // at once: the next change, a tick later, sees it waits
}
// it asks now: in the view, on your phone (F36), till you answer
function popupWaits(l: Live, o: PopupAsk, own?: string) {
  const { id, title, text } = l.ev
  const choices = l.ev.choices as string[]
  popups.set(id, { ...l.ev, at: Date.now(), ...('chat' in l.by && { chat: true }) })
  changed()
  const bot = typeof o.chat === 'string' ? botOf(o.chat)?.name : undefined
  const tab = state.tabs.find(t => t.id === l.ev.tab)
  setImmediate(() => phonePopup({ id, from: own ?? tab?.name ?? bot ?? (o.by === 'ai' ? 'Laki AI' : 'A script'), title, text, ...(tab ? { tab: tab.id } : typeof l.ev.ws === 'string' && { ws: l.ev.ws }), taps: popupTaps(l.ev).map(x => x.label) })) // once it waits (waitOn, just below)
  const p = waitOn(id, choices, { ...l.ev, body: undefined, files: undefined, ui: undefined, form: undefined }, 'popup', o.gone, own, undefined, undefined, l.detached) // alerts.json keeps its words, not its body
  return l.detached !== undefined ? (void p, { id, waits: true as const }) : p
}
type PopupAsk = ShowAsk & { wait?: unknown; stay?: unknown; id?: unknown; close?: unknown; title?: unknown; body?: unknown; mode?: unknown; choices?: unknown; notify?: unknown; from?: { tab?: string; ws?: string }; by?: unknown; chat?: unknown; gone?: unknown }
export async function popupShow(o: PopupAsk, own?: string, forWs?: string) { // own: Laki's own (never an RPC's: api passes one argument), its name; forWs: a workflow's (W36), its files as that workspace's agent may show them
  const tab = state.tabs.find(t => t.id === o.from?.tab)
  if (hides(tab?.workspace ?? forWs)) throw new Error('Recording mode hides this workspace: no popup from it while that is on')
  if (o.wait === false && tab?.kind !== 'agent') throw new Error('wait: false is for an agent in a Laki tab: its answer goes to its queue') // A69, before anything shows
  if (state.settings?.recording && o.by === 'ai') throw new Error('Recording mode is on: no popup from Laki AI or a bot while it is (its words would show on screen)')
  if (o.id !== undefined && o.id !== '') return popupUpdate(o)
  const body = bodyOf(o.body)
  if (!body && [o.files, o.html, o.ui, o.form].every(x => x === undefined || x === '' || (Array.isArray(x) && !x.length))) throw new Error('what should it show? files: paths or names; body: Markdown or HTML; or html, ui, form')
  const choices = choicesOf(o.choices)
  if (!clients.size) throw new Error("Laki's app isn't open: a popup shows there (open Laki)")
  // an agent's own workspace first, whatever the call says it is; a bot's or Laki AI's chat; else you, in a terminal
  const me = forWs ?? agentCaller(o.from)
  const by: ShowBy = me ? { ws: me } : o.by === 'ai' ? { chat: typeof o.chat === 'string' ? o.chat : '' } : { you: true, ...(o.from?.ws && { ws: o.from.ws }) }
  const id = randomUUID().slice(0, 8)
  const count = tab?.id ?? (typeof o.chat === 'string' ? o.chat : '')
  if (!own) rate(count, true) // past the limit: nothing looked for, no page written
  const w = await showWhat(o, by, id)
  if ('found' in w) return { shown: false, ask: `${w.found.length} files match "${w.ask}": nothing opened. Ask the user which, or show one by its file`, candidates: w.found }
  if (w.what.form && choices.length) throw new Error("form or choices, not both: a field's enum or options are its choices")
  const quiet = dndOn()
  const mode = o.mode === 'popover' || quiet ? 'popover' : 'modal'
  botShows(o, mode)
  if (!own) rate(count) // Laki's own count against no one
  showKeep(id, by, w.refs)
  const title = clean(String(o.title ?? '').replace(MD_LINK, '$1'), 80) || clean(w.title, 80) || (tab ? named(tab) : 'Laki')
  const ev = { ev: 'popup', id, title, text: textOf(body, w.what, !!o.html), body, ...w.what, mode, choices, ...((choices.length || w.asks) && { waits: true }), ...(o.stay === true && { stay: true }), name: own ?? originOf(tab, o.by).replace(/^message from /, ''), ...(o.notify === true && !quiet && { notify: true }), ...(tab ? { tab: tab.id, ws: tab.workspace } : forWs && { ws: forWs }) } as Ev
  broadcast(ev)
  pastAdd({ id, title, name: String(ev.name), at: Date.now(), by, refs: w.refs.slice(0, w.what.files?.length ?? 0), body, ...(w.what.compare && { compare: true }), ...(w.what.ui && { ui: w.what.ui }), ...(w.what.form && { asks: w.what.form.map(f => f.title) }), ...(tab ? { tab: tab.id, ws: tab.workspace } : forWs && { ws: forWs }) }) // U60
  log(`popup ${id}${tab ? ` from ${tab.id}` : ''}: ${title}`)
  const l: Live = { owner: ownerOf(o), by, ev, what: w.what, asks: w.asks, sent: Date.now(), last: Promise.resolve(), ...(o.wait === false && { detached: tab?.id ?? '' }) }
  live.set(id, l)
  for (const k of live.keys()) if (live.size > LIVE && k !== id && !waits.has(k)) over(k), live.delete(k)
  return choices.length || w.asks ? popupWaits(l, o, own) : { id, shown: true, mode }
}
// F37: what one tap can answer: its choices, or the options of a form of one field; else none
const popupTaps = (ev: Record<string, unknown>): { label: string; choice?: string; values?: Record<string, string> }[] => {
  const choices = ev.choices as string[]
  if (choices.length) return choices.map(c => ({ label: c, choice: c }))
  const [f, more] = (ev.form as ElicitField[] | undefined) ?? []
  return f && !more && f.options && !f.more && f.options.length <= POPUP_TAPS ? f.options.map(o => ({ label: o.label, values: { [f.name]: o.value } })) : []
}
const popupPick = (id: string, n: number, label: string) => {
  const ev = popups.get(id)
  const t = ev && popupTaps(ev)[n] // by its place: two options may have one label
  return t?.label === label && !('gone' in popupAnswer({ id, choice: t.choice, values: t.values }))
}
// your answer to one: a choice or × (alertAnswer); a form's values, typed and checked again here (what won't do is said
// on the form, which stays); what a live page proposed and you sent (shared/showBridge.ts); a ui control's
export function popupAnswer(o: { id?: unknown; choice?: unknown; values?: unknown; value?: unknown; action?: unknown }) {
  const id = String(o.id)
  const ev = popups.get(id)
  const w = waits.get(id)
  if (o.values === undefined && o.value === undefined && o.action === undefined) return o.choice === undefined && over(id), alertAnswer(o)
  if (!w || !ev) return { gone: true }
  if (o.values !== undefined) {
    if (!ev.form) throw new Error('it has no form')
    const c = elicitContent(ev.form as ElicitField[], o.values && typeof o.values === 'object' ? (o.values as Record<string, unknown>) : {})
    if (c.error) throw new Error(c.error)
    if (ev.stay === true) return w.settle({ id, values: c.content, open: true }), busy(id), { ok: true, open: true } // R96: a stay window's form: it stays
    w.finish({ id, values: c.content })
  } else {
    let a: Answer
    if (typeof o.action === 'string' && ev.ui) {
      const v = JSON.stringify(o.value ?? null)
      if (o.action.length > 200 || v.length > 64 << 10) throw new Error('too long to send')
      a = { id, action: o.action, value: o.value ?? null }
    } else {
      if (!(ev.files as { live?: true }[] | undefined)?.[0]?.live) throw new Error(typeof o.action === 'string' ? 'it has no controls' : 'its page asks nothing')
      const v = showValue(o.value)
      if (typeof v === 'string') throw new Error(`not sent: ${v}`)
      a = { id, value: JSON.parse(v.json) as unknown, ...(typeof o.action === 'string' && { action: o.action.slice(0, 200) }) } // A69: a page's laki.action
    }
    // A69: stay: answered, the window kept (Updating, till its agent changes or closes it)
    if (ev.stay === true) return w.settle({ ...a, open: true }), busy(id), { ok: true, open: true }
    w.finish(a)
  }
  return { ok: true }
}

// ---------- alerts.json: what's up now, written a moment after each change
const FILE = () => join(dir, 'alerts.json')
const KEPT_DAYS = 7
type Kept = { notices?: { ev: Ev; at: number }[]; waits?: { ev: Ev; at: number }[] }
let writing = false
function keep() {
  if (writing) return
  writing = true
  setImmediate(() => {
    writing = false
    const seen = (ev: Ev) => !hides(state.tabs.find(t => t.id === ev.tab)?.workspace) && !hides(ev.to?.ws)
    const kept: Kept = {
      notices: [...notices.entries()].filter(([id, ev]) => !waits.has(id) && seen(ev as Ev)).map(([id, ev]) => ({ ev: ev as Ev, at: born.get(id) ?? Date.now() })),
      waits: [...waits.values()].filter(w => !w.own && seen(w.ev)).map(w => ({ ev: w.ev, at: born.get(w.ev.id) ?? Date.now() })),
    }
    try {
      writeAtomic(FILE(), JSON.stringify(kept), 0o600)
    } catch (e) {
      log(`alerts.json: ${(e as Error).message}`)
    }
  })
}
// as the daemon starts (main.ts, once the state is in): the notices kept, and each wait as a notice that says so
export function alertsLoad(now = Date.now()) {
  ;(popupHooks.view = popupsView), (popupHooks.pick = popupPick) // here, not as this file loads: phone.ts may not be there yet (load-order.test)
  const k = readJson<Kept>(FILE())
  const fresh = (x: unknown): x is { ev: Ev; at: number } => !!x && typeof x === 'object' && typeof (x as { at?: unknown }).at === 'number' && now - (x as { at: number }).at < KEPT_DAYS * 86400e3 && typeof (x as { ev?: Ev }).ev?.id === 'string'
  for (const n of (Array.isArray(k?.notices) ? k.notices : []).filter(fresh).slice(-NOTICES)) notices.set(n.ev.id, { ...n.ev, ev: 'notice' }), born.set(n.ev.id, n.at)
  for (const w of (Array.isArray(k?.waits) ? k.waits : []).filter(fresh)) {
    const tab = state.tabs.find(t => t.id === w.ev.tab)
    const id = randomUUID().slice(0, 8)
    const to = w.ev.to ?? (tab ? { ws: tab.workspace, tab: tab.id, name: named(tab) } : undefined)
    notices.set(id, { ev: 'notice', id, title: clean(w.ev.title, 80), text: clean(`Laki restarted while this waited for your answer, so it went nowhere: ${w.ev.text}`, 700), choices: [], origin: w.ev.origin, ...(tab && { tab: tab.id }), ...(to && { to }) })
    born.set(id, now)
  }
  for (const id of [...notices.keys()].slice(0, Math.max(0, notices.size - NOTICES))) notices.delete(id), born.delete(id)
  if (k) keep() // the waits are notices now
}

// a notice without a wait goes on its ×; one with, as a close
const close = (id: string) => {
  tells.delete(id) // a told alert closed: nothing to close later
  const w = waits.get(id)
  if (w) return w.finish({ id, closed: true }), true
  if (popups.has(id)) return popupGone(id), true // R80: a stay window between its answer and its agent's change
  if (!notices.delete(id)) return false
  born.delete(id)
  broadcast({ ev: 'alertDone', id })
  keep()
  return true
}

// a window's view (main.ts' view): focused on a tab an alert that only tells came from, that card goes
export function alertsSeen(c: Conn) {
  const v = c.view
  if (!v?.focused || c.remote) return
  const on = shown(v)
  for (const [id, tab] of tells) if (on.includes(tab)) tells.delete(id), broadcast({ ev: 'alertDone', id })
}

// the notices up, for a window that connects (main.ts): none from or about a workspace Recording mode hides now
export function noticesTo(c: Conn) {
  if (!c.remote) lockedSaid.clear() // a window of this Mac's: it unlocks them (keychain.ts); locked again later, said again
  for (const ev of [...notices.values(), ...popups.values()]) {
    const from = state.tabs.find(t => t.id === ev.tab)?.workspace
    if (!hides(from) && !hides((ev.to as { ws?: string } | undefined)?.ws) && !(popups.has(String(ev.id)) && popupHid(ev as Ev))) c.send(ev)
  }
}

// a pick only you make on the Mac (main.ts' ANSWER: remote access at Answer only is refused it)
// A83: Laki's own card closed as what it was about is over (agentWaits.ts: the tab stopped waiting)
export const alertClose = (id: string) => void waits.get(id)?.finish({ id, closed: true })
export const alertMacOnly = (o: { id?: unknown; choice?: unknown }) => !!waits.get(String(o?.id))?.mac?.includes(String(o?.choice))
// your answer, from the card: a choice, or none (×, Close all)
export function alertAnswer(o: { id?: unknown; choice?: unknown; note?: unknown; opened?: unknown /* closed by its Open tab */ }) {
  const w = waits.get(String(o.id))
  if (!w) return (o.choice !== undefined && popups.has(String(o.id)) ? false : close(String(o.id))) ? { ok: true } : { gone: true } // a notice closed, or a stay window's ×; a choice for one that waits no more (Updating): gone; or shown only, or it stopped waiting
  if (o.choice !== undefined && !w.choices.includes(o.choice as string)) throw new Error('not one of its choices')
  const note = typeof o.note === 'string' ? o.note.trim() : ''
  if (note) {
    if (!w.note || o.choice === undefined) throw new Error('it takes no note')
    if (note.length > NOTE_MAX) throw new Error(`a note: ${NOTE_MAX} characters at most`)
    if (HIDDEN.test(note)) throw new Error('the note has characters you can\'t see: type it again')
  }
  if (o.choice !== undefined && popups.get(String(o.id))?.stay === true) return w.settle({ id: String(o.id), choice: o.choice as string, ...(note && { note }), open: true }), busy(String(o.id)), { ok: true, open: true } // R96: a stay window's choice: it stays (× still closes it)
  w.finish(o.choice !== undefined ? { id: String(o.id), choice: o.choice as string, ...(note && { note }) } : { id: String(o.id), closed: true, ...(o.opened === true && { opened: true as const }) })
  return { ok: true }
}

// a scheduled task or Telegram that needed a secret still locked in the Keychain (keychain.ts keysLocked: wrapped, no
// window open to unwrap it): daemon.log says why and what to do, and a notice waits for the next window (noticesTo).
// Each once until a window connects. Names only, never a value
const lockedSaid = new Set<string>()
export function lockedNotice(what: string, names: string[]) {
  if (!names.length || lockedSaid.has(what)) return
  lockedSaid.add(what)
  const list = names.map(n => secretLabel(n, id => state.projects.find(p => p.id === id)?.name ?? id, state.bots)).join(', ')
  const text = `${what}: ${list} ${names.length > 1 ? 'were' : 'was'} locked in the Keychain (Laki's window was closed, so nothing could unlock ${names.length > 1 ? 'them' : 'it'}). Open Laki, or let ${names.length > 1 ? 'them' : 'it'} be read with Laki closed: Settings › Security`
  log(`keychain: ${text}`)
  try {
    alertShow({ title: 'Secrets locked', text }, 'notice', 'Laki')
  } catch {} // Recording mode, a full list: daemon.log has it
}
