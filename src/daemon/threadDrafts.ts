// F102: an agent's drafts of its replies to its own PR's review threads (laki_review_reply, laki pr . --draft-reply): what
// it did (fixed), why it won't, or a question back. Only the user posts one, as themselves: Send, or Send all after one
// confirm (threadDraftsSend: one after another, a failure stops and says what went), through prThreadReply, a fixed one
// through prThreadResolve. One a thread; gone once sent, dropped, its thread resolved, or with the workspace. A thread
// with a comment newer than its draft is stale: marked, left out of Send all. <data>/agent-notes/<ws>.threads.json (0600);
// annotAt moves as they change, so Review and Changes read them again. Recording mode: none
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { HIDDEN, type ThreadDraft } from '../shared/types.ts'
import { writeAtomic } from '../shared/conn.ts'
import { agentCaller, agentTab, annotAt, changed, findWs, prOf, state } from './core.ts'
import { dir } from './dir.ts'
import { prThreadReply, prThreadResolve, prThreads } from './pr.ts'

const TEXT_MAX = 2000
const STATES = ['fixed', 'wont', 'question'] as const
const UNSEEN = new RegExp(HIDDEN.source, 'gu')
const fileOf = (ws: string) => join(dir, 'agent-notes', `${ws.replace(/[^\w-]/g, '_')}.threads.json`)
function read(ws: string): ThreadDraft[] {
  try {
    const l = JSON.parse(readFileSync(fileOf(ws), 'utf8'))
    return Array.isArray(l) ? l : []
  } catch {
    return []
  }
}
const write = (ws: string, l: ThreadDraft[]) => (mkdirSync(join(dir, 'agent-notes'), { recursive: true, mode: 0o700 }), writeAtomic(fileOf(ws), JSON.stringify(l), 0o600), annotAt.set(ws, Date.now()), changed())
export const threadDraftsDrop = (ws: string) => rmSync(fileOf(ws), { force: true })
const clean = (text: unknown) => (typeof text === 'string' ? text.replace(UNSEEN, '').trim() : '')
const stateOf = (s: unknown) => {
  if (!STATES.includes(s as never)) throw new Error('state: fixed, wont or question')
  return s as ThreadDraft['state']
}

// an agent's, on a thread of its own workspace's PR that isn't resolved
export async function threadDraft(p: { from?: unknown; thread?: unknown; text?: unknown; state?: unknown; commit?: unknown }) {
  const ws = agentCaller(p.from)
  if (!ws) throw new Error("only an agent drafts a reply, on its own workspace's PR (from its tab)")
  const pr = prOf(ws)
  if (!pr) throw new Error('your workspace has no PR')
  const text = clean(p.text)
  if (!text) throw new Error(`text: your reply (${TEXT_MAX.toLocaleString('en')} characters at most)`)
  if (text.length > TEXT_MAX) throw new Error(`too long: ${TEXT_MAX.toLocaleString('en')} characters at most`)
  const how = stateOf(p.state ?? 'fixed')
  const commit = typeof p.commit === 'string' && /^[0-9a-f]{7,40}$/i.test(p.commit.trim()) ? p.commit.trim().slice(0, 12) : undefined
  const t = (await prThreads(ws, true)).find(x => x.id && x.id === String(p.thread ?? '').trim())
  if (!t) throw new Error(`no thread ${String(p.thread)} on PR #${pr.number}: the review's message has each one's id`)
  if (t.resolved) throw new Error('that thread is resolved')
  const tab = agentTab(p.from)
  const d: ThreadDraft = { thread: t.id!, text, state: how, at: Date.now(), ...(commit && { commit }), ...(tab && { tab: tab.id, agent: tab.name }) }
  write(ws, [...read(ws).filter(x => x.thread !== d.thread), d])
  return { ok: true, drafts: read(ws).length, note: 'Kept as a draft: the user reads it and posts it. Nothing is on GitHub.' }
}
export function threadDrafts(p: { ws?: unknown }): ThreadDraft[] {
  const ws = findWs(String(p.ws))
  return state.settings?.recording ? [] : read(ws.id)
}
// the user's: its words or state, or gone
export function threadDraftSet(p: { ws?: unknown; thread?: unknown; text?: unknown; state?: unknown; drop?: unknown }) {
  const ws = findWs(String(p.ws))
  const l = read(ws.id)
  const d = l.find(x => x.thread === p.thread)
  if (!d) throw new Error('no such draft')
  if (p.drop === true) return write(ws.id, l.filter(x => x !== d))
  if (p.text !== undefined) (d.text = clean(p.text)), (d.at = Date.now()) // yours now: you've read what's there
  if (p.state !== undefined) d.state = stateOf(p.state)
  write(ws.id, l)
}
const sending = new Set<string>()
// posts them as the user: thread: that one, stale or not; else every one that isn't stale, in the order they were drafted.
// seen (the window's): each one's words and state as you read them, by its thread: one its agent wrote or changed since
// (Send all's confirm was open meanwhile) isn't posted as you
export async function threadDraftsSend(p: { ws?: unknown; thread?: unknown; seen?: Record<string, { text?: unknown; state?: unknown }> }): Promise<{ sent: string[]; stale: number; failed?: { thread: string; why: string } }> {
  const ws = findWs(String(p.ws))
  if (sending.has(ws.id)) throw new Error('they are being sent already')
  sending.add(ws.id)
  try {
    const threads = new Map((await prThreads(ws.id, true)).map(t => [t.id, t] as const))
    const all = read(ws.id)
    const gone = all.filter(d => (t => !t || t.resolved)(threads.get(d.thread))) // resolved meanwhile, by hand or by its reviewer
    const live = all.filter(d => !gone.includes(d))
    const stale = (d: ThreadDraft) => (threads.get(d.thread)?.comments ?? []).some(c => Date.parse(String(c.at)) > d.at)
    const may = p.thread === undefined ? live.filter(d => !stale(d)) : live.filter(d => d.thread === p.thread)
    const go = p.seen === undefined ? may : may.filter(d => (s => !!s && clean(s.text) === d.text && s.state === d.state)(p.seen?.[d.thread]))
    if (gone.length) write(ws.id, live)
    if (may.length && !go.length) throw new Error('its agent changed that since you read it: read it again, then send')
    if (!go.length) throw new Error(p.thread === undefined ? 'nothing to send' : 'that thread is resolved, or its draft is gone')
    const sent: string[] = []
    for (const d of go) {
      const body = d.commit && !d.text.includes(d.commit.slice(0, 7)) ? `${d.text} (${d.commit})` : d.text
      try {
        if (d.state === 'fixed') await prThreadResolve({ ws: ws.id, thread: d.thread, resolved: true, body })
        else await prThreadReply({ ws: ws.id, thread: d.thread, body })
      } catch (e) {
        if (d.state === 'fixed') await prThreadResolve({ ws: ws.id, thread: d.thread, resolved: false }).catch(() => {}) // resolved, then its reply failed: open again, or the next Send takes its draft for done and drops it
        return { sent, stale: live.filter(stale).length, failed: { thread: d.thread, why: (e as Error).message } }
      }
      sent.push(d.thread)
      write(ws.id, read(ws.id).filter(x => x.thread !== d.thread)) // each as it goes: a crash sends none twice
    }
    return { sent, stale: p.thread === undefined ? live.filter(stale).length : 0 }
  } finally {
    sending.delete(ws.id)
  }
}
