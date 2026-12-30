// A331: what a claude -p turn spent, from its answers as they stream: its price comes with its last line, which one stopped,
// silent or failed never prints. Each message once, the largest numbers any of its lines said (stream-json repeats a
// message's usage on each of its blocks), a subagent's too, at the meters' prices (share.ts), a model with none at the caps'
// guess. est: shown with ~. ponytail: a message cut off halfway counts what it had said by then
import { type ByModel, meterCost, partsMax, usageParts } from './share.ts'
import type { AiCall, Parts } from '../shared/types.ts'
import { partsAdd } from '../shared/prices.ts'

type Line = { type?: string; message?: { id?: string; model?: string; usage?: Record<string, unknown> } }
export type Spent = { cost: number; est: true; in: number; out: number }
export function claudeSpent(model?: string) {
  const seen = new Map<string, { model: string; p: Parts; in: number; out: number }>()
  const n = (x: unknown) => (typeof x === 'number' && x > 0 ? x : 0)
  return {
    line(j: Line) {
      const { id, usage: u } = j.message ?? {}
      if (j.type !== 'assistant' || !id || !u) return
      const [m, was] = [j.message!.model || model || 'claude', seen.get(id)]
      const p = usageParts(m, u)
      seen.set(id, { model: m, p: was ? partsMax(was.p, p) : p, in: Math.max(was?.in ?? 0, n(u.input_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens)), out: Math.max(was?.out ?? 0, n(u.output_tokens)) })
    },
    sum(): Spent | undefined {
      if (!seen.size) return undefined
      const by: ByModel = {}
      for (const x of seen.values()) partsAdd((by[x.model] ??= {}), x.p)
      const c = meterCost(by)
      const all = [...seen.values()]
      return { cost: c.cost + c.guess, est: true, in: all.reduce((s, x) => s + x.in, 0), out: all.reduce((s, x) => s + x.out, 0) }
    },
  }
}
// a finished run's output (ai.ts aiOnce's stream-json), stopped before its result line
export function spentIn(out: string, model?: string) {
  const s = claudeSpent(model)
  for (const l of out.split('\n')) if (l.includes('"assistant"')) try { s.line(JSON.parse(l)) } catch {} // the line it was cut in
  return s.sum()
}
// a turn that goes on elsewhere (ai.ts runWith: its backend at its limit): what it spent there is a line of its own in the
// call log, and goes into the turn's end (r.before), beside what the next one spends
type Ran = { model: string; calls: number; in: number; out: number; cached?: number; cost?: number; est?: true; before?: number }
export function spentBefore(r: Ran, call: AiCall, error: string, log: (c: AiCall) => void) {
  if (r.cost || r.in) log({ ...call, at: Date.now(), ms: Date.now() - call.at, model: r.model, in: r.in, out: r.out, ...(r.cached && { cachedIn: r.cached }), ...(r.cost !== undefined && { cost: r.cost }), ...(r.est && { est: true as const }), tools: r.calls, ok: false, error })
  return r.before || r.cost ? spentAll(r) : undefined
}
export const spentAll = (r: { cost?: number; before?: number }) => (r.before ? r.before + (r.cost ?? 0) : r.cost)
