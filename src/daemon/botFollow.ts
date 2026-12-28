// R56, R57: a bot waits on an agent's tab for the end of the turn its message starts, however that message got there (its
// send, a new tab's prompt, a reused tab's): Tab.follows, one a message, kept in state.json. 'queued' while the message
// waits in the tab's queue (the agent asleep, at work, at a limit, over a cap): an end meanwhile isn't its turn's.
// 'armed' from the moment it's typed (queue.ts): the next end is. 'told' once that end is in the bot's queue of events
// (bots.ts), gone once the bot has read it. A message you take out of the queue: the bot is told, its wait over.
// bots.ts sets the hooks as it's wired; nothing here reads another module's binding as it loads (load-order.test).
import { createHash, randomUUID } from 'node:crypto'
import { saidIds } from '../shared/fence.ts'
import { nthOf, orderOf, queueMap } from '../shared/queueMap.ts'
import type { BotFollow, SetupFail, Tab, Workspace } from '../shared/types.ts'
import { cutOffHook } from './cutOff.ts'
import { state } from './core.ts'
import { save } from './stateSave.ts'

export type Follower = { bot: string; name: string; thread?: string } // thread: the side thread its message came from (none: its main chat)
export type FollowEnd = 'done' | 'working' // done: nothing more comes of it; working: told, still waited on
const FOLLOWS_MAX = 20 // a tab's: the oldest go
// bots.ts': tell: an event for who waits on this tab; on: a bot waits on it, or it's in a workspace one started
export const followHooks: { tell?: (tab: Tab, what: string, quoted: string | undefined, end: FollowEnd, only?: string[]) => void; left?: (ws: Workspace, tab: Tab, how: 'archived' | 'deleted', to: { bot: string; thread?: string; lost: string[] }) => void /* R183 */; on?: (tab: Tab) => boolean; setup?: (ws: Workspace, f: SetupFail) => void /* A128: its setup script failed */; taken?: (out: string[], back: string[]) => void /* R342: agents' messages out of a queue (their ids: mailbox.ts), and put back */; over?: (tab: Tab, how: 'gone' | 'stopped') => void /* U169: its work's end in a bot's steps (botSteps.ts) */ } = {}
const keyOf = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 12)

// a bot's message on its way: queued as text in the tab's queue (woke: the tab was asleep), or typed now (no text). Two
// alike there are told apart by their order (nth, 0 left out; R63): nth, else the last of them, just put in
export function followOn(tab: Tab, by: Follower | undefined, text?: string, woke = false, nth = Math.max(0, (tab.queue ?? []).filter(t => t === text).length - 1)) {
  if (!by) return
  const id = randomUUID().slice(0, 8)
  const same = (f: BotFollow) => f.bot === by.bot && f.thread === by.thread && f.state === 'armed'
  // one into a turn it waits on already (steer), or typed over one that never ended: one end tells both
  const old = text === undefined ? tab.follows?.find(same) : undefined
  if (old) old.at = Date.now()
  else tab.follows = [...(tab.follows ?? []), { id, ...by, state: text === undefined ? ('armed' as const) : ('queued' as const), ...(text !== undefined && { msg: keyOf(text), ...(nth && { nth }) }), ...(woke && { woke: true as const }), at: Date.now() }].slice(-FOLLOWS_MAX)
  save()
  return old ? undefined : id
}
// A185: a wait your Stop dropped, on again: queued while its message still is, else its turn is on or over the next end
export function followAgain(tab: Tab, f: BotFollow) {
  const { msg, nth, woke, ...on } = f
  const queued = f.state === 'queued' && tab.queue?.some(t => keyOf(t) === msg)
  tab.follows = [...(tab.follows ?? []), queued ? f : { ...on, state: 'armed' as const, at: Date.now() }].slice(-FOLLOWS_MAX)
}
// a new tab's prompt: in its queue (its start waits: a setup script, a cap), or its first turn already
export const followNew = (tab: Tab, by: Follower | undefined, prompt?: string) => void (prompt && followOn(tab, by, tab.queue?.[0] !== undefined && tab.queue[0].endsWith(prompt) ? tab.queue[0] : undefined, false, 0))
// deliver types it: its turn starts now, and the id of the wait it armed (queue.ts' flight keeps it); back: it never got
// there (its session ended, Stop all), so that one waits again, its message the first of those alike; by: one that took
// an armed wait along (or whose own is over by now) gets one of its own
// nth: which of those alike went (R183: yours, out of a bot's own words)
export const followAt = (tab: Tab, text: string, nth: number) => !!tab.follows?.some(x => x.state === 'queued' && x.msg === keyOf(text) && (x.nth ?? 0) === nth)
export function followTyped(tab: Tab, text: string, nth = 0) {
  const same = tab.follows?.filter(x => x.state === 'queued' && x.msg === keyOf(text)) ?? []
  const f = same.find(x => (x.nth ?? 0) === nth) // none: that one of them was yours, the bot's is another
  for (const x of same) if (x.nth && x.nth > nth) x.nth > 1 ? x.nth-- : delete x.nth
  if (f) (f.state = 'armed'), delete f.woke
  if (same.length) save()
  return f?.id
}
// one put in front of the queue (Laki's own continue at a limit's reset): those alike behind it are one further on
export function followAhead(tab: Tab, text: string) {
  for (const x of tab.follows ?? []) if (x.state === 'queued' && x.msg === keyOf(text)) x.nth = (x.nth ?? 0) + 1
}
export function followBack(tab: Tab, text: string, id?: string, by?: Follower) {
  followAhead(tab, text)
  const f = id ? tab.follows?.find(x => x.id === id && x.state === 'armed') : undefined
  if (f) (f.state = 'queued'), (f.msg = keyOf(text)), delete f.nth, save()
  else if (by) followOn(tab, by, text, false, 0)
}
// the queue as you left it: a message edited or moved is the same one; one taken out is told to its bot (queueMap; from:
// each one's old place, as the strip says)
export function followQueue(tab: Tab, was: readonly string[], now: readonly string[], from?: readonly (number | number[])[]) {
  const gone: BotFollow[] = []
  const to = queueMap(was, now, from)
  const [had, has] = [was.flatMap(saidIds), now.flatMap(saidIds)] // R342: an edited one, its head gone too, is still the same (to)
  const [out, back] = [was.flatMap((t, i) => (to[i] < 0 ? saidIds(t) : [])).filter(id => !has.includes(id)), has.filter(id => !had.includes(id))]
  if (out.length + back.length) followHooks.taken?.(out, back)
  for (const f of tab.follows ?? []) {
    if (f.state !== 'queued') continue
    const j = to[nthOf(was, t => keyOf(t) === f.msg, f.nth)] ?? -1
    if (j < 0) {
      gone.push(f)
      continue
    }
    f.msg = keyOf(now[j])
    f.nth = orderOf(now, j)
    if (!f.nth) delete f.nth
  }
  if (gone.length) followHooks.tell?.(tab, 'your queued message was removed by the user before its agent got it', undefined, 'done', gone.map(f => f.id))
}
const drop = (tab: Tab, is: (f: BotFollow) => boolean) => {
  const left = tab.follows?.filter(f => !is(f)) ?? []
  if (left.length === (tab.follows?.length ?? 0)) return
  if (left.length) tab.follows = left
  else delete tab.follows
  save()
}
// the bot read them (bots.ts, its wake answered), or its wait is over some other way
export const followsRead = (ids: readonly string[]) => void (ids.length && state.tabs.forEach(t => drop(t, f => ids.includes(f.id))))
export const followsOff = (bot: string, tab?: string, thread?: string) => void state.tabs.forEach(t => (!tab || t.id === tab) && drop(t, f => f.bot === bot && (!thread || f.thread === thread)))
// its own Esc before its next message (laki_send's interrupt): the turn it stops is told to nobody
const ownEsc = new Map<string, { bot: string; at: number }>()
export const followInterrupt = (tab: Tab, by?: Follower) => void (by && (ownEsc.set(tab.id, { bot: by.bot, at: Date.now() }), drop(tab, f => f.bot === by.bot && f.state === 'armed')))
// the tab closed, or its turn stopped (Esc, ⌃C), while a bot waits on it
const waits = (tab: Tab) => !!tab.follows?.some(f => f.state !== 'told')
export function followGone(tab: Tab, at: string | undefined) {
  followHooks.over?.(tab, 'gone')
  if (!waits(tab) && at !== 'running' && at !== 'waiting') return
  for (const f of tab.follows ?? []) if (f.state === 'queued') f.state = 'armed' // W60: its queue goes with it: nothing more to come
  followHooks.tell?.(tab, 'was closed (its tab) before it finished', undefined, 'done')
}
// A103: why Laki itself stops a tab (a spend cap: cap.ts), said once in place of your Esc, its turn still waited on; no
// words: forgotten (a turn starts: bots.ts botsWire), and after 15 s
const whys = new Map<string, { words: string; at: number }>()
export const followWhy = (tab: string, words?: string) => void (words ? whys.set(tab, { words, at: Date.now() }) : whys.delete(tab))
export function followStopped(tab?: Tab) {
  if (!tab) return
  cutOffHook.stopped?.(tab) // R303
  followHooks.over?.(tab, 'stopped')
  const late = Date.now() - 15_000
  const own = (e => (e && e.at > late ? e.bot : undefined))(ownEsc.get(tab.id))
  const why = whys.get(tab.id)
  ownEsc.delete(tab.id), whys.delete(tab.id)
  if (own) { // R183: the other bots that wait on that turn hear it, not the answer to its next message
    const them = tab.follows?.filter(f => f.state === 'armed' && f.bot !== own).map(f => f.id) ?? []
    return void (them.length && followHooks.tell?.(tab, 'was stopped by another bot, for a message of its own, before it finished', undefined, 'done', them))
  }
  if (why && why.at > late) followHooks.tell?.(tab, why.words, undefined, 'working')
  else followHooks.tell?.(tab, 'was stopped (Esc) before it finished', undefined, 'done')
}
// R183: its workspace archived or deleted: each bot that still waits on one of its tabs hears it, with what of its never
// went; then nothing of them waits there any more (a restore starts its agents again, with no one's old words)
export function followsLeft(ws: Workspace, how: 'archived' | 'deleted') {
  for (const tab of state.tabs) {
    if (tab.workspace !== ws.id || tab.kind !== 'agent') continue
    const by = new Map<string, { bot: string; thread?: string; lost: string[] }>()
    for (const f of tab.follows ?? []) {
      if (f.state === 'told') continue
      const k = `${f.bot} ${f.thread ?? ''}`
      const x = by.get(k) ?? { bot: f.bot, ...(f.thread && { thread: f.thread }), lost: [] }
      by.set(k, x)
      const text = f.state === 'queued' ? tab.queue?.filter(t => keyOf(t) === f.msg)[f.nth ?? 0] : undefined
      if (text) x.lost.push(text.trim().split('\n')[0].slice(0, 200))
    }
    for (const x of by.values()) followHooks.left?.(ws, tab, how, x)
    for (const k of ['queue', 'queueMine', 'queueSoon', 'queueHeld', 'heldWhy', 'flying', 'follows', 'asked', 'wants'] as const) delete tab[k]
  }
}
