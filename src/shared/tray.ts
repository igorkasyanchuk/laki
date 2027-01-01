// Q8: the menu bar icon's state, and its four pictures. Pure (no electron): main wraps a bitmap in a template image
// (macOS tints it for a light or dark menu bar and for the highlight from its alpha alone: no color), test/tray.test.ts
// draws all four to PNGs. The renderer works out the state from its view (stateOf) and sends it with the badge.
import { shipPart, type ShipRun } from './shipSteps.ts'
import { askScope, bulkOk, bulkPick, denyOf, optLabel, sayOf, secretText } from './ask.ts'
import { FLOW_WHY, flowAsks, flowAsksOk, POPUP } from './island.ts'
import { popupTaps } from './popupTaps.ts'
import { botWaits, counted, failedYours, flowWaits, heard, popupWaits, signedOutNow } from './nextStep.ts'
import type { Card } from '../main/cards.ts'
import type { FlowAsk } from './island.ts'
import type { DigestRow, TabView, TurnChanges, View, WorkspaceView } from './types.ts'
import { maskSecrets } from './secrets.ts'
import type { RiskLine } from './walk.ts'

export const TRAY_STATES = ['idle', 'working', 'waiting', 'blocked'] as const
export type TrayState = (typeof TRAY_STATES)[number]
export type TrayInfo = { who?: string /* B19: the one agent working's tab name, when one alone is */; state: TrayState; needs: number; working: number; blocked: number; thinking?: number /* B15: of those working, the ones that think (no tool runs): never what */; quiet?: number /* U8: quiet until (ms) */ }

// the agents' tabs of workspaces you hear from (muted and archived ones aside, as the Dock's count): blocked (one at its
// plan limit, a turn ended on an error, or signed out) over waiting (one needs you: asks, a secret, finished unseen) over working (one
// runs) over idle. ponytail: blocked first, since it waits on more than a click; the count still says how many need you
export function stateOf(view: Pick<View, 'tabs' | 'workspaces' | 'flows' | 'popups' | 'bots'> & { settings?: View['settings'] }, now = Date.now()): TrayInfo {
  const quiet = new Set(view.workspaces.filter(w => !heard(w)).map(w => w.id))
  const tabs = view.tabs.filter((t: TabView) => !t.muted && !quiet.has(t.workspace))
  const agents = tabs.filter(t => t.kind === 'agent')
  const needs = tabs.filter(t => counted(t, now)).length + flowWaits(view).length + popupWaits(view).length + botWaits(view).length // M9: the workflow runs that ask too; B16: an agent's windows that wait
  const working = agents.filter(t => t.status === 'running').length
  const blocked = agents.filter(t => (!!t.limit && t.limit > now) || failedYours(t) || signedOutNow(t)).length
  const thinking = agents.filter(t => t.status === 'running' && t.phase === 'thinking').length // its picture stays working's: a template image has four
  const who = working === 1 ? agents.find(t => t.status === 'running')?.name : undefined
  return { state: blocked ? 'blocked' : needs ? 'waiting' : working ? 'working' : 'idle', needs, working, blocked, ...(thinking && { thinking }), ...(who && { who }) }
}

// U15: the Dock icon's progress bar (main's setProgressBar, sent with the badge): a Ship at work (its tab: laki
// progress' pct, else unknown) and each workflow run going (the blocks it has been on of all its blocks: a branch not
// taken keeps it under 1; an older daemon's run, no steps: unknown). -1: none; 2: unknown (macOS's indeterminate bar);
// else their mean, 0 to 1
type Run = { status: string; visits: Record<string, number>; steps?: number }
export function dockProgress(view: Pick<View, 'tabs' | 'mergeQueues'> & { flows?: Run[]; workspaces?: { ship?: ShipRun }[] }): number {
  const parts = [
    ...(view.mergeQueues ?? []).filter(q => !q.stopped && !q.done).map(q => Math.min(q.items.filter(i => i.status === 'merged').length / q.items.length, 0.99)), // a merge queue at work: its merged share
    ...view.tabs.filter(t => t.kind === 'ship' && t.status === 'running').map(t => (s => (s ? shipPart(s) : t.progress ? Math.max(0, Math.min(1, t.progress.pct / 100)) : NaN))(view.workspaces?.find(w => w.ship?.tab === t.id)?.ship)),
    ...(view.flows ?? []).filter(f => f.status === 'running').map(f => (f.steps ? Math.min(Object.keys(f.visits).length / f.steps, 0.99) : NaN)),
  ]
  if (!parts.length) return -1
  return parts.some(Number.isNaN) ? 2 : parts.reduce((a, b) => a + b, 0) / parts.length
}

// U15: the Dock bounces once (informational) as a workspace starts waiting on you (none of its tabs waited the view
// before) while Laki isn't the front app: Settings › Notifications › Bounce the Dock icon (on unless off). Not a muted or
// archived workspace or tab, nor in Do not disturb unless it's important (its ask comes as a card then, as notify's).
// was: the workspaces that waited the view before (null: the first view, nothing bounces); now: this view's
export function bounceOf(was: ReadonlySet<string> | null, view: Pick<View, 'tabs' | 'workspaces' | 'settings' | 'dnd'>, front: boolean) {
  const quiet = new Set(view.workspaces.filter(w => !heard(w) || (!!view.dnd && !w.important)).map(w => w.id))
  const now = new Set(view.tabs.filter(t => t.status === 'waiting' && !t.muted && !quiet.has(t.workspace)).map(t => t.workspace))
  return { now, bounce: !!was && !front && view.settings.dockBounce !== false && [...now].some(w => !was.has(w)) }
}

// its tooltip, in words: "Laki: 2 need you, 3 working, 1 blocked"; nothing going on: the name alone; quiet: "quiet until
// 14:30" first
export const hhmm = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
// when a Quiet ends, in words: its time today or tomorrow, the day too past a day (laki quiet on's: a week ahead)
export const quietUntil = (t: number, now = Date.now()) => `until ${t - now > 864e5 ? `${new Date(t).toLocaleDateString([], { weekday: 'short' })} ` : ''}${hhmm(t)}`
export function trayTip(i: Pick<TrayInfo, 'needs' | 'working' | 'blocked' | 'quiet' | 'thinking'>, name = 'Laki', now = Date.now()) {
  const parts = [(i.quiet ?? 0) > now && `quiet ${quietUntil(i.quiet!, now)}`, i.needs && `${i.needs} need${i.needs === 1 ? 's' : ''} you`, i.working && `${i.working} working${i.thinking ? ` (${i.thinking} thinking)` : ''}`, i.blocked && `${i.blocked} blocked`].filter(Boolean)
  return parts.length ? `${name}: ${parts.join(', ')}` : name
}

// U8: Quiet's choices, the same in ⌘K and the menu bar's menu: 30 minutes, an hour, until 9:00 (after midnight: this
// morning's, not a day and a night more)
export function quietChoices(now = Date.now()): { label: string; o: { minutes: number } | { until: number } }[] {
  const at9 = new Date(now)
  const early = at9.getHours() < 9
  at9.setHours(early ? 9 : 24 + 9, 0, 0, 0)
  return [
    { label: 'for 30 minutes', o: { minutes: 30 } },
    { label: 'for 1 hour', o: { minutes: 60 } },
    { label: early ? 'until 9:00' : 'until tomorrow 9:00', o: { until: at9.getTime() } },
  ]
}
// what still comes while quiet: an important workspace's ask (its card) and laki alert's card (api.ts notify)
export const quietLets = (card?: { ask?: boolean; alert?: string }) => !!(card?.ask || card?.alert)
// a notification's tab that opens Needs you on a click (main's show sends it on as a tab id; App's onFocusTab)
export const NEEDS = '@needs'
// as it ends, the one notification's words: "While it was quiet: 2 agents are waiting, 3 finished, 1 check failed";
// nothing happened: '' (no notification, no card)
export function quietSummary(rows: Pick<DigestRow, 'kind' | 'text'>[]) {
  const n = (k: DigestRow['kind'], f: (r: Pick<DigestRow, 'text'>) => boolean = () => true) => rows.filter(r => r.kind === k && f(r)).length
  const [wait, done, fail, pr] = [n('wait'), n('done'), n('pr', r => r.text === 'checks fail'), n('pr', r => r.text !== 'checks fail')]
  const parts = [wait && `${wait} agent${wait === 1 ? ' is' : 's are'} waiting`, done && `${done} finished`, fail && `${fail} check${fail === 1 ? '' : 's'} failed`, pr && `${pr} PR${pr === 1 ? '' : 's'} moved`].filter(Boolean)
  return parts.length ? `While it was quiet: ${parts.join(', ')}` : ''
}
// its title beside the icon: the count of those that need you, with ! when one is blocked; B19: none need you and one
// works: its tab's name (12 letters), with the Dock bar's percent while it's under way (progress past 0, short of 1);
// more: "2 working".
// Words only: the icon stays a template image macOS tints
const TITLE_NAME = 12
export const trayTitle = (i: Pick<TrayInfo, 'needs' | 'blocked'> & Partial<Pick<TrayInfo, 'working' | 'who'>> & { progress?: number }) => {
  if (i.needs || i.blocked) return `${i.needs || ''}${i.blocked ? '!' : ''}`
  if ((i.working ?? 0) > 1) return `${i.working} working`
  if (i.working !== 1 || !i.who?.trim()) return ''
  const name = (w => (w.length > TITLE_NAME ? `${w.slice(0, TITLE_NAME - 1)}…` : w))(i.who.replace(/\s+/g, ' ').trim())
  const p = i.progress
  return typeof p === 'number' && p > 0 && p < 1 ? `${name} ${Math.round(p * 100)}%` : name // under way: none at 0 or done
}

// Laki's mark (a chevron and a dot) at 32×32 (@2x), BGRA, black with its alpha antialiased from a distance field:
// waiting the filled mark (as it always was), idle its outline, working the outline and a dot under it, blocked the
// filled mark and a bar under it. quiet (U8): a slash through it, a gap cut either side; drop (Q9: something dragged
// over the item): the filled mark in a rounded frame
export const TRAY_PX = 32
export function trayBitmap(state: TrayState, o: { quiet?: boolean; drop?: boolean } = {}): Buffer {
  const S = TRAY_PX
  const px = Buffer.alloc(S * S * 4)
  const seg = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
    const [dx, dy] = [bx - ax, by - ay]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return Math.hypot(x - ax - t * dx, y - ay - t * dy)
  }
  const filled = state === 'waiting' || state === 'blocked' || !!o.drop
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const [cx, cy] = [x + 0.5, y + 0.5]
      const mark = Math.min(Math.min(seg(cx, cy, 6, 23, 15, 12), seg(cx, cy, 15, 12, 24, 23)) - 2.6, Math.hypot(cx - 25, cy - 7) - 3)
      let d = filled ? mark : Math.abs(mark + 0.8) - 0.8 // the outline: a band 1.6 px inside its edge
      if (state === 'working') d = Math.min(d, Math.hypot(cx - 15, cy - 28.5) - 2.2)
      if (state === 'blocked') d = Math.min(d, seg(cx, cy, 7, 28.5, 23, 28.5) - 1.3)
      if (o.drop) d = Math.min(mark, Math.abs(Math.hypot(Math.max(Math.abs(cx - 16) - 11, 0), Math.max(Math.abs(cy - 16) - 11, 0)) - 3.5) - 1)
      if (o.quiet) {
        const slash = seg(cx, cy, 2, 21, 30, 12) // across both arms, under the dot
        d = Math.min(Math.max(d, 2.6 - slash), slash - 1.2) // a gap 2.6 px either side of the line's middle, then the line
      }
      px[(y * S + x) * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, 0.5 - d))) // antialiased edges
    }
  return px
}

// the menu bar's Inbox (Settings › General › Menu bar click: Inbox; main's inbox window, ask.html?window=inbox): what
// it lists, from the view as drawn (Recording mode's private workspaces already out). The agents waiting on you first,
// the oldest first, each with its question and its menu's choices (9 at most: keys 1-9), then the ones at work, 3 at
// most, then the ones that finished (done, idle), the newest first, 3 at most: a quick reply each; muted and archived
// workspaces aside, as the Dock's count
// an ask's as the cards on screen have it: its Edit's or Write's diff, explain (a command's ?, Laki AI on), each standing
// choice's scope (its words, whole: the card shows the rule and warns on a broad one)
// at: the ask's own time (Ask.at): which ask a card is, as a tab asks one after another (an explanation is that ask's)
// safe: one Allow N safe may answer (shared/ask.ts bulkOk, as Needs you's Allow all: a plain yes … no, nothing risky, no
// secret or plan, none outside its worktree unless it's sandboxed; with its time, so main knows it's the same ask)
export type InboxItem = { bot?: { id: string; card: string; thread?: string; options?: { n: number; label: string }[] } /* A130, B38: a bot that asks: its question's options (n: aiAnswer's), a click opens it in its chat */; popup?: { id: string; choices: string[] } /* B23: an agent's window that waits (tab: POPUP and its id): its safe choices, none: a form, opened */; run?: FlowAsk /* B8: a workflow run's question: no tab */; peek?: Peek; tab: string; title: string; body: string; kind: 'ask' | 'working' | 'done'; options?: { n: number; label: string; scope?: string }[]; diff?: string; explain?: boolean; secret?: string /* X1: secretText */; at?: number; safe?: true }
// whose agents the Inbox, the bubbles, the island and the talk pill show (B28): not archived, nor muted, the tab or its
// workspace (the view's muted: a muted project's, and a bot's while its agents need nothing of yours)
export const agentShown = (w: Pick<WorkspaceView, 'archived' | 'muted'> | undefined, t: Pick<TabView, 'kind' | 'muted'>) => !!w && !w.archived && !w.muted && t.kind === 'agent' && !t.muted
export const INBOX_ASKS = 9
export const INBOX_WORKING = 3
export const INBOX_DONE = 3
export function inboxOf(view: Pick<View, 'tabs' | 'workspaces' | 'flows' | 'popups' | 'bots'> & { settings?: View['settings'] }, said: (tab: string) => string | undefined = () => undefined, explain = false, hidden: (project: string) => boolean = () => false, plain = false): InboxItem[] {
  const ws = new Map(view.workspaces.map(w => [w.id, w]))
  const tabs = view.tabs.filter(t => agentShown(ws.get(t.workspace), t))
  const title = (t: TabView) => (w => `${w.name || w.id} · ${t.name}`.slice(0, 90))(ws.get(t.workspace)!)
  const asks = tabs
    .filter(t => t.status === 'waiting')
    .sort((a, b) => (a.needAt ?? 0) - (b.needAt ?? 0))
    .slice(0, INBOX_ASKS)
    .map((t): InboxItem => ({ tab: t.id, title: title(t), body: (t.ask?.question || said(t.id) || 'Waiting for you').replace(/\s+/g, ' ').slice(0, 300), kind: 'ask', ...(t.ask?.options.length && { options: t.ask.options.slice(0, 9).map(o => (s => ({ n: o.n, label: o.label.slice(0, 80), ...(s && { scope: optLabel(t.ask!, o) }) }))(askScope(optLabel(t.ask!, o), t.preset))) }), ...(t.ask?.diff && { diff: t.ask.diff }), ...(s => s && { secret: s })(secretText(t.ask)), ...(explain && t.ask?.tool === 'Bash' && { explain: true }), ...(t.ask?.at && { at: t.ask.at }), ...(t.ask?.at && bulkOk(t, t.sandbox === true && t.perm !== 'bypassPermissions') && bulkPick(t.ask, true) && { safe: true as const }) }))
  // B23: the windows agents put up that wait (as the badge counts them, popupWaits): who asks, its choices where they're
  // safe to tap (popupTaps, as Needs you's); a form or a page: a click opens it
  const pops = popupWaits(view).map((p): InboxItem => ({ tab: `${POPUP}${p.id}`, title: p.title.slice(0, 90), body: `${p.name} asks you`.slice(0, 300), kind: 'ask', popup: { id: p.id, choices: popupTaps(p).flatMap(x => ('choice' in x ? [x.choice] : [])) } }))
  // B8: the workflow runs that wait on you, the oldest first, under the agents' asks and over what's at work
  const runs = flowAsks(flowWaits(view)).map((r): InboxItem => ({ tab: '', title: `Workflow ${r.name}`.slice(0, 90), body: [r.q.replace(/\s+/g, ' ').slice(0, 260), FLOW_WHY[r.kind] && `(${FLOW_WHY[r.kind]})`].filter(Boolean).join(' '), kind: 'ask', run: r }))
  const working = tabs
    .filter(t => t.status === 'running')
    .slice(0, INBOX_WORKING)
    .map((t): InboxItem => ({ tab: t.id, title: title(t), body: (t.progress?.note || 'Working').slice(0, 120), kind: 'working' }))
  const done = tabs
    .filter(t => t.done && t.status !== 'running' && t.status !== 'waiting')
    .sort((a, b) => (b.needAt ?? 0) - (a.needAt ?? 0))
    .slice(0, INBOX_DONE)
    .map((t): InboxItem => ({ tab: t.id, title: title(t), body: (signedOutNow(t) ? 'Signed out: open it to sign in' : t.progress?.note || 'Finished').replace(/\s+/g, ' ').slice(0, 120), kind: 'done', ...(t.changes && t.changes.n > 0 && { diff: changesText(t.changes, plain || hidden(ws.get(t.workspace)!.project)) }), ...((p => p && { peek: p })(peekOf(t.last, t.changes, hidden(ws.get(t.workspace)!.project), plain))) }))
  const bots = botWaits(view).map((b): InboxItem => ({ tab: '', title: `${b.name} asks you`.slice(0, 90), body: (b.text || 'Open its chat').replace(/\s+/g, ' ').slice(0, 400), kind: 'ask', bot: { id: b.id, card: b.ask, ...(b.thread && { thread: b.thread }), ...(b.opts.length && { options: b.opts }) } }))
  return [...asks, ...pops, ...bots, ...runs, ...working, ...done]
}

// Peek (the Inbox's finished card, the island's): its last answer in a line, any secret's shape masked, cut to
// PEEK_MAX, its turn's PEEK_FILES files with the most lines changed, and its riskiest changed line (B1: on the card
// itself, masked by the daemon; none with plain: What a push says past Everything); hidden (Recording mode, a private project's):
// none. The pages show it as text (textContent), never as HTML
export const PEEK_MAX = 240
export const PEEK_FILES = 5
export type Peek = { summary: string; files: { path: string; add: number; del: number }[]; risk?: RiskLine }
// B18: a finished turn's thinking (chatRead with think, this Mac's window alone): how long it thought in all, and what,
// from the last thing you said on; none when it didn't. The bubbles' card shows it folded, its Copy the answer still
export type TurnThought = { s: number; text: string }
export function turnThought(said: readonly { who: string; text: string; took?: number }[]): TurnThought | undefined {
  const from = said.findLastIndex(x => x.who === 'you' || x.who === 'new') + 1
  const th = said.slice(from).filter(x => x.who === 'think')
  if (!th.length) return
  const text = th.map(x => x.text.trim()).filter(Boolean).join('\n\n')
  return { s: Math.max(1, Math.round(th.reduce((n, x) => n + (x.took ?? 0), 0) / 1000)), text: text.length > 2000 ? `${text.slice(0, 1999)}…` : text }
}
export function peekOf(last: string | undefined, c: TurnChanges | undefined, hidden = false, plain = false): Peek | undefined {
  if (hidden) return
  const t = maskSecrets((last ?? '').slice(0, 4000).replace(/\s+/g, ' ').trim()) // masked, then cut: never half a secret left bare (a private key's block too: masked to the end); its head only, each render
  const summary = t.length > PEEK_MAX ? `${t.slice(0, PEEK_MAX - 1).trimEnd()}…` : t
  const files = [...(c?.files ?? [])].sort((a, b) => b.add + b.del - (a.add + a.del)).slice(0, PEEK_FILES).map(f => ({ path: f.path, add: f.add, del: f.del }))
  const risk = plain ? undefined : riskOk(c?.risk)
  return summary || files.length ? { summary, files, ...(risk && { risk }) } : undefined
}
export const RISK_LINE = 90
// a risk line as a card takes it: its words whole, masked again (a daemon's own already are), cut
export function riskOk(r: unknown): RiskLine | undefined {
  const o = r as { file?: unknown; reason?: unknown; line?: unknown } | null | undefined
  if (typeof o?.file !== 'string' || typeof o.reason !== 'string' || typeof o.line !== 'string' || !o.line) return
  return { file: o.file.slice(0, 300), reason: o.reason.slice(0, 20), line: maskSecrets(o.line).slice(0, RISK_LINE) }
}
// U44: a changed file's path from a page, to open it in Changes: inside its workspace, never out of it
export const changedPath = (p: unknown) => (typeof p === 'string' && p && p.length <= 300 && !/^(?:[\\/~]|[a-z]:)|(?:^|[\\/])\.\.(?:[\\/]|$)|[\0\r\n]/i.test(p) ? p : undefined)
// What a push says (Settings › Notifications) past Everything: no code on the cards either
export const plainCards = (s: { webhook?: { detail?: string } } | undefined) => !!s?.webhook?.detail
// main's check of a page's Peek (inboxCards)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
export function peekOk(p: unknown): Peek | undefined {
  if (!p || typeof p !== 'object') return
  const o = p as { summary?: unknown; files?: unknown; risk?: unknown }
  const files = (Array.isArray(o.files) ? o.files : []).slice(0, PEEK_FILES).flatMap(f => (f && typeof f.path === 'string' ? [{ path: f.path.slice(0, 300), add: num(f.add), del: num(f.del) }] : []))
  const summary = typeof o.summary === 'string' ? o.summary.slice(0, PEEK_MAX) : ''
  const risk = riskOk(o.risk)
  return summary || files.length ? { summary, files, ...(risk && { risk }) } : undefined
}
// a finished turn's files for its Inbox card (above its Reply): a line in all, then one a file, the first 12, a changed line
// under the first three (B25: the daemon's, TurnFile.line); plain: no code
export const changesText = (c: TurnChanges, plain = false) => {
  const l = c.files.slice(0, 12)
  return [`${c.n} file${c.n === 1 ? '' : 's'} · +${c.add} −${c.del}`, ...l.flatMap(f => [`${f.status} ${f.path}  +${f.add} −${f.del}`, ...(f.line && !plain ? [f.line] : [])]), ...(c.n > l.length ? [`… ${c.n - l.length} more`] : [])].join('\n').slice(0, 4000)
}
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')
// B12: a card's choice that says no and takes words with it (an agent's ask's), its place among its actions; -1: none
export const noAt = (c: { ask?: boolean; tab?: string; click?: boolean; actions: { text: string; label?: string }[] }) =>
  c.ask && c.tab && !c.click ? (denyOf({ at: 0, options: c.actions.map((a, n) => ({ n, label: a.label ?? a.text })) })?.n ?? -1) : -1
// a card's choice as the daemon's answer: the menu's number and words (a permission prompt whose menu wasn't read: its first or last)
export const answerCall = (tab: string, a: { n?: number; label?: string; pick?: 'first' | 'last' }, say?: unknown) => ({ tab, ...(a.n ? { n: a.n, label: typeof a.label === 'string' ? a.label : undefined } : { pick: a.pick }), ...sayOf(say) })
// the Inbox's items as main's cards (cards.ts), checked: each item as a card; diff (an Edit's or Write's, a finished
// turn's files; cut), explain (a command's ?) and each choice's scope (the card warns on a
// broad one) as the cards on screen have them. was: the list before, its explanations kept for the same ask
export function inboxCards(items: unknown, was: Card[] = []): Card[] {
  return (Array.isArray(items) ? items : []).slice(0, 20).flatMap((i): Card[] => {
    if (!i || typeof i !== 'object' || typeof i.tab !== 'string') return []
    const [run] = flowAsksOk(i.run ? [i.run] : [])
    // B23: a waiting window: its choices answer it (alertAnswer), its click opens it (POPUP and its id, as the badge's menu)
    if (i.popup && typeof i.popup.id === 'string' && i.tab === `${POPUP}${i.popup.id}`) return [{ key: `inbox:popup:${i.popup.id}`, tab: i.tab.slice(0, 80), ask: true, tone: 'ask', at: Date.now(), title: str(i.title, 90), body: str(i.body, 300), actions: (Array.isArray(i.popup.choices) ? i.popup.choices : []).filter((c: unknown): c is string => typeof c === 'string').slice(0, 6).map((c: string) => ({ text: c.slice(0, 80), alert: { id: i.popup.id, choice: c } })) } as Card]
    if (i.popup) return [] // one that isn't what it says
    if (run) return [{ key: `inbox:run:${run.id}`, tab: '', to: run.to, ask: true, tone: 'ask', at: Date.now(), title: str(i.title, 90), body: str(i.body, 400), ...(run.kind === 'confirm' && { click: true }), actions: run.options.map((o, n) => ({ text: o.slice(0, 80), flow: { id: run.id, n, q: run.q } })) }]
    if (i.bot && [i.bot.id, i.bot.card, i.bot.thread ?? 'x'].every(x => typeof x === 'string' && /^[\w-]{1,80}$/.test(x))) return [{ key: `inbox:bot:${i.bot.card}`, tab: '', to: `laki://bots/${i.bot.id}${i.bot.thread ? `?thread=${i.bot.thread}` : ''}`, ask: true, tone: 'ask', at: Date.now(), title: str(i.title, 90), body: str(i.body, 400), actions: (Array.isArray(i.bot.options) ? i.bot.options : []).slice(0, 9).filter((o: { n?: unknown; label?: unknown }) => Number.isInteger(o?.n) && typeof o.label === 'string').map((o: { n: number; label: string }) => ({ text: o.label.slice(0, 80), bot: { chat: `bot:${i.bot.id}${i.bot.thread ? `:${i.bot.thread}` : ''}`, id: i.bot.card, n: o.n } })) }] // A130, B38: its question's options; none: answered in its chat, where its list has its ticks
    if (!i.tab) return []
    const ask = i.kind === 'ask'
    const actions = ask && Array.isArray(i.options) ? i.options.slice(0, 9).filter((o: { n?: unknown; label?: unknown }) => Number.isInteger(o?.n) && typeof o.label === 'string').map((o: { n: number; label: string; scope?: unknown }) => ({ text: o.label.slice(0, 80), n: o.n, label: o.label, ...(typeof o.scope === 'string' && o.scope && { scope: o.scope.slice(0, 600) }) })) : []
    const c: Card = { key: `inbox:${i.tab}`, tab: i.tab.slice(0, 80), ask, tone: ask ? 'ask' : i.kind === 'done' ? 'ok' : 'info', ...(i.kind === 'done' && { reply: true }), ...(i.kind === 'done' && (p => p && { peek: p })(peekOk(i.peek))), at: Date.now(), title: str(i.title, 90), body: str(i.body, 300), actions, ...(ask && str(i.secret, 600) && { secret: str(i.secret, 600) }), ...((ask || i.kind === 'done') && str(i.diff, 4000) && { diff: str(i.diff, 4000) }), ...(ask && i.explain === true && { explain: true }), ...(ask && Number.isFinite(i.at) && { askAt: i.at }), ...(ask && Number.isFinite(i.at) && i.safe === true && { safe: true }) }
    const old = c.explain && c.askAt ? was.find(x => x.key === c.key && x.askAt === c.askAt && x.said) : undefined // the same ask's, a ? under way too: its answer finds it (ask-explain)
    return [old ? { ...c, said: old.said } : c]
  })
}
