// A66: agents' mail and a workspace's shared facts. Mail: each message one agent sends another (main.ts send, signed
// as S63's with its id and what it answers) kept here too, for laki_inbox: the caller tab's, unread first, read as it's
// listed; a reply (laki_inbox's re) answers one the caller got, to its sender. A78: the newest MAIL_MAX in all, kept in
// <data>/mail.json (0600, writeAtomic; DATA_SECRETS: never in a backup), each redacted and MAIL_TEXT at most, so a
// reply by re works after a restart; a removed workspace's go with it (core's dropWs: mailDrop); the window reads a
// workspace's (mailList: Info's Team mail). Shared: a workspace's small board of
// facts its agents read and write (laki_shared), <data>/shared/<ws>.json (0600): KEYS keys, SHARED_MAX bytes, each
// key's value, author and time; version moves with every change, and a set or rm given an older version is refused.
// S67: in Laki's data folder, not the storage folder: that one is its agent's to write (a sandboxed one's too), where an
// author of "you" would pass as the user's; core's dropWs removes it with the workspace
import { randomBytes } from 'node:crypto'
import { closeSync, constants, existsSync, mkdirSync, openSync, readSync, rmSync } from 'node:fs'
import { readJson } from '../shared/conn.ts'
import { redact } from './share.ts'
import { join } from 'node:path'
import type { Msg, Tab, Workspace } from '../shared/types.ts'
import { writeAtomic } from '../shared/conn.ts'
import { agentTab, broadcast, changed, findWs, log, state, storageOf } from './core.ts'
import { dir } from './dir.ts'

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
  const told = () => new Set([m.ws, m.fromWs]).forEach(w => w && broadcast({ ev: 'mail', ws: w })) // Info's Team mail loads it again
  return { id: m.id, keep: () => (mail().push(m), mail().splice(0, Math.max(0, mail().length - MAIL_MAX)), mailSave(), told()) }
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
// laki_inbox: the caller tab's mail, unread first (marked read), or all its 20 newest; id: one it got (a reply's sender)
export function inbox(p: { from?: unknown; id?: unknown; all?: unknown }) {
  const me = agentTab(p.from)
  if (!me) throw new Error('an inbox is an agent tab’s: call it from one')
  const mine = mail().filter(m => m.to === me.id)
  if (p.id !== undefined) return (m => (m ? { msg: m } : (() => { throw new Error(`no message ${String(p.id)} of yours`) })()))(mine.find(m => m.id === p.id))
  const list = p.all === true ? mine.slice(-20) : mine.filter(m => !m.read)
  for (const m of list) m.read = true
  if (list.length) mailSave()
  return { messages: list.map(({ read: _, ...m }) => m), total: mine.length }
}

const KEYS = 64
const SHARED_MAX = 64 << 10
type Board = { version: number; keys: Record<string, { value: string; by: string; at: number }> }
const boardFile = (ws: string) => join(dir, 'shared', `${ws}.json`)
// a board's text: SHARED_MAX bytes at most (a bigger one is none), never through a link
function capped(file: string): string | undefined {
  let fd: number | undefined
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const buf = Buffer.alloc(SHARED_MAX + 1)
    const n = readSync(fd, buf, 0, buf.length, 0)
    return n > SHARED_MAX ? undefined : buf.toString('utf8', 0, n)
  } catch {
    return undefined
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
// laki_shared: get, set, rm or list a workspace's facts (its own, or a worker's it started: rpcGates' own reads)
export function shared(p: { from?: unknown; ws?: unknown; op?: unknown; key?: unknown; value?: unknown; version?: unknown; byBot?: unknown /* main.ts' own word: a bot's call */ }) {
  const w = findWs(String(p.ws ?? ''))
  if (!storageOf(w)) throw new Error('a shared board is for a workspace on this Mac')
  const ws = w.id
  const file = boardFile(ws)
  const b = boardOf(w)
  const key = typeof p.key === 'string' ? p.key.trim() : ''
  const toAgent = agentTab(p.from) && { toAgent: true as const } // F76: laki shared fences what an agent reads (tools.ts factsSaid)
  if (p.op === 'list') return { version: b.version, ...toAgent, keys: Object.entries(b.keys).map(([k, v]) => ({ key: k, ...v })) }
  keyOk(key)
  if (p.op === 'get') return { version: b.version, ...toAgent, key, ...(b.keys[key] ?? { value: null }) }
  if (p.op !== 'set' && p.op !== 'rm') throw new Error('op: get, set, rm or list')
  if (p.version !== undefined && p.version !== b.version) throw new Error(`stale: the board is at version ${b.version} now (get it again, then set)`)
  const by = agentTab(p.from)?.name ?? (typeof p.byBot === 'string' && p.byBot ? `bot ${state.bots?.find(b => b.id === p.byBot)?.name ?? p.byBot}` : 'you') // S67: 'you' only for the user's own call
  if (p.op === 'rm') delete b.keys[key]
  else {
    if (typeof p.value !== 'string') throw new Error('value: text (JSON as text, if you like)')
    if (!b.keys[key] && Object.keys(b.keys).length >= KEYS) throw new Error(`${KEYS} keys at most: rm one first`)
    b.keys[key] = { value: p.value, by, at: Date.now() }
  }
  b.version++
  const text = JSON.stringify(b)
  if (Buffer.byteLength(text) > SHARED_MAX) throw new Error('the board is full: 64 KB at most (rm some)')
  put(file, text)
  broadcast({ ev: 'shared', ws }) // Info's Shared facts load it again
  changed() // A72: viewTick moves: laki mcp's laki://ws/<id>/shared subscribers look again
  return { ok: true, version: b.version }
}
