// F272: the models' prices and what tokens cost by them, in a module of its own: the table and what reads it stay out of the
// window's first load (test/load-order.test.ts), which types.ts is in. Never re-exported from there
import type { CtxLast, OwnPrice, Parts, Price, Rates } from './types.ts'
import PRICE_TABLE from './prices.json' with { type: 'json' }

// API list prices, USD per million tokens, by a transcript's exact model id (claude's message.model, codex's
// turn_context): src/shared/prices.json (scripts/prices.ts, LiteLLM's table; dated), then PRICE_OWN over it, field by
// field. Never a family guess: a model with no row is unpriced (costOf: undefined), its tokens counted, no dollars.
// A row's rates: input, output, cache read, cache writes (5 minutes, 1 hour; none said: 1.25x and 2x input), a long
// prompt's (long: past its above, a request's whole input, cache too, the request's every token at those) and fast mode
// (fast: claude's usage.speed "fast", times every rate). Batch and priority tiers are left out (agents run neither).
export const pricesDate = (): string => PRICE_TABLE.date
// Laki's own: what LiteLLM lacks (retired ids old chats name, a long prompt's rates it leaves out) or doesn't say
// (fast mode: 2x on the models that have it, per the API's pricing). ponytail: by hand, 2026-12-25
const SONNET4_LONG = { above: 200e3, in: 6, out: 22.5, w5: 7.5, w1: 12, rd: 0.6 }
const OPUS4 = { in: 15, out: 75, w5: 18.75, w1: 30, rd: 1.5 }
export const PRICE_OWN: Record<string, Partial<Price>> = {
  'claude-opus-4-20250514': OPUS4,
  'claude-opus-4-1-20250805': OPUS4,
  'claude-sonnet-4-20250514': { in: 3, out: 15, w5: 3.75, w1: 6, rd: 0.3, long: SONNET4_LONG },
  'claude-sonnet-4-5': { long: SONNET4_LONG },
  'claude-sonnet-4-5-20250929': { long: SONNET4_LONG },
  'claude-3-7-sonnet-20250219': { in: 3, out: 15, w5: 3.75, w1: 6, rd: 0.3 },
  'claude-3-5-haiku-20241022': { in: 0.8, out: 4, w5: 1, w1: 1.6, rd: 0.08 },
  'claude-opus-5-6': { fast: 2 }, // on Google Cloud (Claude Code 2.1.354); sonnet 5.6 and haiku 5.5 have none
  'claude-opus-5-5': { fast: 2 },
  'claude-opus-5': { fast: 2 },
  'claude-opus-4-8': { fast: 2 },
  'claude-fable-5-2': { fast: 2 },
  'claude-mythos-5-2': { fast: 2 },
}
export const priceYours: { of?: () => Record<string, OwnPrice> | undefined } = {}
// a price as Settings may keep it: rates 0 to 10,000 a million each, in and out given; or { as } another model
export function ownPriceOk(model: string, v: unknown): OwnPrice {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  if (typeof o.as === 'string') {
    const as = o.as.trim()
    if (!as || as === model || as.length > 200) throw new Error(`${model}: priced as which other model?`)
    return { as }
  }
  const r: Partial<Rates> = {}
  for (const k of ['in', 'out', 'rd', 'w5', 'w1'] as const) {
    if (o[k] === undefined || o[k] === null || o[k] === '') continue
    const n = Number(o[k])
    if (!Number.isFinite(n) || n < 0 || n > 10_000) throw new Error(`${model}: ${k} is USD per million tokens, 0 to 10,000`)
    r[k] = n
  }
  if (r.in === undefined || r.out === undefined) throw new Error(`${model}: its input and output prices, USD per million tokens`)
  return r as Rates
}
export function priceOf(model: string | undefined, hops = 0): Price | undefined {
  if (!model) return
  const y = priceYours.of?.()
  const mine = y && Object.hasOwn(y, model) ? y[model] : undefined
  if (mine && 'as' in mine) return hops < 3 ? priceOf(mine.as, hops + 1) : undefined
  if (mine && typeof mine.in === 'number' && typeof mine.out === 'number') return { ...mine }
  return listPrice(model)
}
// Laki's own row of a model: the table's, PRICE_OWN over it
function listPrice(model: string): Price | undefined {
  const TABLE = PRICE_TABLE.models as Record<string, Price>
  const row = Object.hasOwn(TABLE, model) ? TABLE[model] : undefined
  const own = Object.hasOwn(PRICE_OWN, model) ? PRICE_OWN[model] : undefined
  const p = { ...row, ...own }
  return typeof p.in === 'number' && typeof p.out === 'number' ? (p as Price) : undefined
}
// A88: what a cap counts a model at: its price, or with none the dearest row of its family by name (else of the table), so
// a cap never lets one through for free. Never a report's price: priceOf's undefined stays "no price"
const FAMILY = /opus|sonnet|haiku|fable|gpt|grok|gemini/
const dearest = new Map<string, Price>()
export function guardPrice(model: string | undefined): Price {
  const known = priceOf(model)
  if (known) return known.fast ? known : { ...known, fast: 2 } // R166: a fast answer of a model not known to have it: 2x, what every one costs
  const family = FAMILY.exec((model ?? '').toLowerCase())?.[0] ?? ''
  const had = dearest.get(family)
  if (had) return had
  const rows = [...new Set([...Object.keys(PRICE_TABLE.models), ...Object.keys(PRICE_OWN)])].flatMap(id => (id.includes(family) && listPrice(id)) || [])
  const p = rows.reduce((a, b) => (b.in + b.out > a.in + a.out ? b : a))
  dearest.set(family, { ...p, fast: p.fast ?? 2 })
  return dearest.get(family)!
}
// a model's tokens by how they're priced (usage-days.json keeps these, costOf prices them now): in (input not from the
// cache), out, w5 and w1 (cache writes: 5 minutes, 1 hour), rd (cache reads); L: past its long line, F: fast mode
const PART = /^(in|out|w5|w1|rd)(L?)(F?)$/
const rate = (p: Price, k: string, long: boolean) => {
  const r = long && p.long ? p.long : undefined
  const at = (x: Partial<Rates> | undefined, f: keyof Rates) => x?.[f]
  const v = (f: keyof Rates) => at(r, f) ?? at(p, f)
  return k === 'rd' ? (v('rd') ?? v('in')!) : k === 'w5' ? (v('w5') ?? 1.25 * v('in')!) : k === 'w1' ? (v('w1') ?? 2 * v('in')!) : v(k as keyof Rates)!
}
// one answer's tokens as parts: its prompt's whole size (input and cache; size: the request's own, said apart: codex's
// last_token_usage) past the row's long line prices all of them long; F: a fast answer (R166: also where the row has no fast
// rate yet, so the day is priced right once it does; costOf counts it at 1x till then)
export function partsOf(model: string | undefined, n: { in?: number; out?: number; w5?: number; w1?: number; rd?: number }, fast = false, size = (n.in ?? 0) + (n.w5 ?? 0) + (n.w1 ?? 0) + (n.rd ?? 0)): Parts {
  const p = priceOf(model)
  const tag = `${p?.long && size > p.long.above ? 'L' : ''}${fast ? 'F' : ''}`
  const out: Parts = {}
  for (const k of ['in', 'out', 'w5', 'w1', 'rd'] as const) if (n[k]) out[k + tag] = n[k]!
  return out
}
// usd: no tokens but what the agent itself said its answers cost (Pi's usage.cost): costOf takes it as it is, no price
// needed. ponytail: a day's answers of one model with it and without it (an agent's update) cost what it said only
export const partsTokens = (p: Parts) => Object.entries(p).reduce((a, [k, v]) => (k === 'usd' ? a : a + v), 0)
export function partsAdd(to: Parts, p: Parts, by = 1) {
  for (const [k, v] of Object.entries(p)) (to[k] = (to[k] ?? 0) + by * v), to[k] === 0 && delete to[k]
  return to
}
// what tokens cost at those prices; undefined: a model with no row
export function costOf(model: string | undefined, n: Parts, p = priceOf(model)): number | undefined {
  if (n.usd !== undefined) return n.usd
  if (!p) return
  let usd = 0
  for (const [k, v] of Object.entries(n)) {
    const m = PART.exec(k)
    if (m && v) usd += v * rate(p, m[1], !!m[2]) * (m[3] ? (p.fast ?? 1) : 1)
  }
  return usd / 1e6
}

// A4: codex exec says no dollars: its tokens at their API price (shared/prices.json by its model; none named, or one Laki
// has no row for: CODEX_GUESS's, a dear one, so a bot's Spend a day isn't under-counted); no tokens said (an older codex,
// a crash): what went in and came out at 4 characters a token, marked est. ponytail: CODEX_GUESS by hand, 2026-12
const CODEX_GUESS = 'gpt-5.5'
export function codexCost(n: { model?: string; in: number; out: number; cached?: number }, sent: number, got: number): { cost?: number; est?: true } {
  const m = priceOf(n.model) ? n.model : CODEX_GUESS
  const usd = (x: Parts) => costOf(m, x) ?? ((x.in ?? 0) * 5 + (x.rd ?? 0) * 0.5 + (x.out ?? 0) * 30) / 1e6 // the guess's own row gone from the table: its rates as of 2026-12
  if (n.in || n.out) return { cost: usd({ in: Math.max(0, n.in - (n.cached ?? 0)), rd: n.cached ?? 0, out: n.out }) } // a turn's requests summed: no long-prompt rates
  return sent ? { cost: usd({ in: Math.ceil(sent / 4), out: Math.ceil(got / 4) }), est: true } : {}
}

// Cache went cold (C4): a chat idle past its prompt cache's life with over COLD_MIN tokens in its context, so its next
// message reads them all again: at a cache write's price (claude: it caches them again) or full input (codex), not a
// cached read's. Its life: claude's 5 minutes, an hour when its last answer wrote the hour's cache (hour); codex's
// (OpenAI's) 5 minutes at least. null: still warm, small, another agent or no answer time; cost: what that read costs
// over a warm one (none: an unpriced model, tokens only). The window's line under the Reader's box, never in the way
export const COLD_MIN = 50_000
const cacheLife = (l: CtxLast) => (l.hour ? 60 : 5) * 60e3
export function coldCache(o: { agent?: string; used?: number; last?: CtxLast }, now: number): { tokens: number; cost?: number } | null {
  const l = o.last
  if ((o.agent !== 'claude' && o.agent !== 'codex') || !l?.at || !o.used || o.used <= COLD_MIN || now - l.at < cacheLife(l)) return null
  const again = costOf(l.model, partsOf(l.model, o.agent === 'claude' ? { [l.hour ? 'w1' : 'w5']: o.used } : { in: o.used }))
  const warm = costOf(l.model, partsOf(l.model, { rd: o.used }))
  return { tokens: o.used, ...(again !== undefined && warm !== undefined && { cost: Math.max(0, again - warm) }) }
}
// F66: how long till it goes cold, in its last CACHE_SOON, and what a message after that costs more; null as coldCache's
const CACHE_SOON = 10 * 60e3
export function cacheLeft(o: { agent?: string; used?: number; last?: CtxLast }, now: number): { ms: number; cost?: number } | null {
  const ends = o.last?.at ? o.last.at + cacheLife(o.last) : 0
  const c = ends > now && ends - now <= CACHE_SOON ? coldCache(o, ends) : null
  return c && { ms: ends - now, ...(c.cost !== undefined && { cost: c.cost }) }
}
