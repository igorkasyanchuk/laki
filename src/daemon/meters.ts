// claude's and codex's transcripts, read as they grow: a tab's context and usage meters, and today's spend. core.ts
// imports it, and its users import it directly.

import { now as clock } from '../shared/clock.ts' // the day sums' today: the rig's LAKI_NOW too
import { hash } from 'node:crypto'
import { closeSync, createReadStream, existsSync, type FSWatcher, openSync, readdirSync, readFileSync, readSync, realpathSync, rmSync, statSync, watch } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { planDone } from '../shared/todos.ts'
import { spenderOf } from '../shared/botLive.ts'
import { EFFORTS, type ChatHit, type ChatSkip, type Goal, HOME_ACCOUNT, type Parts, type PR, type PrCost, type Tab, type TabView, type Today, type UsageWindow, type Workspace } from '../shared/types.ts'
import { partsTokens, partsAdd, priceOf } from '../shared/prices.ts'
import { accountNamed, homeDir } from './accounts.ts'
import { type StepOut, stepOut } from './stepOut.ts'
import { cursorPct } from '../shared/cursorHook.ts'
import { broadcast, changed, chatFile, findWs, keptChat, keptOnly, log, openPath, presetOf, rtOf, sessions, state, wsLog } from './core.ts'
import { type SkillLoad, ymd } from '../shared/skillAudit.ts'
import { type Outcome, scoreDays, scoresOf } from '../shared/scores.ts'
import { type Spend, type SpendEntry, spendBreakdown, spendEntries, timeBreakdown, type TimeSpent } from '../shared/spend.ts'
import { dir, inRig } from './dir.ts'
import { lastAt, lastKept } from './reply.ts'
import { type BgRead, bgOf, type BgTask, type ByModel, chatOf, dayOf, type Kid, kidOf, daysRows, guessOf, isOld, type McpCall, type Meter, meterCost, meterNew, meterOf, num, type Owns, type Row, rowCost, rowGuess, rowTokens, partsMax, piDir, type Said, sansThoughts, transcriptOf, type UseRec, redact } from './share.ts'
export type { McpCall }
import { claudeWindows } from './usage.ts'
import { acpChat } from './acp.ts'
import { agentDays, agentDaysTidy } from './agentUsage.ts'
import { wsDir } from './sparse.ts'
import { warmedOf } from './warmCompact.ts'

// ---------- transcripts: a claude or codex tab's (share.ts' transcriptOf), read as it grows, by shared tabs and the meters

export type Tail = { file?: string; looked?: number; for?: string; since?: number; pos?: number; kept?: true; skipped?: true /* C42: its start was past SHARE_READ: left out */ } // kept: file is Laki's copy (storage.ts' chatFile) // for: the chat it looked for, since when
const SHARE_READ = Number(process.env.LAKI_SHARE_READ) || 32 << 20 // (tests: less) a transcript's most read at once: a longer one starts there (ponytail: its start is left out)
// what was written to the tab's transcript since t's last read, whole lines only (the last may be half written); ''
// nothing new; undefined none (another agent, a host's, not found yet, empty); fresh: it's read from its start again
// (this chat's file found, or written anew)
export function tailOf(tab: Tab, t: Tail, fresh: (was?: true) => void): string | undefined { // was: the file before was Laki's copy
  const agent = tab.preset
  if ((agent !== 'claude' && agent !== 'codex' && agent !== 'pi') || !tab.resumeId || state.workspaces.find(w => w.id === tab.workspace)?.host) return
  // a chat's looked for again every 10 s at most (codex's: a walk of every session, here on the daemon's thread), every 2
  // minutes once it's been missing for one (a chat gone, another account's folder): a new chat's is written at its first
  // turn, whose end looks again at once (meterRead's look)
  const now = Date.now()
  if (t.for !== tab.resumeId) (t.for = tab.resumeId), (t.since = now), (t.looked = 0)
  const ours = (f?: string): f is string => !!f && (f.endsWith(`${tab.resumeId}.jsonl`) || (tab.kept === tab.resumeId && f === keptChat(state.workspaces.find(w => w.id === tab.workspace), tab.id))) // its own, or Laki's copy of it
  if (t.file && !existsSync(t.file)) (t.file = undefined), (t.looked = 0) // gone (an agent deleted its old chat): looked for at once, Laki's copy if it kept one
  if ((!ours(t.file) || t.kept) && now - (t.looked ?? 0) > (now - t.since! < 60000 ? 10000 : 120000)) {
    t.looked = now
    const c = agent === 'pi' ? piChat(tab) : chatFile(tab) // reading a copy: the agent's own may come back (a restore's)
    if (c?.file !== t.file || !ours(t.file)) {
      const was = t.kept
      ;(t.file = c?.file), (t.kept = c?.kept), (t.pos = 0), fresh(was)
    }
  }
  const file = t.file
  if (!ours(file)) return void (t.file = undefined) // another chat's: none until this one's is found
  return readOn(file, t, fresh)
}
// what a file has past t.pos, whole lines only (the last may be half written); '' nothing new; undefined empty or gone;
// fresh: it's read from its start again (written anew)
function readOn(file: string, t: { pos?: number; m?: Meter; skipped?: true }, fresh: () => void): string | undefined {
  const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0
  if (!size) return
  t.pos ??= 0
  if (!t.pos) delete t.skipped
  if (size < t.pos) (t.pos = 0), delete t.skipped, fresh() // written anew
  if (size - t.pos > SHARE_READ) (t.pos = size - SHARE_READ), (t.skipped = true), t.m && (t.m.cut = true) // the line it lands in is cut off: JSON.parse skips it
  if (size === t.pos) return ''
  const buf = Buffer.allocUnsafe(size - t.pos)
  const fd = openSync(file, 'r')
  let got = 0
  try {
    got = readSync(fd, buf, 0, buf.length, t.pos)
  } finally {
    closeSync(fd)
  }
  const view = buf.subarray(0, got)
  const cut = view.lastIndexOf(10) + 1
  t.pos += cut
  return view.subarray(0, cut).toString('utf8')
}

// A5: the Reader told as a chat it reads grows (the chat event, its tab's id; 250 ms apart at most) instead of asking
// every 1.5 s: the transcript chatRead last read watched (fs.watch; a /clear's new one once it's read again: the
// Reader does as the tab's status moves), an ACP tab's as acp.ts adds, the background output shown (bgOutput) the same.
// R22: a codex chat's subagents at work, their rollouts too ('<tab> kid <file>': its own write, not the chat's, tells; one
// that ends, unwatched). A watch per tab a window read, closed as its tab goes (statusGone) or at the next read after
const watched = new Map<string, { file: string; w: FSWatcher }>() // by the tab's id; its shown output's: '<tab> bg'
const told = new Set<string>()
export const chatTold = (tab: string) => void (told.has(tab) || (told.add(tab), setTimeout(() => (told.delete(tab), broadcast({ ev: 'chat', tab })), 250).unref()))
const unwatch = (tab: string) => { for (const [k, x] of watched) if (k.split(' ')[0] === tab) x.w.close(), watched.delete(k) }
function watchOn(key: string, tab: string, file: string | undefined, then = () => chatTold(tab)) {
  const had = watched.get(key)
  if (had?.file === file) return
  had?.w.close()
  watched.delete(key)
  if (!file) return
  try {
    const w = watch(file, { persistent: false }, then)
    w.on('error', () => (w.close(), watched.delete(key)))
    watched.set(key, { file, w })
  } catch {} // gone meanwhile: the next read watches what's there
}
// Reader view: a claude or codex tab's chat as what was said (share.ts' chatOf), read on as it grows; v moves with it
// (the renderer asks again as it's told, A5, with the v it has: the same, no said back); none: no transcript (another agent, a
// host's, not written yet). ponytail: the newest 400 sent whole at each change
// bg: what a claude chat runs in the background now (share.ts bgOf: the chips over the Reader's box). past: the tab's
// earlier chats (a /clear, codex's /new: its session changed), each ending in a New session line; chat: the one read now
type Reader = Tail & { said: Said[]; v: number; bg: BgRead; calls: Map<string, McpCall>; ids: Map<string, number>; past?: Said[]; chat?: string; old?: true; at?: number /* last read */ } // old: past is Laki's copy of a chat the agent deleted (keptOnly)
const readers = new Map<string, Reader>()
// R138: a parsed chat goes READER_IDLE after its last read (its tab at rest), and the one read longest ago past READERS; the
// next read parses its file again, its v past the last one (readerV). Kept: one with what its file, or a page on screen,
// can't get back (a chat before this one's, a shown card, MCP calls). Its file stays watched: a window may show it still
const READERS = 8
const READER_IDLE = Number(process.env.LAKI_READER_IDLE_MS) || 10 * 60_000 // tests: shorter
const readerV = new Map<string, number>()
export function readersOld(all: Map<string, Pick<Reader, 'at' | 'past' | 'calls' | 'said'>>, now: number, rests: (tab: string) => boolean, idle = READER_IDLE): string[] {
  const may = [...all].filter(([, r]) => !r.past && !r.calls.size && !r.said.some(x => x.shown)).sort(([, a], [, b]) => (a.at ?? 0) - (b.at ?? 0))
  const gone = may.filter(([id, r]) => now - (r.at ?? 0) > idle && rests(id)).map(([id]) => id)
  return [...gone, ...may.map(([id]) => id).filter(id => !gone.includes(id)).slice(0, Math.max(0, all.size - gone.length - READERS))]
}
const bgNew = (): BgRead => ({ bg: new Map(), wait: new Map() })
const bgDone = (): BgRead => ({ ...bgNew(), done: { n: 0, last: [] } })
// U123: with tail: true, a chat that grew since the reader's v comes as what changed: said from the window's [tail] on
// (the lines before it as they were). Kept per tab and shape of read (limit, thoughts): each line's hash as last sent, and
// for the last TAIL_VS versions the first line changed since. A version not among them, a chat that shrank or started
// over: the whole window. ponytail: every line of the window hashed at each change (as it was written out whole before)
type Sent = { sig: string[]; cut: number; v: number; since: Map<number, number> }
const sents = new Map<string, Map<string, Sent>>()
const TAIL_VS = 32
export function tailSince(was: Sent | undefined, v: number, all: Said[], cut: number, had?: number): { sent: Sent; tail?: number } {
  const sig = all.slice(cut).map(x => hash('sha1', JSON.stringify(x), 'base64'))
  const goes = was && cut >= was.cut && v >= was.v && was.cut + was.sig.length >= cut // the window moved on, or stood
  const since = new Map<number, number>()
  if (goes) {
    let same = 0
    while (same < sig.length && sig[same] === was.sig[same + cut - was.cut]) same++
    for (const [u, at] of [...was.since].slice(1 - TAIL_VS)) since.set(u, Math.min(at, cut + same))
  }
  const at = had === undefined ? undefined : since.get(had)
  since.delete(v), since.set(v, all.length) // the newest last
  return { sent: { sig, cut, v, since }, ...(at !== undefined && at > cut && { tail: at - cut }) }
}
// what chatRead sends of a chat's lines, and what it notes for the next read
function windowed(p: { tab: string; v?: number; think?: boolean; tail?: boolean }, v: number, all: Said[], n: number): { said: Said[]; tail?: number; earlier?: number } {
  const cut = Math.max(0, all.length - n)
  const earlier = cut > 0 && { earlier: cut }
  if (p.tail !== true) return { said: all.slice(cut), ...earlier }
  const mine = sents.get(p.tab) ?? (sents.set(p.tab, new Map()), sents.get(p.tab)!)
  const key = `${n} ${p.think === true}`
  const { sent, tail } = tailSince(mine.get(key), v, all, cut, p.v)
  mine.delete(key), mine.set(key, sent) // ponytail: 3 shapes a tab, the oldest goes (its next read is whole)
  if (mine.size > 3) mine.delete(mine.keys().next().value!)
  return { said: all.slice(cut + (tail ?? 0)), ...(tail !== undefined && { tail }), ...earlier }
}
// limit: the newest this many (400 unless asked: the Reader's Load earlier asks 200 more each time, up to READ_MAX);
// earlier: how many came before them (the Reader's Load earlier)
const READ_MAX = 4000
export function chatRead(p: { tab: string; v?: number; limit?: number; think?: boolean; tail?: boolean }): { none?: boolean; v?: number; said?: Said[]; tail?: number; bg?: BgTask[]; from?: number; thin?: true; kept?: true; earlier?: number; live?: true } {
  const tab = state.tabs.find(t => t.id === p.tab)
  if (!tab) throw new Error('no such tab')
  for (const id of readers.keys()) if (!state.tabs.some(t => t.id === id)) readers.delete(id), readerV.delete(id) // closed tabs'
  for (const id of sents.keys()) if (!state.tabs.some(t => t.id === id)) sents.delete(id)
  for (const k of new Set([...watched.keys()].map(k => k.split(' ')[0]))) if (!state.tabs.some(t => t.id === k)) unwatch(k)
  const n = Number.isInteger(p.limit) ? Math.min(Math.max(p.limit!, 1), READ_MAX) : 400
  const acp = acpChat(tab.id) // an ACP tab's: what acp.ts kept as it came
  if (acp) return p.v === acp.v ? { v: acp.v, live: true } : { v: acp.v, ...windowed({ ...p, tab: tab.id }, acp.v, acp.said, n), live: true }
  const r = readers.get(tab.id) ?? (readers.set(tab.id, { said: [], v: readerV.get(tab.id) ?? 0, bg: bgNew(), calls: new Map(), ids: new Map(), ...(k => k && { past: [...keptSaid(tab.preset!, k), { who: 'new', text: '' } as Said], old: true })(keptOnly(tab)) }), readers.get(tab.id)!)
  r.at = Date.now()
  for (const id of readersOld(readers, r.at, x => !['running', 'waiting'].includes(rtOf(x).status))) if (id !== tab.id) readerV.set(id, readers.get(id)!.v), readers.delete(id)
  const text = tailOf(tab, r, was => {
    if (r.chat && r.chat !== tab.resumeId && r.said.length) (r.past = [...(r.past ?? []), ...r.said, { who: 'new', text: '' } as Said].slice(-400)), was && (r.old = true) // the chat read from Laki's copy, now above a new one
    r.chat = tab.resumeId
    ;(r.said = []), (r.bg = bgNew()), (r.calls = new Map()), (r.ids = new Map()), r.v++
  })
  watchOn(tab.id, tab.id, r.file)
  if (text === undefined && !r.past) return { none: true } // a /clear's chat not written yet: the earlier ones and the line
  if (text) chatOf(tab.preset!, text, r.said, tab.preset === 'claude' ? r.calls : undefined, r.ids, true), tab.preset === 'claude' && bgOf(text, r.bg), r.v++ // pi: its failed tools counted too; codex: its spawn_agent calls
  let kidsOff = false // R22: a spawn line no subagent's rollout matches yet: the Reader asks again till one does
  if (tab.preset === 'codex' && r.file && !r.kept && tab.resumeId && r.file.endsWith(`${tab.resumeId}.jsonl`)) {
    if (kidsInto(r, r.file, tab.resumeId)) r.v++
    const kids = kidsOf(r.file, tab.resumeId)
    const on = new Set(kids.filter(atWork).map(x => x.file))
    for (const [k] of watched) if (k.startsWith(`${tab.id} kid `) && !on.has(k.slice(tab.id.length + 5))) watched.get(k)!.w.close(), watched.delete(k)
    for (const f of on) watchOn(`${tab.id} kid ${f}`, tab.id, f, () => ((x => x && (x.read = 0))(kidSeen.get(f)), chatTold(tab.id))) // read again at once, past KID_AGAIN
    kidsOff = r.said.filter(x => x.kid).length > kids.length // every spawn line, ended ones too: kids counts every rollout
  }
  // live: its file watched now (chatTold tells as it grows); not yet (a /clear's chat not written): the Reader asks again
  const live = !!r.file && watched.get(tab.id)?.file === r.file && !kidsOff ? { live: true as const } : {}
  if (r.calls.size > 300) for (const k of [...r.calls.keys()].slice(0, r.calls.size - 200)) r.calls.delete(k) // the newest 200 (callsOf's)
  if (r.ids.size > 3000) for (const k of [...r.ids.keys()].slice(0, r.ids.size - 2000)) r.ids.delete(k) // a result comes soon after its call
  if (p.v === r.v) return { v: r.v, ...live }
  // think: claude's thoughts, the Reader's alone (it asks); any other reader goes without them, its lines as they'd be
  const read = r.past ? [...r.past, ...r.said] : r.said
  const all = p.think === true ? read : sansThoughts(read)
  const from = Math.max(0, all.length - n) - (r.past?.length ?? 0) // said[k] is what's sent's [k - from]: MCP Apps' at (mcpApps.ts)
  return { v: r.v, ...windowed({ ...p, tab: tab.id }, r.v, all, n), ...(from !== 0 && { from }), ...(all.length !== read.length && { thin: true as const /* lines taken out: said's numbers aren't the chat's */ }), ...(r.bg.bg.size > 0 && { bg: [...r.bg.bg.values()] }), ...((r.kept || r.old) && { kept: true }), ...live }
}
// #2: a codex chat's subagents, its own threads (codexKids whose parent is the chat), oldest first, each with when its
// rollout was last written; looked for every KID_LOOK, each read again as it grows (kidRead). One silent KID_QUIET isn't
// at work any more (codex quit under it) ponytail: by its file's time; a command silent that long counts as ended
const KID_LOOK = 5000
const KID_QUIET = 15 * 60_000
const KID_READ = 2 << 20 // its tail: the newest steps, its end and report
const KID_AGAIN = 3000 // a growing one read again at most this often (the Reader asks every 1.5 s), unless fresh
const kidLook = new Map<string, { at: number; files: string[] }>() // by the chat's file
const kidSeen = new Map<string, { size: number; at: number; read: number; kid: Kid }>() // by the subagent's file
function kidRead(f: string, fresh = false): { kid: Kid; at: number } | undefined {
  const st = statSync(f, { throwIfNoEntry: false })
  if (!st?.size) return
  const had = kidSeen.get(f)
  if (had && (had.size === st.size || (!fresh && Date.now() - had.read < KID_AGAIN))) return { kid: had.kid, at: st.mtimeMs } // its time always now
  try {
    const fd = openSync(f, 'r')
    let text: string
    try {
      // its task at its start, its end at its end: a longer one's head and tail
      const part = (from: number, n: number) => (b => b.subarray(0, readSync(fd, b, 0, n, from)).toString('utf8'))(Buffer.allocUnsafe(n))
      text = st.size <= KID_READ ? part(0, st.size) : `${part(0, 256 << 10)}\n${part(st.size - KID_READ, KID_READ)}`
    } finally {
      closeSync(fd)
    }
    const got = { size: st.size, at: st.mtimeMs, read: Date.now(), kid: kidOf((THREAD.exec(f)?.[1] ?? '').toLowerCase(), text) }
    if (kidSeen.size > 500) kidSeen.clear()
    kidSeen.set(f, got)
    return got
  } catch {
    return had // gone or unreadable meanwhile
  }
}
function kidsOf(file: string, id: string, fresh = false) {
  const k = kidLook.get(file)
  let files = k?.files
  if (!k || fresh || Date.now() - k.at > KID_LOOK) {
    files = codexKids(file, id).filter(f => parentOf(f) === id.toLowerCase()).sort((a, b) => (basename(a) < basename(b) ? -1 : 1)) // rollout-<time>-<thread>
    if (kidLook.size > 200) kidLook.clear()
    kidLook.set(file, { at: Date.now(), files })
  }
  return files!.flatMap(f => (x => (x ? [{ ...x, file: f }] : []))(kidRead(f, fresh)))
}
const atWork = (x: { kid: Kid; at: number }) => !x.kid.end && Date.now() - x.at < KID_QUIET
// the threads onto the chat's spawn lines (said's kid): by the id its call's output named, else the next one not named,
// in order; the ones at work are its Subagents chip (bg). True: a line or the chip changed
function kidsInto(r: Reader, file: string, id: string): boolean {
  const lines = r.said.filter(x => x.kid)
  const kids = kidsOf(file, id, lines.length > (kidLook.get(file)?.files.length ?? 0)) // R22: a spawn line more than it knows: looked for again
  const named = new Set(lines.map(x => x.kid!.id).filter(Boolean))
  const free = kids.filter(x => !named.has(x.kid.id))
  let changed = false
  for (const x of lines) {
    const k = x.kid!.id ? kids.find(y => y.kid.id === x.kid!.id) : free.shift()
    if (!k) continue
    const next = { ...k.kid, task: x.kid!.task || k.kid.task, ...(!k.kid.end && !atWork(k) && { end: 'stopped' as const }) } // silent past KID_QUIET: over (it writes again: at work again)
    if (JSON.stringify(next) !== JSON.stringify(x.kid)) (x.kid = next), (changed = true)
  }
  const bg = new Map<string, BgTask>(kids.filter(atWork).map(x => [x.kid.id, { id: x.kid.id, kind: 'agent', name: (lines.find(l => l.kid!.id === x.kid.id)?.kid!.task || x.kid.task || 'a subagent').slice(0, 80) }]))
  if ([...bg.keys()].join() !== [...r.bg.bg.keys()].join()) (r.bg.bg = bg), (changed = true)
  return changed
}
// a codex tab's subagents still at work (core.ts holds its turn's end on them, as claude's background ones): from the
// chat's file its meter or Reader found. ponytail: neither read yet (both off, never opened): none
const kidsOfTab = (tab: Tab, fresh = false) => (f => (f && tab.resumeId && f.endsWith(`${tab.resumeId}.jsonl`) ? kidsOf(f, tab.resumeId, fresh) : []))(tab.preset === 'codex' ? (meters.get(tab.id)?.file ?? readers.get(tab.id)?.file) : undefined)
export const kidsAtWork = (tab: Tab) => kidsOfTab(tab, true).some(atWork) // looked for again: one started a moment ago counts
// a thread that's one of the tab's chat's subagents (a notify from it isn't the chat's)
export const isKid = (tab: Tab, thread: string) => (id => kidsOfTab(tab).some(x => x.kid.id === id) || kidsOfTab(tab, true).some(x => x.kid.id === id))(thread.toLowerCase()) // not in the list: looked for again (one started a moment ago)
// codex's notify for a turn of one of its subagents (its thread a child of the chat's): logged, and true (core's hook drops
// it: never the chat's end, nor its name, resumeId); a turn held on them ends by sweepRunning
// a thread before the chat is named (its first turn): a subagent's when its rollout's session_meta names a parent
const kidThread = (tab: Tab, thread: string) => (f => !!f && !!parentOf(f))(transcriptOf('codex', accountNamed(tab.account)?.dir ?? homeDir('codex'), thread))
export const kidEnd = (tab: Tab, thread: unknown) => typeof thread === 'string' && thread !== tab.resumeId && (tab.resumeId ? isKid(tab, thread) : kidThread(tab, thread)) && (wsLog({ id: tab.workspace }, `${tab.name}: its subagent ${thread} ended a turn`), true)

// a kept copy's chat, whole (its newest SHARE_READ): what a restored tab's agent deleted, above its New session line
function keptSaid(agent: string, file: string): Said[] {
  try {
    const said: Said[] = []
    chatOf(agent, endOf(file), said)
    return said.slice(-400)
  } catch {
    return []
  }
}
// a chat's file, its newest SHARE_READ
function endOf(file: string): string {
  const size = statSync(file).size
  const n = Math.min(size, SHARE_READ)
  const buf = Buffer.allocUnsafe(n)
  const fd = openSync(file, 'r')
  try {
    return buf.subarray(0, readSync(fd, buf, 0, n, size - n)).toString('utf8')
  } finally {
    closeSync(fd)
  }
}

// C31: what one tool step of a tab's chat returned (the Reader's, opened): read from the chat's file then, never sent
// with the chat; only a step the chat has. gone: the file it was in was replaced, or has nothing for it (yet)
export function chatStep(p: { tab: string; id: string }): StepOut {
  const tab = state.tabs.find(t => t.id === p.tab)
  if (!tab) throw new Error('no such tab')
  chatRead({ tab: tab.id })
  const r = readers.get(tab.id)
  if (typeof p.id !== 'string' || !p.id || !r?.said.some(x => x.ids?.includes(p.id))) throw new Error('no such step in its chat')
  return (r.file && existsSync(r.file) && stepOut(tab.preset!, endOf(r.file), p.id)) || { text: '', gone: true }
}

// what a claude tab's chat left running in the background as its process ended (its transcript read now, its last
// BG_READ: bgOf; ponytail: a task started before that is missed): a restart's restoreNow and a wake from sleep tell the
// resumed agent they're gone. None: another agent, a host's, no chat or transcript
const BG_READ = 8 << 20 // read as each tab is restored, in the way of everything else: the meters' SHARE_READ is 32 MB
export function bgLeft(tab: Tab): BgTask[] {
  if (tab.preset !== 'claude' || !tab.resumeId || state.workspaces.find(w => w.id === tab.workspace)?.host) return []
  try {
    const file = transcriptOf('claude', accountNamed(tab.account)?.dir ?? homeDir('claude'), tab.resumeId)
    const size = file ? (statSync(file, { throwIfNoEntry: false })?.size ?? 0) : 0
    if (!size) return []
    const n = Math.min(size, BG_READ)
    const buf = Buffer.allocUnsafe(n)
    const fd = openSync(file!, 'r')
    let got = 0
    try {
      got = readSync(fd, buf, 0, n, size - n)
    } finally {
      closeSync(fd)
    }
    return [...bgOf(buf.subarray(0, got).toString('utf8'), bgNew()).bg.values()]
  } catch {
    return [] // gone or unreadable meanwhile: the tab resumes all the same, nothing said
  }
}

// F39: a window a chat of this tab's showed, as its transcript has it (showWhat.ts showAgain, past a restart)
export const chatShow = (tab: string, id: string) => readers.get(tab)?.said.flatMap(x => x.shown ?? []).find(s => s.id === id)
// the Reader's MCP calls (mcpApps.ts); the newest 200. bumpReader: something to draw came in (a server's apps)
export const callsOf = (tab: string) => [...(readers.get(tab)?.calls.values() ?? [])].slice(-200)
export const bumpReader = (tab: string) => void (readers.get(tab) && (readers.get(tab)!.v++, chatTold(tab)))

// a background task's output, the Reader's chip's Show output: the end of its file (64 KB), only for a task its chat
// started (chatRead's list, read just now), never another path
export function bgOutput(p: { tab: string; id: string }) {
  chatRead({ tab: p.tab })
  const t = readers.get(p.tab)?.bg.bg.get(p.id)
  if (!t?.out) throw new Error('no output for that task (it ended, or it says none)')
  watchOn(`${p.tab} bg`, p.tab, t.out)
  const size = statSync(t.out, { throwIfNoEntry: false })?.size
  if (size === undefined) return { text: '', size: 0 }
  const n = Math.min(size, 64 << 10)
  const buf = Buffer.allocUnsafe(n)
  const fd = openSync(t.out, 'r')
  let got = 0
  try {
    got = readSync(fd, buf, 0, n, size - n)
  } finally {
    closeSync(fd)
  }
  return { text: buf.subarray(0, got).toString('utf8'), size, cut: size > n }
}

// the meters (share.ts' meterOf): each claude and codex tab's context and what its chat used, its transcript read on
// every 10 s (main.ts' meterTick) and as a turn ends, with its chat's other transcripts (extraFiles: claude's
// subagents, codex's threads it spawned), whose spend is the tab's and never its context. Today's by chat in
// <data>/usage-today.json: a closed tab's stays, and a restart reading each chat anew counts it once (the more of the two)
// bg: a claude chat's background tasks (share.ts bgOf), running and ended: the status bar's Background chip. ponytail:
// read with the meters, so none while both the context meter and costs are off
// subs: the other transcripts' meters, by path; sum: its spend and theirs together; side: theirs alone, with its own file's subagent lines (C23); keyFile: the file each answer key
// counted in (a codex thread's copy of its parent's turns counts once); kids: codex's spawned threads, looked for now and then
type Sub = { pos?: number; m: Meter }
type Sum = Pick<Meter, 'tokens' | 'by' | 'days'>
type MeterRun = Tail & { m: Meter; big?: boolean; bg: BgRead; subs: Map<string, Sub>; sum?: Sum; side?: Sum; keyFile: Map<string, string>; kids?: { at: number; files: string[] } } // big: claude's own settings run it on a 1M window
const meters = new Map<string, MeterRun>()
// the skills audit's (skill.ts skillAudit): each skill by its name (a plugin's as its own name too), how many chats
// loaded it and the last day one did, kept in <data>/skill-loads.json: once per chat (by its agent and session, so a
// restart reading it again, or Laki's copy of it, counts nothing new); a skill or a chat untouched for 90 days goes
type SkillKept = { skills: Record<string, SkillLoad>; chats: Record<string, { at: string; names: string[] }> }
const skillPath = join(dir, 'skill-loads.json')
let skillKept: SkillKept | undefined
const skillsKept = () => (skillKept ??= (k => (k && typeof k.skills === 'object' && typeof k.chats === 'object' ? k : { skills: {}, chats: {} }))(readJson<SkillKept>(skillPath)))
function skillsCount(chat: string, m: Meter) {
  if (!m.skills?.length) return
  const k = skillsKept()
  const day = ymd(clock())
  const c = (k.chats[chat] ??= { at: day, names: [] })
  const fresh = [...new Set(m.skills.flatMap(x => [x.name, x.name.split(':').pop()!]))].filter(s => !c.names.includes(s))
  if (!fresh.length && c.at === day) return // a chat still read keeps its day: never pruned and counted again
  c.names.push(...fresh)
  c.at = day
  for (const s of fresh) k.skills[s] = { n: (k.skills[s]?.n ?? 0) + 1, last: day }
  const old = ymd(clock() - 90 * 86400000)
  for (const [x, v] of Object.entries(k.skills)) if (!v.last || v.last < old) delete k.skills[x]
  for (const [x, v] of Object.entries(k.chats)) if (v.at < old) delete k.chats[x]
  try {
    writeAtomic(skillPath, JSON.stringify(k))
  } catch (e) {
    log(`skill loads not kept: ${(e as Error).message}`)
  }
}
export const skillLoads = () => skillsKept().skills
const todayPath = join(dir, 'usage-today.json')
// name: its workspace's as it was, so one removed since is still named in Today; models: today's rows, the ledger's (the
// old one under '': a chat kept before parts, its tokens and cost, until the chat's read again)
type TodayChat = { ws: string; bot?: string; name?: string; tokens: number; models: Record<string, Row> }
let spent: { day: string; chats: Record<string, TodayChat> } | undefined
// (none for a private one, or one of a private project: Recording mode hides them, never named here)
const nameOf = (ws: string) => (w => (w && !w.private && !state.projects.find(p => p.id === w.project)?.private ? w.name || w.id : undefined))(state.workspaces.find(x => x.id === ws))
function spentNow() {
  const day = dayOf(clock())
  if (!spent) spent = readJson(todayPath)
  if (spent?.day !== day || typeof spent.chats !== 'object') spent = { day, chats: {} }
  for (const c of Object.values(spent.chats)) if (!c.models || typeof c.models !== 'object') c.models = { '': { tokens: num(c.tokens) ?? 0, cost: num((c as { cost?: unknown }).cost) ?? 0 } }
  return spent
}
// today's of the chats the ledger moved (todo), from it: their rows of today as it has them, their workspace's name
const todo = new Set<string>()
function todayFlush() {
  if (!todo.size) return
  const s = spentNow()
  const day = s.day
  for (const id of todo) {
    const c = keptNow().chats[id]
    const models = { ...c?.pre?.[day], ...c?.days[day] }
    if (!c || !Object.keys(models).length) {
      delete s.chats[id] // none of today's in the ledger (its rows dropped, or moved): none in Today either
      continue
    }
    s.chats[id] = { ws: c.ws, ...(c.bot && { bot: c.bot }), name: nameOf(c.ws) ?? s.chats[id]?.name, tokens: Object.values(models).reduce((n, r) => n + rowTokens(r), 0), models }
  }
  todo.clear()
  writeAtomic(todayPath, JSON.stringify(s))
}
// true: it read something new
// a pi tab's session file: where its agent folder keeps it (the tab's env's PI_CODING_AGENT_DIR: Settings', its profile's)
const piChat = (tab: Tab): { file: string; kept?: true } | undefined => (f => (f ? { file: f } : undefined))(transcriptOf('pi', piDir({ ...process.env, ...state.settings?.env, ...presetOf(tab)?.env }), tab.resumeId!))
// a pi tab's context window, as Laki's extension said it at its last turn's end (core's hook: Pi's session file doesn't)
export const piCtx = new Map<string, number>()
// F52: a cursor tab's, by its footer (shared/cursorHook.ts cursorPct): a share alone, it says no tokens. The last one said stays
const cursorCtx = new Map<string, number>()
function cursorRead(t: Tab) {
  const pct = cursorPct(sessions.get(t.id)?.screenText(12) ?? '')
  return pct !== undefined && cursorCtx.get(t.id) !== pct && !!cursorCtx.set(t.id, pct)
}
export function meterRead(tab: Tab, look = false) { // look: a turn's end, its transcript looked for now
  const r: MeterRun = meters.get(tab.id) ?? { m: meterNew(), bg: bgDone(), subs: new Map(), keyFile: new Map() }
  meters.set(tab.id, r)
  if (look) r.looked = 0
  const big = tab.preset === 'claude' && state.settings?.contextMeter !== false && claudeBig(tab) // read each time: settings change without the transcript
  const was = lines.get(tab.id)
  const moved = big !== r.big || statusOf(tab) !== was // its status line written since
  r.big = big
  const text = tailOf(tab, r, () => ((r.m = meterNew()), (r.bg = bgDone()), (r.subs = new Map()), (r.keyFile = new Map()), (r.sum = r.side = r.kids = undefined)))
  if (text === undefined) return moved
  const now = Date.now()
  let read = false
  if (text) {
    meterOf(tab.preset!, text, r.m, now, ownsOf(tab, r, r.file!))
    skillsCount(`${tab.preset}:${tab.resumeId ?? r.file}`, r.m)
    if (tab.preset === 'claude') bgOf(text, r.bg)
    read = true
  }
  for (const f of extraFiles(tab, r)) {
    const sub = r.subs.get(f) ?? (r.subs.set(f, { m: meterNew() }), r.subs.get(f)!)
    const t = readOn(f, sub, () => (sub.m = meterNew()))
    if (t) meterOf(tab.preset!, t, sub.m, now, ownsOf(tab, r, f)), (read = true)
  }
  if (!read) return moved
  r.sum = r.subs.size ? meterSum([r.m, ...[...r.subs.values()].map(x => x.m)]) : r.m // the ledger has each answer as it was read (ownsOf)
  r.side = meterSum([{ tokens: Object.values(r.m.side ?? {}).reduce((n, p) => n + partsTokens(p), 0), by: r.m.side ?? {} }, ...[...r.subs.values()].map(x => x.m)])
  return true
}
function meterSum(ms: Pick<Meter, 'tokens' | 'by' | 'days'>[]): Sum {
  const sum: Sum = { tokens: 0, by: {}, days: {} }
  const add = (to: ByModel, by: ByModel) => {
    for (const [model, p] of Object.entries(by)) for (const [k, v] of Object.entries(p)) ((x => (x[k] = (x[k] ?? 0) + v))((to[model] ??= {})))
  }
  for (const m of ms) {
    sum.tokens += m.tokens
    add(sum.by, m.by)
    for (const [d, by] of Object.entries(m.days ?? {})) add((sum.days![d] ??= {}), by)
  }
  return sum
}
// a chat's other transcripts: claude's subagents (<its file without .jsonl>/subagents/*.jsonl, each read on as it
// grows), codex's threads it spawned (codexKids, looked for every 30 s). None for Laki's copy of a chat
const KIDS_LOOK = 30_000
function extraFiles(tab: Tab, r: Pick<MeterRun, 'file' | 'kept' | 'kids'>): string[] {
  const f = r.file
  if (!f || r.kept || !f.endsWith(`${tab.resumeId}.jsonl`)) return []
  if (tab.preset === 'claude') {
    const d = join(f.slice(0, -'.jsonl'.length), 'subagents')
    try {
      return readdirSync(d).filter(x => x.endsWith('.jsonl')).sort().map(x => join(d, x))
    } catch {
      return []
    }
  }
  if (!r.kids || Date.now() - r.kids.at > KIDS_LOOK) r.kids = { at: Date.now(), files: codexKids(f, tab.resumeId!) }
  return r.kids.files
}
// codex's threads a chat spawned (spawn_agent): a rollout whose session_meta names a parent (its source's
// parent_thread_id) in the chat or one of its threads, each once; looked for in the day folders from the chat's own on
// (sessions/<y>/<m>/<d>), each file's first line read once (parents)
const parents = new Map<string, string | null>() // a rollout's parent thread; null: none
const THREAD = /-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i
let head: Buffer | undefined
function parentOf(f: string): string | null | undefined {
  if (parents.has(f)) return parents.get(f)
  let fd: number | undefined
  try {
    fd = openSync(f, 'r')
    head ??= Buffer.allocUnsafe(64 << 10)
    let n = readSync(fd, head, 0, head.length, 0)
    let end = head.subarray(0, n).indexOf(10)
    if (end < 0 && n === head.length && head.length < (1 << 20)) {
      head = Buffer.allocUnsafe(1 << 20)
      n = readSync(fd, head, 0, head.length, 0)
      end = head.subarray(0, n).indexOf(10)
    }
    if (end < 0 && n < head.length) return // its first line not written whole yet: looked at again
    const line = head.subarray(0, end < 0 ? 0 : end).toString('utf8')
    const p = /"type"\s*:\s*"session_meta"/.test(line) ? (/"parent_thread_id"\s*:\s*"([0-9a-f-]{36})"/i.exec(line)?.[1]?.toLowerCase() ?? null) : null
    if (parents.size > 20000) parents.clear()
    parents.set(f, p)
    return p
  } catch {
    return
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}
export function codexKids(file: string, id: string): string[] {
  const day = dirname(file)
  const root = dirname(dirname(dirname(day)))
  const from = relative(root, day).split(sep).join('/') // 2026/11/27
  const ls = (d: string) => {
    try {
      return readdirSync(d).sort()
    } catch {
      return []
    }
  }
  const files: string[] = []
  for (const y of ls(root))
    if (/^\d{4}$/.test(y) && y >= from.slice(0, 4))
      for (const mo of ls(join(root, y)))
        if (`${y}/${mo}` >= from.slice(0, 7)) for (const d of ls(join(root, y, mo))) if (`${y}/${mo}/${d}` >= from) for (const x of ls(join(root, y, mo, d))) if (x.startsWith('rollout-') && x.endsWith('.jsonl')) files.push(join(root, y, mo, d, x))
  const ids = new Set([id.toLowerCase()])
  const seen = new Set<string>([file])
  const out: string[] = []
  for (let grew = true; grew; ) {
    grew = false
    for (const f of files) {
      if (seen.has(f)) continue
      const p = parentOf(f)
      if (!p || !ids.has(p)) continue
      seen.add(f)
      out.push(f)
      const t = THREAD.exec(f)?.[1]
      if (t) ids.add(t.toLowerCase())
      grew = true
    }
  }
  return out
}

// A1: its /goal as its transcript says now (read on at once); a claude or codex tab's. A1b: another agent's is the one
// Laki runs (tab.goalRun: verify.ts), with its turns and what the chat spent since it was set
export function goalOf(tab: Tab): Goal | undefined {
  if (tab.goalRun) return meterView(tab).goal
  if (tab.preset !== 'claude' && tab.preset !== 'codex') return
  meterRead(tab, true)
  const r = meters.get(tab.id)
  return r?.file?.endsWith(`${tab.resumeId}.jsonl`) ? r.m.goal : undefined
}
// a chat's dollars against a cap: what's priced and the guess of what isn't (A88)
export const goalCost = (u?: { cost?: number; costGuess?: number }) => (u?.cost === undefined && !u?.costGuess ? undefined : (u.cost ?? 0) + (u.costGuess ?? 0))
// a reached or failed goal leaves the banner as you send the next prompt (a working or paused one stays)
export const ownGoal = (t: Tab, u: { cost?: number; costGuess?: number }): Goal => {
  const g = t.goalRun!
  const cost = goalCost(u)
  const spent = cost === undefined ? undefined : Math.max(0, cost - (g.cost0 ?? 0))
  return { text: g.text, state: g.state, at: g.at, own: true, check: g.check, turns: g.turns, maxTurns: g.maxTurns, ...(spent !== undefined && { spent: Math.round(spent * 100) / 100, ...(u.costGuess && { est: true as const }) }), ...(g.maxUsd && { maxUsd: g.maxUsd }), ...(g.why && { why: g.why }) }
}
export function goalSeen(tab: Tab) {
  const m = meters.get(tab.id)?.m
  if (m?.goal && (m.goal.state === 'reached' || m.goal.state === 'failed')) m.goal = undefined
}

// W2: what a tab's chat cost so far at API prices (its meter, read on now: look, its transcript looked for at once), the
// workflows' agent turns; undefined: unknown (not claude or codex, a host's, no transcript yet, no price for its model).
// guard: a budget's, its unpriced models' guess in it (A88)
export function chatCost(tab: Tab, look = false, guard = false): number | undefined {
  if (meterRead(tab, look)) changed()
  const r = meters.get(tab.id)
  const c = r?.file?.endsWith(`${tab.resumeId}.jsonl`) ? meterCost((r.sum ?? r.m).by) : undefined
  return c?.priced || (guard && c?.guess) ? c.cost + (guard ? c.guess : 0) : undefined
}
// a tab's tokens of models with no price, by model (core.ts closeTab keeps them for its workspace's cap); R166: of a priced
// one, what a cap counts over its cost (a fast answer's second half), as dollars
export function unpricedOf(tab: Tab): ByModel | undefined {
  const r = meters.get(tab.id)
  const by = r?.file?.endsWith(`${tab.resumeId}.jsonl`) ? (r.sum ?? r.m).by : {}
  const none = meterCost(by).none
  const kept = Object.entries(by).flatMap(([m, p]): [string, Parts][] => (m in none ? [[m, { ...p }]] : (usd => (usd > 0 ? [[m, { usd }]] : []))(guessOf(m, p))))
  return kept.length ? Object.fromEntries(kept) : undefined
}
// what the chat's lines from before since cost (a forked chat's parent's, copied in; a tab whose transcript wasn't found
// as its turn began), so a turn counts only its own; its other transcripts' too, and the answers it owns only, as its
// meter counts. ponytail: the whole transcripts read, once per such turn; by each line's timestamp
export function chatCostBefore(tab: Tab, since: number, guard = false): number | undefined {
  const r = meters.get(tab.id)
  const f = r?.file
  if (!f?.endsWith(`${tab.resumeId}.jsonl`) || !tab.preset) return
  const o = ownersNow()
  const once = new Set<string>() // a key counted in one of its files only, as keyFile does (a codex thread's copy of its parent's turns)
  const owns: Owns = key => (o.get(key) ?? tab.resumeId) === tab.resumeId && !once.has(key) && !!once.add(key)
  let cost = 0
  for (const file of [f, ...r!.subs.keys()]) {
    let text: string
    try {
      text = readFileSync(file, 'utf8')
    } catch {
      if (file === f) return
      continue
    }
    const old = text.split('\n').filter(l => (t => Number.isFinite(t) && t < since)(Date.parse(/"timestamp":"([^"]+)"/.exec(l)?.[1] ?? '')))
    const c = meterCost(meterOf(tab.preset, old.join('\n'), meterNew(), Date.now(), owns).by)
    cost += c.cost + (guard ? c.guess : 0)
  }
  return cost
}

// ---------- the ledger: <data>/usage-days.json, the only one (the Usage page's days, Today's), by chat (its session id),
// USAGE_KEEP days back. Each answer an agent's API call was billed for counts once: its key (share.ts answerKey; Grok's,
// agy's and OpenCode's: agentUsage.ts) is owned by the first chat to report it, kept with its day (keys, gone with it),
// and its parts added to that chat's day and model as it's claimed. Every reader goes through ledger(): a Laki tab's
// live read (meterRead's ownsOf, otherRead) and the machine scan (usageScan.ts). A copy of an answer in a forked or
// resumed chat counts nowhere else. grow: an answer claimed in the last GROW_MS and its parts so far: a later line of it
// (a subagent's output grows as it streams) adds what grew, the larger of each part, over a restart too. pre: what was
// kept before every row had keys (0.68.0's rows from before parts, Grok's, agy's and OpenCode's totals), shown as it is
// until the chat's read again (its first record): the recount replaces it outright; a chat whose transcript is gone keeps
// it. skip: chats Laki's own runs made (Laki AI's call log counts them: usageSkip)
export const USAGE_KEEP = 90
const LEDGER_V = 2
const GROW_MS = 10 * 60_000 // ponytail: an answer whose lines are further apart than this counts its earlier ones only
const daysPath = join(dir, 'usage-days.json')
type Days = Record<string, Record<string, Row>> // by day, then model
// ws: its workspace ('' run outside Laki: dir, the folder it ran in, its newest line's)
type KeptChat = { ws: string; bot?: string /* its workspace's bot (botLive.ts spenderOf): counted toward it, the workspace gone too */; agent: string; days: Days; keys?: Record<string, string>; pre?: Days; dir?: string; made?: number } // made: usageWs's, kept empty until the scan finds it
type Kept = { v?: number; outcomes?: Outcome[] /* the Usage page's Models (outcomeAdd) */; chats: Record<string, KeptChat>; grow?: Record<string, [chat: string, at: number, day: string, model: string, p: Parts]>; skip?: Record<string, number> }
let kept: Kept | undefined
let owners: Map<string, string> | undefined // an answer's key: the chat that owns it
let daysT: ReturnType<typeof setTimeout> | undefined
function keptNow() {
  if (kept) return kept
  const k = readJson<Kept>(daysPath)
  kept = k && typeof k.chats === 'object' ? k : { v: LEDGER_V, chats: {} }
  if ((kept.v ?? 0) < LEDGER_V) { // 0.68.0's: its rows no key backs (all but parts) are pre
    for (const c of Object.values(kept.chats))
      for (const [d, models] of Object.entries(c.days ?? {})) {
        for (const [m, r] of Object.entries(models)) if (!('p' in r)) (((c.pre ??= {})[d] ??= {})[m] = r), delete models[m]
        if (!Object.keys(models).length) delete c.days[d]
      }
    kept.v = LEDGER_V
  }
  return kept
}
// A16: the models an agent's chats used here, the most recent first (accounts.ts' agentModels when its own list can't be read)
export function modelsUsed(agent: string) {
  const last = new Map<string, string>()
  for (const c of Object.values(keptNow().chats)) if (c.agent === agent) for (const [d, ms] of Object.entries(c.days ?? {})) for (const m of Object.keys(ms)) if (m && (last.get(m) ?? '') < d) last.set(m, d)
  return [...last].sort((a, b) => b[1].localeCompare(a[1])).map(([m]) => m).slice(0, 20)
}
function ownersNow() {
  if (owners) return owners
  owners = new Map()
  for (const [id, c] of Object.entries(keptNow().chats)) for (const s of Object.values(c.keys ?? {})) for (let i = 0; i + 11 <= s.length; i += 11) owners.set(s.slice(i, i + 11), id)
  return owners
}
// one answer into the ledger: false when another chat owns it (or Laki's own run made the chat). ws: a Laki tab's
// workspace (the chat's rows move there: an outside chat resumed in a tab); none: the scan's (the chat's folder kept
// while no tab claimed it, on the machine that claimed it first: an SSH host's scan (host:path) never moves this Mac's
// chat, nor this Mac's scan a host's)
const machineOf = (d: string) => (d.startsWith('/') ? '' : d.slice(0, d.indexOf(':')))
export function ledger(r: UseRec, ws?: string): boolean {
  const k = keptNow()
  if (k.skip?.[r.chat]) return false
  const had = ws !== undefined && k.chats[r.chat]?.ws === ws // its workspace's already: a new bot of it has the spend from here on only
  const c = (k.chats[r.chat] ??= { ws: ws ?? '', agent: r.agent, days: {} })
  if (ws !== undefined && c.ws !== ws) (c.ws = ws), delete c.dir, todo.add(r.chat), daysLater()
  if (ws && !had && !c.bot) botMark(c, r.chat)
  else if (ws === undefined && !c.ws && r.cwd && c.dir !== r.cwd && (!c.dir || machineOf(c.dir) === machineOf(r.cwd))) (c.dir = r.cwd), daysLater()
  const o = ownersNow()
  if (c.pre) {
    // read again: the recount replaces what was kept before keys outright; those days' answers 0.68.0 claimed (its parts
    // under an old row that was bigger) are let go, so the recount claims them again
    for (const d of Object.keys(c.pre)) {
      const ks = c.keys?.[d] ?? ''
      for (let i = 0; i + 11 <= ks.length; i += 11) if (o.get(ks.slice(i, i + 11)) === r.chat) o.delete(ks.slice(i, i + 11))
      delete c.keys?.[d]
      delete c.days[d]
    }
    delete c.pre
    todo.add(r.chat)
    daysLater()
  }
  const by = o.get(r.key)
  if (by !== undefined && by !== r.chat) return false
  if (by === undefined) {
    if (had) botMove(c, r.chat)
    o.set(r.key, r.chat)
    ;(c.keys ??= {})[r.day] = (c.keys[r.day] ?? '') + r.key
    rowAdd(r.chat, c, r.day, r.model, r)
    if (r.p && (r.day === dayOf(clock()) || r.day === dayOf(clock() - GROW_MS))) (k.grow ??= {})[r.key] = [r.chat, Date.now(), r.day, r.model, r.p] // today's (an old answer grows no more: a cold scan's thousands stay out)
    return true
  }
  const g = k.grow?.[r.key]
  if (!g || !r.p) return true
  const d: Parts = {}
  for (const [x, v] of Object.entries(r.p)) if (v > (g[4][x] ?? 0)) d[x] = v - (g[4][x] ?? 0)
  if (Object.keys(d).length) rowAdd(r.chat, c, g[2], g[3], { p: d }), (g[4] = partsMax(g[4], r.p))
  return true
}
function rowAdd(id: string, c: KeptChat, day: string, model: string, r: Pick<UseRec, 'p' | 'own'>) {
  const d = (c.days[day] ??= {})
  const was = d[model]
  if (r.p) d[model] = { p: partsAdd(was && 'p' in was ? { ...was.p } : {}, r.p) }
  else if (r.own) {
    const w = was && !('p' in was) ? was : undefined
    const cost = r.own.cost === undefined && w?.cost === undefined ? undefined : (w?.cost ?? 0) + (r.own.cost ?? 0)
    d[model] = { tokens: (w?.tokens ?? 0) + r.own.tokens, ...(cost !== undefined && { cost }), own: true }
  }
  if (day === dayOf(clock())) todo.add(id)
  daysLater()
}
// Laki's own runs' chats (Laki AI's, a side chat's fork): never counted here, its call log has them
export function usageSkip(id: string | undefined) {
  if (!id) return
  const k = keptNow()
  ;(k.skip ??= {})[id] = Date.now()
  if (k.chats[id] && !k.chats[id].made) delete k.chats[id], (owners = undefined), todo.add(id) // one the scan counted first: its rows and keys go (the call log has it)
  daysLater()
}
// a chat Laki ran outside a tab (a side chat's fork): its workspace's, wherever the scan finds it
export function usageWs(id: string | undefined, ws: string, agent: string) {
  if (!id) return
  const c = (keptNow().chats[id] ??= { ws, agent, days: {}, made: Date.now() })
  if (c.ws !== ws) (c.ws = ws), delete c.dir, todo.add(id)
  if (!c.bot) botMark(c, id)
  daysLater()
}
// a tab's file's answers: one counts if no other chat reported it first (a forked or resumed chat's copied lines are
// the first one's) and no other file of this tab counted it (a codex thread's copy of its parent's turns)
const ownsOf = (tab: Tab, r: MeterRun, file: string): Owns => (key, day, model, p) => {
  const was = r.keyFile.get(key)
  if (was !== undefined && was !== file) return false
  if (!ledger({ chat: tab.resumeId!, agent: tab.preset!, key, day, model, p }, tab.workspace)) return false
  r.keyFile.set(key, file)
  return true
}
const timeOf = (day: string) => (([y, m, d]) => new Date(y, m - 1, d).getTime())(day.split('-').map(Number))
// written a moment later, once for every tab a tick read (and as the daemon stops: main.ts' shutdown)
function daysLater() {
  if (daysT) return
  daysT = setTimeout(daysWrite, inRig() ? 2000 : 10_000)
  daysT.unref?.()
}
export function daysWrite() {
  clearTimeout(daysT)
  daysT = undefined
  todayFlush()
  const k = kept
  if (!k) return
  const from = Date.now() - USAGE_KEEP * 864e5
  let gone = false
  for (const [id, x] of Object.entries(k.chats)) {
    for (const d of Object.keys(x.days)) if (timeOf(d) < from) delete x.days[d]
    for (const d of Object.keys(x.pre ?? {})) if (timeOf(d) < from) delete x.pre![d]
    if (x.pre && !Object.keys(x.pre).length) delete x.pre
    for (const d of Object.keys(x.keys ?? {})) if (timeOf(d) < from) delete x.keys![d], (gone = true)
    if (!Object.keys(x.days).length && !Object.keys(x.keys ?? {}).length && !x.pre && !((x.made ?? 0) > from)) delete k.chats[id], (gone = true)
  }
  for (const [key, g] of Object.entries(k.grow ?? {})) if (Date.now() - g[1] > GROW_MS) delete k.grow![key]
  for (const [id, at] of Object.entries(k.skip ?? {})) if (at < from) delete k.skip![id]
  if (k.outcomes) k.outcomes = k.outcomes.filter(o => o.at >= from)
  if (gone) owners = undefined // read again from what's kept
  writeAtomic(daysPath, JSON.stringify(k))
}
// usageDays: the Usage page's rows, a day, agent and model each (YYYY-MM-DD, this Mac's day), every chat's added up
// and its workspace's id (ws: the Usage page's Where it went names it, or says it's gone), priced by today's table
// (costOf). priced: false, tokens with no price (none for its model; agy's); old: some kept before parts, at their cost
// then; read and input: its cache reads of all its input (the cache's share), parts' only
// models: Done checks and merges by day, project (its name: a private one unnamed in recording mode, a deleted one so
// named), agent and model (shared/scores.ts)
const rowsOf = (keep: (c: KeptChat) => boolean = () => true) => daysRows(Object.fromEntries(Object.entries(keptNow().chats).flatMap(([id, c]) => (keep(c) ? [[id, c.pre ? { ...c, days: daysJoin(c.days, c.pre) } : c]] : []))), whereOf(), hostOf())
// Bots: a chat of a workspace a bot started or was given counts toward the bot (Usage's Bots, its Spend a day), kept in the ledger
const botMark = (c: KeptChat, id: string) => (b => b && ((c.bot = b), todo.add(id), daysLater()))(spenderOf(state.workspaces.find(w => w.id === c.ws)))
// R390: its workspace given to a bot, to another one or taken back since: a new answer is the new one's (or nobody's), and what
// the chat spent before stays where it was, as an entry of its own (<chat>~<bot>). Its keys stay with the chat, so no answer
// counts twice. ponytail: an answer from just before it, read after (a meter tick, 10 s), goes to the new one
function botMove(c: KeptChat, id: string) {
  const ws = state.workspaces.find(w => w.id === c.ws)
  const bot = spenderOf(ws)
  if (!ws || bot === c.bot || c.pre) return // pre: about to be recounted whole
  if (Object.keys(c.days).length) {
    const was = `${id}~${c.bot ?? ''}`
    const x = (keptNow().chats[was] ??= { ws: c.ws, ...(c.bot && { bot: c.bot }), agent: c.agent, days: {} })
    for (const [day, models] of Object.entries(c.days)) for (const [model, r] of Object.entries(models))
      if (x.days[day]?.[model]) rowAdd(was, x, day, model, 'p' in r ? { p: r.p } : { own: r })
      else (x.days[day] ??= {})[model] = r
    c.days = {}
    todo.add(was)
  }
  if (bot) c.bot = bot
  else delete c.bot
  todo.add(id)
  daysLater()
}
// its workspaces' agents: today's dollars (cap.ts botTick), and the ledger's rows since a day (Settings › Limits)
// guess: its unpriced models' tokens as its Spend a day counts them (A88)
export function botToday(id: string) {
  todayFlush()
  let usd = 0
  let guess = 0
  for (const c of Object.values(spentNow().chats)) if (c.bot === id) for (const [model, r] of Object.entries(c.models)) (usd += rowCost(model, r) ?? 0), (guess += rowGuess(model, r))
  return { usd: Math.round(usd * 100) / 100, guess: Math.round(guess * 100) / 100 }
}
// A368: each bot's workspaces' agents since a time, as botToday counts them. The ledger keeps days, not hours: the day since
// falls in counts whole, and guess says so (what it spent earlier that day is in it), as for a model with no price
export function botsWsSpentSince(since: number) {
  todayFlush()
  const first = timeOf(dayOf(since)) // by time, never the key: its months and days have no zeros before them
  const sums = new Map<string, { usd: number; guess: boolean }>()
  for (const c of Object.values(keptNow().chats))
    for (const [day, models] of c.bot ? Object.entries(c.pre ? daysJoin(c.days, c.pre) : c.days) : []) {
      const at = timeOf(day)
      if (at < first) continue
      const x = sums.get(c.bot!) ?? { usd: 0, guess: false }
      for (const [model, r] of Object.entries(models)) {
        const guess = rowGuess(model, r)
        const usd = (rowCost(model, r) ?? 0) + guess
        x.usd += usd
        if (guess || (usd && at === first && since > first)) x.guess = true
      }
      sums.set(c.bot!, x)
    }
  return sums
}
export const botDays = (id: string, since: string) => rowsOf(c => c.bot === id).filter(r => r.day >= since)
// A19: a project's outcomes (none named: all) of the last days
export const outcomesOf = (project: string | undefined, days: number) => (from => (keptNow().outcomes ?? []).filter(o => o.at >= from && (!project || o.project === project)))(Date.now() - days * 864e5)
// A19: laki_model_stats: each agent and model's checks and merges over the last days (Usage › Models' numbers), a
// project's (its id or name) or all; read only, no prompt or path in it
export function modelStats(p: { project?: unknown; days?: unknown } = {}) {
  const days = Math.min(Math.max(Math.round(Number(p.days) || 30), 1), USAGE_KEEP)
  const proj = typeof p.project === 'string' && p.project ? state.projects.find(x => x.id === p.project || x.name === p.project) : undefined
  if (p.project && !proj) throw new Error(`no project ${String(p.project)}`)
  const rows = scoresOf(scoreDays(outcomesOf(proj?.id, days)))
  return { days, ...(proj && { project: proj.name ?? proj.id }), models: rows.map(r => ({ agent: r.agent, model: r.model, runs: r.runs, ...(r.first !== undefined && { firstTryPct: Math.round(r.first * 100) }), ...(r.retries !== undefined && { avgRetries: Math.round(r.retries * 10) / 10 }), merged: r.merged, ...(r.cost !== undefined && { medianCostUsd: Math.round(r.cost * 100) / 100 }) })).sort((a, b) => b.runs + b.merged - (a.runs + a.merged)) }
}
export const usageDays = () => ({ keep: USAGE_KEEP, rows: rowsOf(), models: scoreDays((keptNow().outcomes ?? []).map(o => ({ ...o, project: projName(o.project) }))) })
const projName = (id: string) => (p => (!p ? 'A deleted project' : state.settings?.recording && p.private ? 'A private project' : p.name))(state.projects.find(x => x.id === id))
// ---------- outcomes (shared/scores.ts): a Done check's end (verify.ts: passed, the failures before it; or over) and a
// PR's merge (pr.ts: its workspace's whole cost, every ledger row of it, when every token had a price), by its project,
// agent and model (the chat's last answer's, else the tab's or its profile's pick; '' its default). ponytail: a merge's
// agent and model are its workspace's first agent tab's; one with none isn't counted. The newest OUTCOMES_MAX kept
const OUTCOMES_MAX = 5000
export const modelOf = (t: Tab) => meters.get(t.id)?.m.last?.model || t.model || presetOf(t)?.model || ''
export function outcomeAdd(ws: Workspace, t: Tab, o: { pass: boolean; retries: number } | { cost?: number }) {
  const k = keptNow()
  const list = (k.outcomes ??= [])
  list.push({ at: Date.now(), project: ws.project, agent: t.preset ?? '', model: modelOf(t), ...o })
  if (list.length > OUTCOMES_MAX) list.splice(0, list.length - OUTCOMES_MAX)
  daysLater()
}
export function outcomeMerged(ws: Workspace) {
  const t = state.tabs.find(x => x.workspace === ws.id && x.kind === 'agent')
  if (!t || ws.term) return
  const rows = rowsOf(c => c.ws === ws.id)
  outcomeAdd(ws, t, rows.every(r => r.priced) ? { cost: Math.round(rows.reduce((n, r) => n + r.cost, 0) * 1e4) / 1e4 } : {})
}
// ---------- cost per merged PR (the Usage page's): the workspaces whose PR merged between first and last (days, this Mac's,
// both counted), each with its whole cost (every ledger row of it: USAGE_KEEP days) and its time from made to merged;
// and those archived or deleted then with no merged PR (a deleted one: state.wsGone, wsGoneAdd's). agent: the one that
// cost it the most, else its first agent tab's. ponytail: a PR that merged after its workspace was archived isn't seen
// (the scan follows live ones): it counts as archived without one; one deleted before wsGone was kept isn't counted
const DAY_MS = 864e5
export function wsGoneAdd(ws: Workspace, pr?: PR) {
  if (ws.term) return
  const mergedAt = ws.mergedAt ?? (ws.merged ? ws.archivedAt : pr?.state === 'MERGED' ? Date.parse(pr.mergedAt ?? '') || Date.now() : undefined)
  const agent = state.tabs.find(t => t.workspace === ws.id && t.kind === 'agent')?.preset
  const now = Date.now()
  state.wsGone = [...(state.wsGone ?? []).filter(x => x.id !== ws.id && now - x.at < USAGE_KEEP * DAY_MS), { id: ws.id, ...(ws.name && { name: ws.name }), project: ws.project, created: ws.created, at: now, ...(ws.archived && ws.archivedAt && { archivedAt: ws.archivedAt }), ...(mergedAt && { mergedAt }), ...(agent && { agent }), ...(ws.private && { private: true as const }) }]
}
const dayEnd = (day: string) => (([y, m, d]) => new Date(y, m - 1, d + 1).getTime())(day.split('-').map(Number))
export function prCosts(p: { first?: unknown; last?: unknown }): { merged: PrCost[]; closed: PrCost[] } {
  const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{1,2}-\d{1,2}$/.test(x) // the ledger's own (2026-12-3) or the page's (2026-12-03)
  if (!isDay(p?.first) || !isDay(p?.last)) throw new Error('first and last: days, YYYY-MM-DD')
  const [a, b] = [timeOf(p.first), dayEnd(p.last)]
  const inIt = (t?: number) => t !== undefined && t >= a && t < b
  const spent = new Map<string, { cost: number; priced: boolean; by: Map<string, number> }>()
  for (const r of usageDays().rows) {
    if (!r.ws) continue
    const s = spent.get(r.ws) ?? (spent.set(r.ws, { cost: 0, priced: true, by: new Map() }), spent.get(r.ws)!)
    s.cost += r.cost
    s.priced &&= r.priced
    s.by.set(r.agent, (s.by.get(r.agent) ?? 0) + r.cost + r.tokens / 1e9) // a tie on cost (none priced): the more tokens
  }
  const first = Date.now() - USAGE_KEEP * DAY_MS
  const veil = !!state.settings?.recording
  const hid = (w: { private?: boolean; project: string }) => veil && (!!w.private || !!state.projects.find(x => x.id === w.project)?.private)
  const row = (w: { id: string; name?: string; project: string; created: number; private?: boolean }, at: number, gone: boolean, agent?: string, extra: Partial<PrCost> = {}): PrCost => {
    const s = spent.get(w.id)
    const top = s && [...s.by].sort((x, y) => y[1] - x[1])[0]?.[0]
    const cost = s ? Math.round(s.cost * 1e4) / 1e4 : gone || w.created < first ? undefined : 0
    return { ws: w.id, name: hid(w) ? 'A private workspace' : w.name || w.id, agent: top ?? agent ?? '', ...(cost !== undefined && { cost }), priced: s?.priced ?? true, ...(s && w.created < first && { part: true as const }), at, ...extra }
  }
  const merged: PrCost[] = []
  const closed: PrCost[] = []
  for (const w of state.workspaces) {
    if (w.term) continue
    const m = w.mergedAt ?? (w.merged ? w.archivedAt : undefined)
    const agent = state.tabs.find(t => t.workspace === w.id && t.kind === 'agent')?.preset
    if (m !== undefined) inIt(m) && merged.push(row(w, m, false, agent, { took: Math.max(0, m - w.created) }))
    else if (w.archived && inIt(w.archivedAt)) closed.push(row(w, w.archivedAt!, false, agent, { how: 'archived' }))
  }
  const live = new Set(state.workspaces.map(w => w.id))
  for (const g of state.wsGone ?? []) {
    if (live.has(g.id)) continue // put back (Undo, the trash's Restore): it's there
    if (g.mergedAt !== undefined) inIt(g.mergedAt) && merged.push(row(g, g.mergedAt, true, g.agent, { took: Math.max(0, g.mergedAt - g.created) }))
    else if (inIt(g.archivedAt ?? g.at)) closed.push(row(g, g.archivedAt ?? g.at, true, g.agent, { how: g.archivedAt ? 'archived' : 'deleted' }))
  }
  return { merged: merged.sort((x, y) => y.at - x.at), closed: closed.sort((x, y) => y.at - x.at) }
}
// the SSH host a chat ran on: its workspace's, else its folder's (host:path, a host's scan); none: this Mac
const hostOf = () => {
  const ws = new Map(state.workspaces.map(w => [w.id, w.host]))
  return (c: { ws: string; dir?: string }) => (c.ws ? ws.get(c.ws) : c.dir && !c.dir.startsWith('/') && c.dir.includes(':') ? c.dir.slice(0, c.dir.indexOf(':')) : undefined) || undefined
}
// where a chat no Laki tab ran shows: the Laki project or worktree with the longest folder that holds its folder (both
// resolved), else Outside Laki · its last two folders; none said: Unknown folder. Recording mode: a private one unnamed
export function whereOf(): (dir?: string) => string {
  const veil = !!state.settings?.recording
  const real = (p: string) => {
    try {
      return realpathSync(p)
    } catch {
      return p
    }
  }
  const hid = (p?: { private?: boolean }) => veil && !!p?.private
  const places: [string, string][] = []
  const mac = state.projects.filter(p => !p.kind && !p.host) // never the sidebar's Terminals or Browsers (your home folder) or an SSH host's
  for (const p of mac) places.push([real(p.path), hid(p) ? 'A private project' : p.name])
  for (const w of state.workspaces) if (!w.host && mac.some(p => p.id === w.project)) (p => places.push([real(w.path), hid(p) || hid(w) ? 'A private workspace' : `${p?.name ? `${p.name} · ` : ''}${w.name || w.id}`]))(state.projects.find(p => p.id === w.project))
  // an SSH host's (a host's scan: its chats' folders host:path), as they are there
  for (const p of state.projects.filter(p => !p.kind && p.host)) places.push([`${p.host}:${p.path}`, hid(p) ? 'A private project' : p.name])
  for (const w of state.workspaces) if (w.host) (p => p && places.push([`${w.host}:${w.path}`, hid(p) || hid(w) ? 'A private workspace' : `${p.name} · ${w.name || w.id}`]))(state.projects.find(p => p.id === w.project && p.host))
  places.sort((a, b) => b[0].length - a[0].length)
  return dir => {
    if (!dir) return 'Unknown folder'
    const hit = places.find(([p]) => dir === p || dir.startsWith(p.endsWith('/') ? p : `${p}/`))
    const at = dir.startsWith('/') ? -1 : dir.indexOf(':')
    return hit ? hit[1] : `Outside Laki · ${at > 0 ? `${dir.slice(0, at)} · ` : ''}${dir.slice(at + 1).split('/').filter(Boolean).slice(-2).join('/')}`
  }
}
const daysJoin = (a: Days, b: Days): Days => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(d => [d, { ...b[d], ...a[d] }]))
// ponytail: claude's API retries (meterOf's retry: the Reader's line, the tab's Retrying…) come with this read too; both
// meters off, none show
export function meterTick() {
  if (state.settings?.contextMeter === false && state.settings?.costs === false) return
  let any = false
  const archived = new Set(state.workspaces.filter(w => w.archived).map(w => w.id)) // nothing to read until it's back
  for (const t of state.tabs) if (t.kind === 'agent' && (t.preset === 'claude' || t.preset === 'codex' || t.preset === 'pi') && !archived.has(t.workspace)) any = meterRead(t) || any
  for (const t of state.tabs) if (t.kind === 'agent' && (t.preset === 'grok' || t.preset === 'gemini' || t.preset === 'opencode') && !archived.has(t.workspace)) any = otherRead(t) || any
  for (const t of state.tabs) if (t.preset === 'cursor' && !archived.has(t.workspace)) any = cursorRead(t) || any
  const liveTabs = new Set(state.tabs.map(t => t.id))
  for (const id of cursorCtx.keys()) if (!liveTabs.has(id)) cursorCtx.delete(id)
  for (const id of meters.keys()) if (!liveTabs.has(id)) meters.delete(id)
  for (const id of piCtx.keys()) if (!liveTabs.has(id)) piCtx.delete(id)
  agentDaysTidy(id => liveTabs.has(id)) // grok's and agy's, closed
  for (const id of lines.keys()) if (!liveTabs.has(id)) lines.delete(id)
  if (any) changed()
}
// Grok's, Antigravity's and OpenCode's chats (agentUsage.ts): each answer into the ledger, under the tab's workspace
// (Grok's and OpenCode's at their own price, agy's parts at the API's). This Mac's only
function otherRead(t: Tab) {
  const ws = state.workspaces.find(w => w.id === t.workspace)
  if (!ws || ws.host) return false
  return agentDays(t, wsDir(ws), recs => {
    for (const x of recs) ledger(x, t.workspace)
    changed()
  })
}
const WINDOW = 200e3 // claude's context unless its model says [1m] (its transcript doesn't say)
// claude's own settings, as it reads them (the workspace's local, then its project's, then yours: its account's folder):
// a model made [1m] there (opus[1m]) runs a 1M window. ponytail: not ANTHROPIC_MODEL in an env
const claudeModelCache = new Map<string, { mtime: number; model?: string }>()
function claudeModelOf(f: string): string | undefined {
  const mtime = statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? -1
  const had = claudeModelCache.get(f)
  if (had?.mtime === mtime) return had.model
  const m = mtime < 0 ? undefined : readJson<{ model?: unknown }>(f)?.model
  const model = typeof m === 'string' && m ? m : undefined
  if (claudeModelCache.size > 200) claudeModelCache.clear()
  claudeModelCache.set(f, { mtime, model })
  return model
}
function claudeBig(tab: Tab) {
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  const files = [...(ws ? [...new Set([wsDir(ws), ws.path])].flatMap(d => ['settings.local.json', 'settings.json'].map(f => join(d, '.claude', f))) : []), join(accountNamed(tab.account)?.dir ?? homeDir('claude'), 'settings.json')]
  for (const f of files) {
    const m = claudeModelOf(f)
    if (m) return /\[1m\]/i.test(m)
  }
  return false
}
// B7: a skill the tab's chat loaded, its SKILL.md in your editor (the context meter's menu): by its name, from the
// folder the transcript said, else the workspace's .claude/skills or .codex/skills, else the agent's own skills folder
export async function skillOpen(p: { tab?: unknown; name?: unknown }) {
  const t = state.tabs.find(x => x.id === p.tab)
  const s = t && meters.get(t.id)?.m.skills?.find(x => x.name === p.name)
  if (!t || !s) throw new Error('not a skill its chat loaded')
  const ws = state.workspaces.find(w => w.id === t.workspace)
  const short = s.name.split(':').pop()!
  const dirs = [s.path?.replace(/^~(?=\/)/, homedir()), ...(ws ? [...new Set([wsDir(ws), ws.path])].map(d => join(d, `.${t.preset}`, 'skills', short)) : []), join(accountNamed(t.account)?.dir ?? homeDir(t.preset as 'claude' | 'codex'), 'skills', short)]
  const f = dirs.flatMap(d => (d ? [join(d, 'SKILL.md')] : [])).find(f => statSync(f, { throwIfNoEntry: false })?.isFile())
  if (!f) throw new Error(`${s.name}'s SKILL.md isn't where its chat said${s.path ? ` (${s.path})` : ''}`)
  await openPath(f, 'editor', ws?.project)
  return { path: f }
}
// the transcript a tab's meter reads, this chat's (contextParts.ts' breakdown)
export const meterFile = (t: Tab) => (f => (f?.endsWith(`${t.resumeId}.jsonl`) ? f : t.preset === 'claude' && t.resumeId ? transcriptOf('claude', accountNamed(t.account)?.dir ?? homeDir('claude'), t.resumeId) : undefined))(meters.get(t.id)?.file) // not read yet (only its status line said): looked for
export function meterView(t: Tab): Pick<TabView, 'context' | 'usage' | 'plan' | 'background' | 'retry' | 'skills' | 'goal' | 'warmed'> {
  if (t.preset === 'cursor') return (pct => (pct === undefined ? {} : { context: { used: pct, max: 100, share: true as const } }))(cursorCtx.get(t.id))
  const r = meters.get(t.id)
  const m = r?.file?.endsWith(`${t.resumeId}.jsonl`) ? r.m : undefined // another chat's (a /clear): until this one's is read
  const s = (x => (x?.session === t.resumeId ? x : undefined))(statusOn() ? lines.get(t.id) : undefined) // its status line's, this chat's
  const pr = t.preset === 'claude' ? presetOf(t) : undefined
  const said = t.model || pr?.model || (/--model\b/.test(pr?.args ?? '') ? pr!.args : '') // a model the tab or its profile names wins over claude's settings
  // the window claude said (the chat's, kept once the line is old), else a guess
  const max = s?.max ?? m?.max ?? (t.preset === 'pi' ? piCtx.get(t.id) : undefined) ?? (t.preset === 'claude' ? ((said ? /\[1m\]/i.test(said) : r?.big) || (m?.used ?? 0) > WINDOW ? 1e6 : WINDOW) : undefined)
  const live = s && Date.now() - s.mtime < STATUS_FRESH ? (s.used ?? (s.pct !== undefined && max ? Math.round((s.pct * max) / 100) : undefined)) : undefined
  const used = live ?? m?.used
  const bg = m && r!.bg
  const now = bg ? [...bg.bg.values()].filter(x => !t.bgTold?.includes(x.id)) : [] // not the ones a restart stopped (restoreNow told it)
  const sum = m && (r!.sum ?? m) // its subagents' and spawned threads' spend too
  const c = sum && sum.tokens > 0 ? meterCost(sum.by) : undefined
  const cost = c?.priced ? Math.round(c.cost * 1e4) / 1e4 : undefined
  const none = c && Object.keys(c.none)
  const costGuess = c?.guess ? Math.round(c.guess * 1e4) / 1e4 : undefined
  const side = m && r!.side?.tokens ? meterCost(r!.side.by) : undefined
  const goal = t.goalRun ? ownGoal(t, { cost, costGuess }) : m?.goal // A1b: Laki's
  const warm = warmedOf(t)
  return { ...(warm && { warmed: warm }), ...(goal && { goal }), ...(m?.skills?.length && { skills: m.skills }), ...(m?.retry && { retry: m.retry }), ...(bg && (now.length || bg.done?.n) && { background: { now, done: bg.done?.n ?? 0, last: bg.done?.last ?? [], ...(bg.done?.at && { at: bg.done.at }) } }), ...(m?.plan && !(m.plan.stale && planDone(m.plan)) && state.settings?.livePlan !== false && { plan: m.plan }), ...(used !== undefined && max && { context: { used, max, ...(m?.last && { last: m.last }) } }), ...(sum && sum.tokens > 0 && { usage: { tokens: sum.tokens, ...(cost !== undefined && { cost }), ...(none?.length && { unpriced: none }), ...(costGuess && { costGuess }), ...(side && { subs: { tokens: r!.side!.tokens, ...(side.priced && { cost: Math.round(side.cost * 1e4) / 1e4 }) } }) } }) }
}

// ---------- Claude's status line (settings.statusBridge, on unless false): claude pipes a JSON of its own numbers to
// its status line command at each redraw; Laki's (core's statusLineSh, in its --settings file) keeps it per tab in
// <data>/statusline/<tab>.json, then runs yours with the same input. Its context (the window it really has) and its plan
// limits win over the transcript's guess and the usage endpoint while fresh. This Mac's claude tabs only
export const statusDir = join(dir, 'statusline')
export const statusSh = join(dir, 'statusline.sh')
export const STATUS_FRESH = 10 * 60_000
export const statusOn = () => state.settings?.statusBridge !== false
type Line = { mtime: number; session?: string; model?: string /* its id */; effort?: string /* C27: what it runs with */; used?: number; pct?: number; max?: number; limits: UsageWindow[] }
const lines = new Map<string, Line>()
// a tab's, read again only when it changed (an mtime of its own); none: not written, or the setting off
export function statusOf(t: Tab): Line | undefined {
  if (!statusOn() || t.preset !== 'claude') return
  const f = join(statusDir, `${t.id}.json`)
  const mtime = statSync(f, { throwIfNoEntry: false })?.mtimeMs
  if (mtime === undefined) return void lines.delete(t.id)
  const had = lines.get(t.id)
  if (had?.mtime === mtime) return had
  const j = readJson<any>(f)
  const cw = j?.context_window
  const u = cw?.current_usage // null before its first answer
  const rl = j?.rate_limits // none before it, and with an API key
  const w = (x?: { used_percentage?: unknown; resets_at?: unknown }) => (p => p !== undefined && { utilization: p, resets_at: (r => r && new Date(r * 1000).toISOString())(num(x?.resets_at)) })(num(x?.used_percentage)) // seconds
  const line: Line = {
    mtime,
    session: typeof j?.session_id === 'string' ? j.session_id : undefined,
    model: typeof j?.model?.id === 'string' ? j.model.id : undefined,
    effort: EFFORTS.claude!.find(e => e === j?.effort?.level),
    used: u && typeof u === 'object' ? (num(u.input_tokens) ?? 0) + (num(u.cache_creation_input_tokens) ?? 0) + (num(u.cache_read_input_tokens) ?? 0) : undefined,
    pct: num(cw?.used_percentage),
    max: num(cw?.context_window_size) || undefined,
    limits: claudeWindows({ five_hour: w(rl?.five_hour), seven_day: w(rl?.seven_day) }), // the endpoint's labels
  }
  lines.set(t.id, line)
  return line
}
// usage.ts' own: an account's limits from its tabs' status lines (claude's) or transcripts' rate_limits (codex's, R4),
// chosen window by window: an idle claude rewrites its status line with the numbers it had, so the newest file can be
// behind. Of a label's readings the one with the later reset wins (a newer window); with the same reset, the higher
// percent (usage never falls inside a window), then the newer. One past its reset counts as 0, as the window shows it
// (Usage.tsx live). Fresh readings only, unless any (the endpoint isn't asked: of any age); at: the oldest reading chosen
export function statusLimits(w: { agent: string; account: string }, now = Date.now(), any = false) {
  const best = new Map<string, { w: UsageWindow; at: number }>()
  const take = (windows: UsageWindow[], at: number) => {
    if (!any && now - at >= STATUS_FRESH) return
    for (const x of windows) {
      const b = best.get(x.label)
      const [r, rb] = [x.resets ?? 0, b?.w.resets ?? 0]
      if (!b || r > rb || (r === rb && (x.used > b.w.used || (x.used === b.w.used && at > b.at)))) best.set(x.label, { w: x, at })
    }
  }
  for (const t of state.tabs)
    if (t.preset === w.agent && (t.account ?? HOME_ACCOUNT) === w.account) {
      if (w.agent === 'claude') (s => s?.limits.length && take(s.limits, s.mtime))(statusOf(t))
      else if (w.agent === 'codex') (l => l && take(l.windows, l.at))(meters.get(t.id)?.m.limits)
    }
  if (!best.size) return
  return { windows: [...best.values()].map(x => x.w), at: Math.min(...[...best.values()].map(x => x.at)) }
}
// your own status line, as claude reads it (the project's local settings, its committed ones, the account's, yours): the
// first command, resolved at the tab's start (a change waits for its restart). Never Laki's own: it would run itself.
// The project's from its own folder only, as .laki.json (core's cfgRead): never a worktree's, whose branch (a PR's
// checkout, an agent's edit) would pick the command Laki runs. ponytail: not managed settings, nor its padding (Laki's is 0)
export function ownStatusLine(ws: Workspace, t: Tab): string | undefined {
  const a = accountNamed(t.account)?.dir
  const root = state.projects.find(p => p.id === ws.project)?.path
  for (const f of [...(root ? [join(root, '.claude/settings.local.json'), join(root, '.claude/settings.json')] : []), ...(a ? [join(a, 'settings.json')] : []), join(homeDir('claude'), 'settings.json')]) {
    const s = readJson<any>(f)?.statusLine
    if (s?.type === 'command' && typeof s.command === 'string' && s.command.trim()) return s.command.includes(statusSh) ? undefined : s.command
  }
}
// a closed tab's (core's closeTab), and hourly every gone tab's
export const statusGone = (id: string) => (rmSync(join(statusDir, `${id}.json`), { force: true }), unwatch(id), readers.delete(id), readerV.delete(id)) // R22: its Reader's watches too, as it closes
export function statusTidy() {
  const live = new Set(state.tabs.map(t => t.id))
  for (const f of existsSync(statusDir) ? readdirSync(statusDir) : []) if (!live.has(f.replace(/(\.\d+)?\.(json|tmp)$/, ''))) rmSync(join(statusDir, f), { force: true })
}

// today's, the workspaces that used most first (5; all: every one, the burn cap's); unpriced: the models with no price,
// their tokens; costGuess: what the caps count those at (A88)
export function todayView(all = false): Today | undefined {
  todayFlush()
  const chats = Object.values(spentNow().chats)
  if (!chats.length) return
  const wsById = new Map(state.workspaces.map(y => [y.id, y]))
  const privProj = new Set(state.projects.filter(p => p.private).map(p => p.id))
  const ws = new Map<string, Today['ws'][number]>()
  const none = new Map<string, number>()
  let guess = 0
  let tokens = 0
  let cost = 0
  const out: { tokens: number; cost: number; costGuess?: number } = { tokens: 0, cost: 0 } // the chats no Laki tab ran
  for (const c of chats) {
    let w = out
    if (c.ws) {
      const x = ws.get(c.ws) ?? { ws: c.ws, tokens: 0, cost: 0 }
      ws.set(c.ws, x)
      const live = wsById.get(c.ws)
      x.name = live ? (!live.private && !privProj.has(live.project) ? live.name || live.id : undefined) : (c.name ?? x.name) // its name now (none if private), a removed one's as it was kept
      w = x
    }
    for (const [model, r] of Object.entries(c.models)) {
      const n = rowTokens(r)
      const usd = rowCost(model, r)
      ;(w.tokens += n), (tokens += n)
      if (usd === undefined || (model && isOld(r) && !usd && !priceOf(model))) {
        none.set(model, (none.get(model) ?? 0) + n)
      } else (w.cost += usd), (cost += usd)
      const g = rowGuess(model, r)
      if (g) (guess += g), (w.costGuess = (w.costGuess ?? 0) + g)
    }
  }
  return { tokens, cost: Math.round(cost * 100) / 100, ws: [...ws.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens).slice(0, all ? undefined : 5).map(w => ({ ...w, cost: Math.round(w.cost * 100) / 100 })), ...(guess > 0 && { costGuess: Math.round(guess * 100) / 100 }), ...(out.tokens > 0 && { out: { tokens: out.tokens, cost: Math.round(out.cost * 100) / 100 } }), ...(none.size && { unpriced: [...none].map(([model, tokens]) => ({ model, tokens })).sort((a, b) => b.tokens - a.tokens) }) }
}

// Search chats (⇧⌘F, ⌘K): every claude and codex chat Laki knows: its workspaces' agent tabs (an archived one's too) and
// the tabs closed there that ⇧⌘T keeps, newest file first, each read a line at a time (never whole). What you and the
// agent said, case-insensitively, spaces as one (tools: the tools' calls and output too); newest first, limit hits (50)
// or what SEARCH_MS found, then more (late: cut by time, not by the limit; ms: a shorter time, Search everywhere's quick
// look). Recording mode: no private workspace's. A host's (SSH) chats are there: left out
const SEARCH_MS = 3000
const LAST_ONLY = new Set(['gemini', 'grok', 'opencode', 'cursor']) // F116: their chats are in stores of their own
let searchN = 0 // the newest search: an older one still reading stops (the window asked again as you typed)
// own (F110, history.ts): one project's, without the chat of the agent that asks, wide characters of each, secrets out
// before it's cut; it stops no search of yours, nor is stopped by one
export async function chatSearch(p: { q?: unknown; limit?: unknown; tools?: unknown; ms?: unknown }, own?: { project: string; tab: Tab; wide: number }): Promise<{ hits: ChatHit[]; more?: true; late?: true; skipped?: ChatSkip[] }> {
  const q = String(p?.q ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
  if (!q) throw new Error('search for what?')
  const limit = Math.max(1, Math.min(200, Math.floor(Number(p.limit) || 50)))
  const tools = p.tools === true
  const end = Date.now() + Math.max(50, Math.min(SEARCH_MS, Math.floor(Number(p.ms) || SEARCH_MS)))
  const mine = own ? 0 : ++searchN
  const stale = () => !own && mine !== searchN
  const wide = own?.wide ?? 160
  const clean = (s: string) => (own ? redact(s) : s).replace(/\s+/g, ' ').trim()
  let late = false // out of time (or a newer search began), not out of room
  const veil = !!state.settings?.recording
  const hid = new Set(veil ? state.projects.filter(x => x.private).map(x => x.id) : [])
  const files = new Map<string, Omit<ChatHit, 'at' | 'who' | 'text' | 'id'> & { mtime: number; last?: ChatHit /* F116: no file to read: this is all of it */ }>()
  const add = (ws: Workspace, agent: string | undefined, id: string | undefined, account: string | undefined, name: string, tab?: string) => {
    if ((agent !== 'claude' && agent !== 'codex' && agent !== 'pi') || !id || (own && (tab === own.tab.id || id === own.tab.resumeId))) return
    const live = tab ? state.tabs.find(t => t.id === tab) : undefined
    const file = agent === 'pi' ? (live ? piChat(live)?.file : transcriptOf('pi', piDir({ ...process.env, ...state.settings?.env }), id)) : live ? chatFile(live)?.file : transcriptOf(agent, accountNamed(account)?.dir ?? homeDir(agent), id) // a tab's: Laki's copy when its own is gone
    const st = file && !files.has(file) ? statSync(file, { throwIfNoEntry: false }) : undefined
    if (st) files.set(file!, { ws: ws.id, ...(tab && { tab }), name, agent, mtime: st.mtimeMs })
  }
  // F116: an agent whose chat Laki doesn't read: its last answer (reply.ts), said to be that, in the files' order as one of
  // them (a search with a bigger limit goes on where a smaller one ended: Telegram's pages); what's left out, by host and agent
  const skip = new Map<string, ChatSkip>()
  const skipped = (k: Omit<ChatSkip, 'n'>) => (key => skip.set(key, { ...k, n: (skip.get(key)?.n ?? 0) + 1 }))(k.host ?? k.agent!)
  for (const w of state.workspaces) {
    if ((veil && (w.private || hid.has(w.project))) || (own && w.project !== own.project)) continue
    if (w.host) {
      if (!w.archived) skipped({ host: w.host })
      continue
    }
    for (const t of state.tabs)
      if (t.workspace === w.id && t.kind === 'agent' && t.id !== own?.tab.id) {
        add(w, t.preset, t.resumeId, t.account, t.name, t.id)
        if (t.preset && LAST_ONLY.has(t.preset)) {
          const flat = clean(lastKept(t.id))
          if (flat) skipped({ agent: t.preset })
          const i = flat.toLowerCase().indexOf(q)
          const from = Math.max(0, Math.min(i - (wide >> 1) + 30, flat.length - wide))
          const at = rtOf(t.id).endAt ?? lastAt(t.id)
          const is = { ws: w.id, tab: t.id, name: t.name, agent: t.preset }
          if (i >= 0) files.set(`last ${t.id}`, { ...is, mtime: at ?? 0, last: { ...is, ...(at && { at }), who: 'agent', text: `${from > 0 ? '…' : ''}${redact(flat.slice(from, from + wide))}${from + wide < flat.length ? '…' : ''}`, id: 'last', only: 'last' } })
        }
        const k = keptOnly(t) // a restored tab's old chat, Laki's copy
        const st = k && !files.has(k) ? statSync(k, { throwIfNoEntry: false }) : undefined
        if (st && (t.preset === 'claude' || t.preset === 'codex')) files.set(k!, { ws: w.id, tab: t.id, name: t.name, agent: t.preset, mtime: st.mtimeMs })
      }
    for (const c of w.closed ?? []) add(w, c.preset, c.resumeId, c.account, c.name)
  }
  // a word of q as the JSON line has it (no quote, backslash or other escape): lines without it aren't parsed
  const pre = q.split(' ').filter(w => /^[\x20-\x7e]+$/.test(w) && !/["\\]/.test(w)).sort((a, b) => b.length - a.length)[0]
  const hits: ChatHit[] = []
  let more = false
  for (const [file, f] of [...files].sort((a, b) => b[1].mtime - a[1].mtime)) {
    if (hits.length >= limit) {
      more = true
      break
    }
    if (f.last) {
      hits.push(f.last)
      continue
    }
    if (Date.now() > end || stale()) {
      more = late = true
      continue // the last answers still to come cost nothing
    }
    const room = limit - hits.length
    const found: ChatHit[] = [] // this file's newest room, oldest first
    const input = createReadStream(file, { encoding: 'utf8' })
    const lines = createInterface({ input, crlfDelay: Infinity })
    let n = 0
    try {
      for await (const line of lines) {
        n++
        if (Date.now() > end || stale()) {
          more = late = true
          break
        }
        if (pre && !line.toLowerCase().includes(pre)) continue
        for (const s of saidIn(f.agent, line, tools)) {
          const flat = clean(s.text)
          const i = flat.toLowerCase().indexOf(q)
          if (i < 0) continue
          const from = Math.max(0, Math.min(i - (wide >> 1) + 30, flat.length - wide))
          found.push({ ws: f.ws, ...(f.tab && { tab: f.tab }), name: f.name, agent: f.agent, ...(s.at && { at: s.at }), who: s.who, text: `${from > 0 ? '…' : ''}${flat.slice(from, from + wide)}${from + wide < flat.length ? '…' : ''}`, id: s.id ?? `L${n}` })
          if (found.length > room) (found.shift(), (more = true))
        }
      }
    } catch {} // a file gone meanwhile: what it had
    lines.close()
    input.destroy()
    hits.push(...found.reverse())
  }
  return { hits, ...(skip.size && { skipped: [...skip.values()] }), ...(more && { more: true as const }), ...(late && hits.length < limit && { late: true as const }) } // full: more of it, not late
}

// one transcript line's messages for chatSearch (share.ts' chatOf: what you and the agent said, the tools' calls), with
// the tools' output when asked (claude's tool_result, codex's function_call_output) and the line's id (claude's uuid)
function saidIn(agent: string, line: string, tools: boolean): { who: 'you' | 'agent' | 'tool'; text: string; at?: number; id?: string }[] {
  let j: { uuid?: unknown; timestamp?: string; type?: string; message?: { content?: unknown }; payload?: { type?: unknown; output?: unknown } }
  try {
    j = JSON.parse(line) ?? {}
  } catch {
    return []
  }
  const id = typeof j.uuid === 'string' ? j.uuid : undefined
  const out: { who: 'you' | 'agent' | 'tool'; text: string; at?: number; id?: string }[] = chatOf(agent, line)
    .filter(s => s.who === 'you' || s.who === 'agent' || (tools && s.who === 'tool'))
    .map(s => ({ who: s.who as 'you' | 'agent' | 'tool', text: s.text, at: s.at, id }))
  if (!tools) return out
  const at = (t => (Number.isFinite(t) ? t : undefined))(Date.parse(String(j.timestamp)))
  const text = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => (typeof x?.text === 'string' ? x.text : '')).join('\n') : '')
  const content = j.message?.content
  if (agent === 'claude' && j.type === 'user' && Array.isArray(content)) for (const x of content) x?.type === 'tool_result' && out.push({ who: 'tool', text: text(x.content), at, id })
  if (agent === 'codex' && j.type === 'response_item' && /_output$/.test(String(j.payload?.type))) out.push({ who: 'tool', text: text(j.payload?.output), at })
  return out.filter(s => s.text)
}

// ---------- where a workspace's tokens went (shared/spend.ts): its claude and codex tabs' transcripts as entries (their
// subagents' and spawned threads' too: extraFiles), kept by file and size (a transcript read again only once it grew), then one breakdown over them all. wsSpend: the user's, an
// agent's for its own workspace (main.ts' agentNo); laki spend, Info's and the Proof card's Where it went
const spendKept = new Map<string, { size: number; at: number; entries: SpendEntry[] }>()
const SPEND_AGAIN = 30_000 // a transcript that grew (an agent at work) read again at most this often: an estimate needn't be live
const SPEND_READ = 64 << 20 // ponytail: a transcript's last 64 MB; its start left out past that (a cut line is skipped)
// time (API 281): where its turns' minutes went (shared/spend.ts timeBreakdown); tab: that tab's alone, last: its last
// turn (a Reader turn's card); from each tab's own chat only (a codex thread's turns are its own, inside the parent's)
export function wsSpend(p: { ws?: unknown; tab?: string; last?: boolean }): Spend & { tabs: number; time: TimeSpent } {
  const ws = findWs(String(p?.ws ?? ''))
  const entries: SpendEntry[] = []
  const own: SpendEntry[] = [] // the tabs' own chats: their turns' time
  let tabs = 0
  for (const t of state.tabs.filter(t => t.workspace === ws.id && (t.preset === 'claude' || t.preset === 'codex') && (!p?.tab || t.id === p.tab))) {
    const c = !ws.host && t.resumeId ? chatFile(t) : undefined
    if (!c?.file || !statSync(c.file, { throwIfNoEntry: false })?.size) continue
    const main = spendOf(t, c.file, ws.path)
    own.push(...main)
    entries.push(...main)
    for (const f of extraFiles(t, { file: c.file, kept: c.kept, kids: meters.get(t.id)?.kids })) entries.push(...spendOf(t, f, ws.path))
    tabs++
  }
  return { ...spendBreakdown(entries), tabs, time: timeBreakdown(own, { last: p?.last === true }) }
}
function spendOf(t: Tab, f: string, cwd: string): SpendEntry[] {
  const size = statSync(f, { throwIfNoEntry: false })?.size ?? 0
  if (!size) return []
  let kept = spendKept.get(f)
  if (kept?.size !== size && !(kept && Date.now() - kept.at < SPEND_AGAIN)) {
    const fd = openSync(f, 'r')
    const buf = Buffer.allocUnsafe(Math.min(size, SPEND_READ))
    let got = 0
    try {
      got = readSync(fd, buf, 0, buf.length, size - buf.length)
    } finally {
      closeSync(fd)
    }
    kept = { size, at: Date.now(), entries: spendEntries(t.preset!, buf.subarray(0, got).toString('utf8'), cwd) }
    spendKept.delete(f)
    spendKept.set(f, kept)
    if (spendKept.size > 200) spendKept.delete(spendKept.keys().next().value!)
  }
  return kept.entries
}
