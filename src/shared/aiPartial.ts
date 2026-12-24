import type { AiMsg } from './types.ts'

// A7: a streaming Laki AI answer as a window rebuilds it from the daemon's `ai` events (ai.ts partOut): { seq, partial }
// the whole text (an answer's first event, every 50th, the first after its chat changed; an older daemon's: no seq),
// { seq, add } what was added since the one before. seq goes up per chat for the daemon's life. An event missed (a gap):
// ask (aiState's partial) once, holding what comes meanwhile, then go on from the whole text the answer gives.
export type Part = { seq: number; text: string; held?: { seq: number; add: string }[] }
export type PartEv = { seq?: unknown; partial?: unknown; add?: unknown }
export const PART0: Part = { seq: 0, text: '' }
const HELD_MAX = 500

export function partNext(s: Part, e: PartEv): { s: Part; ask?: true } {
  if (typeof e.partial === 'string') {
    if (typeof e.seq !== 'number') return { s: { seq: s.seq, text: e.partial } } // an older daemon's: the whole each time
    if (e.seq <= s.seq) return { s } // older than what's here (a late answer to the ask)
    let n: Part = { seq: e.seq, text: e.partial }
    for (const h of [...(s.held ?? [])].sort((a, b) => a.seq - b.seq)) if (h.seq === n.seq + 1) n = { seq: h.seq, text: n.text + h.add }
    return { s: n }
  }
  if (typeof e.add !== 'string' || typeof e.seq !== 'number' || e.seq <= s.seq) return { s }
  if (!s.held && e.seq === s.seq + 1) return { s: { seq: e.seq, text: s.text + e.add } }
  if (s.held) return { s: { ...s, held: [...s.held, { seq: e.seq, add: e.add }].slice(-HELD_MAX) } } // asked already
  return { s: { ...s, held: [{ seq: e.seq, add: e.add }] }, ask: true }
}
// the chat changed (an answer ended, a round's words said, an ask queued): nothing shown until the next whole text;
// its seq stays, so a late answer to an ask from before can't bring the old text back
export const partClear = (s: Part): Part => ({ seq: s.seq, text: '' })

// R154: a chat's messages the same way: a change sends what changed since the last one sent, not all 600. The daemon
// (chatOut) keeps each as it was sent; the event has chatSeq, one more each time, and `chat` whole (its first since the
// daemon started, every 50th, one that shares nothing with the last) or a delta: of the `was` there, `drop` off the
// head (KEEP's), then `add` in place of `cut` from `from` on (a new message, an answered ask in place)
export type ChatDelta = { was: number; drop: number; from: number; cut: number; add: AiMsg[] }
export type ChatEv = { chatSeq?: number; chat?: AiMsg[]; delta?: ChatDelta }
export type ChatSent = { seq: number; msgs: string[] }
export function chatOut(last: ChatSent | undefined, chat: AiMsg[]): { sent: ChatSent; ev: ChatEv } {
  const now = chat.map(m => JSON.stringify(m))
  const sent = { seq: (last?.seq ?? 0) + 1, msgs: now }
  const was = last?.msgs ?? []
  const drop = Math.max(0, was.indexOf(now[0]))
  const old = was.slice(drop)
  const most = Math.min(old.length, now.length)
  let from = 0
  while (from < most && old[from] === now[from]) from++
  let tail = 0
  while (tail < most - from && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail++
  if (!last || sent.seq % 50 === 1 || from + tail === 0) return { sent, ev: { chatSeq: sent.seq, chat } }
  return { sent, ev: { chatSeq: sent.seq, delta: { was: was.length, drop, from, cut: old.length - from - tail, add: chat.slice(from, now.length - tail) } } }
}
// a window's side: the chat after an event, the same one for an event it's past; undefined: one missed or a misfit, ask aiState
export type ChatHere = { chat: AiMsg[]; seq?: number } // seq: aiState's chatSeq, or the last event's
export function chatNext(s: ChatHere | undefined, e: ChatEv): ChatHere | undefined {
  if (s?.seq !== undefined && e.chatSeq !== undefined && e.chatSeq <= s.seq) return s
  if (e.chat) return { chat: e.chat, seq: e.chatSeq } // an older daemon's: no seq, whole each time
  if (!s || !e.delta || e.chatSeq !== (s.seq ?? 0) + 1 || s.chat.length !== e.delta.was) return
  const { drop, from, cut, add } = e.delta
  const chat = s.chat.slice(drop)
  chat.splice(from, cut, ...add)
  return { chat, seq: e.chatSeq }
}
