// Typing into agents, send and its modes, the queue, Quiet, and a usage limit's continue after the reset, out of core.ts (test/docs.test.ts
// CORE_MAX); core re-exports what other modules import from it. In core's cycle: nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import { createHash } from 'node:crypto'
import { agentSaid } from '../shared/fence.ts'
import { HostPty } from './ptyHost.ts'
import { join } from 'node:path'
import type { Agent, DigestRow, State, Tab, Workspace } from '../shared/types.ts'
import { agentVars, fillVars, isAccountAgent } from '../shared/types.ts'
import { now as clock } from '../shared/clock.ts'
import { shellKind, shellWord } from '../shared/shells.ts'
import type { Session } from './session.ts'
import { stopBy, stopScan, stopTurn } from './stopWhy.ts'
import type { Runtime } from './core.ts'
import { HOOKED, saveFlush, changed, halfBack, halfDone, halfTyped, checkHooks, tabDraft, findWs, log, prOf, presetOf, prompted, prs, q, resolveTarget, rt, rtOf, sessions, shell, state, tabAccount, tracked, whenPrompt, wsLog } from './core.ts'
import { titleFrom } from './naming.ts'
import { accountFor, accountIds, accounts, neverSwitch } from './accounts.ts'
import { asleep, wake } from './resources.ts'
import { capOver } from './cap.ts'; import { netHolds } from './offline.ts'
import { dir } from './dir.ts'
import { hhmm } from './schedule.ts'
import { hostUp, toHost } from './hosts.ts'
import { limitReset } from './limits.ts'
import { memoryFirst } from './agentCmd.ts'
import { riskGate } from './phone.ts'
import { followAhead, followAt, followBack, followInterrupt, followOn, followQueue, followTyped, type Follower } from './botFollow.ts'
import { save } from './stateSave.ts'
import { fenced, HANDOFF, untrusted } from '../shared/fence.ts'
import { noKeys, queueWhy, sendsAlone } from '../shared/queueText.ts'
import { AGENT_CAPS } from '../shared/agentCaps.ts'
import { BUSY, menuUp } from '../shared/screens.ts'
import { placesOk, queueMap } from '../shared/queueMap.ts'
export { noKeys, sendsAlone }
import { widgetEvent } from './widgets.ts'
// ---------- typing into agents, queue

// typeInto pastes text and presses Enter (enter: false leaves it in the prompt). One message at a time per tab: a
// queued delivery and a send at the same moment must not interleave their text and Enters.
const typing = new WeakMap<Session, Promise<unknown>>()
const noPaste = new WeakSet<Session>()
const CHATS = new Set(['claude', 'codex', 'pi']) // A1: agents whose chat Laki reads (meters.ts tailOf): no turn buffer
// fly (R104): what Stop all cancels: read before the paste and again before its Enter, done with as that is written
// true once it's all typed (its Enter too), false when its session ended on the way (R24) or it failed (R25: logged, so
// it never rejects: one that did would be every later message's of the tab, and nobody's to catch)
export function typeInto(s: Session, text: string | Promise<string>, enter = true, fly?: Flight): Promise<boolean> {
  const ended = () => s.exited || !!s.killed
  const next = (typing.get(s) ?? Promise.resolve()).then(async () => {
    const t = noKeys(await text)
    if (ended()) return false
    // several lines left at a prompt (the Reader's Run): a shell that just started turns bracketed paste on with its
    // first prompt, so they wait for it (2 s at most), else they'd land as one line
    // (once per terminal: one that never turned it on, bash 3.2 or sh, isn't waited for again)
    if (!enter && /[\r\n]/.test(t) && !noPaste.has(s)) {
      for (let i = 0; i < 40 && !s.term.modes.bracketedPasteMode && !s.exited; i++) await new Promise(r => setTimeout(r, 50))
      if (!s.term.modes.bracketedPasteMode) noPaste.add(s)
    }
    if (fly?.stopped || fly?.menu || (fly && ((await barred(s, fly)) || fly.stopped))) return false // stopped: Stop all as it looked
    // R165: its text is in the agent's box already (a menu came up before its Enter, and is answered): its Enter alone
    const left = fly && leftIn.get(s)
    if (fly) leftIn.delete(s)
    const there = !!left && inBox(s, left.typed)
    const same = there && fly!.msgs.length === 1 && left.msg === fly!.msgs[0].text
    if (there && !same) s.write('\x15'.repeat(left.typed.split('\n').length)) // another message goes first now: that one out of the box (⌃U a line)
    if (fly) fly.pasted = true
    if (ended() || !same && !s.write(s.term.modes.bracketedPasteMode ? `\x1b[200~${t}\x1b[201~` : enter ? t : t.replace(/[\r\n]+/g, ' '))) return false
    if (!enter) return true
    if (fly) (fly.typed = t), flyKeep(s.tab)
    await new Promise(r => setTimeout(r, 150))
    if (ended() || fly?.stopped) return false
    if (fly && (await barred(s, fly))) return leftIn.set(s, { msg: fly.msgs.length === 1 ? fly.msgs[0].text : undefined, typed: t }), false
    if (ended() || fly?.stopped) return false
    if (!CHATS.has(state.tabs.find(t => t.id === s.tab)?.preset ?? '')) s.turnMark() // A1: a message sent: its turn's lines from here (reply.ts: agents whose chat Laki doesn't read)
    if (!s.write('\r')) return false // as a separate key, so it isn't part of the paste
    while (fly && s.pty instanceof HostPty && s.pty.unsent()) { // R177: the pty host's connection is down: it's sent once that is back, or the host is gone (sessionEnded puts it back)
      await new Promise(r => setTimeout(r, 50))
      if (ended()) return false
    }
    if (fly) landed(s.tab, fly), void saveFlush() // sent: nothing of it to stop or put back
    if (!prompted.has(s)) prompted.set(s, Date.now())
    await new Promise(r => setTimeout(r, 50))
    return true
  }).catch(e => (log(`typeInto ${s.tab}: ${(e as Error)?.message ?? e}`), false))
  typing.set(s, next)
  return next
}

// R165: a message typed into a turn under way (or as a question's answer, words) never meets a menu that came up on the
// way: looked at right before its paste and again right before its Enter. leftIn: what its Enter never followed
const leftIn = new WeakMap<Session, { msg?: string; typed: string }>()
const screenMenu = (s: Session, agent?: string) => (a => !!a && menuUp(s.screenText(16), a, agent))(s.ask())
async function barred(s: Session, f: Flight) {
  if (!f.guard) return false
  await s.flushed()
  const r = rtOf(s.tab)
  f.menu = (f.guard === 'turn' && r.status === 'waiting') || !!r.perm || screenMenu(s, state.tabs.find(t => t.id === s.tab)?.preset)
  return f.menu
}
// ponytail: by the screen: the paste's first words, or claude's [Pasted text #1]; gone from the box (the menu ate it): pasted again
// Only from the box's own line down (the last with its prompt mark): a short one ("ok") is in the words above it too (tokens)
const inBox = (s: Session, t: string) => (ls => (x => /\[Pasted text/.test(x) || x.includes(t.trim().split('\n')[0].slice(0, 24)))(ls.slice(Math.max(0, ls.findLastIndex(l => /^\s*[│|]?\s*[>❯›]/.test(l)))).join('\n')))(s.screenText(16).split('\n'))

// what's typed into a tab: on an SSH host, with the images and files it names copied there (toHost); never fails
// the agent variables ({{branch}}…, shared/types.ts AGENT_VARS) in a text going to a tab: an action's, a template's,
// a scheduled prompt's (vars), never a message as typed
// a workspace's agent variables (no tab's): varsIn's, and a scope workspace extension's env and {{workspace.…}}
export const wsVars = (ws: Workspace, tab?: Tab) => agentVars(ws, { project: state.projects.find(p => p.id === ws.project)?.name, pr: prOf(ws.id)?.url ?? ws.prUrl, tab })
export function varsIn(tab: Tab, text: string) {
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  if (!ws || !text.includes('{{')) return text
  const vars = wsVars(ws, tab)
  // a shell runs what it's typed: a value it would read as code (a branch named a;$(…), a tab's name) goes in quoted,
  // as the tab's own shell reads it (shared/shells.ts shellWord: POSIX, fish's or nushell's; a host's: POSIX)
  if (tab.kind === 'shell') for (const [k, v] of Object.entries(vars)) if (v && !/^[\w@+=:,./-]+$/.test(v)) vars[k] = ws.host ? q(v) : shellWord(v, shellKind(tab.shell ?? shell))
  return fillVars(text, vars)
}

export function textFor(tab: Tab, text: string): string | Promise<string> {
  const host = state.workspaces.find(w => w.id === tab.workspace)?.host
  if (!host || !['images', 'files'].some(sub => text.includes(join(dir, sub)))) return text
  return hostUp(host).then(h => toHost(host, h, text).then(t => t ?? text), () => text)
}

// enter: false types it into the prompt for the user to finish (the preview's picked element): no turn starts
// agent: only an agent's tab, and not typed into a question it asks (MCP's laki_send, Laki AI's: a model steered by
// what it reads must not run a shell command or answer a permission prompt)
// steer: the user's own words, from wherever they write to it (the Reader, the voice window, the quick bar, Needs you, a
// draft, a review, Telegram…): with Send at once (steerable) they go into the running turn now. soon: another agent's
// laki send, and what Laki writes on your click (Ask the agent to fix CI): into the turn too, never as yours: behind
// what waits there of yours, and none past a held queue or turn. Laki's own sends (automatic PR fixes, workflows, laki
// ask, schedules) keep turn boundaries: queued. Queued all the same, the reply says why
export function send(p: { target: string; text: string; whenIdle?: boolean; enter?: boolean; agent?: boolean; vars?: boolean; steer?: boolean; soon?: boolean; words?: boolean /* with steer: your reply to a notification's question in words (no menu on screen): typed as its answer */; follow?: Follower /* a bot's: told of its turn's end (botFollow.ts) */ }) {
  const tab = resolveTarget(p.target)
  if (p.enter !== false && tab.draft?.startsWith(HANDOFF)) tabDraft({ tab: tab.id, text: '' }) // X40: given its task (a brief's, a send): the handoff draft is moot
  if (p.vars) p = { ...p, text: varsIn(tab, p.text) } // an action's: its {{branch}}… now, queued or not
  if (p.agent && !tracked(tab)) throw new Error(`${tab.name} isn't an agent: an agent's messages go to agents only (ask the user to run it there)`)
  if (p.agent && !p.whenIdle && rtOf(tab.id).status === 'waiting') throw new Error(`${tab.name} is asking the user something: only they answer it (or send with when_idle)`) // a trusted client's to an agent too (main.ts' agentSend sets agent)
  if (p.enter === false && asleep.has(tab.id)) throw new Error(`${tab.name} is asleep: look at it to wake it, then send again`)
  const woke = wake(tab.id) // running until it's up: what's sent waits for that (below)
  const s = sessions.get(tab.id)
  if ((!s || s.exited) && !(woke && asleep.has(tab.id))) throw new Error(`${tab.name} isn't running`) // still asleep: its workspace's Resume first (resources.ts wake), queued
  const r = rtOf(tab.id)
  if (p.enter === false) {
    if (r.status === 'waiting') throw new Error(`${tab.name} is asking you something: answer it first`) // the text would be keys to its question
    return typeInto(s!, textFor(tab, p.text), false), { tab: tab.id, sent: true } // never asleep here (above)
  }
  const off = !capOver(tab.workspace) && r.status === 'idle' && netHolds(tab) // R373
  if (tracked(tab) && (off || capOver(tab.workspace))) {
    // over its workspace's spend cap (cap.ts): it waits in the queue until you add to the cap or remove it
    queueIn(tab, p.text, p.steer ? 'mine' : p.soon && 'soon')
    followOn(tab, p.follow, p.text, woke)
    save()
    changed()
    return { tab: tab.id, queued: tab.queue!.length, over: !off, offline: off }
  }
  const typing = tracked(tab) && !!halfTyped(tab.id) && r.status !== 'waiting' // R184: half a line of yours in its box: never joined
  const words = p.words && p.steer && r.status === 'waiting' && !r.perm && !s?.ask() // B31: nothing on screen a key would pick
  if ((p.whenIdle && !words) || woke || typing || (p.agent && riskGate.held?.(tab.id))) { // an agent's to a held turn: never past you
    if (!tracked(tab)) throw new Error(`${tab.name} doesn't report when it's done (agents do): send it now`)
    // Send at once (steerable: its agent reads what's typed while it works): typed now, unless it asks something, hit a limit,
    // is waking, or has words of yours in its queue (those go first, in order; Laki's and other agents' there hold nothing,
    // nor does a queue you held with Stop all: what you write since goes, that stays till Resume queue)
    const free = p.steer ? tab.queueHeld || !tab.queue?.some(t => mineIn(tab, t)) : p.soon && !tab.queueHeld && !riskGate.held?.(tab.id) && !tab.queue?.some(t => mineIn(tab, t) || soonIn(tab, t))
    if (free && !woke && joins(tab, r, s)) {
      flyIn(tab, s!, [{ text: p.text, ...(p.steer ? { mine: true as const } : { soon: true as const }), follow: followOn(tab, p.follow), by: p.follow }], false, 'turn') // not woke: its live session
      changed()
      return { tab: tab.id, sent: true, steered: true }
    }
    if (r.status !== 'idle' || r.limit || (tab.queue?.length && !(p.steer && tab.queueHeld)) || typing || (!p.steer && riskGate.held?.(tab.id))) { // a held turn (Risk Hold): only your own message goes on from it
      if (!tab.queue?.length) unheld(tab) // a new queue: not held by an old Stop all
      queueIn(tab, p.text, p.steer ? 'mine' : p.soon && 'soon')
      followOn(tab, p.follow, p.text, woke)
      save()
      changed()
      return { tab: tab.id, queued: tab.queue!.length, ...((p.steer || p.soon || typing) && { why: queueWhy({ typing: halfTyped(tab.id), status: r.status, limit: r.limit, asleep: woke || asleep.has(tab.id), queueHeld: tab.queueHeld, heldWhy: tab.heldWhy, steers: steerable(tab), menu: !!s && screenMenu(s, tab.preset) }) }) }
    }
  }
  // woken ones are running: queued above. A shell's: typed or not, never kept: a command must not run later by surprise
  if (tracked(tab)) flyIn(tab, s!, [{ text: p.text, ...(p.steer ? { mine: true as const } : p.soon && { soon: true as const }), follow: followOn(tab, p.follow), by: p.follow }], r.status !== 'running' && r.status !== 'waiting', words ? 'words' : undefined)
  else typeInto(s!, textFor(tab, p.text)), followOn(tab, p.follow)
  promptTyped(tab, p.text)
  if (tracked(tab)) r.status = 'running'
  changed()
  return { tab: tab.id, sent: true }
}
// X42: two agents in one workspace: a message to one says which files another changed since its own last turn (that
// one's last turn's files, turns.ts' changes, ended after this one's last message), fenced as data, so it reads them
// again before it edits. One agent alone: nothing. ponytail: a turn still at work says nothing yet (its files come
// with its end), and one typed into its terminal by hand isn't a turn of this one's
const lastSent = new Map<string, number>() // a tab's last message typed in by Laki
export const sentTo = (id: string) => lastSent.has(id) // handoff.ts: a tab given its task already takes no draft
export function withSiblings(tab: Tab, text: string, now = Date.now()) {
  if (!tracked(tab) || sendsAlone(text)) return text // a slash command or a ! shell line: never a word added (the next message says it)
  const since = lastSent.get(tab.id)
  lastSent.set(tab.id, now)
  if (since === undefined) return text // its first: it reads the tree as it is
  const others = state.tabs.filter(x => x.workspace === tab.workspace && x.id !== tab.id && x.kind === 'agent' && tracked(x))
  const rows = others.flatMap(x => (c => (c && c.at > since ? c.files.slice(0, 20).map(f => ({ who: x.name, line: `${f.path} (+${f.add} −${f.del})` })) : []))(rtOf(x.id).changes))
  if (!rows.length) return text
  const who = [...new Set(rows.map(r => r.who))].join(', ')
  return `${text}\n\n${untrusted(`Files ${who} (another agent here) changed since your last turn`)}\n${fenced(rows.map(r => r.line).join('\n'))}\nRead them again before you edit them.`
}
// Send at once: its agent reads what's typed while it works (AGENT_CAPS' steer), and the switch is on: its profile's own,
// else Settings' (settings.steer, on unless false)
export const steerable = (tab: Tab) => !!tab.preset && Object.hasOwn(AGENT_CAPS, tab.preset) && AGENT_CAPS[tab.preset as Agent].steer === true && (presetOf(tab)?.steer ?? state.settings?.steer !== false)
// a turn under way that takes yours now: never a tab still starting (woken, running till it's up: nothing typed in its
// session yet and no turn of its own seen), nor one with a menu on screen its hook hasn't said yet
const joins = (tab: Tab, r: Runtime, s?: Session): s is Session =>
  !!s && !s.exited && r.status === 'running' && !r.limit && !halfTyped(tab.id) && steerable(tab) && !screenMenu(s, tab.preset) &&
  (prompted.has(s) || inFlight.has(tab.id) || (r.turnFrom ?? 0) > s.born || !!BUSY[tab.preset!]?.test(s.screenText(15)))
// R165: which of tab.queue are the user's own words (steer), by their text: they go into the running turn as soon as
// they can (joinTurn), as do the soon ones (queueSoon: another agent's, what Laki wrote on your click), none ahead of one
// of yours that waits before it; the rest wait for its end. ponytail: two alike, yours and Laki's, are both yours
const mineIn = (tab: Tab, text: string) => !!tab.queueMine?.includes(text)
const soonIn = (tab: Tab, text: string) => !!tab.queueSoon?.includes(text)
const marksSet = (tab: Tab, mine = tab.queueMine ?? [], soon = tab.queueSoon ?? []) => {
  for (const [k, l] of [['queueMine', mine], ['queueSoon', soon]] as const) {
    const left = [...new Set(l)].filter(t => tab.queue?.includes(t))
    if (left.length) tab[k] = left
    else delete tab[k]
  }
}
function queueIn(tab: Tab, text: string, as?: 'mine' | 'soon' | false) {
  tab.queue = [...(tab.queue ?? []), text]
  marksSet(tab, [...(tab.queueMine ?? []), ...(as === 'mine' ? [text] : [])], [...(tab.queueSoon ?? []), ...(as === 'soon' ? [text] : [])])
}
// yours (and the soon ones) that waited (a permission prompt, a limit, a start), into the turn now under way, in order: as an ask is answered
// (core's turn) and every 2 s (sweepRunning). A /command or ! line of yours keeps the turn's end, and holds yours after it
export function joinTurn(id: string) {
  const tab = state.tabs.find(t => t.id === id)
  const s = sessions.get(id)
  const r = rt.get(id)
  if (!(tab?.queueMine?.length || tab?.queueSoon?.length) || tab.queueHeld || !r || inFlight.has(id) || capOver(tab.workspace) || riskGate.held?.(id) || !joins(tab, r, s)) return
  for (;;) {
    const nth = (at: number) => tab.queue!.slice(0, at).filter(t => t === tab.queue![at]).length
    const i = tab.queue?.findIndex((t, at) => soonIn(tab, t) || (mineIn(tab, t) && !followAt(tab, t, nth(at)))) ?? -1 // R183: yours, never a bot's own of the same words
    if (i < 0 || sendsAlone(tab.queue![i])) return
    const n = nth(i)
    const msgs = fromQueue(tab, tab.queue!.splice(i, 1), n)
    if (!tab.queue!.length) delete tab.queue
    marksSet(tab)
    wsLog({ id: tab.workspace }, `to ${tab.name}: ${msgs[0].mine ? 'your' : 'a'} queued message goes into its turn: ${msgs[0].text.split('\n')[0].slice(0, 120)}`)
    flyIn(tab, s, msgs, false, 'turn')
    changed()
  }
}
// #4: laki send's modes, and the result says which happened: queue (the default: after its turn, now when it's idle),
// steer (into the running turn where its agent reads what's typed while it works: claude's and codex's, unless its
// profile's Send into the running turn is off; else interrupted), interrupt (the turn stopped with Esc, as queueNow's,
// then typed, ahead of its queue). One that asks the user something, is at a limit, asleep or over its spend cap is
// never stopped: send's own rules queue it. A terminal has no turns: now
// soon (R165: laki_send's and laki send's own default): as steer where the agent takes it, else queued: nothing interrupted
export const SEND_MODES = ['queue', 'soon', 'steer', 'interrupt'] as const
export async function sendMode(p: Parameters<typeof send>[0] & Parameters<typeof stopBy>[0], mode: (typeof SEND_MODES)[number]) {
  const tab = resolveTarget(p.target)
  if (!tracked(tab)) return send(p) // its whenIdle as said (--queue, --when-idle): refused, a terminal has no turns
  const r = rtOf(tab.id)
  const s = sessions.get(tab.id)
  const busy = r.status === 'running' && !r.limit && !asleep.has(tab.id) && !!s && !s.exited && !capOver(tab.workspace)
  if (mode === 'queue') return send({ ...p, whenIdle: true })
  const now = p.agent || mode === 'soon' ? { soon: true } : { steer: true } // an agent's is never taken for your words
  if (mode === 'soon' || (!busy && mode === 'steer')) return send({ ...p, whenIdle: true, ...now })
  if (!busy) return send({ ...p, whenIdle: true })
  if (mode === 'steer' && steerable(tab)) return send({ ...p, whenIdle: true, ...now }) // a queue ahead of it: queued after it, as it says
  followInterrupt(tab, p.follow)
  stopTurn(tab.id, `${stopBy(p)}, to send it a message`, { sent: true })
  for (let i = 0; i < 50 && rtOf(tab.id).status === 'running'; i++) await new Promise(ok => setTimeout(ok, 100))
  // its end not seen yet (codex says none on an Esc: sweepRunning's), or it asks something now: queued, it goes as the
  // turn's end is seen, never lost after the Esc
  if (rtOf(tab.id).status !== 'idle') return { ...send({ ...p, whenIdle: true }), interrupted: true }
  return { ...send({ ...p, whenIdle: false }), interrupted: true }
}
// agy's new chat started with no prompt: the first message Laki types carries the note (agentCmd's noteDue), once
export function noteFirst(tab: Tab, text: string) {
  const r = rtOf(tab.id)
  if (!r.noteDue || sendsAlone(text)) return text // a /command or a ! line: never a word before it (the next message has it)
  const note = r.noteDue
  delete r.noteDue
  return memoryFirst(note, text)
}
// an agent with no hooks (agy, grok) says no prompt it took: what Laki types into it stands for its UserPromptSubmit
// (the workspace's title, A1b's goal paused by yours). ponytail: one typed in its terminal by hand isn't seen
function promptTyped(tab: Tab, text: string) {
  if (!tracked(tab) || HOOKED.has(tab.preset!) || tab.preset === 'acp' || rtOf(tab.id).hooked) return
  titleFrom(tab, text)
  checkHooks.prompt?.(tab, text)
}

// R104, R118: a message on its way into an agent's tab (one of its queue, Send all's together, one sent straight to it),
// till its Enter is written. Each as it was given, with the bot's wait it armed (follow; by: who it was for, when it took
// an armed one along), so a session that ends on the way, or Stop all, puts back exactly those. began: it starts a turn,
// not one more for the turn under way. A tab's in order: one of its queue at a time, but two sent straight may overlap
// guard (R165): into a turn under way, or a question's answer in words: a menu that came up since gets no key (menu: it
// did, so it and the ones after it are back in the queue)
type Flying = { text: string; mine?: true; soon?: true; follow?: string; by?: Follower }
type Flight = { msgs: Flying[]; s: Session; began: boolean; guard?: 'turn' | 'words'; note?: string; last?: number; pasted?: true; stopped?: true; menu?: boolean; typed?: string }
const inFlight = new Map<string, Flight[]>()
const landed = (id: string, f: Flight) => {
  const left = inFlight.get(id)?.filter(x => x !== f) ?? []
  if (left.length) inFlight.set(id, left)
  else inFlight.delete(id)
  flyKeep(id)
}
// R177: kept with its tab till its Enter is written, so a daemon that ends in between (a stop, a kill) loses none of it
// and types none twice. ponytail: a kill -9 in the few ms between the Enter and the save of it types that one again
function flyKeep(id: string) {
  const tab = state.tabs.find(t => t.id === id)
  if (!tab) return
  const l = inFlight.get(id)?.map(f => ({ msgs: f.msgs, ...(f.typed && { typed: f.typed }) }))
  if (l) tab.flying = l
  else if (tab.flying) delete tab.flying
  else return
  save()
}
// main.ts, right after ptyAdopt: the last daemon's, first in their queues again, as they were given (undelivered's way)
export function flyBack() {
  for (const tab of state.tabs) {
    const l = tab.flying
    if (!l) continue
    delete tab.flying
    const msgs = l.flatMap(f => f.msgs)
    for (const m of msgs.toReversed()) (tab.queue = [m.text, ...(tab.queue ?? [])]), followBack(tab, m.text, m.follow, m.by)
    marksSet(tab, [...(tab.queueMine ?? []), ...msgs.flatMap(m => (m.mine ? [m.text] : []))], [...(tab.queueSoon ?? []), ...msgs.flatMap(m => (m.soon ? [m.text] : []))])
    const s = sessions.get(tab.id)
    if (s && l[0].typed) leftIn.set(s, { msg: l[0].msgs.length === 1 ? l[0].msgs[0].text : undefined, typed: l[0].typed }) // its terminal lived: the text is in its box, its Enter alone is due
    wsLog({ id: tab.workspace }, `${tab.name}: ${msgs.length > 1 ? `${msgs.length} messages` : 'a message'} on the way as Laki stopped: first in its queue again: ${msgs[0].text.split('\n')[0].slice(0, 120)}`)
    save()
  }
  // an adopted agent known as idle (its state is kept a moment after the queue's) has no turn's end to come: by deliver's
  // rules, at once, but for a line of yours left in its box (R184). The ones that start again: restoreAll's, at their prompt
  for (const { id, queue } of state.tabs) {
    const s = sessions.get(id)
    if (queue?.length && s) setTimeout(() => sessions.get(id) === s && rtOf(id).status === 'idle' && (leftIn.has(s) || !halfBack(id)) && deliver(id), 800)
  }
}
// main.ts' shutdown, before the last save: none gets its Enter now
export function flightsStop() {
  for (const [id, fs] of inFlight) {
    for (const f of fs) f.stopped = true
    flyKeep(id)
  }
}
// R155: the last messages typed into a tab, when, and its last answer by then: laki ask (askWaits.ts askNow) tells its
// question's turn from the one under way as it waited, and one taken out of the queue from one its agent got
const went = new WeakMap<Tab, { f: Flight; at: number; last?: string }[]>()
export const askKey = (text: string) => createHash('sha1').update(agentSaid(text)?.text ?? text).digest('hex').slice(0, 16)
export const wentIn = (tab: Tab, is: (text: string) => boolean, after = 0) => went.get(tab)?.findLast(x => x.at >= after && x.f.msgs.some(m => is(m.text)))
function flyIn(tab: Tab, s: Session, msgs: Flying[], began: boolean, guard?: Flight['guard']) {
  if (began) stopScan(tab, { status: 'running', since: Infinity }) // LIMITS: why its last one was stopped goes
  const f: Flight = { msgs, s, began, guard, note: rtOf(tab.id).noteDue, last: lastSent.get(tab.id) }
  inFlight.set(tab.id, [...(inFlight.get(tab.id) ?? []), f])
  flyKeep(tab.id)
  went.set(tab, [...(went.get(tab) ?? []), { f, at: Date.now(), last: rtOf(tab.id).last }].slice(-20))
  if (tab.asked) tab.asked.went = [...(tab.asked.went ?? []), ...msgs.map(m => ({ k: askKey(m.text), at: Date.now(), last: rtOf(tab.id).last?.slice(0, 4000) }))].slice(-20)
  save()
  void typeInto(s, textFor(tab, noteFirst(tab, withSiblings(tab, msgs.map(m => m.text).join('\n\n')))), true, f).then(ok => ok || undelivered(tab, f))
}
const fromQueue = (tab: Tab, msgs: string[], nth = 0): Flying[] => msgs.map(text => ({ text, ...(mineIn(tab, text) && { mine: true as const }), ...(soonIn(tab, text) && { soon: true as const }), follow: followTyped(tab, text, nth) }))
// now: Send now's, over a half-typed line of yours too (R184): it asked for that
export function deliver(id: string, now = false) {
  const tab = state.tabs.find(t => t.id === id)
  const s = sessions.get(id)
  const r = rt.get(id)
  if (!tab?.queue?.length || tab.queueHeld || !s || s.exited || r?.status !== 'idle' || r.limit || (!now && halfTyped(id)) || capOver(tab.workspace) || inFlight.has(id) || riskGate.held?.(id) || (!now && netHolds(tab))) return false // held: Risk Hold's Keep delivers (turns.ts)
  const msg = tab.queue.shift()!
  if (!tab.queue.length) delete tab.queue
  wsLog({ id: tab.workspace }, `to ${tab.name}: a queued message typed in${tab.queue?.length ? ` (${tab.queue.length} more waiting)` : ''}: ${msg.split('\n')[0].slice(0, 120)}`)
  flyIn(tab, s, fromQueue(tab, [msg]), true)
  marksSet(tab)
  promptTyped(tab, msg)
  r.status = 'running'
  changed()
  return true
}
// R24: its session ended before it was all typed (or Stop all came first): its messages first in the queue again, as they
// were, sent as the tab is up again (Stop all's: at Resume queue). An ended session's others on their way too, in order
function undelivered(tab: Tab, f: Flight) {
  const all = inFlight.get(tab.id) ?? []
  if (!all.includes(f)) return // put back already (stopAll, sessionEnded)
  const back = f.stopped || f.menu || f.s.exited || f.s.killed ? all.filter(x => x.s === f.s) : [f]
  for (const x of back) landed(tab.id, x), f.menu && (x.menu = true) // R165: none after it is typed either: in order, once it's answered
  if (!state.tabs.includes(tab)) return
  went.set(tab, (went.get(tab) ?? []).filter(x => !back.includes(x.f)))
  const msgs = back.flatMap(x => x.msgs)
  for (const m of msgs.toReversed()) (tab.queue = [m.text, ...(tab.queue ?? [])]), followBack(tab, m.text, m.follow, m.by)
  marksSet(tab, [...(tab.queueMine ?? []), ...msgs.flatMap(m => (m.mine ? [m.text] : []))], [...(tab.queueSoon ?? []), ...msgs.flatMap(m => (m.soon ? [m.text] : []))])
  const r = rtOf(tab.id)
  const [first] = back
  const note = back.find(x => x.note)?.note
  if (note) r.noteDue ??= note
  if (first.last === undefined) lastSent.delete(tab.id) // its retry says the siblings' files again
  else lastSent.set(tab.id, first.last)
  const up = sessions.get(tab.id)
  // started again meanwhile (or alive, the write failed): as input's, it goes once it settles (sweepRunning delivers)
  if (f.menu) f.guard === 'words' && r.status === 'running' && (r.status = 'waiting') // its turn goes on, or asks: as it is (an answer in words: send said running)
  else if (!f.stopped && up && !up.exited && !up.killed) r.status = 'running'
  else if (first.began && r.status === 'running') r.status = 'idle' // no turn of its began
  save()
  const why = f.menu ? `a menu came up before its ${f.pasted ? 'Enter' : 'text was typed'}` : f.stopped ? `Stop all came before ${back.some(x => x.pasted) ? 'its Enter: the text is left in the prompt' : 'it was typed'}` : `${up === f.s && !f.s.exited ? "it couldn't be typed" : 'its session ended'} before it was delivered`
  wsLog({ id: tab.workspace }, `${tab.name}: ${msgs.length > 1 ? `${msgs.length} messages were` : 'a message was'} kept in its queue: ${why}: ${msgs[0].text.split('\n')[0].slice(0, 120)}`)
  changed()
}
// core's, as a tab's session ends by itself: before anyone hears of it (a bot waits on the queue then, not on that end)
export const sessionEnded = (tab: Tab, s: Session) => void (f => f && undelivered(tab, f))(inFlight.get(tab.id)?.find(x => x.s === s))

// U8: Stop all agents (⌘K, the menu): each agent turn under way gets its own interrupt key (Esc, as a long turn's Stop
// does), nothing is killed; what was queued for it stays, held (queueHeld) until its Resume queue, and so does what is
// being typed from it with no Enter yet (R104): put back, and one that would start a turn gets no Esc: none began
// M20: count, from a phone, Telegram or Slack: how many you saw running and typed back; stops nothing unless it's that many
export function stopAll(only?: string, count?: number, who = 'you') {
  const tabs = state.tabs.filter(t => t.kind === 'agent' && (!only || t.id === only) && rt.get(t.id)?.status === 'running' && sessions.get(t.id) && !sessions.get(t.id)!.exited)
  if (count !== undefined && count !== tabs.length) throw new Error(`${runningSay(tabs.length)} now, not ${count}: nothing stopped`)
  for (const t of tabs) {
    const fs = inFlight.get(t.id) ?? []
    for (const f of fs) f.stopped = true
    if (fs.length) undelivered(t, fs[0])
    if (t.queue?.length) (t.queueHeld = true), delete t.heldWhy
    if (!fs[0]?.began) stopTurn(t.id, only ? who : `${who}: Stop all agents`)
  }
  if (tabs.length) save(), changed()
  log(`stop all: ${tabs.map(t => t.id).join(', ') || 'none running'}`)
  return { stopped: tabs.map(t => t.id) }
}
export const runningSay = (n: number) => (n ? `${n} turn${n === 1 ? ' is' : 's are'} running in all projects` : 'No turn is running')
export const runningNow = () => state.tabs.filter(t => t.kind === 'agent' && rt.get(t.id)?.status === 'running' && sessions.get(t.id) && !sessions.get(t.id)!.exited).length
const unheld = (tab: Tab) => (delete tab.queueHeld, delete tab.heldWhy)
// C46: a turn that failed (an API error, not a limit, a sign-out or your Esc) with words of yours next in its queue: they
// wait for Resume queue as Stop all's do, not typed over the work it left; another agent's or Laki's go on as before
// (nobody would press Resume). A turn that ends clean lets go of it (yours, or Settings' continue's): the first one goes
export function failHold(tab: Tab, failed: boolean) {
  if (!failed) return tab.heldWhy === 'failed' ? void (unheld(tab), save()) : undefined
  if (tab.queueHeld || !tab.queue?.length || !mineIn(tab, tab.queue[0])) return
  Object.assign(tab, { queueHeld: true, heldWhy: 'failed' })
  save()
}
export function queueResume(target: string) {
  const tab = resolveTarget(target)
  unheld(tab)
  save()
  changed()
  deliver(tab.id)
  return { tab: tab.id, queued: tab.queue?.length ?? 0 }
}

// U8: Quiet, was Do not disturb (state.dnd: until when, the PRs as it began, what ended or asked meanwhile). While on,
// the window notifies nothing (the view's dnd: api.ts notify), no card, no sound, and no phone push goes (phone.ts), but
// an important workspace's ask and laki alert's card; asks still show in Needs you. Yours only (gates.ts: no agent; the
// phone may). As it ends (dndTick, or End now): one notice in Laki's window, the digest, and one notification of its
// counts (tray.ts quietSummary), from what the daemon has; nothing when nothing happened; no model
export const dndOn = () => (state.dnd?.until ?? 0) > Date.now()
const prSnap = () => Object.fromEntries(state.workspaces.filter(w => !w.archived && prs.get(w.id)).map(w => [w.id, `${prs.get(w.id)!.state}:${prs.get(w.id)!.checks ?? ''}`]))
const DND_LOG = 200
export function dndNote(tab: Tab, kind: 'done' | 'wait', text: string) {
  if (!dndOn() || !tracked(tab)) return
  const line = text.split('\n').find(l => l.trim())?.trim().slice(0, 140) ?? ''
  state.dnd!.log = [...state.dnd!.log.filter(x => x.tab !== tab.id || x.kind !== kind), { kind, tab: tab.id, text: line }].slice(-DND_LOG) // a tab's last of each
}
export function dndSet(o: { minutes?: unknown; until?: unknown; off?: unknown; seen?: unknown; on?: unknown }) {
  if (o.seen) return delete state.digest, save(), changed(), { seen: true }
  if (o.off) return dndEnd()
  const until = o.on === true ? Date.now() + 7 * 864e5 - 60_000 : typeof o.until === 'number' ? o.until : Date.now() + Math.max(1, Math.min(24 * 60, Number(o.minutes) || Number(state.settings?.quietMinutes) || 60)) * 60_000 // none: Settings › Notifications' default // on: until it's off (laki quiet on: macOS Focus's Shortcuts automation); ponytail: a week, the most a Quiet takes
  if (!(until > Date.now()) || until > Date.now() + 7 * 864e5) throw new Error('until when? 30 minutes, an hour, or a time in the next week')
  state.dnd = { since: state.dnd?.since ?? Date.now(), until, ...(o.on === true && { open: true }), prs: state.dnd?.prs ?? prSnap(), log: state.dnd?.log ?? [] }
  save()
  changed()
  return { until, ...(o.on === true && { open: true }) }
}
// what happened meanwhile: the tabs that wait still (their ask's first line), the turns that ended (their answer's), the
// PRs that moved
export function dndDigest(d: NonNullable<State['dnd']>): DigestRow[] {
  const wsName = (id: string) => state.workspaces.find(w => w.id === id)?.name ?? id
  const at = (id: string) => (t => t && { ws: t.workspace, tab: t.id, name: `${wsName(t.workspace)} · ${t.name}` })(state.tabs.find(t => t.id === id))
  const said = new Map(d.log.filter(x => x.kind === 'wait').map(x => [x.tab, x.text])) // its last ask's words; one that waited before it began has none
  const waits = state.tabs.filter(t => tracked(t) && rt.get(t.id)?.status === 'waiting').map(t => ({ kind: 'wait' as const, ...at(t.id)!, text: said.get(t.id) ?? '' }))
  const done = d.log.filter(x => x.kind === 'done').flatMap(x => (a => (a ? [{ kind: 'done' as const, ...a, text: x.text }] : []))(at(x.tab)))
  const moved = state.workspaces.flatMap(w => {
    const pr = prs.get(w.id)
    const now = pr && `${pr.state}:${pr.checks ?? ''}`
    if (!pr || w.archived || now === d.prs[w.id]) return []
    return [{ kind: 'pr' as const, ws: w.id, name: `#${pr.number} · ${w.name ?? w.id}`, text: pr.state === 'MERGED' ? 'merged' : pr.state === 'CLOSED' ? 'closed' : pr.checks === 'pass' ? 'checks pass' : pr.checks === 'fail' ? 'checks fail' : d.prs[w.id] ? 'checks running' : 'opened' }]
  })
  return [...waits, ...done, ...moved]
}
// it ends: the digest is kept (state.digest, the view's) until you close its card in Laki's window (dndSet { seen })
export function dndEnd() {
  const d = state.dnd
  if (!d) return { ended: false }
  delete state.dnd
  const rows = dndDigest(d)
  if (rows.length) state.digest = { since: d.since, until: Date.now(), rows } // nothing happened: no new card or notification (an earlier one, not closed yet, stays)
  save()
  changed()
  return { ended: true, lines: rows.map(r => `${r.kind === 'wait' ? 'Waits' : r.kind === 'done' ? 'Finished' : 'PR'}: ${r.name}${r.text ? `: ${r.text}` : ''}`) }
}
export const dndTick = () => void (state.dnd && !dndOn() && dndEnd())

export function clearQueue(target: string) {
  const tab = resolveTarget(target)
  const was = tab.queue ?? []
  delete tab.queue
  delete tab.queueMine, delete tab.queueSoon
  followQueue(tab, was, [])
  unheld(tab)
  save()
  changed()
}

// the queue as the user left it (edited, reordered, some removed: the pane's strip); `was`, the list it started from:
// a delivery or another edit meanwhile refuses it. Blank ones go; none left is a clear
// places: each message's place in was, when the strip says (two alike, one taken out: which); C49: several for one merged
export function queueSet(p: { tab: string; queue: unknown; was: unknown; places?: unknown }) {
  const tab = resolveTarget(String(p.tab ?? ''))
  const list = (v: unknown) => (Array.isArray(v) && v.every(x => typeof x === 'string') ? (v as string[]) : null)
  const next = list(p.queue)
  const was = list(p.was)
  if (!next || !was) throw new Error('queue and was: lists of messages')
  if (JSON.stringify(was) !== JSON.stringify(tab.queue ?? [])) throw new Error('changed since you opened it')
  const q = next.filter(t => t.trim())
  if (q.length && !tracked(tab)) throw new Error(`${tab.name} doesn't report when it's done (agents do): send it now`)
  const from = q.length === next.length && Array.isArray(p.places) ? p.places.map(x => (Array.isArray(x) ? x.map(Number) : Number(x))) : undefined
  const still = (is: typeof mineIn) => placesOk(was, q, from) ? q.filter((_, j) => [from[j]].flat().every(i => is(tab, was[i]))) /* C49: a merged one is yours when each part was */ : queueMap(was, q, from).flatMap((j, i) => (j >= 0 && is(tab, was[i]) ? [q[j]] : [])) // an edited or moved one of yours is still yours
  const [mine, soon] = [still(mineIn), still(soonIn)]
  if (q.length) tab.queue = q
  else delete tab.queue
  marksSet(tab, mine, soon)
  if (!q.length) unheld(tab)
  followQueue(tab, was, q, from)
  save()
  changed()
  return { queue: q }
}

// the first queued one now: the turn under way stopped (Esc, as a workflow's timeout does), then delivered
export async function queueNow(target: string, who = 'you') {
  const tab = resolveTarget(String(target ?? ''))
  if (!tab.queue?.length) throw new Error(`nothing is queued for ${tab.name}`)
  const r = rtOf(tab.id)
  if (r.status === 'waiting') throw new Error(`${tab.name} is asking you something: answer it first`) // Esc would answer it
  if (r.limit) throw new Error(`${tab.name} is at its plan limit: it goes as that resets`)
  if (riskGate.held?.(tab.id)) throw new Error(`${tab.name}'s last turn is held (Risk Hold): keep it or undo it first`)
  // asleep, or a restart's not started yet: woken, the first one goes as it settles (sweepRunning delivers)
  if (asleep.has(tab.id)) {
    if (!wake(tab.id)) throw new Error(`${tab.name} can't be woken: open it`)
    return { tab: tab.id, sent: true, queued: tab.queue.length }
  }
  if (sessions.get(tab.id)?.exited) throw new Error(`${tab.name} has ended: ⏎ in it starts it again, and its queue goes then`)
  if (r.status === 'running') {
    stopTurn(tab.id, `${who}, to send it a queued message now`, { sent: true })
    for (let i = 0; i < 50 && rtOf(tab.id).status === 'running'; i++) await new Promise(ok => setTimeout(ok, 100))
    if (rtOf(tab.id).status !== 'idle') throw new Error(`${tab.name} didn't stop: try again, or wait for its turn to end`)
  }
  if (!deliver(tab.id, true)) throw new Error(`${tab.name} isn't ready for it: try again in a moment`)
  halfDone(tab.id) // its Enter sent that too
  return { tab: tab.id, sent: true, queued: tab.queue?.length ?? 0 }
}

// Send all: every queued one into the turn under way, together, as one message (its agent reads what's typed while it
// works: steerable's claude and codex); the turn goes on, nothing is stopped. Each bot's follow of one is armed: this
// turn's end tells it. Not typed in (its session ended, Stop all): each first in the queue again, as it was
export function queueSendAll(target: string) {
  const tab = resolveTarget(String(target ?? ''))
  const msgs = tab.queue ?? []
  if (!msgs.length) throw new Error(`nothing is queued for ${tab.name}`)
  if (!steerable(tab)) throw new Error(`${tab.name} doesn't take messages while it works: Stop and send stops its turn`)
  if (msgs.some(sendsAlone)) throw new Error(`a /command or ! line is queued for ${tab.name}: it goes on its own as the turn ends (Stop and send stops the turn)`) // joined into one message it would be words
  const r = rtOf(tab.id)
  const s = sessions.get(tab.id)
  if (r.status === 'waiting') throw new Error(`${tab.name} is asking you something: answer it first`)
  if (r.limit) throw new Error(`${tab.name} is at its plan limit: its queue goes as that resets`)
  if (riskGate.held?.(tab.id)) throw new Error(`${tab.name}'s last turn is held (Risk Hold): keep it or undo it first`)
  if (tab.queueHeld) throw new Error(`${tab.heldWhy === 'failed' ? `${tab.name}'s queue waits since its last turn failed` : `Stop all held ${tab.name}'s queue`}: Resume queue sends it`)
  if (capOver(tab.workspace)) throw new Error(`${tab.name}'s workspace is over its spend cap: its queue waits for more`)
  if (r.status !== 'running' || asleep.has(tab.id) || !s || s.exited || inFlight.has(tab.id)) throw new Error(`${tab.name} isn't working on a turn: its queue goes on its own`)
  if (screenMenu(s, tab.preset)) throw new Error(`${tab.name} is asking you something: answer it first`)
  const all = fromQueue(tab, msgs)
  delete tab.queue
  delete tab.queueMine, delete tab.queueSoon
  wsLog({ id: tab.workspace }, `to ${tab.name}: ${msgs.length} queued message${msgs.length === 1 ? '' : 's'} sent into its turn: ${msgs[0].split('\n')[0].slice(0, 120)}`)
  flyIn(tab, s, all, false, 'turn')
  changed()
  return { tab: tab.id, sent: msgs.length }
}

// ---------- usage limits (Claude's StopFailure, codex's screen): continue after the reset

// late: ms since it was said (R187: a turn's end heard hours later): its time is read as of then
export function checkLimit(tab: Tab, text: string, late = 0) {
  const s = sessions.get(tab.id)
  const r = rtOf(tab.id)
  const now = new Date(clock() - late) // the rig's LAKI_NOW too
  let t = limitReset(text, now)
  // codex, grok, agy, opencode: a notice at the bottom of its screen, below the one handled already
  if (!t && tab.preset !== 'claude' && s && (t = limitReset(s.screenText(8, r.seen), now))) r.seen = s.lineCount()
  // a time gone by: "9am" at noon is tomorrow's, but "3pm" read at 15:00:01 has just reset
  if (t && t <= now) t = now.getTime() - t.getTime() < 5 * 60e3 ? now : new Date(new Date(t).setDate(t.getDate() + 1)) // the next day's same time: 23 or 25 hours on a DST night
  if (!t) return
  if (late > 60_000 && t.getTime() <= clock()) return void (r.limit = clock()) // it has reset meanwhile: goes on in a minute (watchLimits), on no other account
  // limit.hit once per limit: a turn's end clears r.limit first, and "in 2 hours" read again is the same one
  const key = `${tab.id}:${tab.account ?? ''}` // by account: the one it fell back to may reset at the same time
  const fresh = Math.abs((limitSent.get(key) ?? 0) - t.getTime()) > 60_000
  if (fresh) widgetEvent('limit.hit', { agent: tab.preset, until: t.getTime() }, tab.workspace, tab)
  limitSent.set(key, t.getTime())
  r.limit = t.getTime()
  if (fresh) setTimeout(() => fallback(tab, t!.getTime()), Number(process.env.LAKI_FALLBACK_MS) || 1000) // tests' shorter; after the turn's end is told (a workflow pauses on it, and goes on at the next one)
}
const limitSent = new Map<string, number>() // ponytail: a closed tab's stays (a number each)

// Auto fallback (settings.limitFallback, Settings › Agents & profiles): a claude or codex tab at its plan limit restarts
// on the next of its agent's accounts in your order that isn't at a limit itself or paused (limitFallbackPaused) (its
// chat resumes there: accounts share chats) and goes on with "continue", instead of waiting for the reset. An account a
// tab hit the limit on is skipped until that resets; with every one at its limit, it tries again as the first of them
// resets. One that can't switch says why as its last line (the tab's, Needs you's card), the same line replaced once a
// switch works. ponytail: an account's limit as Laki's tabs met it, not the plan limits' own numbers
const accountAt = new Map<string, number>() // agent:account → when its limit resets
export const fallbackPaused = (id: string) => (x => Array.isArray(x) && x.includes(id))(state.settings?.limitFallbackPaused)
export function fallback(tab: Tab, until: number, now = Date.now()): string | undefined {
  const agent = tab.preset
  const r = rt.get(tab.id)
  if (!isAccountAgent(agent) || !r?.limit || !state.tabs.includes(tab)) return // gone on already, or closed
  const here = accountFor(tab, presetOf(tab)?.account)!
  accountAt.set(`${agent}:${here}`, until)
  const order = (x => (Array.isArray(x) ? x.filter((id): id is string => typeof id === 'string') : []))(state.settings?.limitFallback?.[agent])
  if (!order.length) return // off
  const name = (id: string) => accounts().find(a => a.id === id)?.name ?? 'Default'
  const stays = (why: string) => {
    rtOf(tab.id).last = `At its plan limit on ${name(here)}${r.limit! > 1 ? ` until ${hhmm(r.limit!)}` : ''}, and it doesn't switch: ${why}.`
    wsLog({ id: tab.workspace }, `${tab.name}: at its plan limit on ${name(here)}; no switch: ${why}`), changed()
  }
  const w = findWs(tab.workspace)
  if (w.host) return void stays(w.codespace !== undefined ? "a codespace doesn't switch accounts" : "a workspace on an SSH host doesn't switch accounts")
  if (neverSwitch(agent, here)) return void stays('it is set to Never switch (Settings › Agents & profiles)') // R379
  const ids = accountIds(agent)
  // the ones after this one first, then from the top: a tab on the 2nd goes on on the 3rd, the 1st after the last
  const from = order.indexOf(here)
  const others = [...order.slice(from + 1), ...order.slice(0, Math.max(from, 0))].filter(id => id !== here && ids.includes(id) && !neverSwitch(agent, id))
  const open = others.filter(id => !fallbackPaused(id))
  const next = open.find(id => !((accountAt.get(`${agent}:${id}`) ?? 0) > now))
  if (!next) {
    if (!others.length) return void stays(order.some(id => id !== here && ids.includes(id)) ? 'the others are set to Never switch' : 'no other account in the fallback order')
    if (!open.length) return void stays(`the other${others.length > 1 ? 's are' : ' is'} paused`)
    const soon = Math.min(...open.map(id => accountAt.get(`${agent}:${id}`) ?? Infinity))
    if (soon < until) setTimeout(() => fallback(tab, until), soon - now + 1000) // another frees first: on there then
    return void stays(`${open.length > 1 ? 'every other account is' : `${name(open[0])} is`} at its limit too${soon < until ? ` (${open.length > 1 ? 'the first' : 'it'} frees at ${hhmm(soon)})` : ''}`)
  }
  try {
    tabAccount({ tab: tab.id, account: next })
  } catch (e) {
    return void stays(`the switch to ${name(next)} failed (${(e as Error).message})`)
  }
  rtOf(tab.id).limit = undefined
  rtOf(tab.id).last = `At its plan limit on ${name(here)}: it goes on on ${name(next)}.`
  wsLog({ id: tab.workspace }, `${tab.name}: at its plan limit on ${name(here)}; goes on on ${name(next)}`)
  const s = sessions.get(tab.id)
  if (s) whenPrompt(s, () => (goOn(tab, s), changed()))
  changed()
  return next
}

// its turn goes on after a plan limit: continue typed; over a spend cap, or with its queue held (Stop all), nothing is
// typed for it: first in its queue instead, sent as the cap is raised or the queue resumed (deliver)
function goOn(tab: Tab, s: Session) {
  if (!tab.queueHeld && !capOver(tab.workspace)) return void typeInto(s, 'continue'), void (rtOf(tab.id).status = 'running')
  if (tab.queue?.[0] === 'continue') return
  followAhead(tab, 'continue')
  tab.queue = ['continue', ...(tab.queue ?? [])]
  save()
  wsLog({ id: tab.workspace }, `${tab.name}: past its plan limit; continue waits first in its queue: ${tab.queueHeld ? 'you held it' : 'over the spend cap'}`)
}

export const RESUME_AFTER = 60_000

export function watchLimits(now = Date.now()) {
  for (const [id, r] of rt) {
    if (!r.limit || now < r.limit + RESUME_AFTER) continue
    r.limit = undefined
    const s = sessions.get(id)
    const tab = state.tabs.find(t => t.id === id)
    if (tab && s && !s.exited && r.status === 'idle' && !/continuing automatically/i.test(s.screenText(8))) goOn(tab, s)
    changed()
  }
}
