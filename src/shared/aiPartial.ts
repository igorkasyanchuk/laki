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
