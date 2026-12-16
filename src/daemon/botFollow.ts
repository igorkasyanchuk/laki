// R56, R57: a bot waits on an agent's tab for the end of the turn its message starts, however that message got there (its
// send, a new tab's prompt, a reused tab's): Tab.follows, one a message, kept in state.json. 'queued' while the message
// waits in the tab's queue (the agent asleep, at work, at a limit, over a cap): an end meanwhile isn't its turn's.
// 'armed' from the moment it's typed (queue.ts): the next end is. 'told' once that end is in the bot's queue of events
// (bots.ts), gone once the bot has read it. A message you take out of the queue: the bot is told, its wait over.
// bots.ts sets the hooks as it's wired; nothing here reads another module's binding as it loads (load-order.test).
import { createHash, randomUUID } from 'node:crypto'
import type { BotFollow, Tab } from '../shared/types.ts'
import { state } from './core.ts'
import { save } from './stateSave.ts'

export type Follower = { bot: string; name: string; thread?: string } // thread: the side thread its message came from (none: its main chat)
export type FollowEnd = 'done' | 'working' // done: nothing more comes of it; working: told, still waited on
const FOLLOWS_MAX = 20 // a tab's: the oldest go
// bots.ts': tell: an event for who waits on this tab; on: a bot waits on it, or it's in a workspace one started
export const followHooks: { tell?: (tab: Tab, what: string, quoted: string | undefined, end: FollowEnd, only?: string[]) => void; on?: (tab: Tab) => boolean } = {}
const keyOf = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 12)

// a bot's message on its way: queued as text in the tab's queue (woke: the tab was asleep), or typed now (no text)
export function followOn(tab: Tab, by: Follower | undefined, text?: string, woke = false) {
  if (!by) return
  const same = (f: BotFollow) => f.bot === by.bot && f.thread === by.thread && f.state === 'armed'
  // one into a turn it waits on already (steer), or typed over one that never ended: one end tells both
  const old = text === undefined ? tab.follows?.find(same) : undefined
  if (old) old.at = Date.now()
  else tab.follows = [...(tab.follows ?? []), { id: randomUUID().slice(0, 8), ...by, state: text === undefined ? ('armed' as const) : ('queued' as const), ...(text !== undefined && { msg: keyOf(text) }), ...(woke && { woke: true as const }), at: Date.now() }].slice(-FOLLOWS_MAX)
  save()
}
// a new tab's prompt: in its queue (its start waits: a setup script, a cap), or its first turn already
export const followNew = (tab: Tab, by: Follower | undefined, prompt?: string) => void (prompt && followOn(tab, by, tab.queue?.[0] !== undefined && tab.queue[0].endsWith(prompt) ? tab.queue[0] : undefined))
// deliver typed it: its turn starts now; back: it never got there (its session ended), so it waits again
export function followTyped(tab: Tab, text: string) {
  const f = tab.follows?.find(x => x.state === 'queued' && x.msg === keyOf(text))
  if (f) (f.state = 'armed'), delete f.woke, save()
}
export function followBack(tab: Tab, text: string) {
  const f = tab.follows?.find(x => x.state === 'armed' && x.msg === keyOf(text))
  if (f) (f.state = 'queued'), save()
}
// the queue as you left it: a message edited is the same one; one taken out is told to its bot
export function followQueue(tab: Tab, was: readonly string[], now: readonly string[]) {
  const gone: BotFollow[] = []
  for (const f of tab.follows ?? []) {
    if (f.state !== 'queued' || now.some(t => keyOf(t) === f.msg)) continue
    const i = was.findIndex(t => keyOf(t) === f.msg)
    if (i >= 0 && was.length === now.length && !was.includes(now[i])) f.msg = keyOf(now[i])
    else gone.push(f)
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
export const followsOff = (bot: string, tab?: string) => void state.tabs.forEach(t => (!tab || t.id === tab) && drop(t, f => f.bot === bot))
// its own Esc before its next message (laki_send's interrupt): the turn it stops is told to nobody
const ownEsc = new Map<string, number>()
export const followInterrupt = (tab: Tab, by?: Follower) => void (by && (ownEsc.set(tab.id, Date.now()), drop(tab, f => f.bot === by.bot && f.state === 'armed')))
// the tab closed, or its turn stopped (Esc, ⌃C), while a bot waits on it
const waits = (tab: Tab) => !!tab.follows?.some(f => f.state !== 'told')
export const followGone = (tab: Tab, at: string | undefined) => void ((waits(tab) || at === 'running' || at === 'waiting') && followHooks.tell?.(tab, 'was closed (its tab) before it finished', undefined, 'done'))
export function followStopped(tab?: Tab) {
  const own = tab && Date.now() - (ownEsc.get(tab.id) ?? 0) < 15_000
  if (tab) ownEsc.delete(tab.id)
  if (tab && !own) followHooks.tell?.(tab, 'was stopped (Esc) before it finished', undefined, 'done')
}
