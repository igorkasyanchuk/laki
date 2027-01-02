// U12: While you were away: what every bot did since a time, from what's kept (its Activity, its chats' lines and
// failures, its dollars: its own calls' in the call log, its workspaces' agents' in the ledger, A368), no model asked. A bot with none of it has no row. A197: its threads' and lanes' too:
// what each finished (its last Done:) or failed at (its last message an error), with whose it is
import { DONE_ASK } from '../shared/botDone.ts'
import type { AiMsg, BotDigest, BotDigestDone } from '../shared/types.ts'
import { actsSince } from './botActs.ts'
import { botsSpentSince } from './ai.ts'
import { botChat, botsView, chatMsgs } from './bots.ts'
import { state } from './core.ts'
import { botsWsSpentSince } from './meters.ts'

const LINES = 5
const THREADS = 20 // ponytail: the newest of a bot's threads that moved since; more would each be a file read
type Line = BotDigestDone & { at: number }
// its Done: lines since, whole (a cut breaks their links; the card folds them). R10: not one Laki asked about (said too
// little: its answer after it is the one)
export const doneLines = (msgs: readonly AiMsg[], since: number): Line[] =>
  msgs.flatMap((m, i) => (m.role === 'ai' && (m.at ?? 0) >= since && !msgs[i + 1]?.text?.includes(DONE_ASK) ? m.text.split('\n').filter(l => /^\s*Done:/.test(l)).map(l => ({ text: l.trim().slice(0, 1000), at: m.at })) : []))

export function botsDigest(p: { since?: number } = {}): BotDigest {
  const since = Number(p.since)
  if (!Number.isFinite(since) || since <= 0) throw new Error('since: a time (ms)')
  const spent = botsSpentSince(since), agents = botsWsSpentSince(since)
  let failedThread: string | undefined
  const rows = (state.bots ?? []).flatMap(b => {
    const acts = actsSince(b.id, since)
    const main = chatMsgs(botChat(b.id))
    const lines: Line[] = doneLines(main, since).slice(-3)
    const errs = (l: readonly AiMsg[]) => l.filter(m => m.role === 'error' && (m.at ?? 0) >= since).length
    let failed = errs(main)
    let bad: string | undefined
    for (const t of (b.threads ?? []).filter(t => t.at >= since).sort((x, y) => y.at - x.at).slice(0, THREADS)) {
      const msgs = chatMsgs(botChat(b.id, t.id))
      const n = errs(msgs)
      const last = msgs.at(-1)
      failed += n
      if (n) bad ??= t.id
      if (last?.role === 'error' && (last.at ?? 0) >= since) lines.push({ text: last.text.split('\n')[0].slice(0, 300), thread: t.id, title: t.title, bad: true, at: last.at })
      else lines.push(...doneLines(msgs, since).slice(-1).map(l => ({ ...l, thread: t.id, title: t.title })))
    }
    if (!acts.length && !lines.length && !failed) return []
    if (failed && !errs(main)) failedThread ??= bad
    const n = (k: string) => acts.filter(a => a.kind === k).length
    const done = lines.sort((x, y) => x.at - y.at).slice(-LINES).map(({ at: _, ...l }): BotDigestDone => l)
    return [{ id: b.id, name: b.name, merged: n('merge'), shipped: n('ship'), archived: n('archive'), other: acts.length - n('merge') - n('ship') - n('archive'), done, ...(lines.length > LINES && { more: lines.length - LINES }), failed, spend: Math.round(((spent.get(b.id) ?? 0) + (agents.get(b.id)?.usd ?? 0)) * 100) / 100, ...(agents.get(b.id)?.guess && { guess: true as const }) }]
  })
  const needs = (botsView() ?? []).filter(v => !v.off && (v.state === 'asks' || v.failed || v.over)).length
  const first = rows.find(r => r.failed)
  return { since, rows, spend: Math.round(rows.reduce((s, r) => s + r.spend, 0) * 100) / 100, needs, ...(first && { failed: first.id, ...(failedThread && state.bots?.find(b => b.id === first.id)?.threads?.some(t => t.id === failedThread) && { failedThread }) }) }
}
