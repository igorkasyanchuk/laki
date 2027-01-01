// The bubbles' island (settings.floaterAt notch): a pill at the top of the screen, in the notch or under the menu bar,
// that opens into one card when an agent asks or finishes. Its pure parts: where the pill goes, which card shows next,
// when a card folds, and the words a card shows (main.ts places it, floater.ts draws it)

export type Rect = { x: number; y: number; width: number; height: number }
export type Display = { bounds: Rect; workArea: Rect; internal?: boolean }

// a built-in screen whose menu bar is taller than a plain one (24 points) has a notch. ponytail: Electron says nothing
// of the notch itself; NOTCH is a MacBook's (about 200 points wide)
export const NOTCH = 200
export const menuBarOf = (d: Display) => d.workArea.y - d.bounds.y
export const hasNotch = (d: Display) => !!d.internal && menuBarOf(d) > 24
// a full-screen app's screen has no menu bar: its work area is all of it. ponytail: by the screen, not the front window
export const fullScreen = (d: Display) => d.workArea.y === d.bounds.y && d.workArea.height === d.bounds.height
// with the menu bar set to hide on its own every screen's work area is all of it, so the front window says it instead
// (floater.ts' fsCheck: macOS's on-screen windows, front to back, as [pid, layer, alpha, x, y, width, height]): the
// first ordinary one (layer 0, seen, not Laki's) on the screen covers all of it, within a point
export type Win = [pid: number, layer: number, alpha: number, x: number, y: number, width: number, height: number]
export function coversScreen(wins: Win[], d: Display, self: number) {
  const b = d.bounds
  const on = (w: Win) => (cx => cx >= b.x && cx < b.x + b.width)(w[3] + w[5] / 2) && (cy => cy >= b.y && cy < b.y + b.height)(w[4] + w[6] / 2)
  const w = wins.find(w => w[1] === 0 && w[2] > 0 && w[0] !== self && w[5] > 0 && w[6] > 0 && on(w))
  return !!w && Math.abs(w[3] - b.x) <= 1 && Math.abs(w[4] - b.y) <= 1 && Math.abs(w[5] - b.width) <= 1 && Math.abs(w[6] - b.height) <= 1
}
// the screen it goes on (Settings' Screen, islandOn): the built-in one (unset), else the main one; main: the one with
// macOS's menu bar; pointer: the one the pointer is on as it shows (an external one you work on), else the main one
export type IslandOn = 'main' | 'pointer'
export const islandDisplay = <D extends Display>(all: D[], main: D, on?: IslandOn, pointer?: D) => (on === 'main' ? main : on === 'pointer' ? (pointer ?? main) : (all.find(d => d.internal) ?? main))
// the pill: wings either side of the notch, as tall as the menu bar; no notch, under the menu bar, its own height.
// notchWidth: Settings' Notch width (a 14" or 16" Mac, a scaled screen), NOTCH_MIN to NOTCH_MAX, else NOTCH
export const WING = 76
export const NOTCH_MIN = 160
export const NOTCH_MAX = 240
export const notchOf = (w?: number) => (typeof w === 'number' && Number.isFinite(w) ? Math.min(NOTCH_MAX, Math.max(NOTCH_MIN, Math.round(w))) : NOTCH)
export function pillRect(d: Display, notchWidth?: number): Rect {
  const cx = d.bounds.x + d.bounds.width / 2
  if (hasNotch(d)) {
    const width = notchOf(notchWidth) + 2 * WING
    return { x: Math.round(cx - width / 2), y: d.bounds.y, width, height: menuBarOf(d) }
  }
  const width = 2 * WING + 40
  return { x: Math.round(cx - width / 2), y: d.workArea.y, width, height: 28 }
}
// the card: the pill's width or 400, centered on it; under it (4 points down), or with a notch (flush) one black shape
// with it, from the screen's top: the card's own padding clears the notch (floater.ts' --top, the pill's height)
export const CARD_W = 400
export const cardRect = (pill: Rect, h: number, flush = false): Rect => (w => ({ x: Math.round(pill.x + pill.width / 2 - w / 2), y: flush ? pill.y : pill.y + pill.height + 4, width: w, height: Math.round(h) }))(Math.max(CARD_W, pill.width))

// V41: the card under a notch going from one height to another: its window as tall as the taller all the way (win), the
// shape drawn in it by a clip from its bottom (clip0 to clip1), the content never scaled. Meanwhile only what is drawn
// for sure takes clicks (solid: from the top down); a change under GROW_MIN is made at once (undefined)
export const GROW_MIN = 24
export const GROW_MS = 350
export function islandGrow(from: number, to: number, radius = 22) {
  if (!(from > 0) || Math.abs(to - from) < GROW_MIN) return
  const win = Math.max(from, to)
  const clip = (h: number) => `inset(0px 0px ${Math.round((win - h) * 10) / 10}px 0px round 0px 0px ${radius}px ${radius}px)`
  return { win, solid: Math.min(from, to), clip0: clip(from), clip1: clip(to) }
}

// B29: a workspace's agents as the bubbles' list has them: the one its bubble shows (one that asks first, else one at
// work), then its other ones that ask, extra: an island card and a name on the talk pill each, no bubble
export const atWorkOf = <T extends { status: string }>(tabs: T[]): { t: T; extra?: true }[] => {
  const first = tabs.find(t => t.status === 'waiting') ?? tabs.find(t => t.status === 'running')
  return first ? [{ t: first }, ...tabs.filter(t => t !== first && t.status === 'waiting').map(t => ({ t, extra: true as const }))] : []
}
// B35: a workspace's agents that wait, as the list has them, for its circle's count and its pinned card's switcher; none
// when only one waits. after: the one to go on with once another is answered (none: undefined)
type Asker = { tab: string; ws?: string; status?: string }
export const askersOf = <F extends Asker>(items: readonly F[], ws?: string): F[] => (l => (l.length > 1 ? l : []))(ws ? items.filter(x => x.ws === ws && x.status === 'waiting') : [])
export const askerAfter = (items: readonly Asker[], ws: string | undefined, tab: string) => (ws ? items.find(x => x.ws === ws && x.status === 'waiting' && x.tab !== tab)?.tab : undefined)
export const extraName = (ws: string, tab: string) => `${ws} · ${tab}`
// max bubbles (Settings' Bubbles at most), the extra ones beside them, EXTRAS at most
const EXTRAS = 24
export function capFloats<F extends { tab: string; extra?: boolean }>(items: F[], max: number): F[] {
  const n = { bubble: 0, extra: 0 }
  return items.filter(f => (f.extra ? n.extra++ < EXTRAS : n.bubble++ < max))
}
// the cards to show, one at a time: those that ask first, then the finished ones, each newest first (at: since when)
export type Needs = { tab: string; status?: string; at?: number }
export const cardQueue = <F extends Needs>(items: F[]) =>
  [...items.filter(f => f.status === 'waiting'), ...items.filter(f => f.status === 'done')].sort((a, b) => Number(b.status === 'waiting') - Number(a.status === 'waiting') || (b.at ?? 0) - (a.at ?? 0))
// "1 of 3"; none for one
export const dotsText = (i: number, n: number) => (n > 1 ? `${i + 1} of ${n}` : '')
// a card's life: an ask stays until you answer it (or Esc); a finished one folds DONE_FOLD after it showed, unless the
// pointer is on it; leaving it after having been on it folds it
export const DONE_FOLD = 6000
export type CardLife = { kind: 'ask' | 'done'; shownAt: number; over: boolean; touched: boolean }
export type CardEvent = 'enter' | 'leave' | 'esc' | 'tick'
export function lifeStep(c: CardLife, ev: CardEvent, now: number): { life: CardLife; fold: boolean } {
  if (ev === 'esc') return { life: c, fold: true }
  if (ev === 'enter') return { life: { ...c, over: true, touched: true }, fold: false }
  if (ev === 'leave') return { life: { ...c, over: false }, fold: c.kind === 'done' && c.touched }
  return { life: c, fold: c.kind === 'done' && !c.over && now - c.shownAt >= DONE_FOLD }
}
// a finished card's time: "done in 4m 12s"
export function tookText(ms?: number) {
  if (!ms || ms < 0 || !Number.isFinite(ms)) return ''
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}
// an answer's first lines as plain text: Markdown's marks out (headings, quotes, list bullets and task boxes, emphasis,
// code ticks, a table's pipes, links and images as their words: an empty one as its host and path, a bare laki:// link
// gone), blank lines skipped, each line cut with …. A fenced block's lines are left out when there is prose around it;
// an answer that is only code: its first line (U22)
const FENCE = /^\s{0,3}(```|~~~)/
const LINK = /!?\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))*)(?:\s+"[^"]*")?\)/g // a URL's one level of (…): Foo_(bar)
const RULE = /^\s*\|?(\s*:?-+:?\s*\|)+\s*(:?-+:?\s*)?\|?\s*$|^\s*([-*_])(\s*\3){2,}\s*$/ // a table's |---|:-:| or a --- line
const cut = (l: string, max: number) => (l.length > max ? `${l.slice(0, max - 1).trimEnd()}…` : l)
const plainOf = (line: string) => {
  if (RULE.test(line)) return ''
  let l = line.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^\s*(>\s?)+/, '').replace(/^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, '')
  if (/^\s*\|.*\|\s*$/.test(l)) l = l.trim().slice(1, -1).split('|').map(c => c.trim()).filter(Boolean).join(' · ') // a table's row
  return l
    .replace(LINK, (_, words: string, url: string) => words.trim() || url.replace(/^[a-z][\w+.-]*:\/\//i, '').replace(/[?#].*$/, '').replace(/\/$/, ''))
    .replace(/<?\blaki:\/\/[^\s>)]*>?/g, '')
    .replace(/(\*\*|\*|~~|`)(?=\S)([^\n]*?\S)\1/g, '$2')
    .replace(/(?<!\w)(__|_)(?=\S)([^\n]*?\S)\1(?!\w)/g, '$2') // _emphasis_, never parse_line_end
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
export function plainLines(md: string | undefined, n = 3, max = 160) {
  const prose: string[] = []
  let code = ''
  let fenced = false
  for (const l of (md ?? '').split('\n')) {
    if (prose.length >= n) break
    if (FENCE.test(l)) fenced = !fenced
    else if (fenced) code ||= l.trim()
    else (p => p && prose.push(p))(plainOf(l))
  }
  return (prose.length ? prose : code ? [code] : []).map(l => cut(l, max))
}
// U22: an answer as one line of plain text (a bot's last word, a card's, a notification's), its first lines joined
export const plainLine = (md: string | undefined, max = 160) => cut(plainLines(md, 8, Infinity).join(' '), max)
// a reply from the bubbles: to an agent that asks with a menu, only its options (typed keys would pick one); else text,
// queued while it works
export const replyOf = (f: { status: string; ask?: { options: unknown[] } }) => (f.status === 'waiting' && f.ask?.options.length ? 'options' : 'text')

// a bubble's card and the island's: its workspace's diff and what its agents' chats cost so far at API prices
// (+12 −3 · $0.42); none: nothing changed, nothing spent
export function floatChip(stat: { add: number; del: number } | undefined, usd: number): string | undefined {
  const parts = [stat && (stat.add > 0 || stat.del > 0) && `+${stat.add} −${stat.del}`, usd >= 0.005 && `$${usd.toFixed(2)}`].filter(Boolean)
  return parts.length ? parts.join(' · ') : undefined
}

// Q4: an edge bubble's card pinned to answer from (main's pinGo): a click on a waiting circle pins its card (clickable,
// focusable: its options, a reply, Open); a click on the pinned one again (a double click is two clicks), or on one that
// doesn't wait, opens its tab, as before; Esc, a click elsewhere (the card's blur), its answer, or its ask gone
// (list: the waiting ones now) unpin it. A press on the bar blurs the card before its click comes: the one pinned up
// to PIN_GRACE ms before counts as still pinned
export const PIN_GRACE = 500
export type Pin = { tab: string; gone?: { tab: string; at: number } }
export type PinEv = { kind: 'click'; tab: string; waiting: boolean } | { kind: 'to'; tab: string } /* B35: its card's switcher */ | { kind: 'esc' | 'blur' | 'answered' } | { kind: 'list'; waiting: string[] }
// next (B35): another of its workspace's agents that waits: the card goes on with it once this one is answered
export function pinStep(p: Pin, ev: PinEv, now: number, next?: string): { pin: Pin; open?: string } {
  if (ev.kind === 'to') return { pin: { tab: ev.tab } }
  if (ev.kind === 'click') {
    const cur = p.tab || (p.gone && now - p.gone.at < PIN_GRACE ? p.gone.tab : '')
    return ev.tab === cur || !ev.waiting ? { pin: { tab: '' }, open: ev.tab } : { pin: { tab: ev.tab } }
  }
  if (ev.kind === 'list') return { pin: !p.tab || ev.waiting.includes(p.tab) ? p : { tab: next ?? '' } }
  if (ev.kind === 'blur') return { pin: { tab: '', ...((p.tab || p.gone) && { gone: p.tab ? { tab: p.tab, at: now } : p.gone }) } }
  return { pin: { tab: (ev.kind === 'answered' && p.tab && next) || '' } }
}
// a permission ask's command or file on a pinned card: its first PIN_LINES lines; cut: no buttons there (you'd allow what
// you can't read), Open shows it all
export const PIN_LINES = 3
export function pinWhat(what: string, n = PIN_LINES, max = 400) {
  const lines = what.split('\n')
  const shown = lines.slice(0, n).join('\n')
  return { shown: shown.length > max ? `${shown.slice(0, max - 1)}…` : shown, cut: lines.length > n || shown.length > max }
}
// the island's pill: the workflow runs going (running, waiting, paused: not queued, not ended) as a chip after its bars,
// how many; asks: one waits for your answer (its question, a decision, its agent's ask). tip: each by its name and the
// block it's on (flowView's block), five at most
export type FlowLite = { id?: string; workflow?: string; source?: string; project?: string; name: string; status: string; block?: string; sim?: unknown; quick?: true; wait?: { kind: string; question?: string; options?: string[] } }
export const FLOW_ASKS = ['ask', 'confirm', 'stuck', 'decide'] // a run's own questions (an agent-ask is its tab's too)
// B16: what main's focus-tab takes where a tab's id goes, to bring an agent's window that waits up in Laki: the menu bar's
// item, its bubble's chip (POPUP and its id)
export const BOT_TO = '@bot:' // a bot: what a tab's id can't be (Q5: said to it; B38: its question's row, bubble and click)
export const POPUP = '@popup:'
// U138: and for a notification that has no tab: what the window does as it's clicked (noteClicks.ts keeps it, by number)
export const CLICK = '@click:'
// why each waits, where its buttons are (the run's page, Needs you's row, the island's and the Inbox's card)
export const FLOW_WHY: Record<string, string> = { confirm: 'before it does something others see', stuck: 'it can’t go on by itself', decide: 'the model isn’t sure' }
// B8: a run's question as a card has it (the island's, the menu bar's Inbox's): its choices, answered by their number with
// the question as shown (flowAnswer's q: another one by now is refused); quick: a spoken yes or no may answer it
// (workflow.ts quickWait); to: its run's page (a laki:// link)
export type FlowAsk = { id: string; name: string; kind: string; q: string; options: string[]; to: string; quick?: true }
export const FLOW_CARDS = 5
export const flowAsks = (runs: FlowLite[] = []): FlowAsk[] =>
  runs.slice(0, FLOW_CARDS).flatMap(r => (r.id && r.wait?.question !== undefined && r.wait.options?.length ? [{ id: r.id, name: r.name, kind: r.wait.kind, q: r.wait.question, options: r.wait.options.slice(0, 9), to: `laki://workflows/${encodeURIComponent(r.workflow ?? r.id)}?source=${r.source === 'project' ? 'project' : 'yours'}${r.project ? `&project=${encodeURIComponent(r.project)}` : ''}&open=${encodeURIComponent(r.id)}`, ...(r.quick && { quick: true as const }) }] : []))
// main's check of a page's
export const flowAsksOk = (v: unknown): FlowAsk[] =>
  (Array.isArray(v) ? v : []).slice(0, FLOW_CARDS).flatMap(x => (x && typeof x.id === 'string' && /^[\w-]{1,80}$/.test(x.id) && typeof x.q === 'string' && typeof x.to === 'string' && x.to.startsWith('laki://workflows/') && Array.isArray(x.options) && x.options.length && x.options.every((o: unknown) => typeof o === 'string') ? [{ id: x.id, name: String(x.name ?? '').slice(0, 90), kind: String(x.kind ?? ''), q: x.q, options: x.options.slice(0, 9), to: x.to.slice(0, 400), ...(x.quick === true && { quick: true as const }) }] : []))
export type FlowChip = { n: number; asks: boolean; tip: string; ask?: FlowAsk[] } // ask: B8: the questions its click opens
export function flowChip(runs: FlowLite[] | undefined, waits?: FlowLite[]): FlowChip | undefined {
  const live = (runs ?? []).filter(r => r.status === 'running' || r.status === 'waiting' || r.status === 'paused')
  if (!live.length) return
  const asks = (r: FlowLite) => !!r.wait && (FLOW_ASKS.includes(r.wait.kind) || r.wait.kind === 'agent-ask')
  const line = (r: FlowLite) => `${r.name}: ${asks(r) ? 'asks you' : r.status === 'paused' ? 'paused' : r.block ? `on ${r.block}` : 'running'}`
  return { n: live.length, asks: live.some(asks), tip: [...live.slice(0, 5).map(line), ...(live.length > 5 ? [`${live.length - 5} more`] : [])].join('\n'), ...((a => a.length && { ask: a })(flowAsks(waits)) || {}) }
}

// a working bubble's ring (floater.ts) and its words: how much of its usual turn has gone (0 to 1), past 2 × usual and
// 5 minutes as the tab's timer says it (long: the waiting color), and what its card says
export function turnRing(started: number | undefined, usual: number | undefined, now: number): { p: number; long: boolean; words: string } | undefined {
  if (!started || !usual) return
  const took = Math.max(0, now - started)
  const long = took > 2 * usual && took >= 300_000
  const left = Math.round((usual - took) / 60_000)
  return { p: Math.min(1, took / usual), long, words: long ? 'running long' : left >= 1 ? `about ${left} min left` : 'almost done' }
}

// Follow active display's next look at the pointer (floater.ts followScreen): FOLLOW_MS while it moves, twice as long
// each time it hasn't (FOLLOW_MAX at most: a screen change after a still spell waits that long), FOLLOW_IDLE once the
// Mac has had no key or pointer FOLLOW_IDLE_S. The app's focus, a screen come or gone, the drop shown or the Mac awake
// again look at once; hidden, none
export const FOLLOW_MS = 1000
export const FOLLOW_MAX = 4000
export const FOLLOW_IDLE = 15000
export const FOLLOW_IDLE_S = 60
export const followDelay = (last: number, moved: boolean, idleS: number) => (idleS >= FOLLOW_IDLE_S ? FOLLOW_IDLE : moved ? FOLLOW_MS : Math.min(FOLLOW_MAX, Math.max(FOLLOW_MS, last * 2)))
