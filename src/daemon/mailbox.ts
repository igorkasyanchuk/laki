// A66: agents' mail and a workspace's shared facts. Mail: each message one agent sends another (main.ts send, signed
// as S63's with its id and what it answers) kept here too, for laki_inbox: the caller tab's, unread first, read as it's
// listed; a reply (laki_inbox's re) answers one the caller got, to its sender. ponytail: in memory, the newest MAIL_MAX
// in all; a restart empties it (each message was typed into its tab anyway). Shared: a workspace's small board of
// facts its agents read and write (laki_shared), <storage>/.laki-shared.json (0600): KEYS keys, SHARED_MAX bytes, each
// key's value, author and time; version moves with every change, and a set or rm given an older version is refused
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Msg, Tab } from '../shared/types.ts'
import { writeAtomic } from '../shared/conn.ts'
import { agentTab, broadcast, findWs, storageOf } from './core.ts'

const MAIL_MAX = 500
const box: Msg[] = []
// a message on its way (an agent's send): its id, re checked (one the sender got, else refused); keep() once it went
export function mailPut(to: string, by: Tab, text: string, re?: unknown) {
  if (re !== undefined && !box.some(m => m.id === re && m.to === by.id)) throw new Error(`re: ${String(re)} isn't a message you got (laki_inbox lists them)`)
  const m: Msg = { id: `m${randomBytes(4).toString('hex')}`, to, from: by.id, fromName: by.alias ? `@${by.alias}` : by.name, ...(typeof re === 'string' && { re }), text, at: Date.now() }
  return { id: m.id, keep: () => (box.push(m), box.splice(0, Math.max(0, box.length - MAIL_MAX))) }
}
// laki_inbox: the caller tab's mail, unread first (marked read), or all its 20 newest; id: one it got (a reply's sender)
export function inbox(p: { from?: unknown; id?: unknown; all?: unknown }) {
  const me = agentTab(p.from)
  if (!me) throw new Error('an inbox is an agent tab’s: call it from one')
  const mine = box.filter(m => m.to === me.id)
  if (p.id !== undefined) return (m => (m ? { msg: m } : (() => { throw new Error(`no message ${String(p.id)} of yours`) })()))(mine.find(m => m.id === p.id))
  const list = p.all === true ? mine.slice(-20) : mine.filter(m => !m.read)
  for (const m of list) m.read = true
  return { messages: list.map(({ read: _, ...m }) => m), total: mine.length }
}

const KEYS = 64
const SHARED_MAX = 64 << 10
type Board = { version: number; keys: Record<string, { value: string; by: string; at: number }> }
const boardFile = (ws: string) => (at => (at ? join(at, '.laki-shared.json') : (() => { throw new Error('a shared board is for a workspace on this Mac') })()))(storageOf(findWs(ws)))
function boardOf(file: string): Board {
  try {
    const b = JSON.parse(readFileSync(file, 'utf8'))
    return b && typeof b.version === 'number' && b.keys && typeof b.keys === 'object' ? b : { version: 0, keys: {} }
  } catch {
    return { version: 0, keys: {} }
  }
}
// laki_shared: get, set, rm or list a workspace's facts (its own, or a worker's it started: rpcGates' own reads)
export function shared(p: { from?: unknown; ws?: unknown; op?: unknown; key?: unknown; value?: unknown; version?: unknown }) {
  const ws = findWs(String(p.ws ?? '')).id
  const file = boardFile(ws)
  const b = boardOf(file)
  const key = typeof p.key === 'string' ? p.key.trim() : ''
  if (p.op === 'list') return { version: b.version, keys: Object.entries(b.keys).map(([k, v]) => ({ key: k, ...v })) }
  if (!/^[\w.:/-]{1,64}$/.test(key)) throw new Error('key: letters, digits and . _ : / - (64 at most)')
  if (p.op === 'get') return { version: b.version, key, ...(b.keys[key] ?? { value: null }) }
  if (p.op !== 'set' && p.op !== 'rm') throw new Error('op: get, set, rm or list')
  if (p.version !== undefined && p.version !== b.version) throw new Error(`stale: the board is at version ${b.version} now (get it again, then set)`)
  const by = agentTab(p.from)?.name ?? 'you'
  if (p.op === 'rm') delete b.keys[key]
  else {
    if (typeof p.value !== 'string') throw new Error('value: text (JSON as text, if you like)')
    if (!b.keys[key] && Object.keys(b.keys).length >= KEYS) throw new Error(`${KEYS} keys at most: rm one first`)
    b.keys[key] = { value: p.value, by, at: Date.now() }
  }
  b.version++
  const text = JSON.stringify(b)
  if (Buffer.byteLength(text) > SHARED_MAX) throw new Error('the board is full: 64 KB at most (rm some)')
  mkdirSync(join(file, '..'), { recursive: true })
  writeAtomic(file, text, 0o600)
  broadcast({ ev: 'shared', ws }) // Info's Shared facts load it again
  return { ok: true, version: b.version }
}
