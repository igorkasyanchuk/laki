// The status bar's first item: a ring filled to the shortest limit (the 5-hour session) of the agents' plans, and its popup with every
// limit (the 5-hour session, the week, per model) and when each resets. The daemon reads them with the agents' own
// sign-in, at most every 5 minutes (usage.ts); Settings › Appearance picks the agents. Under them, today's tokens and
// their ≈ cost at API prices (the daemon's meters, View.today); and the words a tab's context and usage are said in.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AcctBadge, Ghosts, Backdrop, Icon, IconButton, markOf, type MenuItem, Page, ScrollEdge, act } from './ui'
import type { CtxParts } from '../../shared/types'
import { ago as agoOf } from './Info'
import { FORECAST_WARN } from '../../shared/forecast'
import { median, type ModelScore, type ScoreDay, scoresOf } from '../../shared/scores'

import { type Account, AGENT_NAMES, AI_FROM, type AgentUsage, type AiCredits, type AiFrom, HOME_ACCOUNT, type OwnPrice, ownPriceOk, type PrCost, QUOTA_MAX, type QuotaSource, type Today, type UsageWindow, usageOld } from '../../shared/types'
import { hc, clock } from './text'
import { isIconName } from '../../shared/icons'
import { dayKey, daysBefore, toMidnight } from '../../shared/day'
export type { AgentUsage, UsageWindow } // a window's note: what the % is of, for an amount rather than a rate limit (extra usage): the ring leaves it out

// the agents whose plans have limits to read
export const USAGE_AGENTS: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', grok: 'Grok', gemini: 'Antigravity' }
export const USAGE_HOSTS: Record<string, string> = { claude: 'api.anthropic.com', codex: 'chatgpt.com', grok: 'grok.com', gemini: 'agy' } // R4: who its usage endpoint asks (agy: its own /usage)
// grok's and agy's Settings › Layout hints: no numbers of their own while off (Claude's and Codex's: Settings.tsx)
export const USAGE_HINTS: Record<string, string> = {
  claude: 'Asks Claude Code itself every 5 minutes (its own /usage numbers, the per-model weeks too): it reads its own sign-in, takes no turn and keeps no chat. Its status line wins while fresh. An older Claude Code that can’t say: Laki asks api.anthropic.com with your sign-in only if you say so (Ask api.anthropic.com under its row). Off: its status line only',
  grok: 'Reads your Grok sign-in (~/.grok) and asks grok.com directly, as Grok’s own CLI does: undocumented, may break. Off: no numbers',
  gemini: 'Runs agy’s own /usage every 5 minutes: it takes no turn and uses no quota (agy 1.1.11 or newer). Off: no numbers',
  codex: 'Runs codex app-server every 5 minutes and asks it: Codex reads its own sign-in, it takes no turn. An older Codex that can’t say: Laki asks chatgpt.com with your sign-in only if you say so (Ask chatgpt.com under its row). Off: what Codex reports as it works',
}
const STALE = 20 * 60_000 // R4: numbers older than this say so (an agent's own come only as it works)
const old = usageOld // an agent's own numbers past STALE: dimmed, with Ask <host>
const NAMES = USAGE_AGENTS

// a window whose reset has passed starts over
const live = (w: UsageWindow, now: number) => (w.resets && w.resets <= now ? 0 : w.used)
export const level = (p: number) => (p >= 90 ? 'high' : p >= 70 ? 'mid' : 'low') // amber past 70%, red past 90%
// U11: the level in words, beside its color (a tip, a screen reader's label)
export const levelWord = (p: number) => ({ high: 'nearly full', mid: 'filling up', low: 'room left' })[level(p)]

// a tab's context (142K of 200K tokens · 71%) and what its chat used (≈ $0.42 · 1.2M tokens)
export const tokensText = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${n}`)
export const ctxPct = (c: { used: number; max: number }) => Math.min(100, Math.round((c.used / c.max) * 100))
// what fills a claude tab's context (the meter's menu, contextParts): one bar of marks (the free part ░) and a row each
const CTX_MARKS = ['■', '▓', '▒', '▪', '◆', '●', '▲', '◇', '◼']
export function ctxItems(p: CtxParts): MenuItem[] {
  const rows = [...p.parts.filter(x => x.tokens > 0), { name: 'Free', tokens: Math.max(0, p.max - p.used) }]
  const mark = (i: number) => (i === rows.length - 1 ? '░' : CTX_MARKS[i % CTX_MARKS.length])
  const bar = rows.map((r, i) => mark(i).repeat(Math.round((r.tokens / p.max) * 32))).join('')
  const when = p.at ? new Date(p.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
  return [
    { head: `Context · ${ctxText(p)}${p.est ? ' · estimated' : when ? ` · /context's, at ${when}` : ''}` },
    { label: bar || '░', mono: true, run: () => {} },
    ...rows.map((r, i) => ({ label: r.name, mark: <span className="ctx-mark" aria-hidden>{mark(i)}</span>, hint: `${tokensText(r.tokens)} · ${Math.round((r.tokens / p.max) * 100)}%`, run: () => {} })),
  ]
}
export const ctxText = (c: { used: number; max: number; share?: true }) => (c.share ? `${ctxPct(c)}%` : `${tokensText(c.used)} of ${tokensText(c.max)} tokens · ${ctxPct(c)}%`)
export const usageText = (u: { tokens: number; cost?: number }) => `${u.cost !== undefined ? `≈ $${u.cost.toFixed(2)} · ` : ''}${tokensText(u.tokens)} tokens`
export const cachedText = (l?: { cached?: number }) => (l?.cached === undefined ? '' : ` · its last answer: ${Math.floor(l.cached * 100)}% of the input from the cache`)
// the ring's: the shortest window, which usage.ts lists first (Claude's 5-hour, Codex's primary)
const topOf = (r: AgentUsage, now: number) => {
  const w = r.windows.find(w => !w.note)
  return w && live(w, now)
}

// the account of an agent with clearly more room left in its shortest window: marked only 20 points past the next
export function mostRoom(rows: AgentUsage[], agent: string, now = Date.now()) {
  const left = rows.filter(r => r.agent === agent).map(r => [r.account ?? HOME_ACCOUNT, 100 - (topOf(r, now) ?? 100)] as const).sort((a, b) => b[1] - a[1])
  return left.length > 1 && left[0][1] - left[1][1] >= 20 ? left[0][0] : undefined
}
// told to wait (a 429): whose numbers these are, and when it asks again
const waitText = (r: AgentUsage, now: number) =>
  `${r.error}${r.windows.length ? `, so these are from ${clock(r.at)}` : ''}. ${r.next! > now ? `Checks again at ${clock(r.next!)}` : 'Checks again soon'}.`

const dayTime = (t: number) => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', ...hc() })
export function resetsIn(t: number, now: number) {
  const m = Math.max(1, Math.round((t - now) / 60_000))
  if (m < 60) return `in ${m}m`
  if (m < 24 * 60) return `in ${Math.floor(m / 60)}h ${m % 60}m`
  return dayTime(t)
}

export function Ring({ p }: { p?: number }) {
  const r = 5.5
  const c = 2 * Math.PI * r
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" className={`usage-ring ${p === undefined ? '' : level(p)}`} aria-hidden>
      <circle cx="7" cy="7" r={r} className="track" />
      {!!p && <circle cx="7" cy="7" r={r} className="fill" strokeDasharray={`${(Math.min(p, 100) / 100) * c} ${c}`} transform="rotate(-90 7 7)" />}
    </svg>
  )
}

// onUse: an account made the default for new sessions (the popup's Use); today: what was used today (none: hidden)
// asks: Settings' usage, the agents whose endpoint is asked; onAsk: turn an agent's on (its own numbers too old); credits: Laki AI's OpenRouter credits and spend (low:
// said in the ring's tip and the popup's tag, no mark on the ring: it's the plans' meter)
// tabs: the view's agent tabs, the popup's Most used under a window that runs out soon
export function UsageButton({ load, credits, onUse, onDays, today, asks, onAsk, onReset, accounts, tabs }: { onReset?: (agent: string, account: string) => Promise<unknown> /* #1 Use reset: the daemon's card asks first */; tabs?: UsedTab[]; accounts?: Account[]; load: () => Promise<AgentUsage[]>; credits?: () => Promise<AiCredits | null>; onUse?: (agent: string, account: string) => void; onDays?: () => void; today?: Spent; asks?: Record<string, boolean>; onAsk?: (agent: string) => Promise<unknown> }) {
  const [rows, setRows] = useState<AgentUsage[] | null>(null)
  const [at, setAt] = useState<DOMRect | null>(null)
  const [or, setOr] = useState<AiCredits | null>(null)
  const loader = useRef({ load, credits })
  loader.current = { load, credits }
  const again = useRef(() => {})
  useEffect(() => {
    let on = true
    // an older daemon has no usage: no ring; a failed ask (the daemon restarting) keeps the last answer
    const get = () => (loader.current.load().then(r => on && setRows(r), () => {}), loader.current.credits?.().then(c => on && setOr(c), () => {}))
    again.current = get
    get()
    const t = setInterval(get, 60_000) // cheap: the daemon asks the servers at most every 5 minutes
    return () => {
      on = false
      clearInterval(t)
    }
  }, [])
  if (!rows?.length) return null
  const now = Date.now()
  const used = rows.filter(r => r.default !== false && r.agent !== QUOTA) // the ring: each agent's default account (an older daemon's: its one); a quota source's only in the popup
  const tops = used.map(r => topOf(r, now))
  const known = tops.filter(p => p !== undefined)
  if (!known.length) return null // no agent has given a reading yet (a first run, signed out): no empty ring that looks like a spinner
  const top = Math.max(...known)
  const soon = Math.min(...used.flatMap(r => r.windows.map(w => w.left ?? Infinity)))
  const tip = `Plan limits · ${used.map((r, i) => `${nameOf(r, rows)} ${tops[i] === undefined ? '–' : `${tops[i]}%${old(r, now) ? ` as of ${clock(r.at)}` : ''}`}`).join(' · ')}${or?.low ? ' · OpenRouter credits low' : ''}`
  return (
    <>
      <button className="usage-btn" data-tip={tip} aria-label={tip} onClick={e => setAt(e.currentTarget.getBoundingClientRect())}>
        <Ring p={top} />
        {soon < FORECAST_WARN && <span className="usage-soon">~{leftText(soon)} left</span>}
      </button>
      {at && <UsagePop anchor={at} rows={rows} tabs={tabs} accounts={accounts} top={top} today={today} or={or} asks={asks} onReset={onReset && ((a, id) => onReset(a, id).finally(() => again.current()))} onAsk={onAsk && (a => onAsk(a).then(() => again.current(), () => {}))} onDays={onDays} onUse={onUse && ((a, id) => (onUse(a, id), setRows(r => r?.map(x => (x.agent === a ? { ...x, default: (x.account ?? HOME_ACCOUNT) === id } : x)) ?? r)))} onClose={() => setAt(null)} />}
    </>
  )
}

// an agent's name, and its account's when it has more than one
const nameOf = (r: AgentUsage, rows: AgentUsage[]) => (r.agent === QUOTA ? (r.name ?? 'Quota source') : [NAMES[r.agent] ?? r.agent, rows.filter(x => x.agent === r.agent).length > 1 && (r.account === HOME_ACCOUNT ? 'Default' : r.name)].filter(Boolean).join(' · '))
const QUOTA = 'quota' // a quota source's account (Settings › Usage): its own name, no default or Use

// today's, its workspaces by name
export type Spent = Omit<Today, 'ws'> & { ws: { name: string; gone?: boolean; tokens: number; cost: number }[] } // gone: removed since

// a window's forecast (shared/forecast.ts): minutes to 100% at its last readings' pace
const leftText = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`)
export type UsedTab = { name: string; preset?: string /* its agent (StatusBar: tabAgent, a profile's too) */; account?: string; usage?: { tokens: number; cost?: number } }
// ponytail: each chat's use since it began, not only in this window (no per-window split kept); the two biggest of
// the agent's account's tabs
const mostUsed = (r: AgentUsage, tabs: UsedTab[] = []) =>
  tabs
    .filter(t => t.preset === r.agent && (t.account ?? HOME_ACCOUNT) === (r.account ?? HOME_ACCOUNT) && t.usage?.tokens)
    .sort((a, b) => (b.usage!.cost ?? 0) - (a.usage!.cost ?? 0) || b.usage!.tokens - a.usage!.tokens)
    .slice(0, 2)
    .map(t => t.name)

function windowRow(w: UsageWindow, now: number) {
  const p = live(w, now)
  const soon = w.left !== undefined && w.left < FORECAST_WARN
  const when = w.note ?? (w.resets ? (w.resets <= now ? 'reset since' : `resets ${resetsIn(w.resets, now)}`) : '')
  const at = !w.note && w.resets && w.resets > now ? dayTime(w.resets) : ''
  // the whole line on hover (the popup's column cuts it), with the reset's day and time when it says "in 4h 30m"
  const tip = [w.left !== undefined && `~${leftText(w.left)} left at the pace of its last readings`, at && !when.endsWith(at) ? `${when} (${at})` : when].filter(Boolean).join(' · ')
  return (
    <div key={w.label} className="usage-row">
      <span className="usage-label" data-tip={w.label.length > 28 ? w.label : undefined /* past 17em: cut, whole on hover */}>{w.label}</span>
      <span className={`usage-bar ${level(p)}`}>
        <i style={{ width: `${Math.min(p, 100)}%` }} />
      </span>
      <span className="usage-pct">{p}%</span>
      <span className="muted small usage-when" data-tip={tip || undefined}>
        {w.left !== undefined && <span className={soon ? 'usage-soon' : undefined}>~{leftText(w.left)} left · </span>}
        {when}
      </span>
    </div>
  )
}

// Laki AI's OpenRouter: credits left (a bar of what's used), the key's spend, its own limit
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n >= 1000 ? 0 : 2, maximumFractionDigits: n >= 1000 ? 0 : 2 })}` // $2,224, $24.99
function creditsPart(c: AiCredits) {
  const used = c.credits?.total ? Math.round((c.credits.used / c.credits.total) * 100) : 0 // none bought: an empty bar, not a red one
  return (
    <section className="usage-agent">
      <div className="usage-name">
        <b>OpenRouter</b>
        <span className="muted">Laki AI</span>
        <span className="grow" />
        {c.low && <span className="tag tag-warn">running low</span>}
      </div>
      {c.credits && (
        <div className="usage-row">
          <span className="usage-label">Credits</span>
          <span className={`usage-bar ${c.low ? 'high' : level(used)}`}>
            <i style={{ width: `${Math.min(used, 100)}%` }} />
          </span>
          <span className="usage-pct">{used}%</span>
          <span className="muted small usage-when">{usd(Math.max(0, c.credits.total - c.credits.used))} left of {usd(c.credits.total)}</span>
        </div>
      )}
      {c.key &&
        (
          [
            ['Today', c.key.day, 'this key spent'],
            ['This week', c.key.week, ''],
            ['This month', c.key.month, ''],
            ...(c.key.limit !== undefined && c.key.left !== undefined ? [['Key limit', c.key.left, `left of ${usd(c.key.limit)}`] as const] : []),
          ] as const
        ).map(([label, n, note]) => (
          <div key={label} className="usage-row usage-spent">
            <span className="usage-label">{label}</span>
            <span className="usage-pct">{usd(n)}</span>
            <span className="muted small usage-when">{note}</span>
          </div>
        ))}
      {c.error && <p className="muted small">{c.error}.</p>}
      {c.key && !c.credits && <p className="muted small">Credits left: OpenRouter shows them only to a key that may read them.</p>}
      {c.low && <p className="muted small">Add credits at openrouter.ai before Laki AI stops.</p>}
    </section>
  )
}

function UsagePop({ anchor, rows, tabs, accounts, top, today, or, asks, onAsk, onReset, onUse, onDays, onClose }: { onReset?: (agent: string, account: string) => Promise<unknown>; anchor: DOMRect; rows: AgentUsage[]; tabs?: UsedTab[]; accounts?: Account[]; top?: number; today?: Spent; or?: AiCredits | null; asks?: Record<string, boolean>; onAsk?: (agent: string) => void; onUse?: (agent: string, account: string) => void; onDays?: () => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [resetting, setResetting] = useState(false) // Use reset's card is up (the daemon waits on it)
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), onClose())
    window.addEventListener('keydown', f, true) // before the terminal under it
    return () => window.removeEventListener('keydown', f, true)
  }, [onClose])
  // above the status bar, kept inside the window
  useLayoutEffect(() => {
    const el = box.current!
    const left = Math.max(8, Math.min(anchor.left - 8, window.innerWidth - el.offsetWidth - 8))
    el.style.left = `${left}px`
    el.style.setProperty('--ox', `${anchor.left + anchor.width / 2 - left}px`) // it grows from its button
    el.style.bottom = `${window.innerHeight - anchor.top + 6}px`
  })
  const now = Date.now()
  // asked: the rows a server or agy's /usage answered just now; the agents' own numbers keep their own As of
  const asked = rows.filter(r => r.source === 'endpoint' || (r.source !== 'own' && asks?.[r.agent] === true))
  const ago = asked.length ? Math.round((now - Math.min(...asked.map(r => r.at))) / 60_000) : 0
  return (
    <Backdrop onClose={onClose}>
      <div className="tunnel-pop usage-pop" ref={box} role="dialog" aria-label="Plan limits">
        <div className="tunnel-head">
          <Ring p={top} />
          <b>Plan limits</b>
          <span className="grow" />
          <IconButton icon="x" title="Close (Esc)" onClick={onClose} />
        </div>
        {rows.map(r => (
          <section key={`${r.agent}:${r.account ?? ''}`} className={`usage-agent${r.default === false ? ' other' : ''}${old(r, now) ? ' old' : ''}`}>
            <div className="usage-name">
              {r.agent !== QUOTA && <AcctBadge mark={markOf(accounts, r.account)} name={r.name} />}
              <b>{nameOf(r, rows)}</b>
              {r.plan && <span className="muted">{r.plan[0].toUpperCase() + r.plan.slice(1)}</span>}
              <span className="grow" />
              {r.agent !== QUOTA && mostRoom(rows, r.agent, now) === (r.account ?? HOME_ACCOUNT) && <span className="tag tag-open">most room</span>}
              {r.agent !== QUOTA && rows.filter(x => x.agent === r.agent).length > 1 &&
                (r.default !== false ? (
                  <span className="tag" data-tip="New sessions start on it">default</span>
                ) : (
                  onUse && (
                    <button type="button" className="link small" data-tip="Make it the default for new sessions (running tabs keep theirs)" onClick={() => onUse(r.agent, r.account ?? HOME_ACCOUNT)}>
                      Use
                    </button>
                  )
                ))}
            </div>
            {r.windows.map(w => windowRow(w, now))}
            {r.resets && (
              // #1: a reset its account may use (Codex's), the one that expires first
              <p className="usage-resets small">
                <span className="grow">
                  {r.resets.n} reset{r.resets.n === 1 ? '' : 's'} available{r.resets.expires ? ` · expires ${new Date(r.resets.expires).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}
                </span>
                {onReset && (
                  <button type="button" className="link small" disabled={resetting} data-tip="Its limits start over now. Laki asks you first, on a card that names the account" onClick={() => (setResetting(true), void onReset(r.agent, r.account ?? HOME_ACCOUNT).finally(() => setResetting(false)))}>
                    {resetting ? 'Asking…' : 'Use reset'}
                  </button>
                )}
              </p>
            )}
            {r.windows.some(w => w.left !== undefined && w.left < FORECAST_WARN) && (m => !!m.length && <p className="muted small">Using the most: {m.join(', ')}</p>)(mostUsed(r, tabs))}
            {r.error && (
              <p className="muted small">
                {r.next ? waitText(r, now) : r.error}
                {r.agent === 'codex' && r.error.startsWith('This Codex doesn’t say') && onAsk && asks?.codex !== true && (
                  <>
                    {' '}
                    <button type="button" className="link small" data-tip="Reads your Codex sign-in (auth.json) and asks chatgpt.com directly: undocumented, may break" onClick={() => onAsk('codex')}>
                      Ask chatgpt.com
                    </button>
                  </>
                )}
                {r.agent === 'claude' && r.error.startsWith('This Claude Code doesn’t say') && onAsk && asks?.claude !== true && (
                  <>
                    {' '}
                    <button type="button" className="link small" data-tip="Reads your Claude Code sign-in (the Keychain) and asks api.anthropic.com directly: undocumented, may break" onClick={() => onAsk('claude')}>
                      Ask api.anthropic.com
                    </button>
                  </>
                )}
              </p>
            )}
            {old(r, now) ? (
              <p className="muted small">
                As of {clock(r.at)} ({agoOf(r.at)}): {NAMES[r.agent] ?? r.agent} says them only as it works in Laki, so what it used since, outside Laki too, isn't in them.
                {onAsk && USAGE_HOSTS[r.agent] && (
                  <>
                    {' '}
                    <button type="button" className="link small" data-tip={`Settings › Usage › Ask ${USAGE_HOSTS[r.agent]}: ${USAGE_HINTS[r.agent] ?? `reads your ${NAMES[r.agent] ?? r.agent} sign-in and asks ${USAGE_HOSTS[r.agent]} directly: undocumented, may break`}`} onClick={() => onAsk(r.agent)}>
                      Ask {USAGE_HOSTS[r.agent]}
                    </button>
                  </>
                )}
              </p>
            ) : (
              !r.error && r.windows.length > 0 && now - r.at > STALE && <p className="muted small">As of {clock(r.at)}: not read again since.</p>
            )}
          </section>
        ))}
        {or && creditsPart(or)}
        {today && (
          <section className="usage-agent">
            <div className="usage-name">
              <b data-tip={today.out ? `In Laki ${usageText({ tokens: today.tokens - today.out.tokens, cost: today.cost - today.out.cost || undefined })} · Outside ${usageText({ tokens: today.out.tokens, cost: today.out.cost || undefined })}` : undefined}>Today {usageText({ tokens: today.tokens, cost: today.cost || undefined })}</b>
              <span className="grow" />
              <span className="tag" data-tip="What these tokens would cost at the API's list prices, from each chat's transcript: your plan bills its own way">
                ≈ API price
              </span>
              {onDays && (
                <button type="button" className="link small" onClick={() => (onClose(), onDays())}>
                  By day and model
                </button>
              )}
            </div>
            {today.ws.map((w, i) => (
              <div key={i} className="usage-row usage-spent">
                <span className="usage-label" data-tip={w.gone ? 'Removed since: its name as it was' : undefined}>
                  {w.gone && <Icon name="trash" size={11} />} {w.name}
                </span>
                <span className="usage-pct">{w.cost ? `$${w.cost.toFixed(2)}` : ''}</span>
                <span className="muted small usage-when">{tokensText(w.tokens)} tokens</span>
              </div>
            ))}
            {today.out && (
              <div className="usage-row usage-spent" data-tip="Chats no Laki tab ran: Settings › Usage › Count every agent chat on this Mac">
                <span className="usage-label muted">Outside Laki</span>
                <span className="usage-pct">{today.out.cost ? `$${today.out.cost.toFixed(2)}` : ''}</span>
                <span className="muted small usage-when">{tokensText(today.out.tokens)} tokens</span>
              </div>
            )}
            {today.unpriced?.map(u => (
              <div key={u.model} className="usage-row usage-spent" data-tip="Laki has no price for this model: its tokens are counted, not what they cost">
                <span className="usage-label muted">no price for {u.model}</span>
                <span className="usage-pct" />
                <span className="muted small usage-when">{tokensText(u.tokens)} tokens</span>
              </div>
            ))}
          </section>
        )}
        <p className="muted small usage-foot">
          {asked.length ? `Read ${ago < 1 ? 'just now' : `${ago} min ago`}; asked with each account's own sign-in where Layout says so${rows.some(r => r.source === 'own') ? "; the others are the agents' own numbers" : ''}.` : "The agents' own numbers: Claude Code's status line, Codex's reports."} Settings › Agents & profiles has the accounts.
        </p>
      </div>
    </Backdrop>
  )
}

// the Usage page (the popup's Today › By day and model, ⌘K): what Laki's claude, codex, grok and gemini (Antigravity)
// tabs used each day, at the API's list prices, from their transcripts (Grok's own price, agy's tokens: agentUsage.ts) (the daemon's usageDays: USAGE_KEEP days back), and Laki AI's own calls (its
// call log, by what made each: ai), for one agent or model or all. A bar a day, stacked by agent (each its own color, in
// SERIES order: a filter never repaints one), then Where it went (each workspace's tabs and each of Laki AI's sources),
// then each model's share
// priced: false, no price for its model (its tokens counted, not their cost); old: some kept before Laki kept each part,
// at the price then; read of input: what came from the cache (an older daemon's: none of these)
export type UsageDay = { day: string; agent: string; model: string; ws?: string; bot?: string /* the bot that started its workspace */; where?: string /* a chat no Laki tab ran: its folder's name */; host?: string /* the SSH host it ran on (API 238) */; tokens: number; cost: number; priced?: boolean; old?: boolean; read?: number; input?: number }
export type UsageAi = { day: string; from: AiFrom; model: string; tokens: number; cost: number; bot?: string /* a bot's own asks (API 308) */; plan?: true /* a CLI's: its plan pays */; high?: true /* R251: a codex bot's from before its turns were counted alone: too high */ }
type Row = { day: string; agent: string; model: string; src: string; bot?: string /* its workspace's bot, or the bot of ai:bots:<id> */; plan?: true; high?: true /* R251 */; host?: string; tokens: number; cost: number; priced?: boolean; old?: boolean; read?: number; input?: number } // src: ws:<id>, out:<where> (a chat no Laki tab ran) or ai:<from>
const OUTSIDE = /^Outside Laki · /
const PLACES = [['in', 'In Laki'], ['out', 'Outside Laki'], ['', 'All']] as const
const RANGES = [1, 7, 30, 90] // 1: Today (U90)
// U90: laki://usage?range=today: the page opens on Today (appRoutes.ts sets it, the page takes it once)
export const usageAsk: { range?: 'today' } = {}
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
export function UsagePage({ load, onClose, names, scan, all, onPrice, prCosts, bots }: { bots?: { id: string; name: string; icon?: string; group?: string }[]; load: () => Promise<{ keep: number; rows: UsageDay[]; ai?: UsageAi[]; models?: ScoreDay[] }>; prCosts?: (first: string, last: string) => Promise<PrCosts>; onClose: () => void; names: WsNames; scan?: { at: number; running?: true }; all?: boolean; onPrice?: (model: string, p: OwnPrice) => Promise<unknown> }) {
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
    const parts = agents.flatMap(a => (v => (v && v[by] > 0 ? [[a, v] as const] : []))(split.get(`${x.src}|${a}`))) // its agents, each its color
    return (
      <li key={x.key} data-tip-card data-tip={[`${n.name} · ${money(x.cost)} · ${tokensText(x.tokens)} tokens`, ...(parts.length > 1 ? parts.map(([a, v]) => `${nameOfAgent(a)}: ${show(v)}`) : [])].join('\n')}>
        <span className="usage-where-name">
          <span className="usage-where-label">{n.name}</span>
          <span className="muted">{n.kind}</span>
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
              <button key={n} className={range === n ? 'on' : ''} onClick={() => setRange(n)}>
                {n === 1 ? 'Today' : `${n} days`}
              </button>
            ))}
            <button className={range === 'custom' ? 'on' : ''} onClick={() => setRange('custom')}>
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
              <button key={k} className={place === k ? 'on' : ''} onClick={() => setPlace(k)}>
                {label}
              </button>
            ))}
          </span>
          <span className="seg">
            {['', ...agents].map(a => (
              <button key={a} className={agent === a ? 'on' : ''} onClick={() => (setAgent(a), setModel(''))}>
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
