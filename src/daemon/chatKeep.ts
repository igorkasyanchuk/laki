// A138: what a chat drops past KEEP lines (ai.ts `changed`) stays readable: a bot's chats' under its Previous chats
// (<bot>/chats/<ISO time>.json, read by botChats and botSearch), the AI page's among its earlier chats
// (ai-chats/<at>-<hex>.json). One file for a chat, named by its first cut (Thread.earlier), closed by the chat's end (a fresh
// one, New chat), which writes the rest there. A spec's and an extension's chats keep the plain cut. And the AI page's
// earlier chats themselves, their list and their files
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { type AiMsg, type AiPast, askOpen } from '../shared/types.ts'
import { log } from './core.ts'
import { dir } from './dir.ts'

const STEP = 100
// how many lines from its start go: none till it's past keep, then at least STEP, up to where a turn starts (your line), so
// it happens once in many turns; one turn longer than that is cut inside
export function cutAt(chat: AiMsg[], keep: number): number {
  const over = chat.length - keep
  if (over <= 0) return 0
  const i = chat.findIndex((m, at) => at >= Math.max(over, STEP) && m.role === 'user')
  return i > 0 && chat.length - i >= keep / 2 ? i : over
}
export type Earlier = { n: number; name: string }
// the lines a crash wrote here and not yet left out of the chat's own file: not twice
function past(had: AiMsg[], add: AiMsg[]): AiMsg[] {
  const key = (l: AiMsg[]) => JSON.stringify(l)
  for (let k = Math.min(had.length, add.length); k > 0; k--) if (had.at(-1)!.at === add[k - 1].at && key(had.slice(-k)) === key(add.slice(0, k))) return add.slice(k)
  return add
}
export const chatIn = (f: string): AiMsg[] => {
  try {
    const j = JSON.parse(readFileSync(f, 'utf8'))
    return Array.isArray(j?.chat) ? j.chat : []
  } catch {
    return []
  }
}
// more: what the AI page's take-up needs (its sessions), once it's closed
export function keepLines(d: string, name: string, lines: AiMsg[], at: number, more: object = {}): Earlier {
  mkdirSync(d, { recursive: true, mode: 0o700 })
  const had = chatIn(join(d, name))
  const chat = [...had, ...past(had, lines)]
  writeAtomic(join(d, name), JSON.stringify({ chat, ...more, at }), 0o600)
  return { n: chat.length, name }
}
// a chat as it's kept from now: what's past KEEP written to its file first, an open question or Inbox card never cut
export function chatCut(chat: AiMsg[], keep: number, at: { dir: string; name: () => string; had?: Earlier } | undefined): { chat: AiMsg[]; earlier?: Earlier } {
  if (!at) return { chat: [...chat.slice(0, -keep).filter(m => m.ask?.inbox && askOpen(m)), ...chat.slice(-keep)] }
  const i = cutAt(chat, keep)
  if (!i) return { chat, earlier: at.had }
  const out = chat.slice(0, i).filter(m => !askOpen(m))
  try {
    return { chat: [...chat.slice(0, i).filter(askOpen), ...chat.slice(i)], earlier: keepLines(at.dir, at.had?.name ?? at.name(), out, chat[i - 1].at) }
  } catch (e) {
    log(`a chat's earlier messages: ${(e as Error).message}: kept in it`) // a full disk: in the chat till it can
    return { chat, earlier: at.had }
  }
}

// ---------- the AI page's earlier chats (its sidebar)
const PAST_MAX = 100 // ponytail: the newest kept; older ones go as a new one is kept
const PAST_ID = /^\d+-[0-9a-f]{6}$/
export const pastDir = join(dir, 'ai-chats')
export const pastName = (at: number) => `${at}-${randomBytes(3).toString('hex')}.json`
type Past = { chat: AiMsg[]; resume: Record<string, string | undefined>; seen?: Record<string, number>; at: number }
// the AI page's chat kept among them, once something was asked in it, after what it dropped (earlier)
export function shelve(t: Past & { earlier?: Earlier }) {
  if (!t.earlier && !t.chat.some(m => m.role === 'user')) return
  keepLines(pastDir, t.earlier?.name ?? pastName(t.at), t.chat, t.at, { resume: t.resume, seen: t.seen })
  const all = pastFiles().sort((a, b) => parseInt(a) - parseInt(b))
  for (const f of all.slice(0, Math.max(0, all.length - PAST_MAX))) rmSync(join(pastDir, f), { force: true })
}
const pastFiles = () => {
  try {
    return readdirSync(pastDir).filter(f => PAST_ID.test(f.slice(0, -5)) && f.endsWith('.json'))
  } catch {
    return []
  }
}
export function readPast(id: string): Past | null {
  if (!PAST_ID.test(String(id))) return null
  try {
    const j = JSON.parse(readFileSync(join(pastDir, `${id}.json`), 'utf8'))
    return { chat: Array.isArray(j.chat) ? j.chat : [], resume: j.resume && typeof j.resume === 'object' ? j.resume : {}, seen: j.seen, at: Number(j.at) || 0 }
  } catch {
    return null
  }
}
// the list, newest first: each one's first ask as its title; open: the file the chat on the page still adds to (its own
// first lines): not one of them yet
// ponytail: each file read once (they don't change once kept), its row kept here; a gone one drops out
const pastRows = new Map<string, AiPast>()
export function pastList(open?: string): AiPast[] {
  const files = pastFiles().filter(f => f !== open)
  for (const id of pastRows.keys()) if (!files.includes(`${id}.json`)) pastRows.delete(id)
  return files
    .map(f => {
      const id = f.slice(0, -5)
      let row = pastRows.get(id)
      if (!row) {
        const j = readPast(id)
        const first = j?.chat.find(m => m.role === 'user')
        pastRows.set(id, (row = { id, title: first?.text.trim().split('\n')[0].slice(0, 100) || (first?.images?.length ? 'An image' : 'A chat'), at: j?.at || parseInt(id), n: j?.chat.length ?? 0 }))
      }
      return row
    })
    .sort((a, b) => b.at - a.at)
}
export function pastRm(id: string) {
  if (!PAST_ID.test(String(id))) throw new Error('no such chat')
  rmSync(join(pastDir, `${id}.json`), { force: true })
}
export const pastThere = (d: string, e?: Earlier) => (e && existsSync(join(d, e.name)) ? e : undefined)
