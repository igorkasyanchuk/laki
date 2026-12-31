// the Usage page, its cost per PR and model scores, and the price and quota source forms Settings has too: a chunk of its
// own, loaded as it opens (Dialogs.tsx PRELOAD). Usage.tsx: the ring, its popup and the words, in the window from its start
import { type SrcTo, srcTarget } from './spendAt'
import { useEffect, useState } from 'react'
import { act, Ghosts, Icon, Page, ScrollEdge } from './ui'
import { tokensText, USAGE_AGENTS as NAMES, type UsageAi, usageAsk, type UsageDay } from './Usage'
import { median, type ModelScore, type ScoreDay, scoresOf } from '../../shared/scores'
import { AGENT_NAMES, AI_FROM, type AiFrom, type OwnPrice, type PrCost, QUOTA_MAX, type QuotaSource } from '../../shared/types'
import { ownPriceOk } from '../../shared/prices'
import { isIconName } from '../../shared/icons'
import { dayKey, daysBefore, toMidnight } from '../../shared/day'

// the Usage page (the popup's Today › By day and model, ⌘K): what Laki's claude, codex, grok and gemini (Antigravity)
// tabs used each day, at the API's list prices, from their transcripts (Grok's own price, agy's tokens: agentUsage.ts) (the daemon's usageDays: USAGE_KEEP days back), and Laki AI's own calls (its
// call log, by what made each: ai), for one agent or model or all. A bar a day, stacked by agent (each its own color, in
// SERIES order: a filter never repaints one), then Where it went (each workspace's tabs and each of Laki AI's sources),
// then each model's share
// priced: false, no price for its model (its tokens counted, not their cost); old: some kept before Laki kept each part,
// at the price then; read of input: what came from the cache (an older daemon's: none of these)
type Row = { day: string; agent: string; model: string; src: string; bot?: string /* its workspace's bot, or the bot of ai:bots:<id> */; plan?: true; high?: true /* R251 */; host?: string; tokens: number; cost: number; priced?: boolean; old?: boolean; read?: number; input?: number } // src: ws:<id>, out:<where> (a chat no Laki tab ran) or ai:<from>
const OUTSIDE = /^Outside Laki · /
const PLACES = [['in', 'In Laki'], ['out', 'Outside Laki'], ['', 'All']] as const
const RANGES = [1, 7, 30, 90] // 1: Today (U90)
const LAKI = 'laki' // Laki AI's series
const SERIES = ['claude', 'codex', 'gemini', 'grok', 'opencode', 'pi', LAKI] // the stack's order and colors, fixed
const COLOR: Record<string, string> = { claude: 'var(--tc-orange)', codex: 'var(--tc-blue)', gemini: 'var(--tc-green)', grok: 'var(--tc-yellow)', opencode: 'var(--tc-pink)', pi: 'var(--tc-teal)', [LAKI]: 'var(--tc-purple)' }
const nameOfAgent = (a: string) => (a === LAKI ? 'Laki AI' : (AGENT_NAMES[a as keyof typeof AGENT_NAMES] ?? NAMES[a] ?? a))
const WHERE_SHOWN = 8 // Where it went's rows before More
// every day from one to the other (YYYY-MM-DD), both counted: a Custom range
export function daysOf(from: string, to: string) {
  const [y, m, d] = from.split('-').map(Number)
  const out: string[] = []
  for (let i = 0; out.length < 3660; i++) {
    const k = dayKey(new Date(y, m - 1, d + i))
    if (k > to) break
    out.push(k)
  }
  return out.length ? out : [from]
}
const label = (k: string) => new Date(`${k}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
type PrCosts = { merged: PrCost[]; closed: PrCost[] }
const tookText = (ms?: number) => (ms === undefined ? '–' : ms < 36e5 ? `${Math.max(1, Math.round(ms / 6e4))} min` : ms < 48 * 36e5 ? `${Math.round(ms / 36e5)} h` : `${Math.round(ms / 864e5)} days`)
// a cost as Usage says it: not known (a deleted workspace the ledger has no rows of); some of its tokens with no price
// (the page's rule: counted, not what they cost) or its first days before the ledger's: what's known, with a +
const prCostText = (xs: PrCost[]) => {
  const known = xs.filter(x => x.cost !== undefined)
  if (!known.length) return { text: xs.length ? 'unknown' : '–' }
  const some = known.some(x => !x.priced) ? 'Some of its tokens have no price: counted, not what they cost' : known.some(x => x.part) ? 'Made before the days Laki keeps: its first days aren’t in it' : ''
  const n = known.reduce((s, x) => s + x.cost!, 0)
  const unknown = xs.length - known.length
  return { text: !n && known.some(x => !x.priced) ? 'no price' : `${money(n)}${some ? '+' : ''}`, tip: [some, unknown && `${unknown} deleted with no cost kept`].filter(Boolean).join('. ') || undefined }
}
// Cost per merged PR (the daemon's prCosts, for the page's days): the PRs that merged, each workspace's whole cost and
// its time from made to merged; and those archived or deleted with none. By agent: the one that cost each the most
function PrCostSection({ load, first, last, v }: { load: (first: string, last: string) => Promise<PrCosts>; first: string; last: string; v: string }) {
  const [d, setD] = useState<PrCosts | null>(null)
  useEffect(() => void load(first, last).then(setD, () => setD(null)), [first, last, v]) // v: a scan ended, a price set (the page's own reads again)
  if (!d || (!d.merged.length && !d.closed.length)) return null
  const one = (xs: PrCost[]) => median(xs.flatMap(x => (x.cost === undefined ? [] : [x.cost])))
  const agents = [...new Set([...d.merged, ...d.closed].map(x => x.agent))].sort((a, b) => (SERIES.indexOf(a) + 1 || 99) - (SERIES.indexOf(b) + 1 || 99))
  const notMerged = prCostText(d.closed)
  const cell = (c: { text: string; tip?: string }) => (
    <td className={`num${c.text === 'unknown' || c.text === 'no price' ? ' muted' : ''}`} data-tip={c.tip}>
      {c.text}
    </td>
  )
  return (
    <section className="usage-where usage-prs">
      <h3>Cost per merged PR</h3>
      <div className="usage-tiles">
        <div><span className="muted small">Merged PRs</span><b>{d.merged.length}</b></div>
        <div data-tip="The middle one: half cost less, half more">
          <span className="muted small">A merged PR</span>
          <b>{(m => (m === undefined ? '–' : `${money(m)}${d.merged.some(x => !x.priced || x.part) ? '+' : ''}`))(one(d.merged))} · {tookText(median(d.merged.flatMap(x => (x.took === undefined ? [] : [x.took]))))}</b>
        </div>
        <div data-tip={notMerged.tip}>
          <span className="muted small">Archived or deleted, not merged</span>
          <b>{d.closed.length} · {notMerged.text}</b>
        </div>
      </div>
      <table className="usage-table">
        <thead>
          <tr>
            <th>Agent</th>
            <th className="num">Merged</th>
            <th className="num" data-tip="The middle one's cost">A merged PR</th>
            <th className="num" data-tip="From the workspace made to its PR merged, the middle one">Time to merge</th>
            <th className="num">Not merged</th>
            <th className="num">Their cost</th>
          </tr>
        </thead>
        <tbody>
          {agents.map(a => {
            const [m, c] = [d.merged.filter(x => x.agent === a), d.closed.filter(x => x.agent === a)]
            const mid = one(m)
            return (
              <tr key={a}>
                <td>
                  <span className="usage-swatch" style={{ background: COLOR[a] ?? 'var(--muted)' }} aria-hidden /> {a ? nameOfAgent(a) : 'No agent'}
                </td>
                <td className="num">{m.length}</td>
                {cell(mid === undefined ? { text: m.length ? 'unknown' : '–' } : { text: `${money(mid)}${m.some(x => !x.priced || x.part) ? '+' : ''}`, tip: m.some(x => !x.priced) ? 'Some tokens have no price: counted, not what they cost' : undefined })}
                <td className="num">{tookText(median(m.flatMap(x => (x.took === undefined ? [] : [x.took]))))}</td>
                <td className="num">{c.length}</td>
                {cell(prCostText(c))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
// Models (P22): each project's agents and models by what Laki saw them get done in the page's days: Done checks passed on
// the first try, the retries they took, merged PRs and the middle one's cost (shared/scores.ts); a column's head sorts by it
type ScoreKey = keyof Pick<ModelScore, 'project' | 'model' | 'runs' | 'first' | 'retries' | 'merged' | 'cost'>
const SCORE_COLS: [ScoreKey, string, string?][] = [['project', 'Project'], ['model', 'Model'], ['runs', 'Checks', 'Done checks that ended: passed, or over after 3 failures in a row'], ['first', 'First try', 'Passed on its first run'], ['retries', 'Retries', 'Failures sent back to the agent per check, on average'], ['merged', 'Merged', 'PRs merged'], ['cost', 'A merged PR', "The middle one's cost: its workspace's, every model's"]]
function ModelScores({ rows }: { rows: ScoreDay[] }) {
  const [sort, setSort] = useState<{ key: ScoreKey; up: boolean }>({ key: 'runs', up: false })
  const list = scoresOf(rows)
  if (!list.length) return null
  const by = ([x, y]: (string | number | undefined)[]) => (x === undefined || y === undefined ? 0 : (sort.up ? 1 : -1) * (typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y)))
  list.sort((a, b) => Number(a[sort.key] === undefined) - Number(b[sort.key] === undefined) || by([a[sort.key], b[sort.key]]) || b.runs - a.runs) // none (no checks, no price): last, either way
  return (
    <section className="usage-where">
      <h3>Models</h3>
      <table className="usage-table usage-scores">
        <thead>
          <tr>
            {SCORE_COLS.map(([k, name, tip], i) => (
              <th key={k} className={i > 1 ? 'num' : undefined} aria-sort={sort.key === k ? (sort.up ? 'ascending' : 'descending') : undefined}>
                <button type="button" data-tip={tip} onClick={() => setSort(s => ({ key: k, up: s.key === k ? !s.up : i < 2 }))}>
                  {name}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map(s => (
            <tr key={`${s.project}\t${s.agent}\t${s.model}`}>
              <td>{s.project}</td>
              <td>
                <span className="usage-swatch" style={{ background: COLOR[s.agent] ?? 'var(--muted)' }} aria-hidden /> {nameOfAgent(s.agent)} <span className={s.model ? 'mono' : 'muted'}>{s.model || 'default'}</span>
              </td>
              <td className="num">{s.runs}</td>
              <td className="num">{s.first === undefined ? '–' : `${Math.round(s.first * 100)}%`}</td>
              <td className="num">{s.retries === undefined ? '–' : s.retries.toFixed(1)}</td>
              <td className="num">{s.merged}</td>
              <td className={`num${s.cost === undefined ? ' muted' : ''}`}>{s.cost === undefined ? (s.merged ? 'no price' : '–') : money(s.cost)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
const money = (n: number) => `$${n < 10 ? n.toFixed(2) : Math.round(n).toLocaleString()}`
const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '')
// what a workspace's id names: its name and project (gone: none)
export type WsNames = (id: string) => { name: string; project?: string; archived?: boolean } | undefined
// a model's price of your own (settings.prices): its rates, USD per million tokens, or the same as a priced model's
// (models: the ones this page has priced: a list to pick from, any id taken)
export function PriceForm({ model, models, onSave, onCancel }: { model?: string; models: string[]; onSave: (model: string, p: OwnPrice) => Promise<unknown>; onCancel?: () => void }) {
  const [v, setV] = useState({ model: model ?? '', in: '', out: '', rd: '', as: '' })
  const [err, setErr] = useState('')
  const field = (k: 'in' | 'out' | 'rd', label: string) => (
    <label>
      {label} <input inputMode="decimal" size={6} value={v[k]} disabled={!!v.as.trim()} onChange={e => setV({ ...v, [k]: e.target.value })} />
    </label>
  )
  const save = () => {
    const m = v.model.trim()
    if (!m) return setErr('Which model?')
    let p: OwnPrice
    try {
      p = ownPriceOk(m, v.as.trim() ? { as: v.as } : { in: v.in, out: v.out, rd: v.rd }) // the daemon's own check: one it refuses never reaches Settings' save
    } catch (e) {
      return setErr((e as Error).message)
    }
    onSave(m, p).then(() => setErr(''), e => setErr(String(e?.message ?? e)))
  }
  return (
    <form className="usage-price" onSubmit={e => (e.preventDefault(), save())}>
      {model ? <b className="mono">{model}</b> : <input className="mono" placeholder="Model id, as its chats name it" value={v.model} onChange={e => setV({ ...v, model: e.target.value })} />}
      <span className="muted">USD per million tokens:</span>
      {field('in', 'In')}
      {field('out', 'Out')}
      {field('rd', 'Cache read')}
      <label>
        or the same as <input className="mono" list="usage-priced" size={16} value={v.as} onChange={e => setV({ ...v, as: e.target.value })} />
      </label>
      <datalist id="usage-priced">
        {models.map(m => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <button type="submit">Save</button>
      {onCancel && (
        <button type="button" className="link" onClick={onCancel}>
          Cancel
        </button>
      )}
      {err && <span className="warn">{err}</span>}
    </form>
  )
}

// Settings › Usage › Quota sources (settings.quotaSources): each with its URL and whether a token is kept; Add sends the
// token to the daemon (the Keychain) and never keeps it here
export function QuotaSources({ list, call }: { list: QuotaSource[]; call: <T>(method: string, p?: unknown) => Promise<T> }) {
  const [rows, setRows] = useState(list)
  const [v, setV] = useState({ name: '', url: '', token: '' })
  const [err, setErr] = useState('')
  const add = () =>
    call<QuotaSource>('quotaSourceSet', v).then(
      s => (setRows(r => [...r, s]), setV({ name: '', url: '', token: '' }), setErr('')),
      e => setErr(String(e?.message ?? e)),
    )
  return (
    <>
      {rows.map(q => (
        <div key={q.id} className="usage-price">
          <span>{q.name}</span>
          <span className="muted small mono grow">
            {q.url}
            {q.token ? ' · token kept' : ''}
          </span>
          <button type="button" className="link" onClick={() => call('quotaSourceRm', { id: q.id }).then(() => setRows(r => r.filter(x => x.id !== q.id)), e => setErr(String(e?.message ?? e)))}>
            Drop
          </button>
        </div>
      ))}
      {rows.length < QUOTA_MAX && (
        <form className="usage-price" onSubmit={e => (e.preventDefault(), add())}>
          <input placeholder="Name" size={12} value={v.name} onChange={e => setV({ ...v, name: e.target.value })} />
          <input className="mono" placeholder="https://… (its quota JSON)" size={28} value={v.url} onChange={e => setV({ ...v, url: e.target.value })} />
          <input type="password" autoComplete="off" placeholder="Token (optional)" size={14} value={v.token} onChange={e => setV({ ...v, token: e.target.value })} />
          <button type="submit">Add a quota source</button>
          {err && <span className="warn">{err}</span>}
        </form>
      )}
    </>
  )
}

// scan: the machine scan's (View.usageScan): read again as one ends; all: settings.usageAll; onPrice: a model's price of
// your own (Set price)
export function UsagePage({ load, onClose, names, scan, all, onPrice, prCosts, bots, go }: { go?: (to: SrcTo) => (() => void) | undefined /* U195 */; bots?: { id: string; name: string; icon?: string; group?: string }[]; load: () => Promise<{ keep: number; rows: UsageDay[]; ai?: UsageAi[]; models?: ScoreDay[] }>; prCosts?: (first: string, last: string) => Promise<PrCosts>; onClose: () => void; names: WsNames; scan?: { at: number; running?: true }; all?: boolean; onPrice?: (model: string, p: OwnPrice) => Promise<unknown> }) {
  useEffect(() => void import('./pagetitle.css'), []) // its large title's rules as it opens: this file is in the first load (the status bar's), they aren't
  const [d, setD] = useState<{ keep: number; rows: Row[]; where: boolean; models: ScoreDay[] } | null>(null) // where: rows name their workspace (a daemon from API 213)
  const [err, setErr] = useState('')
  // U90: today's key, moved on at the next local midnight and as the window shows again (a Mac asleep past it): the
  // ranges end on it, and the rows are read again
  const [today, setToday] = useState(() => dayKey(new Date()))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const arm = () => (clearTimeout(timer), (timer = setTimeout(() => (setToday(dayKey(new Date())), arm()), toMidnight(new Date()) + 500)))
    const shown = () => document.visibilityState === 'visible' && (setToday(dayKey(new Date())), arm())
    arm()
    document.addEventListener('visibilitychange', shown)
    return () => (clearTimeout(timer), document.removeEventListener('visibilitychange', shown))
  }, [])
  const daysBack = (n: number) => daysBefore(today, n) // n days before today, by the calendar
  const [range, setRange] = useState<number | 'custom'>(() => (usageAsk.range === 'today' ? 1 : 30))
  useEffect(() => void (usageAsk.range = undefined), [])
  const [span, setSpan] = useState(() => ({ from: daysBack(29), to: daysBack(0) })) // Custom's: two days, the first and the last, both counted
  const [agent, setAgent] = useState('')
  const [model, setModel] = useState('')
  const [place, setPlace] = useState<'' | 'in' | 'out'>('')
  const [machine, setMachine] = useState('') // Hosts: '' every machine, 'mac' this Mac's, else an SSH host's
  const [pricing, setPricing] = useState('') // the model whose Set price is open
  const [again, setAgain] = useState(0) // a price set: read again
  const [by, setBy] = useState<'cost' | 'tokens'>('cost')
  const [asTable, setAsTable] = useState(false)
  useEffect(
    () =>
      void load().then(
        r => setD({ keep: r.keep, where: !!r.ai, models: r.models ?? [], rows: [...r.rows.map(x => ({ ...x, src: x.ws || x.where === undefined ? `ws:${x.ws ?? ''}` : `out:${x.where}` })), ...(r.ai ?? []).map(x => ({ day: x.day, agent: LAKI, model: x.model, src: `ai:${x.from}${x.bot ? `:${x.bot}` : ''}`, ...(x.high && { high: true as const }), ...(x.bot && { bot: x.bot }), ...(x.plan && { plan: x.plan }), tokens: x.tokens, cost: x.cost }))] }),
        e => setErr(String(e?.message ?? e)),
      ),
    [scan?.at, again, today],
  )
  const days = range === 'custom' ? daysOf(span.from, span.to) : Array.from({ length: range }, (_, i) => daysBack(range - 1 - i)) // by the calendar: a DST day is still one
  const ends = days.at(-1)!
  const spanText = range === 'custom' ? `${label(days[0])} – ${label(ends)}` : range === 1 ? 'Today' : `${range} days`
  const machines = [...new Set((d?.rows ?? []).flatMap(r => (r.host ? [r.host] : [])))].sort() // the SSH hosts in the rows: the Hosts filter shows with one
  const placed = (r: Row) => (!place || (place === 'out') === r.src.startsWith('out:')) && (!machine || (machine === 'mac' ? !r.host : r.host === machine))
  const inRange = (d?.rows ?? []).filter(r => r.day >= days[0] && r.day <= ends && placed(r))
  const agents = SERIES.filter(a => inRange.some(r => r.agent === a)).concat([...new Set(inRange.map(r => r.agent))].filter(a => !SERIES.includes(a)))
  const models = [...new Set(inRange.filter(r => !agent || r.agent === agent).map(r => r.model))].sort()
  const rows = inRange.filter(r => (!agent || r.agent === agent) && (!model || r.model === model))
  const shown = agents.filter(a => rows.some(r => r.agent === a)) // the stack's series now, in SERIES order
  const per = new Map(days.map(k => [k, new Map<string, { tokens: number; cost: number }>()]))
  for (const r of rows) (m => m && (x => ((x.tokens += r.tokens), (x.cost += r.cost)))(m.get(r.agent) ?? (m.set(r.agent, { tokens: 0, cost: 0 }), m.get(r.agent)!)))(per.get(r.day))
  const dayTotal = (k: string) => [...per.get(k)!.values()].reduce((n, x) => n + x[by], 0)
  const sum = (rs: { tokens: number; cost: number }[]) => ({ tokens: rs.reduce((n, r) => n + r.tokens, 0), cost: rs.reduce((n, r) => n + r.cost, 0) })
  const total = sum(rows)
  const top = Math.max(...days.map(dayTotal), 0)
  const group = <K extends string>(key: (r: Row) => K) => [...rows.reduce((m, r) => (x => ((x.tokens += r.tokens), (x.cost += r.cost), m))(m.get(key(r)) ?? (m.set(key(r), { key: key(r), agent: r.agent, model: r.model, src: r.src, tokens: 0, cost: 0 }), m.get(key(r))!)), new Map<K, { key: K; agent: string; model: string; src: string; tokens: number; cost: number }>()).values()].sort((a, b) => b[by] - a[by] || b.tokens - a.tokens)
  const byModel = group(r => `${r.agent}|${r.model}`)
  // each model's: none priced, some old, its cache's share of its input
  const facts = new Map<string, { none: boolean; old: boolean; read: number; input: number }>()
  for (const r of rows) (x => ((x.none ||= r.priced === false), (x.old ||= !!r.old), (x.read += r.read ?? 0), (x.input += r.input ?? 0)))(facts.get(`${r.agent}|${r.model}`) ?? (facts.set(`${r.agent}|${r.model}`, { none: false, old: false, read: 0, input: 0 }), facts.get(`${r.agent}|${r.model}`)!))
  const unpriced = byModel.filter(m => facts.get(m.key)?.none)
  const where = d?.where ? group(r => r.src) : [] // an older daemon's rows name no workspace: no Where it went
  const srcName = (src: string) => {
    if (src.startsWith('ai:bots:')) return { name: bots?.find(b => b.id === src.slice(8))?.name ?? 'A deleted bot', kind: 'Bot' }
    if (src.startsWith('ai:')) return { name: AI_FROM[src.slice(3) as AiFrom] ?? src.slice(3), kind: 'Laki AI' }
    if (src.startsWith('out:')) return { name: src.slice(4).replace(OUTSIDE, ''), kind: 'Outside Laki' }
    const w = names(src.slice(3))
    return w ? { name: w.name, kind: `${w.project ?? 'workspace'}${w.archived ? ' · archived' : ''}` } : { name: 'A deleted workspace', kind: src.slice(3) || 'no workspace' }
  }
  const show = (x: { tokens: number; cost: number; plan?: boolean }) => (by === 'cost' ? (x.plan && !x.cost ? 'on your plan' : money(x.cost)) : `${tokensText(x.tokens)} tokens`)
  const planned = new Set(rows.filter(r => r.plan).map(r => r.src)) // a plan's: "on your plan", never $0
  // Bots: each one's own asks and its workspaces' agents (its workspaces gone too), in the list's order (by group).
  // ponytail: a total per bot in the range, not a chart of its own
  const highTo = rows.filter(r => r.high).map(r => r.day).sort().at(-1) // R251
  const botSums = (bots ?? [])
    .map(b => (own => ({ b, own: { ...sum(own), plan: own.some(r => r.plan) }, ws: sum(rows.filter(r => r.bot === b.id && !r.src.startsWith('ai:'))) }))(rows.filter(r => r.src === `ai:bots:${b.id}`)))
    .filter(x => x.own.tokens || x.ws.tokens)
    .sort((x, y) => (x.b.group ?? '').localeCompare(y.b.group ?? '') || x.b.name.localeCompare(y.b.name))
  const active = days.filter(k => [...per.get(k)!.values()].some(x => x.tokens > 0)).length
  // U90: Today against the 7 days before it, a day's average (the same filters)
  const week = range === 1 ? sum((d?.rows ?? []).filter(r => r.day >= daysBack(7) && r.day <= daysBack(1) && placed(r) && (!agent || r.agent === agent) && (!model || r.model === model))) : undefined
  const vsWeek = week && (avg => (avg ? `${total[by] >= avg ? '+' : '−'}${Math.round((Math.abs(total[by] - avg) / avg) * 100)}%` : '–'))(week[by] / 7)
  const whereTop = where.slice(0, WHERE_SHOWN)
  const whereRest = where.slice(WHERE_SHOWN)
  const split = new Map(group(r => `${r.src}|${r.agent}`).map(y => [y.key, y])) // each source's agents, in one pass
  const whereRow = (x: (typeof where)[number]) => {
    const n = srcName(x.src)
    const to = srcTarget(x.src, names, bots)
    const run = to && go?.(to)
    const parts = agents.flatMap(a => (v => (v && v[by] > 0 ? [[a, v] as const] : []))(split.get(`${x.src}|${a}`))) // its agents, each its color
    return (
      <li key={x.key} data-tip-card data-tip={[`${n.name} · ${money(x.cost)} · ${tokensText(x.tokens)} tokens`, ...(parts.length > 1 ? parts.map(([a, v]) => `${nameOfAgent(a)}: ${show(v)}`) : [])].join('\n')}>
        <span className="usage-where-name">
          {run ? <button type="button" className="usage-where-label usage-where-go" onClick={run}>{n.name}</button> : <span className="usage-where-label">{n.name}</span>}
          <span className="muted">{n.kind}</span>
          {run && <span className="usage-where-act" aria-hidden>{to.open === 'archived' ? 'Restore' : 'Open ›'}</span>}
        </span>
        <span className="usage-where-bar" aria-hidden>
          <span style={{ width: total[by] ? `${Math.max(1, (x[by] / total[by]) * 100)}%` : 0 }}>
            {parts.map(([a, v]) => (
              <i key={a} style={{ flexGrow: v[by], background: COLOR[a] ?? 'var(--muted)' }} />
            ))}
          </span>
        </span>
        <span className="num">{show({ ...x, plan: planned.has(x.src) })}</span>
        <span className="num muted">{pct(x[by], total[by])}</span>
      </li>
    )
  }
  return (
    <Page title="Usage" big onClose={onClose} wide>
      <ScrollEdge glass />
      <div className="usage-page">
        <div className="usage-filters" role="toolbar" aria-label="Filters">
          <span className="seg">
            {RANGES.filter(n => n <= (d?.keep ?? 90)).map(n => (
              <button key={n} className={range === n ? 'on' : ''} aria-pressed={range === n} onClick={() => setRange(n)}>
                {n === 1 ? 'Today' : `${n} days`}
              </button>
            ))}
            <button className={range === 'custom' ? 'on' : ''} aria-pressed={range === 'custom'} onClick={() => setRange('custom')}>
              Custom
            </button>
          </span>
          {range === 'custom' && (
            <span className="usage-span">
              {/* the days kept (d.keep) up to today; a start past the end swaps them */}
              {(['from', 'to'] as const).map((k, i) => (
                <input key={k} type="date" aria-label={i ? 'Last day' : 'First day'} value={span[k]} min={daysBack((d?.keep ?? 90) - 1)} max={daysBack(0)} onChange={e => e.target.value && setSpan(s => (v => (v.from > v.to ? { from: v.to, to: v.from } : v))({ ...s, [k]: e.target.value }))} />
              ))}
            </span>
          )}
          <span className="seg" aria-label="Where it ran">
            {PLACES.map(([k, label]) => (
              <button key={k} className={place === k ? 'on' : ''} aria-pressed={place === k} onClick={() => setPlace(k)}>
                {label}
              </button>
            ))}
          </span>
          <span className="seg">
            {['', ...agents].map(a => (
              <button key={a} className={agent === a ? 'on' : ''} aria-pressed={agent === a} onClick={() => (setAgent(a), setModel(''))}>
                {a ? nameOfAgent(a) : 'All'}
              </button>
            ))}
          </span>
          {(machines.length > 0 || machine) && (
            <select value={machine} aria-label="Hosts" onChange={e => (setMachine(e.target.value), setAgent(''), setModel(''))}>
              <option value="">Every machine</option>
              <option value="mac">This Mac</option>
              {machines.map(h => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          )}
          <select value={model} aria-label="Model" onChange={e => setModel(e.target.value)}>
            <option value="">All models</option>
            {models.map(m => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <span className="grow" />
          <span className="seg">
            <button className={by === 'cost' ? 'on' : ''} aria-label="By cost" aria-pressed={by === 'cost'} onClick={() => setBy('cost')}>$</button>
            <button className={by === 'tokens' ? 'on' : ''} aria-pressed={by === 'tokens'} onClick={() => setBy('tokens')}>Tokens</button>
          </span>
        </div>
        {err && <p className="warn">{err}</p>}
        {!d && !err && <Ghosts loading={4} />}
        {d && (
          <>
            <div className="usage-tiles">
              <div><span className="muted small">{spanText}</span><b>{show(total)}</b></div>
              {week ? (
                <div data-tip={`A day's average, the 7 days before: ${show({ tokens: week.tokens / 7, cost: week.cost / 7 })}`}><span className="muted small">Against the 7-day average</span><b>{vsWeek}</b></div>
              ) : (
                <div><span className="muted small">A day it worked</span><b>{active ? show({ tokens: total.tokens / active, cost: total.cost / active }) : '–'}</b></div>
              )}
              <div><span className="muted small">{by === 'cost' ? 'Tokens' : '≈ API price'}</span><b>{by === 'cost' ? tokensText(total.tokens) : money(total.cost)}</b></div>
              <div><span className="muted small">The most</span><b className="usage-tile-name">{where[0] ? srcName(where[0].src).name : '–'}</b></div>
            </div>
            <div className="usage-chart">
              {shown.length > 0 && (
                <ul className="usage-legend" aria-label="Agents">
                  {shown.map(a => (
                    <li key={a}>
                      <span className="usage-swatch" style={{ background: COLOR[a] ?? 'var(--muted)' }} aria-hidden />
                      {nameOfAgent(a)} <span className="muted num">{show(sum(rows.filter(r => r.agent === a)))}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className={`usage-plot${range === 1 ? ' one' : ''}`} role="img" aria-label={`${by === 'cost' ? 'Cost' : 'Tokens'} ${range === 1 ? 'today' : 'a day'} by agent${range === 1 ? '' : `, ${range === 'custom' ? spanText : `the last ${range} days`}`}`}>
                <span className="usage-max muted small">{top ? show({ tokens: top, cost: top }) : ''}</span>
                <div className="usage-bars">
                  {days.map(k => {
                    const m = per.get(k)!
                    const n = dayTotal(k)
                    const parts = shown.filter(a => m.get(a)?.[by])
                    return (
                      <span key={k} className="usage-col" data-tip-card data-tip={[`${label(k)} · ${show({ tokens: [...m.values()].reduce((t, x) => t + x.tokens, 0), cost: [...m.values()].reduce((t, x) => t + x.cost, 0) })}`, ...parts.map(a => `${nameOfAgent(a)}: ${show(m.get(a)!)}`)].join('\n')}>
                        <span className="usage-stack" style={{ height: top ? `${Math.max(n ? 2 : 0, (n / top) * 100)}%` : 0 }}>
                          {parts.map(a => (
                            <i key={a} style={{ flexGrow: m.get(a)![by], background: COLOR[a] ?? 'var(--muted)' }} />
                          ))}
                        </span>
                      </span>
                    )
                  })}
                </div>
                <div className="usage-axis muted small">
                  {days.length > 1 && <span>{label(days[0])}</span>}
                  <span>{ends === daysBack(0) ? 'Today' : label(ends)}</span>
                </div>
              </div>
            </div>
            {/* V105: the chart's numbers as a table, a row a day: always there for a screen reader, in sight with Table */}
            <button type="button" className="link small usage-as-table" aria-expanded={asTable} onClick={() => setAsTable(t => !t)}>
              {asTable ? 'Hide the table' : 'Table'}
            </button>
            <div className={asTable ? 'usage-days' : 'usage-days num-sr'}>
              <table className="usage-table">
                <caption className="muted small">{by === 'cost' ? 'Cost' : 'Tokens'} a day by agent</caption>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col" className="num">Total</th>
                    {shown.map(a => <th key={a} scope="col" className="num">{nameOfAgent(a)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {days.map(k => (
                    <tr key={k}>
                      <th scope="row">{label(k)}</th>
                      <td className="num">{show(sum([...per.get(k)!.values()]))}</td>
                      {shown.map(a => <td key={a} className="num">{(x => (x ? show(x) : '–'))(per.get(k)!.get(a))}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {where.length > 0 && (
              <section className="usage-where">
                <h3>Where it went</h3>
                <ul>{whereTop.map(whereRow)}</ul>
                {whereRest.length > 0 && (
                  <details>
                    <summary className="muted small">{whereRest.length} more · {show(sum(rows.filter(r => whereRest.some(x => x.src === r.src))))}</summary>
                    <ul>{whereRest.map(whereRow)}</ul>
                  </details>
                )}
              </section>
            )}
            {botSums.length > 0 && (
              <section className="usage-where">
                <h3>Bots</h3>
                <table className="usage-table">
                  <thead>
                    <tr>
                      <th>Bot</th>
                      <th className="num">Its asks</th>
                      <th className="num" data-tip="The agents of the workspaces it started">Its workspaces</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {botSums.map(({ b, own, ws }) => (
                      <tr key={b.id}>
                        <td>
                          {b.icon && !isIconName(b.icon) ? b.icon : <Icon name={b.icon && isIconName(b.icon) ? b.icon : 'robot'} />} {b.name}
                        </td>
                        <td className="num">{show(own)}</td>
                        <td className="num">{show(ws)}</td>
                        <td className="num">{show({ tokens: own.tokens + ws.tokens, cost: own.cost + ws.cost, plan: own.plan && !ws.cost })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {highTo && <p className="muted small">Bots on Codex read too high up to {label(highTo)}: each ask counted its whole chat again.</p>}
              </section>
            )}
            {prCosts && <PrCostSection load={prCosts} first={days[0]} last={ends} v={`${scan?.at ?? ''}|${again}`} />}
            <ModelScores rows={d.models.filter(r => r.day >= days[0] && r.day <= ends && (!agent || r.agent === agent) && (!model || r.model === model))} />
            {byModel.length ? (
              <section className="usage-where">
                <h3>By model</h3>
                <table className="usage-table">
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th>Agent</th>
                      <th className="num">Tokens</th>
                      <th className="num">≈ API price</th>
                      <th className="num" data-tip="Of its input, what came from the cache (reads: a tenth of the price or less)">From cache</th>
                      <th className="num">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byModel.map(m => (
                      <tr key={m.key} className={model === m.model ? 'on' : ''} {...act(() => setModel(model === m.model ? '' : m.model))} data-tip={model === m.model ? 'All models again' : 'Only this model'}>
                        <td className="mono">{m.model}</td>
                        <td>
                          <span className="usage-swatch" style={{ background: COLOR[m.agent] ?? 'var(--muted)' }} aria-hidden /> {nameOfAgent(m.agent)}
                        </td>
                        <td className="num">{tokensText(m.tokens)}</td>
                        {(x =>
                          x?.none ? (
                            <td className="num muted" data-tip={`No price for ${m.model}: its tokens are counted, not what they cost`}>
                              no price
                            </td>
                          ) : (
                            <td className="num" data-tip={x?.old ? 'Some of it at the price when it was counted (kept before Laki kept each part of it)' : undefined}>
                              {money(m.cost)}
                              {x?.old ? '*' : ''}
                            </td>
                          ))(facts.get(m.key))}
                        <td className="num muted">{(x => (x?.input ? pct(x.read, x.input) : ''))(facts.get(m.key))}</td>
                        <td className="num">{pct(m[by], total[by])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : (
              <p className="muted">Nothing {range === 'custom' ? `in ${spanText}` : range === 1 ? 'today' : `in these ${range} days`}{agent || model ? ' for this filter' : ''}: Laki counts Claude Code, Codex, Grok, OpenCode and Antigravity chats from their own files, and Laki AI's calls.</p>
            )}
            {unpriced.length > 0 && (
              <p className="muted small">
                No price for{' '}
                {unpriced.map((m, i) => (
                  <span key={m.key}>
                    {i ? ', ' : ''}
                    {m.model}
                    {onPrice && (
                      <>
                        {' '}
                        <button type="button" className="link small" onClick={() => setPricing(m.model)}>
                          Set price
                        </button>
                      </>
                    )}
                  </span>
                ))}
                : {tokensText(unpriced.reduce((n, m) => n + m.tokens, 0))} tokens counted, not what they cost.
              </p>
            )}
            {pricing && onPrice && <PriceForm key={pricing} model={pricing} models={byModel.filter(m => !facts.get(m.key)?.none).map(m => m.model)} onSave={(m, p) => onPrice(m, p).then(() => (setPricing(''), setAgain(n => n + 1)))} onCancel={() => setPricing('')} />}
            <p className="muted small">
              At the API's list prices, from each chat's transcript and Laki AI's call log (codex exec's: your plan, no price); Grok's and OpenCode's at their own price; a model with no price: Set price. Your plan bills its own way. {all === false ? "Laki's own tabs only" : 'Every agent chat on this Mac, each answer once'} (Settings › Usage), {d.keep} days back.{scan?.running ? ' Counting the chats outside Laki…' : ''}
            </p>
          </>
        )}
      </div>
    </Page>
  )
}
