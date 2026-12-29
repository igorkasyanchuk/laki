// R251: what one codex exec turn spent. Its turn.completed says the thread's running total, and a resumed thread's
// goes on from its rollout, so added up per turn each ask counted the whole chat again. The rollout has the truth
// (event_msg token_count: total_token_usage, last_token_usage): its last total after the turn less the one before.
// No rollout to read: turn.completed's own total less the last one kept for that thread, never below zero
import { closeSync, openSync, readSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { transcriptOf } from './share.ts'

type Use = { input_tokens?: number; cached_input_tokens?: number; output_tokens?: number }
type Count = { total: Use; last?: number /* the last request's whole input: the context now */ }
const TAIL = 4 << 20 // a token_count follows each request: far within it
const files = new Map<string, string>() // by home and thread: its rollout, once found
// ponytail: in memory: with no rollout, the first turn after a restart counts nothing of its own (codexCost guesses it)
const kept = new Map<string, Use>()
export const codexHome = (env: Record<string, string | undefined>) => env.CODEX_HOME || join(env.HOME || homedir(), '.codex')

export function lastCount(home: string, thread: string): Count | undefined {
  const key = `${home} ${thread}`
  const file = files.get(key) ?? transcriptOf('codex', home, thread)
  if (!file) return
  files.set(key, file)
  try {
    const size = statSync(file).size
    const buf = Buffer.alloc(Math.min(size, TAIL))
    const fd = openSync(file, 'r')
    try {
      readSync(fd, buf, 0, buf.length, size - buf.length)
    } finally {
      closeSync(fd)
    }
    for (const l of buf.toString('utf8').split('\n').reverse()) {
      if (!l.includes('"token_count"')) continue
      try {
        const info = JSON.parse(l).payload?.info
        if (info?.total_token_usage) return { total: info.total_token_usage, last: info.last_token_usage?.input_tokens }
      } catch {} // the line the tail cut
    }
  } catch {
    files.delete(key) // moved, or gone
  }
}

const less = (a: Use, b: Use = {}) => {
  const was = (a.input_tokens ?? 0) >= (b.input_tokens ?? 0) ? b : {} // smaller: counted anew
  const d = (k: keyof Use) => Math.max(0, (a[k] ?? 0) - (was[k] ?? 0))
  return { in: d('input_tokens'), cached: d('cached_input_tokens'), out: d('output_tokens') }
}
// home: the CODEX_HOME it ran with; before: lastCount as it started; said: its turn.completed's usage; resumed: it goes
// on with a chat it had
export function codexTurn(o: { home: string; thread?: string; before?: Count; said?: Use; resumed: boolean }): { in: number; cached: number; out: number; last?: number } {
  const none = { in: 0, cached: 0, out: 0 }
  if (!o.thread) return o.said ? less(o.said) : none
  const key = `${o.home} ${o.thread}`
  const now = lastCount(o.home, o.thread)
  const was = kept.get(key)
  const total = now?.total ?? o.said
  if (total) kept.set(key, total)
  if (!total) return none
  const base = o.resumed ? ((now ? o.before?.total : undefined) ?? was) : {}
  return { ...(base ? less(total, base) : none), ...(now?.last && { last: now.last }) }
}
// A348: what a turn at work has spent so far, by its rollout; none written yet, or a resumed chat's start unknown: undefined
export function codexSoFar(home: string, thread: string, before: Count | undefined, resumed: boolean) {
  const now = lastCount(home, thread)
  const base = resumed ? (before?.total ?? kept.get(`${home} ${thread}`)) : {}
  return now && base ? less(now.total, base) : undefined
}
