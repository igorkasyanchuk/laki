// A348: a bot's Spend a day and month inside a turn on a backend that can't be given a budget (codex exec, a claude without
// --max-budget-usd): what it spent so far, asked every CAP_MS; at or past what its bot has left it's ended, as claude is at
// its budget (r.capped: ai.ts, botCapEnd.ts). Your endpoint's rounds are counted as they come (roundCost). ACP agents
// (aiAcp.ts) say what they used as the turn ends: checked then (capLate, the Spend fields' hint)
import type { ChildProcess } from 'node:child_process'
import type { Parts } from '../shared/types.ts'
import { costOf } from '../shared/prices.ts'
import type { BotLeft } from './cap.ts'
import { log } from './core.ts'

const CAP_MS = Number(process.env.LAKI_BOT_CAP_MS) || 20_000 // tests' shorter
type Turn = { left?: () => BotLeft | undefined; r: { capped?: BotLeft }; spawned: (c: ChildProcess) => void }
// watch: its child as the CLI starts it (spawned), told to end as the cap is reached. off: the turn is over
export function capWatch(o: Turn, spent: () => number | undefined, on = true) {
  let kid: ChildProcess | undefined
  const look = () => {
    try {
      const left = o.left?.()
      if (!left || o.r.capped || !kid || (spent() ?? 0) < left.usd) return
      o.r.capped = left
      kid.kill('SIGTERM')
    } catch (e) {
      log(`a bot's spend mid-turn: ${(e as Error).message}`) // the turn goes on: checked as it ends
    }
  }
  const t = on && o.left?.() ? setInterval(look, CAP_MS).unref() : undefined
  return { spawned: (c: ChildProcess) => ((kid = c), o.spawned(c)), off: () => clearInterval(t) }
}
type Use = { prompt_tokens?: number; completion_tokens?: number; cost?: number }
// a round of Your endpoint, for a bot with a cap: the cost it says, else its tokens at that model's price (est), else none known
export function roundCost(r: { cost?: number; est?: true }, model: string, u: Use | undefined, cached: number) {
  const said = typeof u?.cost === 'number' ? u.cost : undefined
  const parts: Parts = { in: Math.max(0, (u?.prompt_tokens ?? 0) - cached), rd: cached, out: u?.completion_tokens ?? 0 }
  const usd = said ?? (u ? costOf(model, parts) : undefined)
  if (usd === undefined) return
  r.cost = (r.cost ?? 0) + usd
  if (said === undefined) r.est = true
}
