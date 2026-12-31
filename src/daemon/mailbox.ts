// A66: agents' mail and a workspace's shared facts. Mail: each message one agent sends another (main.ts send, signed
// as S63's with its id and what it answers) kept here too, for laki_inbox: the caller tab's, unread first, read as it's
// listed; a reply (laki_inbox's re) answers one the caller got, to its sender. A78: the newest MAIL_MAX in all, kept in
// <data>/mail.json (0600, writeAtomic; DATA_SECRETS: never in a backup), each redacted and MAIL_TEXT at most, so a
// reply by re works after a restart; a removed workspace's go with it (core's dropWs: mailDrop); the window reads a
// workspace's (mailList: Info's Team mail). Shared: a workspace's small board of
// facts its agents read and write (laki_shared), <data>/shared/<ws>.json (0600): KEYS keys, SHARED_MAX bytes, each
// key's value, author and time; version moves with every change, and a set or rm given an older version is refused.
// S67: in Laki's data folder, not the storage folder: that one is its agent's to write (a sandboxed one's too), where an
// author of "you" would pass as the user's; core's dropWs removes it with the workspace. W55: a bot task's board, the
// same in all of it, <data>/shared/~<bot>~<thread, '' its main chat>.json (no workspace's id starts with ~): shared by the
// bot and the workspaces it started from that thread (taskOf: the daemon's fromBot or keptBy, never the caller's word)
import { randomBytes } from 'node:crypto'
import { closeSync, constants, existsSync, mkdirSync, openSync, readdirSync, readSync, renameSync, rmSync } from 'node:fs'
import { fenced, oneLine, untrusted } from '../shared/fence.ts'
import { readJson } from '../shared/conn.ts'
import { redact } from './share.ts'
import { join } from 'node:path'
import type { Msg, Tab, Workspace } from '../shared/types.ts'
import { writeAtomic } from '../shared/conn.ts'
import { agentTab, broadcast, changed, findWs, log, state, storageOf } from './core.ts'
import { dir } from './dir.ts'
import { limitOf } from './botHold.ts'
import { botHears, botReport, taskThread } from './bots.ts'
import { boardsOf, botIn, followOf } from '../shared/botLive.ts'
import { dayOf } from './share.ts'
import { hidden } from './phone.ts'

const MAIL_MAX = 500
const MAIL_TEXT = 64 << 10
const mailFile = () => join(dir, 'mail.json')
let box: Msg[] | undefined
// the kept mail, read once (one not a list, or a message not one: left out)
const mail = () => (box ??= (l => (Array.isArray(l) ? l.filter(m => m && typeof m.id === 'string' && typeof m.to === 'string' && typeof m.text === 'string') : []))(readJson<Msg[]>(mailFile())))
function mailSave() {
  try {
    writeAtomic(mailFile(), JSON.stringify(mail()), 0o600)
  } catch (e) {
    log(`mail: not kept (${(e as Error).message})`)
  }
}
const cut = (t: string) => (Buffer.byteLength(t) > MAIL_TEXT ? `${Buffer.from(t).subarray(0, MAIL_TEXT).toString('utf8').replace(/\uFFFD$/, '')}\n[cut at 64 KB]` : t)
// a message on its way (an agent's send): its id, re checked (one the sender got, else refused); keep() once it went
export function mailPut(to: string, by: Tab, text: string, re?: unknown) {
  if (re !== undefined && !mail().some(m => m.id === re && m.to === by.id)) throw new Error(`re: ${String(re)} isn't a message you got (laki_inbox lists them)`)
  const ws = state.tabs.find(t => t.id === to)?.workspace
  const m: Msg = { id: `m${randomBytes(4).toString('hex')}`, to, from: by.id, fromName: by.alias ? `@${by.alias}` : by.name, ...(typeof re === 'string' && { re }), text: cut(redact(text)), at: Date.now(), ...(ws && { ws }), ...(by.workspace && { fromWs: by.workspace }) }
  return { id: m.id, keep: () => (mail().push(m), mail().splice(0, Math.max(0, mail().length - MAIL_MAX)), mailSave(), told([m])) }
}
const told = (l: readonly Msg[]) => new Set(l.flatMap(m => [m.ws, m.fromWs])).forEach(w => w && broadcast({ ev: 'mail', ws: w })) // Info's Team mail loads it again
// R342: messages the user took out of a tab's queue before they were typed in (botFollow.ts followQueue): no new mail of
// its agent's; back: put back there (Undo)
export function mailTaken(out: readonly string[], back: readonly string[]) {
  const l = mail().filter(m => (m.gone ? back : out).includes(m.id))
  for (const m of l) if (m.gone) delete m.gone
    else m.gone = true
  if (l.length) mailSave(), told(l)
}
// A78: a removed workspace's mail, to it or from it, gone with it (core's dropWs)
export function mailDrop(ws: string) {
  const was = mail().length
  box = mail().filter(m => m.ws !== ws && m.fromWs !== ws)
  if (box.length !== was) mailSave()
}
// A78: the window's Info › Team mail: a workspace's, to or from its tabs, newest first, 100 at most; Recording mode's
// private workspace none (the window veils it anyway; a remote page's call is recorded)
export function mailList(p: { ws?: unknown }) {
  const w = findWs(String(p.ws ?? ''))
  if (state.settings?.recording && (w.private || state.projects.find(x => x.id === w.project)?.private)) return { messages: [] }
  const name = (id?: string) => state.tabs.find(t => t.id === id)?.name
  return { messages: mail().filter(m => m.ws === w.id || m.fromWs === w.id).slice(-100).reverse().map(({ read: _, ...m }) => ({ ...m, toName: name(m.to) ?? 'a closed tab' })) }
}
// laki_inbox: the caller tab's mail. The unread, oldest first, PAGE of them and PAGE_TEXT at most (one at least), and only
// those marked read, so nothing is lost to a long answer: more says how many wait (A289). all: the PAGE newest, before: the
// ones older than that message (one cancelled in its queue only there, and by show, saying so: R342). show: one it got,
// marked read; id: the same for a reply, its sender
const PAGE = 20
const PAGE_TEXT = 32 << 10
export function inbox(p: { from?: unknown; id?: unknown; show?: unknown; all?: unknown; before?: unknown }) {
  const me = agentTab(p.from)
  if (!me) throw new Error('an inbox is an agent tab’s: call it from one')
  const mine = mail().filter(m => m.to === me.id)
  const at = (id: unknown) => (i => (i < 0 ? (() => { throw new Error(`no message ${String(id)} of yours`) })() : i))(mine.findIndex(m => m.id === id))
  if (p.id !== undefined) return { msg: mine[at(p.id)] }
  const end = p.before === undefined ? mine.length : at(p.before)
  const back = p.show === undefined && (p.all === true || p.before !== undefined)
  const all = p.show !== undefined ? [mine[at(p.show)]] : back ? mine.slice(0, end) : mine.filter(m => !m.read && !m.gone)
  const list: Msg[] = []
  let size = 0
  for (const m of back ? all.toReversed() : all) {
    size += Buffer.byteLength(m.text)
    if (list.length && (list.length >= PAGE || size > PAGE_TEXT)) break
    list.push(m)
  }
  if (back) list.reverse()
  for (const m of list) m.read = true
  if (list.length) mailSave()
  const more = all.length - list.length
  return { messages: list.map(({ read: _, gone, ...m }) => ({ ...m, ...(gone && { cancelled: 'taken out of your queue before it was sent: not to be done' }) })), total: mine.length, ...(more && { more }) }
}

const KEYS = 64
const SHARED_MAX = 64 << 10
const MARKS = 1 << 10 // Laki's own marks over that (A335: quietAt, told, a hid a key): a full board with them still reads
type Board = { version: number; keys: Record<string, { value: string; by: string; at: number; ws?: string /* W55: a task board's: its author's workspace */; tab?: string /* A334: who wrote it, the daemon's own word: a tab, bot:<id>; none: you */; v?: number /* the version it was written at */; hid?: true /* A335: a private workspace's, deleted since */ }>; quietAt?: number /* A335: no workspace on it and not read since */; told?: number /* its bot was, that it goes */ }
const boardFile = (ws: string) => join(dir, 'shared', `${ws}.json`)
// a board's text: SHARED_MAX bytes and MARKS at most (a bigger one is none), never through a link (none). R148: there but not read now:
// refused, so a set or rm never writes one fact over all it holds
function capped(file: string): string | undefined {
  let fd: number | undefined
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const buf = Buffer.alloc(SHARED_MAX + MARKS + 1)
    const n = readSync(fd, buf, 0, buf.length, 0)
    return n > SHARED_MAX + MARKS ? undefined : buf.toString('utf8', 0, n)
  } catch (e) {
    if (['ENOENT', 'ENOTDIR', 'ELOOP'].includes((e as NodeJS.ErrnoException).code ?? '')) return undefined
    throw new Error("the board can't be read now: try again")
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}
function parsed(text?: string): Board {
  try {
    const b = JSON.parse(text ?? '')
    return b && typeof b.version === 'number' && b.keys && typeof b.keys === 'object' ? b : { version: 0, keys: {} }
  } catch {
    return { version: 0, keys: {} }
  }
}
const put = (file: string, text: string) => (mkdirSync(join(file, '..'), { recursive: true, mode: 0o700 }), writeAtomic(file, text, 0o600))
function boardOf(ws: Workspace): Board {
  const file = boardFile(ws.id)
  if (existsSync(file) || !ws.storage) return parsed(capped(file))
  // one from before S67, in its storage folder: moved here once; who wrote "you" there can't be told (its agent could)
  const old = join(ws.storage, '.laki-shared.json')
  const b = parsed(capped(old))
  if (!b.version) return b
  for (const v of Object.values(b.keys)) if (v && typeof v === 'object' && v.by === 'you') v.by = 'unknown'
  try {
    put(file, JSON.stringify(b))
    rmSync(old, { force: true })
  } catch (e) {
    log(`shared ${ws.id}: not moved (${(e as Error).message})`)
  }
  return b
}
const KEY = /^[\w.:/-]{1,64}$/
const keyOk = (key: string) => { if (!KEY.test(key)) throw new Error('key: letters, digits and . _ : / - (64 at most)') }
// A79: one fact as it is now (wakeOn.ts' shared:<key>)
export function factOf(w: Workspace, key: string) {
  keyOk(key)
  const f = boardOf(w).keys[key]
  return f && typeof f.value === 'string' ? f : undefined
}
// W55: whose task board a call means: an agent's by its workspace's followOf (A114: one you gave a bot is its task's, while given), a bot's by the chat its turn is in; the
// user's (the bot's Workspaces tab) says which (task)
const taskKey = (bot: string, thread = '') => `~${bot}~${thread}`
// an agent's: its workspace's (A115: wakeOn.ts' task:<key> too)
export function taskIn(ws: Workspace): { bot: string; thread?: string } {
  if (hidden(ws)) throw new Error('no task board while Recording mode hides this workspace')
  const at = followOf(ws)
  if (!at) throw new Error("this workspace isn't part of a bot's task: scope ws is its own board")
  const b = botThere(at)
  if (!botIn(b, ws.project)) throw new Error("this workspace isn't in its bot's projects any more, nor part of that task") // S86
  return { bot: at.id, ...(at.thread && { thread: at.thread }) }
}
function botThere(at: { id: string; thread?: string }) {
  const b = state.bots?.find(x => x.id === at.id)
  if (!b || (at.thread && !b.threads?.some(t => t.id === at.thread))) throw new Error(b ? "that task's thread is gone, and its board with it" : at.id ? 'its bot is gone, and its board with it' : "whose task board? scope task is for a bot's agents and the bot (yours: its Workspaces tab)")
  return b
}
// one fact of a task's board as it is now: none one a workspace Recording mode hides set (as laki_shared list)
export function taskFact(at: { bot: string; thread?: string }, key: string) {
  keyOk(key)
  botThere({ id: at.bot, thread: at.thread })
  const f = parsed(capped(boardFile(taskKey(at.bot, at.thread)))).keys[key] as (Board['keys'][string] & { ws?: string }) | undefined
  return f && typeof f.value === 'string' && !unseen(f) ? f : undefined
}
// Recording mode: a private workspace's facts are none to the others, one deleted since too (hid)
const unseen = (f?: { ws?: string; hid?: true }) => !!f?.ws && (hidden(state.workspaces.find(x => x.id === f.ws)) || (!!f.hid && !!state.settings?.recording))
function taskOf(p: { from?: unknown; ws?: unknown; task?: unknown; byBot?: unknown; byChat?: unknown }) {
  if (p.ws !== undefined) throw new Error('scope task takes no ws: the board is the bot task’s your own workspace is part of')
  const tab = agentTab(p.from)
  if (tab && p.task === undefined) return (t => ({ key: taskKey(t.bot, t.thread), ws: tab.workspace }))(taskIn(findWs(tab.workspace)))
  const said = p.task as { bot?: unknown; thread?: unknown } | undefined
  if ((tab || p.byBot) && said !== undefined) throw new Error("which task is yours is Laki's to say: call it without one")
  const at = p.byBot ? { id: String(p.byBot), thread: taskThread(String(p.byBot), p.byChat) } : { id: String(said?.bot ?? ''), thread: said?.thread ? String(said.thread) : undefined }
  botThere(at)
  return { key: taskKey(at.id, at.thread), ws: undefined }
}
export const taskFacts = (bot: string, thread: string) => parsed(capped(boardFile(taskKey(bot, thread)))).keys // A192: kept with its thread's chat
// a task board gone: with its bot (no thread given: all of it), its thread, or its days (boardsTidy)
export function taskDrop(bot: string, thread?: string) {
  const at = join(dir, 'shared')
  for (const f of existsSync(at) ? readdirSync(at) : [])
    if (thread === undefined ? f.startsWith(taskKey(bot)) : f === `${taskKey(bot, thread)}.json`) {
      rmSync(join(at, f), { force: true })
      for (const k of reads.keys()) if (`${k.split('\n')[1]}.json` === f) reads.delete(k) // the next one of that name starts at version 0
    }
}
// A335: a task's board outlives its workspaces: with none left on it and no get, set or list by its bot since, its bot is
// told after QUIET days (the keys' names) and it goes LAST days later; a read starts the days again, a workspace that
// joins stops them. Past BOARDS_MAX a bot's quietest go the same way. A bot that
// can't hear (off, paused, resting, over its spend, at its plan's limit): both wait, and one told long past (it was
// that, or this Mac was off) is told again, never gone at once
const DAY = 86400e3
const QUIET = 27 * DAY
const LAST = 3 * DAY
const BOARDS_MAX = 50
const live = (bot: string, thread: string) => boardsOf(bot, state.workspaces).includes(thread)
const boardsHere = (bot: string) => (at => (existsSync(at) ? readdirSync(at) : []).filter(f => f.startsWith(taskKey(bot)) && f.endsWith('.json')).map(f => f.slice(taskKey(bot).length, -5)))(join(dir, 'shared'))
const until = (b: Board) => (b.told ?? (b.quietAt ?? Date.now()) + QUIET) + LAST
// a workspace deleted (core's dropWs): the days begin on a board it was the last of; its facts, were it private, stay hidden
// from the others while Recording mode is on (its own mark is gone with it), on every task's board: a bot it was taken back
// from has some too
export function taskLeft(ws: Workspace) {
  const secret = ws.private || state.projects.find(p => p.id === ws.project)?.private
  const its = [ws.fromBot, ws.keptBy].flatMap(f => (f ? [taskKey(f.id, f.thread)] : []))
  const at = join(dir, 'shared')
  const all = secret && existsSync(at) ? readdirSync(at).filter(f => f.startsWith('~') && f.endsWith('.json')).map(f => f.slice(0, -5)) : []
  for (const key of new Set([...its, ...all])) {
    const [bot, thread] = key.slice(1).split('~', 2) as [string, string]
    const last = its.includes(key) && !live(bot, thread)
    const file = boardFile(key)
    try {
      const b = parsed(capped(file))
      if (!Object.keys(b.keys).length) {
        if (last) taskDrop(bot, thread)
        continue
      }
      const hide = secret ? Object.values(b.keys).filter(k => k.ws === ws.id) : []
      for (const k of hide) k.hid = true
      if (last) (b.quietAt = Date.now()), delete b.told
      if (last || hide.length) put(file, JSON.stringify(b))
    } catch (e) {
      log(`shared ${key}: ${(e as Error).message}`)
    }
  }
}
export function boardsTidy(now = Date.now()) {
  if (state.settings?.bots !== true) return
  for (const bot of state.bots ?? []) {
    if (!botHears(bot) || limitOf(bot)) continue
    const all = boardsHere(bot.id)
    let empty = 0
    const quiet: { thread: string; file: string; b: Board }[] = []
    for (const thread of all)
      try {
        const file = boardFile(taskKey(bot.id, thread))
        const b = parsed(capped(file))
        if (live(bot.id, thread)) {
          if (b.quietAt !== undefined) delete b.quietAt, delete b.told, put(file, JSON.stringify(b))
        } else if (Object.keys(b.keys).length) {
          if (b.quietAt === undefined) (b.quietAt = now), put(file, JSON.stringify(b))
          quiet.push({ thread, file, b })
        } else if (b.version) empty++, taskDrop(bot.id, thread) // its last fact removed: no board, and none of BOARDS_MAX
      } catch (e) {
        log(`shared ${taskKey(bot.id, thread)}: ${(e as Error).message}`)
      }
    quiet.sort((x, y) => x.b.quietAt! - y.b.quietAt!)
    quiet.forEach(({ thread, file, b }, i) => {
      try {
        if (now - b.quietAt! < QUIET && i >= all.length - empty - BOARDS_MAX) return void (b.told !== undefined && (delete b.told, put(file, JSON.stringify(b)))) // told as one too many, and there's room again
        if (b.told !== undefined && now - b.told < LAST + DAY) return void (now - b.told >= LAST && (taskDrop(bot.id, thread), broadcast({ ev: 'shared', ws: taskKey(bot.id, thread) })))
        const names = Object.entries(b.keys).filter(([, f]) => !unseen(f)).map(([k]) => k)
        const shut = !!thread && !bot.threads?.some(t => t.id === thread && !t.archived) // its main chat hears of it then (botReport), whose own board a read there is
        const what = `The board of facts of ${!thread ? 'your main chat' : shut ? 'that thread' : 'this thread'} has no workspace left and wasn't read for a while: it's deleted on ${dayOf(now + LAST)}. Its keys: ${names.slice(0, 20).join(', ')}${names.length > 20 ? ` and ${names.length - 20} more` : ''}. ${shut ? "This chat can't read it: tell the user if one still matters (your Workspaces tab shows them)." : 'Read it (laki_shared, op list, scope task) to keep it 30 days more, or let it go.'}`
        ;(b.told = now), put(file, JSON.stringify(b)) // kept first: one the disk doesn't take is never told again each hour
        if (!botReport(bot.id, what, undefined, thread || undefined)) delete b.told, put(file, JSON.stringify(b))
      } catch (e) {
        log(`shared ${taskKey(bot.id, thread)}: ${(e as Error).message}`) // the tidies after this one go on
      }
    })
  }
}
// Clear, on the bot's page: yours alone; kept in memory for the toast's Undo
const cleared = new Map<string, Board>()
// A191: a deleted bot's boards, into its kept folder (away) and back
export function taskBoards(bot: string, kept: string, away: boolean) {
  const at = join(dir, 'shared')
  const [from, to] = away ? [at, kept] : [kept, at]
  const files = existsSync(from) ? readdirSync(from).filter(f => f.startsWith(taskKey(bot)) && f.endsWith('.json')) : []
  if (files.length) mkdirSync(to, { recursive: true, mode: 0o700 })
  for (const f of files) renameSync(join(from, f), join(to, f))
}

// A334: an agent never writes over a fact of another's (yours too) it doesn't know: it set it itself, or read the board
// (list) or that key (get) since, or names the board's version, or says replace. What each read, in memory: after a restart
// one reads again. ponytail: a key a line, never tidied before READS
const reads = new Map<string, number>()
const READS = 20_000
const readKey = (who: string, board: string, key = '') => `${who}\n${board}\n${key}`
const noteRead = (who: string | undefined, board: string, v: number, key?: string) => void (who && (reads.size > READS && reads.clear(), reads.set(readKey(who, board, key), v)))
const knows = (who: string, board: string, key: string, f: { tab?: string; v?: number }) => f.tab === who || [readKey(who, board), readKey(who, board, key)].some(k => (reads.get(k) ?? -1) >= (f.v ?? 0))
const authorGone = (f: { tab?: string }) => !!f.tab && (f.tab.startsWith('bot:') ? !state.bots?.some(b => `bot:${b.id}` === f.tab) : !state.tabs.some(t => t.id === f.tab))
const agoWords = (at: number) => (m => (m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`))(Math.floor((Date.now() - at) / 60_000))
// laki_shared: get, set, rm or list a workspace's facts (its own, or a worker's it started: rpcGates' own reads), or
// (scope task) its bot task's
export function shared(p: { from?: unknown; ws?: unknown; scope?: unknown; task?: unknown /* the window's alone */; byChat?: unknown /* as byBot */; op?: unknown; key?: unknown; value?: unknown; version?: unknown; replace?: unknown; ifFree?: unknown; byBot?: unknown /* main.ts' own word: a bot's call */ }) {
  if (p.scope !== undefined && p.scope !== 'ws' && p.scope !== 'task') throw new Error('scope: ws or task')
  const t = p.scope === 'task' ? taskOf(p) : undefined
  const w = t ? undefined : findWs(String(p.ws ?? ''))
  if (w && !storageOf(w)) throw new Error('a shared board is for a workspace on this Mac')
  const ws = t?.key ?? w!.id
  const file = boardFile(ws)
  const b = w ? boardOf(w) : parsed(capped(file))
  const seen = (f?: { ws?: string; hid?: true }) => !unseen(f)
  const key = typeof p.key === 'string' ? p.key.trim() : ''
  const toAgent = agentTab(p.from) && { toAgent: true as const } // F76: laki shared fences what an agent reads (tools.ts factsSaid)
  const who = agentTab(p.from)?.id ?? (typeof p.byBot === 'string' && p.byBot ? `bot:${p.byBot}` : undefined) // none: you, never held
  const plain = ({ tab: _t, v: _v, hid: _h, ...f }: Board['keys'][string]) => f
  if (t && (p.op === 'boards' || p.op === 'clear' || p.op === 'unclear')) { // A335: the bot's page: its boards with no workspace, Clear and its Undo
    if (who) throw new Error('op: get, set, rm or list')
    const { bot, thread = '' } = p.task as { bot: string; thread?: string }
    if (p.op === 'boards') return { boards: boardsHere(bot).filter(x => !live(bot, x)) }
    if (p.op === 'clear') cleared.set(ws, b), taskDrop(bot, thread)
    else {
      const was = cleared.get(ws)
      if (!was || existsSync(file)) throw new Error(was ? 'this board has new facts since: the cleared ones stay gone' : "Laki restarted since: the cleared facts can't come back")
      put(file, JSON.stringify(was)), cleared.delete(ws)
    }
    broadcast({ ev: 'shared', ws })
    return { ok: true }
  }
  const alone = !!t && !!Object.keys(b.keys).length && !live(...(ws.slice(1).split('~', 2) as [string, string]))
  if (alone && who) (b.quietAt = Date.now()), delete b.told, put(file, JSON.stringify(b)), broadcast({ ev: 'shared', ws })
  if (p.op === 'list') return noteRead(who, ws, b.version), { version: b.version, ...toAgent, ...(alone && { until: until(b) }), keys: Object.entries(b.keys).filter(([, v]) => seen(v)).map(([k, v]) => ({ key: k, ...plain(v) })) }
  keyOk(key)
  const had = Object.hasOwn(b.keys, key) ? b.keys[key] : undefined
  if (p.op === 'get') return noteRead(who, ws, b.version, key), { version: b.version, ...toAgent, key, ...((had && seen(had) && plain(had)) || { value: null }) }
  if (p.op !== 'set' && p.op !== 'rm') throw new Error('op: get, set, rm or list')
  if (p.version !== undefined && p.version !== b.version) throw new Error(`stale: the board is at version ${b.version} now (get it again, then set)`)
  const by = agentTab(p.from)?.name ?? (typeof p.byBot === 'string' && p.byBot ? `bot ${state.bots?.find(b => b.id === p.byBot)?.name ?? p.byBot}` : 'you') // S67: 'you' only for the user's own call
  const secret = !!had && !seen(had) && had.tab !== who // another's, in a workspace Recording mode hides
  if (p.op === 'set' && p.ifFree === true && had) {
    if (secret) return { version: b.version, key, taken: { by: 'a private workspace' } }
    noteRead(who, ws, b.version, key) // it has it now
    return { version: b.version, ...toAgent, key, taken: { ...plain(had), ...(who && had.tab === who && { mine: true as const }), ...(authorGone(had) && { gone: true as const }) } }
  }
  if (who && had && p.replace !== true && (secret /* never shown to it, whatever it read */ || (p.version === undefined && !knows(who, ws, key, had)))) {
    if (secret) throw new Error(`${key} is a private workspace's fact: replace it only if you must (replace)`)
    const value = had.value.length > 500 ? `${had.value.slice(0, 500)}…` : had.value
    throw new Error(`${key} is ${had.by === 'you' ? "the user's" : `${oneLine(had.by, 80)}'s`}, set ${agoWords(had.at)}${authorGone(had) ? ' (that agent is gone now)' : ''}: ${p.op === 'rm' ? 'not removed' : 'not changed'}. Read it (get), then ${p.op} again, or say replace. ${untrusted('It says')}\n${fenced(value)}`)
  }
  b.version++
  if (p.op === 'rm') delete b.keys[key]
  else {
    if (typeof p.value !== 'string') throw new Error('value: text (JSON as text, if you like)')
    if (!b.keys[key] && Object.keys(b.keys).length >= KEYS) throw new Error(`${KEYS} keys at most: rm one first`)
    b.keys[key] = { value: p.value, by, at: Date.now(), v: b.version, ...(who && { tab: who }), ...(t?.ws && { ws: t.ws }) }
  }
  const text = JSON.stringify(b)
  if (p.op === 'set' && Buffer.byteLength(text) > SHARED_MAX) throw new Error('the board is full: 64 KB at most (rm some)')
  put(file, text)
  broadcast({ ev: 'shared', ws }) // Info's Shared facts load it again
  changed() // A72: viewTick moves: laki mcp's laki://ws/<id>/shared subscribers look again
  return { ok: true, version: b.version }
}
