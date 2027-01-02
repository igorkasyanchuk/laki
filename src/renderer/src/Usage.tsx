// The status bar's first item: a ring filled to the shortest limit (the 5-hour session) of the agents' plans, and its popup with every
// limit (the 5-hour session, the week, per model) and when each resets. The daemon reads them with the agents' own
// sign-in, at most every 5 minutes (usage.ts); Settings › Appearance picks the agents. Under them, today's tokens and
// their ≈ cost at API prices (the daemon's meters, View.today); and the words a tab's context and usage are said in.
import { ctxPct } from '../../shared/botLive'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AcctBadge, Backdrop, Icon, IconButton, markOf, type MenuItem } from './ui'
import type { CtxParts } from '../../shared/types'
import { ago as agoOf } from './Info'
import { FORECAST_USED, FORECAST_WARN, paceText } from '../../shared/forecast'

import { type Account, type AgentUsage, type AiCredits, type AiFrom, HOME_ACCOUNT, type Today, type UsageWindow, usageOld } from '../../shared/types'
import { hc, clock } from './text'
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
export { ctxPct }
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
  const soon = Math.min(...used.flatMap(r => r.windows.map(w => (w.used >= FORECAST_USED ? w.left : undefined) ?? Infinity)))
  const tip = `Plan limits · ${used.map((r, i) => `${nameOf(r, rows)} ${tops[i] === undefined ? '–' : `${tops[i]}%${old(r, now) ? ` as of ${clock(r.at)}` : ''}`}`).join(' · ')}${or?.low ? ' · OpenRouter credits low' : ''}`
  return (
    <>
      <button className="usage-btn" data-tip={tip} aria-label={tip} onClick={e => setAt(e.currentTarget.getBoundingClientRect())}>
        <Ring p={top} />
        {soon < FORECAST_WARN && <span className="usage-soon">Runs out in {leftText(soon)}</span>}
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

// a window's forecast (shared/forecast.ts): the minutes to 100%, in hours from one on
const leftText = (m: number) => (m < 60 ? `${m} min` : m < 360 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)} h`)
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
  const pace = paceText(w, now)
  const lasts = w.left === undefined && pace && (w.used >= 100 ? 'Limit reached' : `${pace} · lasts until reset`)
  const tip = [pace && `${pace}: ${p}% used`, w.left !== undefined && `runs out in ~${leftText(w.left)} at this pace`, lasts && p < 100 && 'lasts until reset', at && !when.endsWith(at) ? `${when} (${at})` : when].filter(Boolean).join(' · ')
  return (
    <div key={w.label} className="usage-row">
      <span className="usage-label" data-tip={w.label.length > 28 ? w.label : undefined /* past 17em: cut, whole on hover */}>{w.label}</span>
      <span className={`usage-bar ${level(p)}`}>
        <i style={{ width: `${Math.min(p, 100)}%` }} />
      </span>
      <span className="usage-pct">{p}%</span>
      <span className="muted small usage-when" data-tip={tip || undefined}>
        {w.left !== undefined && <span className={soon ? 'usage-soon' : undefined}>Runs out in ~{leftText(w.left)} · </span>}
        {lasts && `${lasts} · `}
        {lasts && p < 100 ? when.replace(/^resets /, '') : when}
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

export type UsageDay = { day: string; agent: string; model: string; ws?: string; bot?: string /* the bot that started its workspace */; where?: string /* a chat no Laki tab ran: its folder's name */; host?: string /* the SSH host it ran on (API 238) */; tokens: number; cost: number; priced?: boolean; old?: boolean; read?: number; input?: number }
export type UsageAi = { day: string; from: AiFrom; model: string; tokens: number; cost: number; bot?: string /* a bot's own asks (API 308) */; plan?: true /* a CLI's: its plan pays */; high?: true /* R251: a codex bot's from before its turns were counted alone: too high */ }
// U90: laki://usage?range=today: the page opens on Today (appRoutes.ts sets it, the page takes it once)
export const usageAsk: { range?: 'today' } = {}
