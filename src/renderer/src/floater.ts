// The floating bubbles (floater.html, small windows main keeps over every app while Laki isn't in front). #bar: a drop
// on the screen's edge with a circle per workspace whose agent works (floater.css: a glow, a gradient, an arc,
// bricks, a comet, a wave or still, Settings' pick), waits for you (a pulse), or was used last (dimmer), its initials inside; a click opens its tab
// in Laki, a right click marks a done one seen (as a look would), a hover asks main for its card, a drag (from anywhere on it, past 4px) moves it and main sticks it to the
// edge nearest where it's let go (top or bottom: a row, body[data-side]). Under the circles, a + (Settings' switch) whose click shows ACTS: stacked in the drop
// over it (floaterMenu stack, a hover's name in the card's window) or #menu, a window beside it (card). #card: that card
// (name, project, what the agent asked or last said) in a window of its own beside the drop, so the drop never moves
// under the mouse. #voice: Say it's prompt, dictated (macOS's), sent to an agent of the list or a new session.
// The bar opens the other three (window.open): one renderer process for all four.
import './floater.css'
import { setBroadcast } from './broadcast'
import { askScope, denyOf, letsSecret, optLabel, permVerb, secretText } from '../../shared/ask'
import { sayWhy, whyKey } from './sayWhy'
import { askersOf, dotsText, FLOW_WHY, GROW_MS, islandGrow, pinWhat, plainLines, POPUP, replyOf, tookText, turnRing } from '../../shared/island'
import type { FlowAsk, FlowChip } from '../../shared/island'
import type { Peek } from '../../shared/tray'
import type { RiskLine } from '../../shared/walk'
import type { Ask } from '../../shared/types'
import { base64, dropText, initials, noteWhole, wavOf } from './text'
import type { SpeechLine } from '../../shared/speech'
import { spokenMode } from '../../shared/ask'
import { type ConvoNote, convoNext, convoTake, CUT_MS, guardOf, type Heard, heardNotes, neverAsk, heldWord, liveLine, liveUsd, popupPick, type PopupTalk, spokenNo, talkStopped } from '../../shared/talk'
import { type RemindAsk, type RemindCall, remindCall, remindWhen } from '../../shared/remindSaid'
import { AI_TO, BOT_TO, CONVO_IDLE_MS, convoEnd, endpoint, type Ep, FLOW_ASKS, flowSpoken, NOTE_TO, TODO_TO, type Route, type RouteBot, routeOf, spokenAnswer, type RouteTab, type TalkFlow, talkDefault, talkingOver, talkName, talkNext, talkTime, VOICE_MAX_MS, VOICE_SHORT_MS, FLAT, levelOf, QUIET_MS, quietSay } from '../../shared/talk'
import { personalOutput } from '../../shared/speak'
import { HIDDEN, stripHidden, voiceFix } from '../../shared/types'
import { outputLabel, utter, watchOutput } from './say'
import { recordMic, wavB64 } from './voiceRec'
import { earcon } from './earcon'

// branch, agents, pr, lines: the card's more, as the sidebar's hover card has them; agent, at, ask, answer, took: the
// island's cards and the reply window's (its agent, since when it needs you, its menu, its last answer, its turn's time)
// a standing permission's choice (askScope): its words, then the rule it grants on a line of its own, whole (scrolls
// past 4 lines), a broad one in the warning color with what it covers in words; its whole text as title and name
// each bubble's last status (a turn that just ended: its plan's ring full for a moment) and until when that shows
const planWas = new Map<string, string>()
const planFin = new Map<string, number>()
function scoped(b: HTMLElement, n: number, text: string, agent?: string) {
  const s = askScope(text, agent)
  if (!s) return
  const span = (t: string, cls: string) => Object.assign(document.createElement('span'), { textContent: t, className: cls })
  b.replaceChildren(span(`${n}  ${s.label}`, 'choice-label'), span(s.rule, 'choice-rule'), ...(s.plain ? [span(s.plain, 'choice-plain')] : []))
  b.classList.add('choice')
  if (s.broad) b.dataset.scope = 'broad'
  b.title = text
  b.setAttribute('aria-label', text)
}
// B15: phase, a working one that thinks (a slower pulse, Thinking, never its words); B18: thought, its last turn's
// thinking, folded on its card (this Mac's alone); X41: next, its run's next ask, answerable now (its chip opens the menu)
type FloatMore = { phase?: 'thinking'; thought?: { s: number; text: string }; next?: { run: string; question: string; options: string[]; picked?: string } }
export type Float = FloatMore & { ws?: string; who?: string /* its tab's name */; sibs?: { tab: string; who: string }[] /* B35: its workspace's agents that wait, on a pinned card */;
  extra?: boolean /* B29: no bubble of its own (island.ts atWorkOf) */; popup?: PopupTalk /* B16: its agent's window that waits for you; B17: its choices, for the talk pill */; peek?: Peek /* a finished one's (tray.ts peekOf): the island's Peek */; started?: number; usual?: number /* a working one's turn (ms): its ring */; plan?: [number, number] /* its plan's done and total: a ring of its own, over the turn's */; face?: string /* B38: a bot's emoji */; tab: string; name: string; project: string; status: 'running' | 'waiting' | 'idle' | 'done'; color?: string; last?: string; perm?: { tool: string; what: string }; branch?: string; agents?: string; pr?: { state: string; text: string; meta: string }; lines?: string[]; chip?: string /* its diff and its agents' cost: +12 −3 · $0.42 (App.tsx floatChip) */; agent?: string; at?: number; ask?: Ask; answer?: string; took?: number }
type Colors = Record<string, string>
type Drop = { text?: string; paths: string[] } // Q9: what was dropped on a bubble: text or a link, files' and pictures' paths
type Floats = { items: Float[]; colors: Colors; style?: string; still?: boolean; bc?: boolean /* S59: Broadcast mode */; add?: boolean; menu?: 'stack' | 'card'; doneAlert?: boolean; ai?: boolean; at?: 'edge' | 'notch'; flow?: FlowChip }
type IslandCard = { flow?: FlowAsk /* B8: a workflow run's question */; f?: Float; i?: number; n?: number; list?: Float[]; explain?: boolean } // explain: a command ask's ?
type Said = { does: string; outside?: boolean; undo?: string; cut?: boolean } | { err: string }
// the +'s actions, the menu bar's too: what, its name, what it does; Ask Laki AI while it's on (Settings › AI), last:
// the others keep their keys
const ACTS = [
  ['new', 'New task', 'an agent in a worktree'],
  ['mic', 'Say it', 'dictate a prompt'],
  ['area', 'Screenshot area', 'drag over what to show'],
  ['screen', 'Whole screen', "the screen you're on"],
  ['tell', 'Show and tell', 'a screenshot, then say what to do'], // Q7: main's tellShot
  ['ai', 'Ask Laki AI', 'it starts and steers agents'],
] as const
type Act = (typeof ACTS)[number][0]
const actsFor = (f: Floats | null) => ACTS.filter(([act]) => act !== 'ai' || f?.ai)
type Bridge = {
  dictate?: () => void
  floater?: {
    onFloats: (cb: (f: Floats) => void) => void
    onSide: (cb: (side: 'left' | 'right' | 'top' | 'bottom' | 'notch') => void) => void
    drag: (phase: 'start' | 'move' | 'end', dx?: number, dy?: number) => void
    size: (len: number, up?: boolean) => void
    hover: (tab: string, top: number) => void
    open: (tab: string, panel?: 'changes', file?: string) => void
    seen: (tab: string) => void
    act: (what: Act) => void
    tip: (name: string, hint: string, top: number) => void
    menuAt: (top: number) => void
    menuClose: () => void
    onMenu: (cb: (open: boolean) => void) => void
    onVoiceOpen: (cb: () => void) => void
    onCard: (cb: (f: Float, colors: Colors, pinned?: boolean, drop?: Drop) => void) => void
    drop: (to: string, d: Drop) => void
    dropImage: (data: string, ext: string) => Promise<{ path?: string; error?: string }>
    dropSend: (tab: string, text: string) => Promise<{ error?: string }>
    click: (tab: string) => void
    pin: (ev: string) => void
    replySend: (tab: string, text: string) => Promise<{ error?: string }>
    cardSize: (tab: string, w: number, h: number) => void
    onVoice: (cb: (items: Float[], colors: Colors, to: string, reply?: Float, route?: RouteCfg, cloud?: boolean) => void) => void
    voiceSend: (tab: string, text: string, project?: string) => Promise<{ error?: string; queued?: boolean; why?: string; steered?: boolean; ai?: boolean }>
    voiceClose: () => void
    menuTab: (tab: string) => void
    reply: (tab: string) => void
    answer: (tab: string, n: number, label: string, say?: string) => Promise<{ error?: string }>
    onIsland: (cb: (c: IslandCard, colors: Colors, top: number, fresh: boolean) => void) => void
    islandSize: (h: number, solid?: number) => void
    islandEv: (ev: string) => void
    flowPick?: (id: string, n: number, q: string) => Promise<{ error?: string }>
    flowOpen?: (id: string) => void
    islandExplain?: (tab: string) => Promise<Said>
    onWing?: (cb: (w: { level: number; to: string } | null) => void) => void
    talkWing?: (level: number, to: string) => void
    onTalk: (cb: (c: Talk) => void) => void
    onTalkKey: (cb: () => void) => void
    onTalkSpeak?: (cb: (text: string) => void) => void
    onTalkNote?: (cb: (n: TalkNote) => void) => void
    talkText: (audio: string, tab?: string /* B33: who gets it: its workspace's names first */) => Promise<Partial<Heard> & { error?: string }>
    talkLiveChunk?: (p: { id: string; audio?: string; end?: true; tab?: string }) => Promise<{ text?: string; cost?: number }> // B13
    talkLiveText?: (said: object, tab?: string) => Promise<Partial<Heard> & { error?: string }>
    talkPopup?: (id: string, a: { choice: string } | { values: Record<string, string> }) => Promise<{ error?: string }> // B17: popupAnswer
    talkGuard?: (text: string) => Promise<{ pattern?: string; until?: number; silent?: number; error?: string }> // X32: guardAdd
    talkRemind?: (r: { text: string; at: number; every?: string }) => Promise<{ error?: string }> // W38: reminderAdd
    talkSend: (tab: string, text: string, project?: string, selection?: boolean) => Promise<{ kept?: boolean; error?: string; queued?: boolean; why?: string; steered?: boolean; new?: boolean; bot?: boolean; ai?: boolean; speak?: boolean; shot?: boolean; noShot?: string }>
    talkUndo: () => Promise<{ error?: string }>
    talkClose: () => void
    talkFollow?: (on: boolean) => void // B34
    talkListen: (tab?: string) => Promise<{ error?: string }>
    onTalkHeard: (cb: (x: SpeechLine | { kind: 'end' }) => void) => void
    talkListenStop: (keep: boolean) => void
    talkFix: (text: string, tab?: string) => Promise<Partial<Heard> & { error?: string }>
    talkAnswer: (tab: string, n: number, label: string, say?: string) => Promise<{ error?: string }>
    talkList?: () => Promise<TalkTab[]>
    onTalkHeld?: (cb: (id: string) => void) => void
    onTalkBc?: (cb: (on: boolean) => void) => void // B36
    talkCard?: (text: string) => Promise<{ card?: string; pick?: string; refuse?: string; none?: boolean }>
    talkCardStop?: () => void
    talkFlows?: () => Promise<TalkFlow[]>
    talkFlow?: (key: string, how: 'start' | 'open', task?: string) => Promise<{ id?: string; opened?: boolean; error?: string }>
  }
}
// Q2: what the talk pill opens with: who it may go to and who by default, the theme, the mic's state (macOS's), smoke:
// npm run test:ui's (no microphone opened); ai: Laki AI is on (Tab goes to it too)
// Q14: an agent's finish or ask in a conversation (main's talk-note: convoNote's words, '' when not read out), the agents now
type TalkNote = { tab: string; kind: 'done' | 'ask' | 'end'; text: string; list: TalkTab[]; alert?: string /* B11: a held turn's */ } // end: Quiet, Recording mode or the switch off
type Talk = { bc?: boolean /* S59: Broadcast mode */; live?: { cap?: number } /* B13: Cloud live */; popups?: PopupTalk[] /* B17: agents' windows that wait, a spoken pick answers */; run?: FlowAsk; earcons?: boolean /* Settings › Voice › Sounds (not in Quiet): earcon.ts */; convo?: boolean; list: TalkTab[]; to: string; ai?: boolean; colors: Colors; mic: string; smoke?: boolean; route?: RouteCfg; speech?: string; answers?: boolean; cards?: boolean /* Answer cards: an ask card on screen takes the words */; selection?: { label: string; head: string } } // answers: a spoken yes or no answers a waiting ask (Settings › Voice); selection (Q11): what main copied, its label and first line
// a waiting one's ask (what a spoken yes or no answers) and held: its secret or plan (never answered from the pill)
type TalkTab = RouteTab & { ask?: Ask; held?: boolean } // speech: the on-device engine's locale (main's Laki Speech), else Cloud
// Q5: Route by first words, on: the projects (a new task in one), Laki AI's word and whether it's on, the word fixes,
// the project last sent to (a route into another one shows a little longer)
type RouteCfg = { projects: { id: string; name: string }[]; bots?: RouteBot[] /* B39 */; aiWord?: string; aiOn?: boolean; fixes?: string; last?: string; lastTab?: string; note?: boolean; todo?: boolean } // note, todo: Q5b's words on
const ROUTE_MS = 1500 // a route shown before it goes; into another project than the last one: ROUTE_FAR_MS
const ROUTE_FAR_MS = 3000
// a route's target as the pages send it: a tab, '' (a new task, maybe in a project) or Laki AI; null: the default
const routeTo = (r: Route) => (r.target.kind === 'tab' ? { tab: r.target.tab } : r.target.kind === 'bot' ? { tab: BOT_TO + r.target.bot } : r.target.kind === 'ai' ? { tab: AI_TO } : r.target.kind === 'new' ? { tab: '', project: r.target.project } : r.target.kind === 'note' ? { tab: NOTE_TO } : r.target.kind === 'todo' ? { tab: TODO_TO, project: r.target.project } : null)
const routeLong = (r: Route, list: RouteTab[], c: RouteCfg) => (p => (p && c.last && p !== c.last ? ROUTE_FAR_MS : ROUTE_MS))(r.target.kind === 'tab' ? list.find(f => f.tab === (r.target as { tab: string }).tab)?.project : r.target.kind === 'new' ? r.target.project : undefined)

const laki = (window as unknown as { laki?: Bridge & { pathOf?: (f: File) => string } }).laki
const bridge = laki?.floater
const bar = document.getElementById('bar')!
const card = document.getElementById('card')!
const mode = /^#(card|voice|menu|talk)$/.exec(location.hash)?.[1] ?? 'bar'
const page = (hash: string) => window.open(`${location.href.split('#')[0]}#${hash}`) // main allows #card, #menu and #voice
// on the top or bottom edge the drop is a row: a circle's place and its length are across it, not down
const across = () => document.body.dataset.side === 'top' || document.body.dataset.side === 'bottom'
const along = (e: Element) => (r => (across() ? r.left : r.top))(e.getBoundingClientRect())

const paint = (colors: Colors) => {
  for (const [k, v] of Object.entries(colors)) if (/^[a-z]+$/.test(k) && typeof v === 'string') document.documentElement.style.setProperty(`--${k}`, v)
}
const WORDS: Record<Float['status'], string> = { running: 'working', waiting: 'waiting for you', idle: 'idle', done: 'finished' }
let hovered = '' // the tab whose card shows
const hover = (tab: string, top = 0) => ((hovered = tab), bridge?.hover(tab, top))
const el = (tag: string, text: string, cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls })
// a permission ask's buttons only when what it runs is shown whole, as it is (noteWhole, a notification's rule): a cut
// one (ask.ts' WHAT_MAX), one with a bidi or invisible character, or an empty one gets none, its tab shows it
const whole = (a?: Ask) => !a?.tool || (!!a.what?.trim() && noteWhole(a.what) && !a.args?.some(x => !noteWhole(x.name + x.value)))
// an MCP tool's ask: an argument a row (Diff.tsx AskArgs'), two lines of it till Show all; one with a character you
// wouldn't see says so (and its ask gets no buttons: whole)
function argsEl(a: Ask, fit: () => void) {
  const box = el('div', '', 'i-args')
  const dl = el('dl', '')
  for (const x of a.args ?? []) {
    const v = el('dd', x.value || '(empty)')
    if (HIDDEN.test(x.name + x.value)) v.append(el('span', 'hidden characters', 'i-hidden'))
    dl.append(el('dt', x.name), v)
  }
  const b = Object.assign(el('button', 'Show all', 'i-all'), { type: 'button' }) as HTMLButtonElement
  b.onclick = e => (e.stopPropagation(), dl.classList.toggle('all'), (b.textContent = dl.classList.contains('all') ? 'Show less' : 'Show all'), fit())
  box.append(dl, b)
  // drawn: Show all goes when no value is cut at its two lines (kept while it isn't on screen yet: never a part unseen)
  requestAnimationFrame(() => dl.isConnected && !dl.classList.contains('all') && ![...dl.querySelectorAll('dd')].some(x => x.scrollHeight > x.clientHeight + 1) && (b.remove(), fit()))
  return box
}
// the buttons' line icons (constants: safe as markup)
const svg = (d: string, box = 24) => `<svg viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="${box === 24 ? 2 : 1.5}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const ICONS: Record<Act | 'plus', string> = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  new: svg('<path d="M7 3H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9"/><path d="M11.5 2.5l2 2L8 10H6V8z"/>', 16),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  ai: svg('<path d="M6.5 2.5l1.2 3.3 3.3 1.2-3.3 1.2-1.2 3.3-1.2-3.3L2 7l3.3-1.2zM12 9.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6z"/>', 16),
  area: svg('<path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3"/>', 16),
  screen: svg('<rect x="2" y="3" width="12" height="8" rx="1"/><path d="M6 14h4M8 11v3"/>', 16),
  tell: svg('<path d="M2 5V2h3M2 11v3h3M11 2h3v3"/><rect x="9.5" y="7" width="3" height="5" rx="1.5"/><path d="M8 11a3 3 0 0 0 6 0M11 14v1"/>', 16), // a corner of the area, a mic
}
const button = (act: Act | 'plus', name: string) => {
  const b = Object.assign(document.createElement('div'), { className: 'fl-btn', innerHTML: ICONS[act] })
  b.setAttribute('aria-label', name)
  b.dataset.act = act
  return b
}

document.body.dataset.mode = mode
// Motion: None reaches the card, menu and voice windows through the bar that opened them (its data-still): same
// origin, one renderer
const calmAsBar = () => {
  try {
    if (mode !== 'bar') document.body.toggleAttribute('data-still', !!(window.opener as Window | null)?.document.body.hasAttribute('data-still'))
  } catch {}
}
calmAsBar()
// S59: Broadcast mode (broadcast.ts) here too: the bar and the menu by their floats (bc), the card, menu and voice windows
// as the bar that opened them (its html.broadcast, watched), the talk pill (its own renderer) by its talk message
const bcAsBar = () => {
  try {
    const top = (window.opener as Window | null)?.document.documentElement
    if (mode === 'bar' || mode === 'talk' || !top) return
    setBroadcast(top.classList.contains('broadcast'))
    new MutationObserver(() => setBroadcast(top.classList.contains('broadcast'))).observe(top, { attributes: true, attributeFilter: ['class'] })
  } catch {}
}
bcAsBar()
if (/Mac/.test(navigator.userAgent)) document.body.dataset.os = 'mac' // the talk pill's glass (floater.html: main gives its window vibrancy there)
let hinted = false // the reply hint on a finished one's card: once per session
if (mode === 'card') {
  islandPage()
  let pinned = '' // Q4: the tab whose card is pinned to answer from
  document.addEventListener('keydown', e => {
    if (!pinned || e.metaKey || e.ctrlKey) return
    if (e.key === 'Escape') bridge?.pin('esc')
    else if ((e.target as HTMLElement).tagName !== 'INPUT' && whyKey(card, e)) return
    else if (/^[1-9]$/.test(e.key) && (e.target as HTMLElement).tagName !== 'INPUT') card.querySelector<HTMLButtonElement>(`[data-n="${e.key}"]`)?.click()
  })
  let grown = '' // the tab whose card last grew in: a new one grows (floater.html #card.grow), an update of it doesn't
  bridge?.onCard((f, colors, pin, drop) => {
    paint(colors)
    calmAsBar()
    if (f.tab !== grown) (grown = f.tab), card.classList.remove('grow'), void card.offsetWidth, card.classList.add('grow')
    document.getElementById('island')!.replaceChildren() // the island's card or list, from before a switch to the edge: never under it (the window is this card's size: it showed cut)
    card.classList.toggle('pinned', !!pin)
    const draft = pin && pinned === f.tab ? (card.querySelector<HTMLInputElement>('.i-reply input')?.value ?? '') : ''
    pinned = pin ? f.tab : ''
    if (pin && drop) return dropCard(f, drop, draft)
    if (pin) return pinnedCard(f, draft)
    card.classList.toggle('tip', (f.status as string) === 'tip') // a stacked action's name
    if ((f.status as string) === 'tip') return card.replaceChildren(el('b', f.name), el('div', f.last ?? '', 'meta')), bridge.cardSize(f.tab, card.offsetWidth, card.offsetHeight)
    card.style.setProperty('--c', `var(--${f.status})`)
    const meta = el('div', '', 'meta')
    meta.append(el('i', f.status === 'running' && f.phase === 'thinking' ? 'thinking' : (WORDS[f.status] ?? f.status)), `${(r => (r && f.status === 'running' ? ` · ${r.words}` : ''))(turnRing(f.started, f.usual, Date.now()))} · ${f.project} · click to open${f.status === 'done' ? ' · right click: seen' : ''}`)
    const pr = f.pr && el('div', '', 'pr')
    if (pr && f.pr) pr.append(el('span', f.pr.state, `st ${/^[a-z]+$/.test(f.pr.state) ? f.pr.state : ''}`), el('span', f.pr.text, 'title'), ...(f.pr.meta ? [el('div', f.pr.meta, 'sub')] : []))
    const name = el('div', '', 'nm')
    name.append(el('b', f.name), ...(f.chip ? [el('span', f.chip, 'chip')] : []))
    card.replaceChildren(
      name,
      ...(f.perm ? [((p: HTMLElement) => (p.append(el('b', f.perm!.tool), ' · ', el('span', f.perm!.what, 'mono')), p))(el('div', '', 'perm'))] : []), // claude's permission ask: the tool and what it touches
      meta,
      ...[f.branch, f.agents].flatMap(x => (x ? [el('div', x, 'row')] : [])),
      ...(f.thought ? [el('div', `Thought for ${f.thought.s} s`, 'thought')] : []),
      ...(f.last ? [el('div', f.last, 'last')] : []),
      ...(pr ? [pr] : []),
      ...(f.lines ?? []).map(x => el('div', x, 'row')),
      ...(f.status === 'done' && !hinted ? [el('div', 'Right-click or ⌥-click to reply', 'hint')] : []),
    )
    if (f.status === 'done') hinted = true
    bridge.cardSize(f.tab, card.offsetWidth, card.offsetHeight)
  })
} else if (mode === 'voice') voicePage()
else if (mode === 'menu') menuPage()
else if (mode === 'talk') talkPage()
else {
  page('card')
  // a drag from anywhere on the drop (a circle too: less than 4px is its click); main moves the window, the pointer's
  // screen position stays true while it does
  let drag: { x: number; y: number; moved: boolean; tab?: string; popup?: string; next?: string; act?: string; wasOpen?: boolean } | null = null
  let cur: Floats | null = null // the last list, drawn again as the + opens or closes
  let stack = false // the + open, its actions stacked over it (floaterMenu stack)
  let menuOpen = false // its menu beside the drop (card), and when that last closed: a press on the + takes its focus,
  let menuShut = 0 // which closes it before the click would open it again
  let tipped = '' // the stacked action whose name shows
  let quiet = 0 // until then no name shows: the stack just opened, and put an action under a pointer that didn't move
  // the circle or button under the mouse: a class set as the mouse really moves, not :hover (or pointerover), which
  // Chromium sets again at the last place the mouse was (the + just clicked) as the bar comes back after Laki was in
  // front: hidden, the page hears nothing (no visibilitychange for a hidden panel)
  const hot = (x?: Element | null) => {
    const was = bar.querySelector('.hot')
    if (was !== x) was?.classList.remove('hot'), x?.classList.add('hot')
  }
  // a click that brings Laki in front: nothing lights (a twitch of the hand before the bar hides) until the mouse comes
  // in again
  let away = false
  bar.onpointerenter = () => (away = false)
  bar.onpointerleave = () => hot()
  const notch = () => document.body.dataset.at === 'notch'
  bar.onpointerdown = e => {
    if (e.button !== 0 || notch()) return
    bar.setPointerCapture(e.pointerId)
    const at = e.target as HTMLElement
    drag = { x: e.screenX, y: e.screenY, moved: false, popup: at.closest<HTMLElement>('.fl-ask')?.dataset.popup, next: at.closest<HTMLElement>('.fl-next')?.dataset.next, tab: at.closest<HTMLElement>('.fl-dot')?.dataset.tab, act: at.closest<HTMLElement>('.fl-btn')?.dataset.act, wasOpen: menuOpen || Date.now() - menuShut < 400 }
  }
  bar.onpointermove = e => {
    if (!drag) return void (away || hot((e.target as HTMLElement).closest('.fl-dot, .fl-btn')))
    const [dx, dy] = [e.screenX - drag.x, e.screenY - drag.y]
    if (!drag.moved && Math.hypot(dx, dy) < 4) return
    if (!drag.moved) (drag.moved = true), document.body.classList.add('dragging'), (hovered = ''), hot(), bridge?.drag('start')
    bridge?.drag('move', dx, dy)
  }
  const done = (click: boolean) => {
    const d = drag
    drag = null
    if (click && !d?.moved && (d?.tab || d?.popup || d?.act === 'new' || d?.act === 'ai' || d?.act === 'area' || d?.act === 'screen' || d?.act === 'tell')) (away = true), hot() // the bar hides, or a window comes over it: not lit as it comes back
    if (d?.moved) document.body.classList.remove('dragging'), bridge?.drag('end')
    else if (click && d?.popup) hover(''), bridge?.open(`${POPUP}${d.popup}`) // B16: that window, up in Laki
    else if (click && d?.next) hover(''), bridge?.menuTab(d.next) // X41: its Next, in its menu
    else if (click && d?.tab && alt) hover(''), bridge?.reply(d.tab) // ⌥-click: a reply to it, Laki stays where it is
    else if (click && d?.tab) hover(''), bridge?.click(d.tab) // Q4: main pins a waiting one's card, else opens its tab
    else if (click && d?.act === 'plus') plus(!!d.wasOpen)
    else if (click && d?.act) {
      hover('')
      if (stack) (stack = false), render(true)
      if (d.act === 'mic') page('voice')
      else bridge?.act(d.act as Act)
    }
  }
  const plusAt = () => (p => (p ? along(p) : 0))(bar.querySelector('[data-act="plus"]'))
  const plus = (wasOpen: boolean) => {
    hover('')
    if (cur?.menu !== 'card') return void ((stack = !stack), (quiet = Date.now() + 400), render(true, stack))
    if (wasOpen) return bridge?.menuClose()
    bridge?.menuAt(plusAt())
    page('menu')
  }
  // the menu beside the drop opened or closed; closed also as main hides the bar: the stack shuts too
  bridge?.onMenu(open => {
    if (!open && menuOpen) menuShut = Date.now() // a menu that was open: not the hide's signal alone
    menuOpen = open
    if (!open && stack) (stack = false), render(true)
    bar.querySelector('[data-act="plus"]')?.classList.toggle('on', open)
  })
  bridge?.onVoiceOpen(() => page('voice'))
  let alt = false // the click's ⌥ (pointerup's)
  bar.onpointerup = e => ((alt = e.altKey), done(true))
  // a circle's right click: main's menu (Reply…, Open tab, and Seen for a finished one: done turns idle, no longer lit)
  bar.oncontextmenu = e => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>('.fl-dot')?.dataset.tab
    if (tab && !notch()) e.preventDefault(), hover(''), bridge?.menuTab(tab)
  }
  // the island's pill: a hover (or a click) shows the sessions, unless a card does
  bar.addEventListener('pointerenter', () => notch() && bridge?.islandEv('pill'))
  bar.addEventListener('pointerleave', () => notch() && bridge?.islandEv('leave'))
  bar.addEventListener('click', () => notch() && bridge?.islandEv('pill'))
  bar.onpointercancel = () => done(false)
  // Q9: something dragged over a circle or the +: it lights, its card says where it goes; let go, it's sent to main (a
  // file by its path only, a picture with no file saved first, text or a link). The island has no drop
  const dropAt = (e: DragEvent) => (notch() ? null : (e.target as HTMLElement).closest<HTMLElement>('.fl-dot, .fl-btn[data-act="plus"]'))
  let over = ''
  bar.ondragover = e => {
    const t = dropAt(e)
    if (!t || !e.dataTransfer) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    const key = t.dataset.tab ?? '+'
    if (over === key) return
    over = key
    hot(t)
    const f = cur?.items.find(x => x.tab === t.dataset.tab)
    bridge?.tip(f ? `Release to send to ${f.name}` : 'Release for a new task', f ? 'then say what to do with it' : 'the quick bar, with it in', along(t))
  }
  bar.ondragleave = e => {
    if (bar.contains(e.relatedTarget as Node)) return
    over = ''
    hot()
    hover('')
  }
  bar.ondrop = async e => {
    const t = dropAt(e)
    over = ''
    hot()
    hover('')
    if (!t || !e.dataTransfer) return
    e.preventDefault()
    const paths: string[] = []
    for (const file of [...e.dataTransfer.files]) {
      const p = laki?.pathOf?.(file)
      if (p) paths.push(p)
      else if (/^image\/(png|jpe?g|gif|webp)$/.test(file.type) && file.size <= 20 << 20) {
        const r = await bridge?.dropImage(base64(new Uint8Array(await file.arrayBuffer())), file.type.split('/')[1].replace('jpeg', 'jpg'))
        if (r?.path) paths.push(r.path)
      }
    }
    const text = stripHidden(paths.length ? '' : (e.dataTransfer.getData('text/uri-list').split('\n').find(l => l && !l.startsWith('#')) ?? '') || e.dataTransfer.getData('text/plain')).text // #6: its hidden characters gone
    if (paths.length || text.trim()) bridge?.drop(t.dataset.tab ?? '+', { ...(text.trim() && { text }), paths })
  }
  // hidden (Laki in front): the circle under the mouse then isn't under it as it comes back
  document.addEventListener('visibilitychange', () => document.hidden && (hovered = ''))
  const length = () => (across() ? bar.offsetWidth : bar.offsetHeight)
  bridge?.onWing?.(wingRender) // the talk pill's level and target on the island's wings
  bridge?.onSide(side => {
    if (side === 'notch') return
    const turned = across() !== (side === 'top' || side === 'bottom')
    document.body.dataset.side = side
    if (turned && cur) bridge.size(length()) // a row now (or a column again): its own length
  })
  bridge?.onFloats(f => {
    cur = f
    setBroadcast(f.bc === true)
    const shut = stack && (!f.add || f.menu === 'card') // closed by Settings: shrinks upward, as the + would
    if (shut) stack = false
    render(shut)
  })
  // up: the + opened or closed, the drop grows or shrinks upward, leftward in a row (main); pop: its actions come in
  // a working one's ring: how much of its usual turn has gone (--turn, 0 to 1), the waiting color once it runs long; one
  // 5 s timer for them all, none while no bubble has one
  let ringT: ReturnType<typeof setInterval> | undefined
  function rings() {
    const dots = [...bar.querySelectorAll<HTMLElement>('.fl-dot.ring')]
    for (const d of dots) (r => r && (d.style.setProperty('--turn', r.p.toFixed(3)), d.classList.toggle('long', r.long)))(turnRing(Number(d.dataset.started), Number(d.dataset.usual), Date.now()))
    if (!dots.length) (clearInterval(ringT), (ringT = undefined))
    else ringT ??= setInterval(rings, 5000)
  }
  function render(up = false, pop = false) {
    if (!cur) return
    tipped = '' // its buttons are made anew: a move names one again
    const { items: all, colors, style, add, doneAlert, still: calm } = cur
    paint(colors)
    document.body.dataset.at = cur.at ?? 'edge'
    if (cur.at === 'notch') return pillRender(all, cur.flow)
    const items = all.filter(f => !f.extra) // B29: one a workspace
    bar.querySelectorAll('.isl').forEach(x => x.remove())
    document.body.dataset.fstyle = style || 'glow'
    document.body.toggleAttribute('data-still', !!calm) // Motion: None: no pulse
    document.body.dataset.done = doneAlert === false ? '' : 'on' // a finished one you haven't seen: green, pulsing
    const was = bar.querySelector<HTMLElement>('.hot')?.dataset // lit again below, made anew
    bar.querySelectorAll('.fl-dot, .fl-ask, .fl-btns').forEach(d => d.remove())
    // each circle's animations at a phase of its own (not all in step), by the clock: one made anew (each update) goes
    // on where it was, as a negative delay into its loop
    const phase = (tab: string) => `-${(((Date.now() + [...tab].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 9973) / 1000) % 3600).toFixed(3)}s`
    const labels = initials(items.map(f => f.name))
    for (const [i, f] of items.entries()) {
      const d = document.createElement('div')
      d.className = `fl-dot ${WORDS[f.status] ? f.status : 'running'}${f.status === 'running' && f.phase === 'thinking' ? ' thinking' : ''}`
      d.textContent = f.face || labels[i]
      d.dataset.tab = f.tab
      d.style.setProperty('--fl-d', phase(f.tab))
      if (f.color && /^[a-z]+$/.test(f.color)) d.style.setProperty('--ink', `var(--tc${f.color})`)
      const [done, total] = Array.isArray(f.plan) ? f.plan.map(Number) : [0, 0]
      const was = planWas.get(f.tab)
      planWas.set(f.tab, f.status)
      if (total > 0 && done >= 0 && done <= total) {
        // its plan: done of total round from the top; a turn that just ended (running before): full, in the done color, 4 s
        if (was === 'running' && f.status !== 'running' && f.status !== 'waiting') planFin.set(f.tab, Date.now() + 4000)
        const fin = (planFin.get(f.tab) ?? 0) > Date.now()
        d.classList.add('plan', ...(fin ? ['fin'] : []))
        d.style.setProperty('--plan', (fin ? 1 : done / total).toFixed(3))
        if (fin) setTimeout(() => (planFin.delete(f.tab), bar.querySelector(`.fl-dot.fin[data-tab="${CSS.escape(f.tab)}"]`)?.classList.remove('fin')), (planFin.get(f.tab) ?? 0) - Date.now())
      } else if (f.status === 'running' && f.started && f.usual) d.classList.add('ring'), (d.dataset.started = String(f.started)), (d.dataset.usual = String(f.usual))
      d.onmouseenter = () => !drag?.moved && hover(f.tab, along(d))
      d.onmouseleave = () => !drag?.moved && hover('')
      const askers = askersOf(all, f.ws).length // B35: more than one of its agents wait: how many, no names
      if (askers) d.append(el('span', String(askers), 'fl-n')), d.setAttribute('aria-label', `${askers} agents wait for you`)
      bar.append(d)
      if (f.next && !f.popup) {
        // X41: its workflow's next question, answerable now: a click opens its circle's menu (main: Next, its choices, Undo)
        const nx = el('div', f.next.picked ? '✓' : '›', 'fl-ask fl-next')
        nx.dataset.next = f.tab
        nx.setAttribute('role', 'button')
        nx.setAttribute('aria-label', `Next: ${f.next.question}${f.next.picked ? ` (answered early: ${f.next.picked})` : ''}`)
        const q = f.next
        nx.onmouseenter = () => !drag?.moved && ((hovered = ''), bridge?.tip(`Next: ${q.question}`, q.picked ? `Answered early: ${q.picked}. Click to change it` : 'Click to answer it now: used when it asks', along(nx)))
        nx.onmouseleave = () => !drag?.moved && hover('')
        bar.append(nx)
      }
      if (f.popup) {
        const ask = el('div', '?', 'fl-ask')
        ask.dataset.popup = f.popup.id
        ask.setAttribute('role', 'button')
        ask.setAttribute('aria-label', `${f.popup.title}: answer it in Laki`)
        const title = f.popup.title
        ask.onmouseenter = () => !drag?.moved && ((hovered = ''), bridge?.tip(title, 'It waits for you: click to answer', along(ask)))
        ask.onmouseleave = () => !drag?.moved && hover('')
        bar.append(ask)
      }
    }
    if (add) {
      const btns = el('div', '', 'fl-btns')
      // a stacked action's name beside it, once the pointer really moves over it (not mouseenter: the drop growing
      // under a still pointer puts the top one there)
      const tip = (b: HTMLElement, name: string, hint: string) => {
        b.onpointermove = () => drag || tipped === name || Date.now() < quiet || ((tipped = name), (hovered = ''), bridge?.tip(name, hint, along(b)))
        b.onmouseleave = () => !drag?.moved && ((tipped = ''), hover(''))
      }
      if (stack) {
        const acts = el('div', '', `fl-acts${pop ? ' pop' : ''}`)
        for (const [act, name, hint] of actsFor(cur)) {
          const b = button(act, name)
          tip(b, name, hint)
          acts.append(b)
        }
        btns.append(acts)
      }
      const p = button('plus', stack || menuOpen ? 'Close' : 'New')
      p.classList.toggle('on', stack || menuOpen)
      btns.append(p)
      bar.append(btns)
    }
    rings()
    hot(was && [...bar.querySelectorAll<HTMLElement>('.fl-dot, .fl-btn')].find(x => (was.tab ?? was.act) === (x.dataset.tab ?? x.dataset.act)))
    // a card open across an update: its new text, beside where its circle is now (gone: it shuts)
    const still = hovered && [...bar.querySelectorAll<HTMLElement>('.fl-dot')].find(d => d.dataset.tab === hovered)
    if (still) hover(hovered, along(still))
    else if (hovered) hover('')
    bridge?.size(length(), up)
  }
}

// Q9: what was dropped on a circle, on its card: the files and pictures by name, the text, a line for what to do with it
// (optional); ⏎ sends it all to that agent (dropText: the words, then each path on a line), Esc puts it away
function dropCard(f: Float, drop: Drop, draft: string) {
  const note = el('div', '', 'i-note')
  const fit = () => bridge?.cardSize(f.tab, card.offsetWidth, card.offsetHeight)
  const what = el('div', '', 'drop-what')
  for (const p of drop.paths) what.append(el('div', `📄 ${p.split('/').pop() || p}`, 'mono'))
  if (drop.text) what.append(el('div', drop.text.length > 200 ? `${drop.text.slice(0, 199)}…` : drop.text, 'drop-text'))
  const wrap = el('div', '', 'i-reply')
  const input = Object.assign(document.createElement('input'), { placeholder: 'What to do with it (optional)…', spellcheck: false, value: draft })
  const go = async () => {
    const r = await bridge?.dropSend(f.tab, dropText(input.value, drop))
    if (r?.error) (note.textContent = r.error), note.classList.add('bad'), fit()
  }
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) e.preventDefault(), go()
  }
  wrap.append(input, Object.assign(el('button', '↑', 'i-send'), { onclick: go, title: 'Send (⏎)' }))
  const foot = el('div', '', 'i-foot')
  foot.append(Object.assign(el('button', 'Open tab') as HTMLButtonElement, { onclick: () => bridge?.open(f.tab) }), el('span', 'Esc puts it away', 'i-sub'))
  card.replaceChildren(el('b', `To ${f.name}`), el('div', `${f.agent ?? 'agent'} · ${f.project} · only the paths go: the agent reads the files itself`, 'meta'), what, wrap, note, foot)
  fit()
  setTimeout(() => input.focus(), 30)
}

// Q4: a waiting circle's card, pinned (main: clickable, focusable): what it asks; a permission's tool and its command or
// file in mono, its first 3 lines (cut: no buttons, Open to read it all); its options as buttons (1-9), or a line to
// answer in words (sent now, as an answer); Open. Esc, a click elsewhere or the answer unpins it (main)
function pinnedCard(f: Float, draft: string) {
  const note = el('div', '', 'i-note')
  const fit = () => bridge?.cardSize(f.tab, card.offsetWidth, card.offsetHeight)
  const bad = (t: string) => ((note.textContent = t), note.classList.add('bad'), fit())
  const a = f.ask
  const parts: HTMLElement[] = [el('b', f.name), el('div', `${f.agent ?? 'agent'} asks · ${f.project}`, 'meta')]
  if (f.sibs) {
    // B35: its workspace's other agents that wait: a click has the card ask that one's; answered, it goes on with the next
    const tabs = el('div', '', 'pin-sibs')
    tabs.setAttribute('role', 'tablist')
    for (const x of f.sibs) {
      const b = Object.assign(el('button', x.who, x.tab === f.tab ? 'on' : '') as HTMLButtonElement, { onclick: () => x.tab !== f.tab && bridge?.pin(x.tab) })
      b.setAttribute('role', 'tab')
      b.setAttribute('aria-selected', String(x.tab === f.tab))
      tabs.append(b)
    }
    parts.push(tabs)
  }
  let cut = false
  if (a?.tool) {
    const w = pinWhat(a.what ?? '')
    cut = w.cut
    parts.push(el('div', permVerb(a.tool), 'i-q'), a.args ? argsEl(a, () => fit()) : el('pre', w.shown, 'i-what pin-what'), ...(cut ? [el('div', 'Longer than this card: Open it to read all of it before you answer', 'i-sub')] : []))
  } else if (a?.question || f.last) parts.push(el('div', a?.question ?? f.last ?? '', 'i-q'))
  const btn = (text: string, cls: string, on: () => void) => Object.assign(el('button', text, cls) as HTMLButtonElement, { onclick: on })
  if (replyOf(f) === 'options') {
    const opts = el('div', '', 'i-opts pin-opts')
    if (!cut && whole(a))
      for (const o of a!.options) {
        const go = async (say?: string) => {
          const r = await bridge?.answer(f.tab, o.n, o.label, say)
          if (r?.error) bad(r.error)
        }
        const b = btn(`${o.n}  ${o.label}`, `i-opt${o.n === a!.options[0].n ? ' primary' : ''}`, () => void go())
        scoped(b, o.n, optLabel(a!, o), f.agent)
        if (letsSecret(a, o.label)) b.dataset.risk = 'secret'
        b.dataset.n = String(o.n)
        opts.append(b)
        if (o.n === denyOf(a!)?.n) sayWhy(b, opts, whyOf(f), say => void go(say), fit)
      }
    else if (!cut) parts.push(el('div', "Can't show it whole here: answer in its tab", 'i-sub'))
    parts.push(opts)
  } else {
    // its question in words: a line, ⏎ sends it now
    const wrap = el('div', '', 'i-reply')
    const input = Object.assign(document.createElement('input'), { placeholder: `Answer ${f.agent ?? 'it'}…`, spellcheck: false, value: draft })
    const go = async () => {
      if (!input.value.trim()) return
      const r = await bridge?.replySend(f.tab, input.value)
      if (r?.error) bad(r.error)
    }
    input.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) e.preventDefault(), go()
    }
    wrap.append(input, Object.assign(el('button', '↑', 'i-send'), { onclick: go, title: 'Send (⏎)' }))
    parts.push(wrap)
    setTimeout(() => input.focus(), 30)
  }
  const foot = el('div', '', 'i-foot')
  foot.append(btn('Open tab', '', () => bridge?.open(f.tab)), el('span', 'Esc closes', 'i-sub'))
  card.replaceChildren(...parts, note, foot)
  fit()
}

// an Edit's or Write's change (Ask.diff, permDiff's lines) on its card: red and green, its first 10 lines (its cut's
// own last line, …N more, muted)
function diffEl(diff: string) {
  const lines = diff.split('\n')
  const pre = el('pre', '', 'i-diff')
  pre.append(...lines.slice(0, 10).map(l => el('div', l || ' ', l[0] === '+' ? 'a' : l[0] === '-' ? 'd' : l[0] === '…' ? 'm' : '')), ...(lines.length > 10 ? [el('div', '…the rest in its tab: Open tab', 'm')] : []))
  return pre
}

// the island's wings while the talk pill is open (main's island-wing): on the left the mic's level as 5 bars (a still dot
// under reduced motion: floater.html), on the right who gets it; none, the pill as it was
function wingRender(w: { level: number; to: string } | null) {
  const on = !!w && document.body.dataset.at === 'notch'
  bar.classList.toggle('winged', on)
  let l = bar.querySelector<HTMLElement>('.isl-wing-l')
  let r = bar.querySelector<HTMLElement>('.isl-wing-r')
  if (!on) return void (l?.remove(), r?.remove())
  if (!l || !r) {
    l?.remove(), r?.remove()
    l = el('div', '', 'isl-wing isl-wing-l')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', `0 0 ${WAVE_W} ${WAVE_H}`)
    svg.setAttribute('aria-hidden', 'true')
    svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'))
    l.append(el('b', '', 'isl-mic'), svg)
    r = el('div', '', 'isl-wing isl-wing-r')
    bar.append(l, r)
  }
  // B22: the five levels as one wave: its points move (the path's d, on a transition), nothing is made anew
  l.querySelector('path')?.style.setProperty('d', `path('${waveOf(SHAPE.map(s => Math.max(0.15, Math.min(1, w!.level * 1.6 * s))))}')`)
  r.textContent = w!.to
}

// B22: the mic's five levels (0 to 1) as one closed wave around the wing's middle line: its top through each level's
// point, smoothed by midpoints (quadratic curves), its bottom the same mirrored
const WAVE_W = 27
const WAVE_H = 14
export function waveOf(levels: readonly number[]) {
  const n = levels.length
  const pts = levels.map((v, k) => [(WAVE_W * (k + 0.5)) / n, (WAVE_H / 2) * Math.max(0.15, Math.min(1, v))] as const)
  const f = (x: number) => Math.round(x * 100) / 100
  const side = (sign: 1 | -1, list: readonly (readonly [number, number])[]) =>
    list.map(([x, h], k) => (k ? `Q ${f(list[k - 1][0])} ${f(WAVE_H / 2 - sign * list[k - 1][1])} ${f((x + list[k - 1][0]) / 2)} ${f(WAVE_H / 2 - sign * (h + list[k - 1][1]) / 2)}` : '')).join(' ')
  const back = [...pts].reverse()
  return `M 0 ${WAVE_H / 2} L ${f(pts[0][0])} ${f(WAVE_H / 2 - pts[0][1])} ${side(1, pts)} L ${f(pts[n - 1][0])} ${f(WAVE_H / 2 - pts[n - 1][1])} L ${WAVE_W} ${WAVE_H / 2} L ${f(back[0][0])} ${f(WAVE_H / 2 + back[0][1])} ${side(-1, back)} L ${f(back[n - 1][0])} ${f(WAVE_H / 2 + back[n - 1][1])} Z`
}

// the island's pill at rest: a thin bar per agent in its color (waiting: pulsing; done: green) on the left, how many need
// you on the right (main sizes and places it; nothing to drag)
function pillRender(items: Float[], flow?: FlowChip) {
  bar.querySelectorAll('.fl-dot, .fl-btns, .isl').forEach(d => d.remove())
  // B20: one agent at work and none waiting: its color, its workspace's name and its last line, one line cut to the
  // pill's width (the pill as tall as ever, the line as fresh as the floats); else the bars
  const running = items.filter(f => f.status === 'running')
  const one = running.length === 1 && !items.some(f => f.status === 'waiting') ? running[0] : undefined
  const bars = el('div', '', one ? 'isl isl-one' : 'isl isl-bars')
  if (one) {
    const dot = el('i', '', 'isl-dot')
    if (one.color && /^[a-z]+$/.test(one.color)) dot.style.setProperty('--ink', `var(--tc${one.color})`)
    bars.append(dot, el('b', one.name, 'isl-name'), ...(one.last ? [el('span', one.last, 'isl-last')] : []))
  }
  for (const f of one ? [] : items.slice(0, 8)) {
    const b = el('i', '', `isl-b ${f.status}`)
    if (f.color && /^[a-z]+$/.test(f.color)) b.style.setProperty('--ink', `var(--tc${f.color})`)
    bars.append(b)
  }
  const need = items.filter(f => f.status === 'waiting' || f.status === 'done').length
  const count = el('div', need ? String(need) : '', `isl isl-n${items.some(f => f.status === 'waiting') ? ' waiting' : ''}`)
  // the workflow runs going: how many, amber when one asks you; its tip each one's name and step
  // one that asks: a button, its click the question's card (B8)
  const chip = flow ? [Object.assign(el(flow.ask ? 'button' : 'div', `⟳${flow.n}`, `isl isl-flow${flow.asks ? ' waiting' : ''}`), { title: flow.tip, ...(flow.ask && { ariaLabel: 'A workflow asks you', onclick: (e: Event) => (e.stopPropagation(), bridge?.islandEv('flow')) }) })] : []
  bar.append(bars, el('div', '', 'isl isl-gap'), ...chip, count)
}

// the island's card window: an agent's ask (its menu as buttons, 1-9; a permission's tool and command), a finished one
// (its first lines, its time, a reply box, Review, Open), or the session list (a row's body opens its tab, its chevron
// shows its last answer). Its height goes to main, which places it under the pill; the pointer and Esc decide when it
// folds (main: shared/island.ts lifeStep)
function islandPage() {
  const box = document.getElementById('island')!
  let shown: IslandCard | null = null
  // measured at once: the window is hidden until main has its size, and a hidden page gets no animation frames. V41: under
  // a notch the shape grows or shrinks by a clip (shared/island.ts islandGrow) in a window already as tall as it gets,
  // which main shrinks as it lands; the new content fades in, never scaled. Motion: None or Reduce motion: at once
  let tall = 0 // how tall the shape is, or is going to be
  let opens = 0 // its window was hidden: it grows out of the pill, this tall
  let flight: { a: Animation; full: number } | undefined
  const drawn = () => (flight ? flight.full - Number(/inset\(\S+ \S+ ([\d.]+)px/.exec(getComputedStyle(box).clipPath)?.[1] ?? 0) : tall)
  const fit = (fade = false) => {
    const from = opens || drawn()
    opens = 0
    flight?.a.cancel()
    flight = undefined
    box.style.minHeight = ''
    const to = (tall = box.offsetHeight)
    const calm = document.body.hasAttribute('data-still') || matchMedia('(prefers-reduced-motion: reduce)').matches
    const g = calm || !box.classList.contains('flush') ? undefined : islandGrow(from, to)
    if (!g) return bridge?.islandSize(to)
    if (from > to) box.style.minHeight = `${from}px`
    bridge?.islandSize(g.win, g.solid)
    const a = box.animate([{ clipPath: g.clip0 }, { clipPath: g.clip1 }], { duration: GROW_MS, easing: getComputedStyle(document.documentElement).getPropertyValue('--spring-soft').trim() || 'ease-out' })
    flight = { a, full: g.win }
    a.onfinish = () => {
      if (flight?.a !== a) return
      flight = undefined
      box.style.minHeight = ''
      bridge?.islandSize(to)
    }
    if (fade) for (const c of box.children) c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' })
  }
  box.onpointerenter = () => bridge?.islandEv('enter')
  box.onpointerdown = () => bridge?.islandEv('focus') // a press, not a pass: the app in front keeps the keyboard until then
  box.onpointerleave = () => bridge?.islandEv('leave')
  document.addEventListener('keydown', e => {
    if (!shown || e.metaKey || e.ctrlKey || (e.target as HTMLElement).tagName === 'TEXTAREA') return void (e.key === 'Escape' && (e.target as HTMLElement).tagName === 'TEXTAREA' && bridge?.islandEv('esc'))
    if (e.key === 'Escape') bridge?.islandEv('esc')
    else if (shown.f?.ask && whyKey(box, e)) return
    else if (e.key === 'ArrowRight') bridge?.islandEv('next')
    else if (e.key === 'ArrowLeft') bridge?.islandEv('prev')
    else if (/^[1-9]$/.test(e.key) && (shown.f?.ask || shown.flow)) box.querySelector<HTMLButtonElement>(`[data-n="${e.key}"]`)?.click()
    else if ((e.key === 'e' || e.key === 'E') && shown.explain) box.querySelector<HTMLButtonElement>('.i-explain .q')?.click() // never on its own: your click or E
  })
  const head = (f: Float, right: string) => {
    const h = el('div', '', 'i-head')
    const dot = el('i', '', `i-dot ${f.status}`)
    if (f.color && /^[a-z]+$/.test(f.color)) dot.style.setProperty('--ink', `var(--tc${f.color})`)
    h.append(dot, el('b', f.agent ?? 'agent'), el('span', ` · ${f.name}`, 'i-ws'), ...(f.chip ? [el('span', f.chip, 'i-chip')] : []), el('span', right, 'i-right'))
    return h
  }
  const btn = (text: string, cls: string, on: () => void) => Object.assign(el('button', text, cls) as HTMLButtonElement, { onclick: on })
  const say = (to: HTMLElement, text: string) => ((to.textContent = text), to.classList.add('bad'), fit())
  // B8: a workflow run's question: its choices (1-9; a confirm's by a click only), why it asks, its run's page
  const flowCard = (w: FlowAsk, i: number, n: number, held: boolean) => {
    const h = el('div', '', 'i-head')
    h.append(el('i', '', 'i-dot waiting'), el('b', w.name), el('span', ' · workflow', 'i-ws'), el('span', 'asks', 'i-right'))
    const note = el('div', '', 'i-note')
    const opts = el('div', '', 'i-opts')
    const off = (on: boolean) => opts.querySelectorAll('button').forEach(b => (b.disabled = on))
    const keys = w.kind !== 'confirm'
    w.options.forEach((o, k) => {
      const b = btn(keys ? `${k + 1}  ${o}` : o, `i-opt${k ? '' : ' primary'}`, async () => {
        off(true)
        const r = await bridge?.flowPick?.(w.id, k, w.q)
        if (r?.error) off(false), say(note, r.error)
        else setTimeout(() => off(false), 2000) // it may come back to the same question: the same card, not drawn again
      })
      if (keys) b.dataset.n = String(k + 1)
      opts.append(b)
    })
    if (held) off(true), setTimeout(() => off(false), 600)
    const dots = el('span', dotsText(i, n), 'i-dots')
    dots.onclick = () => bridge?.islandEv('next')
    const foot = el('div', '', 'i-foot')
    foot.append(btn('Open its run', '', () => bridge?.flowOpen?.(w.id)), dots)
    box.replaceChildren(h, el('div', w.q, 'i-q long'), ...(FLOW_WHY[w.kind] ? [el('div', FLOW_WHY[w.kind], 'i-sub')] : []), opts, note, foot)
    fit(true)
  }
  const onIsland = (c: IslandCard, colors: Colors, top: number, fresh = false) => {
    islandDraw = () => onIsland(c, colors, top)
    if (fresh) (opens = top), (tall = 0)
    paint(colors)
    box.classList.toggle('flush', top > 0) // a notch: one shape with the pill, its top clear of the notch
    box.style.setProperty('--top', `${top}px`)
    card.replaceChildren() // the edge's hover card, from before a switch to the island: never above it
    const held = !!shown?.flow && !!c.flow && (shown.flow.id !== c.flow.id || shown.flow.q !== c.flow.q) // B8: another question, or another run's, under the pointer: its buttons wait for a double click to end
    const draft = c.f && shown?.f?.tab === c.f.tab ? (box.querySelector('textarea')?.value ?? '') : '' // the same one again: what you typed stays
    shown = c
    if (c.list) {
      // the sessions: a row's body opens its tab, its chevron (its end, the same pixel always) shows its last answer
      box.replaceChildren(
        el('div', 'Sessions', 'i-title'),
        ...c.list.map(f => {
          const row = el('div', '', 'i-row')
          const main = el('div', '', 'i-main')
          main.append(head(f, WORDS[f.status] ?? f.status))
          main.onclick = () => bridge?.open(f.tab)
          const more = el('div', plainLines(f.answer, 3).join('\n'), 'i-more')
          more.hidden = true
          const chev = btn('›', 'i-chev', () => ((more.hidden = !more.hidden), chev.classList.toggle('on', !more.hidden), fit()))
          chev.disabled = !f.answer
          row.append(main, chev, more)
          return row
        }),
      )
      return fit()
    }
    if (c.flow) return flowCard(c.flow, c.i ?? 0, c.n ?? 1, held)
    const f = c.f!
    const dots = el('span', dotsText(c.i ?? 0, c.n ?? 1), 'i-dots')
    dots.onclick = () => bridge?.islandEv('next')
    const note = el('div', '', 'i-note')
    const parts: HTMLElement[] = []
    if (f.status === 'waiting') {
      parts.push(head(f, 'asks'))
      const a = f.ask
      if (a?.tool) parts.push(el('div', permVerb(a.tool), 'i-q'), a.args ? argsEl(a, () => fit()) : el('pre', a.what ?? '', 'i-what'), ...(a.diff ? [diffEl(a.diff)] : []), ...(c.explain ? [explainEl(f, a.what ?? '', fit)] : []), el('div', `${a.tool} · ${f.project} / ${f.name}`, 'i-sub'))
      else if (a?.question || f.last) parts.push(el('div', a?.question ?? f.last ?? '', 'i-q'))
      if (secretText(a)) parts.push(el('div', secretText(a), 'i-secret')) // X1
      const opts = el('div', '', 'i-opts')
      for (const o of whole(a) ? (a?.options ?? []) : []) {
        const go = async (why?: string) => {
          const r = await bridge?.answer(f.tab, o.n, o.label, why)
          if (r?.error) say(note, r.error)
        }
        const b = btn(`${o.n}  ${o.label}`, `i-opt${o.n === a!.options[0].n ? ' primary' : ''}`, () => void go())
        scoped(b, o.n, optLabel(a!, o), f.agent)
        b.dataset.n = String(o.n)
        opts.append(b)
        if (o.n === denyOf(a!)?.n) sayWhy(b, opts, whyOf(f), w => void go(w), () => box.contains(opts) && fit())
      }
      parts.push(opts)
      if (!a?.options.length) parts.push(el('div', 'Its question is in its tab', 'i-sub'))
      else if (!whole(a)) parts.push(el('div', "Can't show it whole here: answer in its tab", 'i-sub'))
    } else {
      parts.push(head(f, f.took ? `done in ${tookText(f.took)}` : 'done'))
      if (f.thought) parts.push(thoughtEl(f.thought, fit))
      parts.push(el('div', plainLines(f.answer, 2).join('\n') || 'Finished', 'i-answer'))
      if (f.peek?.risk) parts.push(riskEl(f.peek.risk, f.tab))
      if (f.peek && peeked.has(f.tab)) parts.push(peekEl(f.peek))
      parts.push(replyBox(f, note, fit, draft))
    }
    const foot = el('div', '', 'i-foot')
    // Peek: its last answer in a line and its top files, in the card (no focus taken); open ones stay open while it shows
    const peek = f.status === 'done' && f.peek ? [btn(peeked.has(f.tab) ? 'Less' : 'Peek', '', () => (peeked.has(f.tab) ? peeked.delete(f.tab) : peeked.add(f.tab), islandDraw()))] : []
    foot.append(...peek, ...(f.status === 'done' ? [btn('Review changes', '', () => bridge?.open(f.tab, 'changes'))] : []), btn('Open tab', '', () => bridge?.open(f.tab)), dots)
    box.replaceChildren(...parts, note, foot)
    fit(true)
  }
  bridge?.onIsland(onIsland)
}
// B18: its turn's thinking, folded: Thought for 40 s, a click shows it in place (its words stay in this window)
function thoughtEl(t: { s: number; text: string }, fit: () => void) {
  const d = document.createElement('details')
  d.className = 'i-thought'
  const s = el('summary', `Thought for ${t.s} s`)
  d.append(s, el('div', t.text, 'i-thought-text'))
  d.ontoggle = () => fit()
  return d
}
// Peek's (the island's finished card): the tabs shown open, and its box: the last answer in a line, then the top files,
// all as text
const peeked = new Set<string>()
const whyOf = (f: Float) => `${f.tab}\n${f.ask?.what ?? f.ask?.question ?? ''}` // B12: the ask its note line is for
let islandDraw = () => {}
function peekEl(p: Peek) {
  const box = el('div', '', 'i-peek')
  if (p.summary) box.append(el('div', p.summary, 'i-peek-said'))
  for (const f of p.files) {
    const row = el('div', '', 'i-peek-file')
    row.append(el('span', f.path, 'i-peek-path'), el('span', `+${f.add}`, 'a'), el('span', `−${f.del}`, 'd'))
    box.append(row)
  }
  return box
}
// B1: its turn's riskiest changed line, as the Inbox's card has it (ask.ts riskEl)
function riskEl(r: RiskLine, tab: string) {
  const row = el('button', '', 'i-risk') as HTMLButtonElement
  row.type = 'button'
  row.title = `Open ${r.file} in Changes: read it with care (${r.reason})`
  row.onclick = e => (e.stopPropagation(), bridge?.open(tab, 'changes', r.file))
  row.append(el('span', r.reason, 'i-risk-tag'), el('code', r.line))
  return row
}
// a command ask's ? (E): Laki AI's words for what it will do (main's island-explain: the daemon's askExplain), under the
// command, as the ask card's (ask.ts explainEl); kept for that command while its card shows again. It answers nothing
const saids = new Map<string, Said | 'loading'>()
function explainEl(f: Float, what: string, fit: () => void) {
  const key = `${f.tab}\n${what}`
  const row = el('div', '', 'i-explain')
  const draw = () => {
    const s = saids.get(key)
    row.replaceChildren()
    if (!s || (typeof s === 'object' && 'err' in s)) {
      const b = el('button', '?', 'q') as HTMLButtonElement
      b.title = 'What will this do? Laki AI says it in a line (E)'
      b.setAttribute('aria-label', 'What will this do?')
      b.onclick = async () => {
        saids.set(key, 'loading')
        draw()
        saids.set(key, (await bridge?.islandExplain?.(f.tab).catch((e: Error) => ({ err: e.message }))) ?? { err: 'no answer' })
        if (saids.size > 50) saids.delete(saids.keys().next().value!)
        if (row.isConnected) draw()
      }
      row.append(b)
    }
    if (s === 'loading') row.append(el('span', 'Laki AI is reading the command…', 'said loading'))
    else if (s && 'err' in s) row.append(el('span', s.err, 'said err'))
    else if (s) {
      const t = el('span', s.does, 'said')
      if (s.undo === 'no') t.append(el('span', " Can't be undone.", 'danger'))
      if (s.outside) t.append(el('span', ' Reaches outside this workspace.', 'warn'))
      if (s.cut) t.append(el('span', ' Not the whole command was read.', 'danger'))
      row.append(t)
    }
    if (row.isConnected) fit()
  }
  draw()
  return row
}
// a reply box: ⏎ sends to the agent (send, queued while it works), ⇧⏎ a new line; a menu it shows: its options only
function replyBox(f: Float, note: HTMLElement, fit: () => void, draft = '') {
  const wrap = el('div', '', 'i-reply')
  const text = Object.assign(document.createElement('textarea'), { rows: 1, placeholder: `Reply to ${f.agent ?? 'it'}…`, spellcheck: false, value: draft })
  const go = async () => {
    if (!text.value.trim()) return
    if (replyOf(f) === 'options') return void ((note.textContent = 'Pick an option, or Open the tab'), note.classList.add('bad'), fit())
    const r = await bridge?.voiceSend(f.tab, text.value)
    if (r?.error) (note.textContent = r.error), note.classList.add('bad'), fit()
    else if (r?.queued) (note.textContent = `In Laki's queue: ${r.why ?? 'it goes as this turn ends'}`), note.classList.remove('bad'), (text.value = ''), fit()
  }
  text.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) e.preventDefault(), go()
  }
  text.oninput = () => ((text.style.height = 'auto'), (text.style.height = `${Math.min(text.scrollHeight, 96)}px`), fit())
  wrap.append(text, Object.assign(el('button', '↑', 'i-send'), { onclick: go, title: 'Send (⏎)' }))
  return wrap
}

// the +'s menu beside the drop (floaterMenu card): a row per action with its name, what it does and its key (1-5);
// arrows move, ⏎ picks, Esc or a click elsewhere closes it (main: on blur). Its rows come with the floats (Ask Laki AI)
function menuPage() {
  const box = document.getElementById('menu')!
  let rows: HTMLButtonElement[] = []
  const draw = (f: Floats) =>
    (rows = actsFor(f).map(([act, name, hint], i) => {
      const b = Object.assign(document.createElement('button'), { className: 'm-row' })
      b.onclick = () => bridge?.act(act)
      b.setAttribute('role', 'menuitem')
      const ic = el('span', '', 'm-ic')
      ic.innerHTML = ICONS[act]
      const txt = el('span', '', 'm-txt')
      txt.append(el('span', name, 'm-t'), el('span', hint, 'm-h'))
      b.append(ic, txt, el('span', String(i + 1), 'm-k'))
      b.onmousemove = () => document.activeElement !== b && b.focus() // moved onto, not a pointer resting where it opened
      return b
    }))
  document.onkeydown = e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return // ⌘1 and the like aren't its keys
    const i = rows.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') bridge?.menuClose()
    else if (/^[1-9]$/.test(e.key)) rows[Number(e.key) - 1]?.click()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') e.preventDefault(), rows[(i + (e.key === 'ArrowDown' ? 1 : rows.length - 1) + rows.length) % rows.length]?.focus()
  }
  bridge?.onFloats(f => {
    paint(f.colors)
    const focus = rows.length ? rows.indexOf(document.activeElement as HTMLButtonElement) : 0
    box.replaceChildren(...draw(f))
    rows[Math.max(0, focus)]?.focus()
  })
}

// Say it's window: a text box dictation starts in (macOS's, as the app's prompt mic: 150 ms after the focus, once
// macOS knows the field), who gets it (Settings' It goes to: picked each time from the bubbles' agents or a new
// session, nothing chosen first; or always a new session, no list), ⏎ sends, Esc shuts
const PICK = '-' // the voice window's 'pick who gets it' row: not a tab
function voicePage() {
  const box = document.getElementById('voice')!
  const text = box.querySelector('textarea')!
  const to = box.querySelector('select')!
  const note = box.querySelector<HTMLElement>('.v-note')!
  const send = box.querySelector<HTMLButtonElement>('.v-send')!
  let hint = note.textContent // the mode's own, back once an error is dealt with
  const calm = () => note.classList.contains('bad') && ((note.textContent = hint), note.classList.remove('bad'))
  const dictate = () => (text.focus(), setTimeout(() => laki?.dictate?.(), 150))
  // Settings › Voice › Engine: Cloud: the mic records here (voiceRec.ts), main's talk-text has the daemon write it
  // down, and it goes in at the cursor; the mic's ring follows the level. Device: macOS dictation, as before
  let cloud = false
  let recording: Awaited<ReturnType<typeof recordMic>> | null = null
  let opening = false // the mic asked for, not open yet: a second click waits for it
  const mic = box.querySelector<HTMLElement>('.v-mic')!
  const level = (l: number) => mic.style.setProperty('--lvl', String(l))
  const listen = async () => {
    if (recording) {
      const r = recording
      recording = null
      mic.classList.remove('rec')
      note.textContent = 'Writing it down…'
      const audio = await r.stop(true)
      level(0)
      const w = audio && (await bridge?.talkText(await wavB64(audio), reply?.tab ?? to.value))
      if (!w || w.error || !w.text?.trim()) return void ((note.textContent = w?.error ? `Not written down: ${w.error}` : 'Nothing heard'), note.classList.add('bad'))
      text.setRangeText(w.text.trim(), text.selectionStart, text.selectionEnd, 'end')
      text.dispatchEvent(new Event('input'))
      note.textContent = heardNotes(w).join('. ') || hint // B27
      note.classList.toggle('bad', !!w.cut)
      return void text.focus()
    }
    if (opening) return
    opening = true
    try {
      const r = (recording = await recordMic(level))
      void r.ended.then(() => recording === r && listen()) // its cap reached: written down as a stop would
      mic.classList.add('rec')
      note.textContent = 'Listening · the mic again to write it down'
      note.classList.remove('bad')
    } catch (e) {
      note.textContent = `Microphone: ${(e as Error).message}`
      note.classList.add('bad')
    } finally {
      opening = false
    }
  }
  mic.innerHTML = ICONS.mic
  mic.onclick = () => (cloud ? void listen() : dictate())
  addEventListener('beforeunload', () => void recording?.stop(false))
  box.querySelector<HTMLElement>('.v-x')!.onclick = () => bridge?.voiceClose()
  const title = box.querySelector<HTMLElement>('.v-head b')!
  const lastBox = box.querySelector<HTMLElement>('.v-last')!
  const opts = box.querySelector<HTMLElement>('.v-opts')!
  let reply: Float | undefined // a circle's Reply…: the one agent it goes to
  let items: Float[] = []
  let route: RouteCfg | undefined // Q5: Route by first words, on
  let routing: ReturnType<typeof setTimeout> | undefined // a route shown, about to go
  let decided = false // routed once (or stopped): ⏎ sends to what's picked
  let newIn: string | undefined // a new task's project
  const later = (what: string, ms: number) => ((note.textContent = `→ ${what}: sends in a moment · Esc stops it`), note.classList.remove('bad'), (decided = true), (routing = setTimeout(() => ((routing = undefined), void go()), ms)))
  const go = async () => {
    if (!text.value.trim() || send.disabled) return
    // an agent in a menu: typed keys would pick one of its options
    if (reply && replyOf(reply) === 'options') return void ((note.textContent = 'Pick an option, or Open the tab'), note.classList.add('bad'))
    if (routing) clearTimeout(routing), (routing = undefined) // ⏎ while it's shown: now
    else if (!reply && route && !decided) {
      // Q5: its first words name who gets it (the word fixes first: macOS's dictation has none of its own); else the
      // agent that asked last or the one last sent to, as the talk pill's
      const tabs: RouteTab[] = items.map(f => ({ tab: f.tab, name: f.name, status: f.status, at: f.at, project: (f as Float & { pid?: string }).pid, alias: (f as Float & { alias?: string }).alias }))
      const r = routeOf(text.value, { tabs, bots: route.bots, projects: route.projects, aiOn: route.aiOn, aiWord: route.aiWord, fixes: route.fixes, fix: voiceFix, note: route.note, todo: route.todo, last: route.last })
      const at = routeTo(r)
      if (at && !r.rest) return void ((note.textContent = `Nothing after “${r.how}”: say what to do`), note.classList.add('bad'))
      if (at && [...to.options].some(o => o.value === at.tab)) return void ((text.value = r.rest), (to.value = at.tab), (newIn = at.project), later(r.how, routeLong(r, tabs, route)))
      if (to.value === PICK) {
        const d = talkDefault(tabs, route.lastTab)
        return void ((to.value = d), later(d ? talkName(tabs, d) : 'a new session', ROUTE_MS))
      }
    }
    if (!reply && to.value === PICK) return void ((note.textContent = 'Pick who gets it first'), note.classList.add('bad'), to.focus())
    send.disabled = true
    const r = await bridge?.voiceSend(reply ? reply.tab : to.value, text.value, !reply && (!to.value || to.value === TODO_TO) ? newIn : undefined)
    send.disabled = false
    if (r?.error) (note.textContent = r.error), note.classList.add('bad') // its text kept
    else if (r?.queued) (note.textContent = `In Laki's queue: ${r.why ?? 'it goes as this turn ends'}`), note.classList.remove('bad'), setTimeout(() => bridge?.voiceClose(), 1200)
  }
  send.onclick = go
  text.oninput = () => (calm(), routing ? (clearTimeout(routing), (routing = undefined), (note.textContent = 'Stopped: ⏎ sends to what’s picked')) : (decided = false))
  text.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) e.preventDefault(), go()
  }
  // Esc shuts it; with words in it, a second Esc (the first may be meant for dictation)
  let esc = false
  document.onkeydown = e => {
    if (e.key === 'Escape' && routing) return void (clearTimeout(routing), (routing = undefined), (note.textContent = 'Stopped: ⏎ sends to what’s picked')) // Q5: not at all yet
    if (e.key !== 'Escape') return void (esc && ((esc = false), (note.textContent = hint))) // re-armed: the mode's note again
    if (!text.value.trim() || esc) return bridge?.voiceClose()
    esc = true
    note.textContent = 'Esc again to throw it away'
    note.classList.remove('bad')
  }
  to.onchange = () => (routing && (clearTimeout(routing), (routing = undefined), (note.textContent = hint)), (newIn = undefined), to.value !== PICK && calm())
  bridge?.onVoice((list, colors, where, to1, r, c) => {
    paint(colors)
    cloud = !!c
    items = list
    route = r
    decided = false
    reply = to1
    box.classList.toggle('reply', !!reply)
    title.textContent = reply ? `Reply to ${reply.agent ?? 'it'} · ${reply.name}` : 'Say a prompt'
    const perm = reply && replyOf(reply) === 'options' && reply.ask?.tool ? reply.ask : undefined // what a Yes here runs
    lastBox.textContent = perm ? `${permVerb(perm.tool!)} ${perm.what ?? ''}` : reply ? plainLines(reply.answer, 3).join('\n') : ''
    lastBox.hidden = !lastBox.textContent
    const pick = async (o: { n: number; label: string }, why?: string) => {
      const r = await bridge?.answer(reply!.tab, o.n, o.label, why)
      if (r?.error) (note.textContent = r.error), note.classList.add('bad')
      else bridge?.voiceClose()
    }
    // a waiting one's menu: its options as buttons (answer, by n and label)
    opts.replaceChildren(
      ...(reply && replyOf(reply) === 'options' && whole(reply.ask)
        ? reply.ask!.options.map(o => Object.assign(el('button', `${o.n}. ${o.label}`, 'v-opt'), { onclick: () => void pick(o) }))
        : []),
    )
    const no = reply && opts.childElementCount ? denyOf(reply.ask!) : undefined
    if (no) sayWhy(opts.children[reply!.ask!.options.findIndex(o => o.n === no.n)] as HTMLButtonElement, opts, whyOf(reply!), w => void pick(no, w), () => {})
    opts.hidden = !opts.childElementCount
    if (reply) {
      to.hidden = true
      note.textContent = hint = replyOf(reply) !== 'options' ? '⏎ sends · ⇧⏎ a new line · Esc closes' : whole(reply.ask) ? 'Pick an option, or Open the tab · Esc closes' : "Can't show it whole here: Open the tab · Esc closes"
      return void text.focus()
    }
    const opt = (value: string, textContent: string, o: Partial<HTMLOptionElement> = {}) => Object.assign(document.createElement('option'), { value, textContent, ...o })
    to.replaceChildren(
      ...(where === 'new' ? [] : [opt(PICK, 'Pick who gets it…', { disabled: true, selected: true })]),
      ...items.map(f => opt(f.tab, `${f.name} · ${WORDS[f.status] ?? f.status}`)),
      ...(route?.aiOn ? [opt(AI_TO, 'Laki AI')] : []),
      ...(route?.bots ?? []).map(b => opt(BOT_TO + b.id, b.name)),
      ...(route && route.note !== false ? [opt(NOTE_TO, talkName([], NOTE_TO))] : []), // M26: "Note…", "To-do…" said first
      ...(route && route.todo !== false ? [opt(TODO_TO, talkName([], TODO_TO))] : []),
      opt('', 'A new session…', { selected: where === 'new' }),
    )
    to.hidden = where === 'new'
    if (where === 'new') note.textContent = hint = 'For a new session · ⏎ opens it with this prompt · Esc closes'
    dictate()
  })
}

// Q2: the talk key's pill: recording as it opens (the mic open only until it stops: the red dot says so), its level
// from an AnalyserNode on the same stream, the time, who gets it (Tab, ⇧Tab: another). The key again or ⏎: stopped,
// written down (main's talk-text: the daemon's voiceText), sent; Esc drops it. Then "Sent to …" for 4 s, with Undo
// while it's still queued (typed into a terminal, it can't be taken back)
// the 5 bars: a level alone, its shape; with the mic's spectrum, a voice's bands (100 Hz to 4.8 kHz, an octave or so
// each), louder ones taller, lifted so speech fills them. Pure enough to read: bins of fftSize at the context's rate
const SHAPE = [0.55, 0.8, 1, 0.8, 0.55]
const BANDS = [100, 300, 600, 1200, 2400, 4800]
function bandsOf(freq: Uint8Array, rate: number, fft: number) {
  const bin = rate / fft
  return BANDS.slice(0, -1).map((lo, k) => {
    const [a, b] = [Math.floor(lo / bin), Math.max(Math.floor(lo / bin) + 1, Math.ceil(BANDS[k + 1] / bin))]
    let sum = 0
    for (let i = a; i < b && i < freq.length; i++) sum += freq[i]
    return Math.min(1, (sum / Math.max(1, b - a) / 255) * 1.8)
  })
}
function talkPage() {
  const box = document.getElementById('talk')!
  const toEl = box.querySelector<HTMLElement>('.t-to')!
  const timeEl = box.querySelector<HTMLElement>('.t-time')!
  // the level: 5 bars (scaleY: GPU only), the mic's voice bands (bandsOf) or one level shaped (SHAPE: the middle tallest)
  const bars = [...box.querySelectorAll<HTMLElement>('.t-level > i')]
  let wingAt = 0 // the island's wings (main's talk-wing): 20 a second at most, and a level's drop to 0 always (never frozen loud)
  let wingWas = 0
  const setLevel = (l: number, bands?: number[]) => {
    bars.forEach((b, k) => (b.style.transform = `scaleY(${Math.max(0.12, Math.min(1, bands ? bands[k] : l * SHAPE[k]))})`))
    const now = Date.now()
    const lv = bands ? Math.max(...bands) : l
    if (now - wingAt >= 50 || (!lv && wingWas)) (wingAt = now), (wingWas = lv), bridge?.talkWing?.(lv, toEl.textContent ?? '')
  }
  const note = box.querySelector<HTMLElement>('.t-note')!
  const undo = box.querySelector<HTMLButtonElement>('.t-undo')!
  const selEl = box.querySelector<HTMLElement>('.t-sel')!
  let withSel = false // Q11: the selection goes too (its × drops it)
  selEl.querySelector('button')!.onclick = () => ((withSel = false), (selEl.hidden = true))
  let list: TalkTab[] = []
  let answers = false
  let cardsOn = false
  let cardT: ReturnType<typeof setTimeout> | undefined // an ask card's answer on its way (main's HEARD_MS)
  let lang: string | undefined
  let asking: { go: () => void; t?: ReturnType<typeof setTimeout>; text: string; word?: 'yes' | 'no' } | undefined // a spoken yes or no shown before it answers; word: a conversation's, said again to answer
  let to = ''
  let toProject: string | undefined // a new task's project (Q5)
  let cfg: RouteCfg | undefined
  let runAsk: FlowAsk | undefined // B8: a workflow's question a spoken yes or no may answer
  let flows: TalkFlow[] = [] // Q5: the workflows "Run <name>." may start (main's talk-flows, asked as the pill opens)
  let ai = false // Laki AI on: a Tab target
  let phase: 'wait' | 'rec' | 'writing' | 'route' | 'answer' | 'sending' | 'sent' | 'speak' | 'card' | 'agent' = 'wait' // speak: Laki AI's answer awaited, then read out; agent: a conversation's agent at work, its finish awaited
  let routed: { text: string; t: ReturnType<typeof setTimeout> } | undefined // Q5: shown before it goes
  let remind: RemindAsk | undefined // W38: a reminder said with no time: the next words are its time, asked once
  let aside = '' // B27: said with where the words went: Laki AI's fix wasn't taken
  let stopRec: ((send: boolean) => void) | undefined
  let closeLate = false // a conversation's end said first: the pill goes a moment later
  let lateT: ReturnType<typeof setTimeout> | undefined
  let mic = false // a conversation's: listening (or opening the mic), so its speech's end doesn't start another
  let afterT: ReturnType<typeof setTimeout> | undefined
  const close = () => {
    convo = undefined
    clearTimeout(afterT)
    if (!closeLate) return bridge?.talkClose()
    closeLate = false
    lateT = setTimeout(() => bridge?.talkClose(), 1800)
  }
  const say = (t: string, bad = false) => ((note.textContent = t), note.classList.toggle('bad', bad))
  // Q14: a conversation (Settings › Voice › Talk key › Conversation): it listens, sends each utterance (talk.ts endpoint
  // ends one), reads the answer out (Laki AI's, or the agent's finish: main's talk-note) and listens again, until the
  // key, Esc, an end word (convoEnd) or CONVO_IDLE_MS of nothing. Its turns on the pill, the last thing it heard beside
  // its note; the mic shut while it speaks, but on headphones (personalOutput) it listens and your voice stops it.
  // Nothing kept here: each utterance is written down and sent as the pill's one would be
  let convo: { turns: number; at: number; agent?: string; notes: ConvoNote[]; later: ConvoNote[] /* B14: other agents' asks, kept */; pull?: boolean /* the oldest of them next */; held?: string /* the tab whose held turn was read while it waits for its agent */; back?: boolean /* nothing said to that: waiting again */ } | undefined
  let held = '' // B11: the held turn's card keep or undo answers
  let engine: 'mac' | 'cloud' = 'cloud'
  let liveCap: { cap?: number } | undefined // B13: Cloud live: its words in .t-heard as you say them
  let liveMod: Promise<typeof import('./voiceCloudLive')> | undefined
  let popups: PopupTalk[] = [] // B17: windows that wait: the newest first, its title and choices over the pill
  const popEl = box.querySelector<HTMLElement>('.t-pop')!
  let smokeRun = false
  let ear = false // Settings › Voice › Sounds, not in Quiet: a chime as it listens, a tick as it sends
  const heardEl = box.querySelector<HTMLElement>('.t-heard')!
  const CONVO_HINT = 'Listening · the key, Esc or “stop” ends it'
  const after = (ms: number) => (clearTimeout(afterT), (afterT = setTimeout(() => (convo ? next() : close()), ms))) // a conversation goes on; a single message's pill goes
  const listenNow = () => {
    if (mic || !convo) return
    mic = true
    convo.at = Date.now()
    if (phase !== 'speak') phase = 'wait'
    void (engine === 'mac' && !smokeRun ? listen() : record(smokeRun))
  }
  // a conversation's listening, each level: the utterance's end sends it, your voice over Laki's (headphones) stops it
  function convoEp(ep: Ep, l: number): Ep {
    const [s, end] = endpoint(ep, l, Date.now())
    if (phase === 'speak' && talkingOver(s)) (phase = 'rec'), box.classList.remove('speaking'), speechSynthesis.cancel(), say(CONVO_HINT)
    if (end) stopRec?.(true)
    return s
  }
  // and each tick, nothing heard yet: a minute of it ends the conversation; an agent's note waiting is read first
  function convoTick(ep: Ep) {
    if (!convo || ep.from !== undefined || phase !== 'rec') return
    if (Date.now() - convo.at >= CONVO_IDLE_MS && convo.held && convo.agent) return (convo.held = undefined), (convo.back = true), stopRec?.(false)
    if (Date.now() - convo.at >= CONVO_IDLE_MS) return endConvo('Nothing heard for a minute: the conversation ended')
    if (convo.notes.length) stopRec?.(false)
  }
  function next() {
    if (!convo) return close()
    phase = 'wait' // nothing's said any more (Laki AI's answer only on its page, a note shown): it listens
    toEl.classList.remove('moved')
    const n = convo.notes.shift()
    const back = convo.back
    convo.back = undefined
    if (!n && back && convo.agent) return void ((phase = 'agent'), say(`${talkName(list, convo.agent)} works · read out when it finishes · Esc ends`))
    if (!n && convo.later.length && (convo.pull || !convo.agent)) return void later()
    return n ? noteSay(n) : listenNow()
  }
  // B14: an ask of another agent's while this one works waits here: "next", the +N pill or its finish reads the oldest
  // (one answered meanwhile is skipped), and the conversation is with that agent then
  const waitEl = box.querySelector<HTMLButtonElement>('.t-wait')!
  const waitsSay = () => ((waitEl.hidden = !convo?.later.length), (waitEl.textContent = `+${convo?.later.length ?? 0} waiting`))
  async function later() {
    if (!convo) return
    convo.pull = undefined
    const now = await bridge?.talkList?.().catch(() => undefined)
    if (!convo) return
    if (now) list = now
    convo.later = convo.later.filter(x => list.some(t => t.tab === x.tab && t.status === 'waiting'))
    const n = convo.later.shift()
    waitsSay()
    if (!n) return phase === 'agent' ? undefined : listenNow()
    convo.agent = undefined
    noteSay(n)
  }
  waitEl.onclick = () => {
    if (!convo?.later.length) return
    convo.pull = true
    if (stopRec) return (phase === 'speak' && ((phase = 'rec'), box.classList.remove('speaking'), speechSynthesis.cancel())), stopRec(false) // headphones: it listens as it speaks (talked over, as convoEp has it)
    if (phase === 'speak') speechSynthesis.cancel() // its end goes on to the next
    else if (phase === 'agent') void later()
  }
  function endConvo(why?: string) {
    convo = undefined
    clearTimeout(waitSpeak)
    speechSynthesis.cancel()
    if (why) say(why), (closeLate = true)
    const stop = stopRec
    if (stop) stop(false)
    else close()
  }
  // its words out loud (say.ts utter, a voice of their language); then, unless you talked over it (it listens already)
  function speakOut(text: string, then: () => void) {
    phase = 'speak'
    box.classList.add('speaking')
    say(text)
    const u = utter(text)
    let over = false
    u.onend = u.onerror = () => {
      if (over) return
      over = true
      box.classList.remove('speaking')
      if (phase !== 'speak') return // talked over: it listens already
      if (!mic) return void ((phase = 'wait'), then())
      phase = 'rec' // on headphones it listened as it spoke: on, the minute from now
      if (convo) (convo.at = Date.now()), say(CONVO_HINT)
    }
    speechSynthesis.speak(u)
    if (convo && personalOutput(outputLabel())) setTimeout(() => phase === 'speak' && listenNow(), 150) // headphones: the speakers can't be heard back
  }
  // an agent's finish (the one talked to) or ask, read out; '' (a private workspace's, Only on headphones on speakers): said so
  function noteSay(n: ConvoNote) {
    const name = talkName(list, n.tab)
    if (n.alert && convo?.agent) convo.held = n.tab
    if (n.alert && !n.text) return void (say(`${name}'s turn is held: “keep” or “undo” (not read out)`), after(2000))
    if (n.kind === 'ask' && !n.alert) (to = n.tab), convo && (convo.agent = n.tab), show() // its answer is what you talk about now: another's ask waits (B14)
    if (!n.text) return void (say(n.kind === 'ask' ? `${name} asks something: open it to see (not read out)` : `${name} finished (not read out)`), after(2000))
    speakOut(n.text, next)
  }
  bridge?.onTalkHeld?.(id => (held = id))
  bridge?.onTalkBc?.(setBroadcast)
  bridge?.onTalkNote?.(n => {
    if (!convo) return
    if (n.kind === 'end') return endConvo('Quiet or Recording mode is on: the conversation ended')
    list = n.list
    const { now: one, later: kept } = convoTake(convo.later, { tab: n.tab, kind: n.kind, text: n.text, ...(n.alert && { alert: n.alert }) }, convo.agent) // another agent's finish: Speak when done's, not this conversation's
    convo.later = kept.filter(x => x.tab === n.tab || list.some(t => t.tab === x.tab && t.status === 'waiting')) // one answered in Laki meanwhile isn't waiting
    waitsSay()
    if (!one) return
    if (one.kind === 'done') convo.agent = undefined
    if (phase === 'agent') return noteSay(one)
    convo.notes.push(one)
    convo.notes.splice(0, convo.notes.length - 3) // the newest few
  })
  // Settings › Voice › Speak Laki AI's answers: its answer's first sentences (main's speakable), in a voice of its
  // language (say.ts utter); Esc, the key again or the pill closing stops it
  let waitSpeak: ReturnType<typeof setTimeout> | undefined
  const hush = () => (convo ? endConvo() : (clearTimeout(waitSpeak), speechSynthesis.cancel(), close()))
  addEventListener('pagehide', () => speechSynthesis.cancel())
  bridge?.onTalkSpeak?.(text => {
    if (phase !== 'speak') return
    clearTimeout(waitSpeak)
    if (!text) return convo ? void (say("Laki AI's answer is on the AI page"), after(1500)) : close() // nothing to read out (code, a link) or no answer: it's on the AI page
    speakOut(text, () => (convo ? next() : close()))
  })
  const show = () => (toEl.textContent = `${convo ? `Conversation${convo.turns ? ` · ${convo.turns}` : ''} ` : ''}→ ${to ? talkName(list, to, cfg?.projects.find(p => p.id === toProject)?.name, cfg?.bots) : toProject ? `new task in ${cfg?.projects.find(p => p.id === toProject)?.name ?? toProject}` : 'new task'}`)
  const HINT = 'The key again or ⏎ sends · Tab: who gets it · Esc drops it'
  const recHint = () => (remind ? `${remind.ask} · say a time · ⏎ sends · Esc drops it` : HINT) // B34: its question stays up as it records
  // Answer cards: the words went to the newest ask card; any key (Esc too) or the talk key stops its answer
  const cardStop = () => (cardT ? (clearTimeout(cardT), (cardT = undefined), bridge?.talkCardStop?.(), say('Not answered'), after(1000)) : convo ? endConvo() : close())
  document.addEventListener('keydown', e => {
    if (phase === 'card') return void (e.preventDefault(), cardStop())
    if (e.metaKey || e.ctrlKey) return
    if (convo && e.key === 'Escape') return void (e.preventDefault(), routed && clearTimeout(routed.t), asking?.t && clearTimeout(asking.t), endConvo())
    // a spoken yes or no shown: ⏎ answers, Tab sends the words as a message instead, Esc drops it
    if (phase === 'answer' && asking) {
      if (e.key === 'Enter') return void (e.preventDefault(), clearTimeout(asking.t), asking.go())
      if (e.key === 'Tab') return void (e.preventDefault(), clearTimeout(asking.t), (phase = 'wait'), void send(asking.text))
      if (e.key === 'Escape') return void (e.preventDefault(), clearTimeout(asking.t), close())
      return
    }
    if (e.key === 'Escape' && phase === 'speak') return void (e.preventDefault(), hush())
    if (e.key === 'Escape') return void (e.preventDefault(), routed && clearTimeout(routed.t), stopRec ? stopRec(false) : close())
    if (e.key === 'Tab' && (phase === 'rec' || phase === 'wait' || phase === 'route')) {
      e.preventDefault()
      to = talkNext(list, to, e.shiftKey, ai)
      toProject = undefined
      toEl.classList.remove('moved')
      if (routed) clearTimeout(routed.t), (routed.t = setTimeout(() => void send(routed!.text), ROUTE_MS)) // the new one, a moment again
      return void show()
    }
    if (e.key === 'Enter' && phase === 'rec') e.preventDefault(), stopRec?.(true)
    else if (e.key === 'Enter' && phase === 'route' && routed) e.preventDefault(), clearTimeout(routed.t), void send(routed.text) // now
  })
  bridge?.onTalkKey(() => (phase === 'card' ? cardStop() : convo && !(phase === 'answer' && asking) ? (routed && clearTimeout(routed.t), endConvo()) : phase === 'speak' ? hush() : phase === 'answer' && asking ? (clearTimeout(asking.t), asking.go()) : phase === 'rec' ? stopRec?.(true) : phase === 'route' && routed ? (clearTimeout(routed.t), void send(routed.text)) : phase === 'sent' || phase === 'wait' ? close() : undefined))
  undo.onclick = async () => {
    undo.disabled = true
    const r = await bridge?.talkUndo()
    undo.hidden = true
    say(r?.error ? `Not taken back: ${r.error}` : 'Taken back', !!r?.error)
    setTimeout(close, 1200)
  }
  bridge?.onTalk(c => {
    clearTimeout(lateT)
    remind = undefined
    setBroadcast(c.bc === true)
    paint(c.colors)
    list = c.list
    to = c.to
    answers = c.answers !== false
    runAsk = c.run
    cardsOn = c.cards === true
    lang = c.speech
    ai = !!c.ai
    cfg = c.route
    void bridge?.talkFlows?.().then(l => (flows = Array.isArray(l) ? l : []), () => {})
    withSel = !!c.selection
    selEl.hidden = !c.selection
    if (c.selection) (selEl.querySelector('span')!.textContent = c.selection.label), (selEl.title = c.selection.head)
    show()
    if (c.mic === 'denied' || c.mic === 'restricted') return say('The microphone is off for Laki: System Settings › Privacy & Security › Microphone, then the key again', true)
    if (c.mic === 'not-determined') say('macOS asks once: Laki hears what you say to an agent, and only while this pill shows red')
    else say(HINT)
    engine = c.speech ? 'mac' : 'cloud'
    liveCap = !c.speech && c.live && bridge?.talkLiveChunk ? c.live : undefined
    if (liveCap) liveMod ??= import('./voiceCloudLive') // loaded as the pill opens: the key's second press never waits on it
    popups = (c.popups ?? []).filter(x => x.choices?.length || x.pick)
    popEl.hidden = !popups.length
    if (popups[0]) popEl.replaceChildren(el('b', popups[0].title || 'A window waits'), ...(popups[0].choices ?? popups[0].pick!.options.map(o => o.label)).map((l, n) => el('span', popups[0].compare && popups[0].choices?.length === 2 ? `${n ? 'right' : 'left'}: ${l}` : l, 't-pop-o')))
    smokeRun = !!c.smoke
    ear = !!c.earcons && !c.smoke
    convo = c.convo ? { turns: 0, at: Date.now(), notes: [], later: [] } : undefined
    waitsSay()
    mic = !!convo
    heardEl.hidden = true
    box.classList.toggle('convo', !!convo)
    if (convo) show(), say(CONVO_HINT), watchOutput()
    if (c.speech && !c.smoke) return void listen()
    void record(!!c.smoke)
  })
  async function record(smoke: boolean) {
    let stream: MediaStream | undefined
    if (!smoke)
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
      } catch (e) {
        mic = false
        if (convo) convo = undefined
        if (ear) earcon('error')
        return say(`Microphone: ${(e as Error).message}`, true)
      }
    if (stream && convo) watchOutput() // a label once the mic's allowed
    const at = Date.now()
    const over = phase === 'speak' // on headphones, listening as it speaks
    phase = over ? 'speak' : 'rec'
    box.classList.add('rec')
    if (ear && !over && !convo) earcon('start') // a conversation's every turn: no chime each time
    if (!over) say(convo && !remind ? CONVO_HINT : recHint())
    let ep: Ep = {}
    let spoke: number | undefined // a conversation's: where this utterance's speech began (the silence before it isn't sent)
    // B13: Cloud live (not in a conversation: each of its turns is short): its pieces written down as you talk, the words
    // so far under the pill, its cap a recording's (voiceCloudLive.ts, the phone's and the window's); else one recording
    let capNote = ''
    const lv = stream && liveCap && !convo ? (await (liveMod ??= import('./voiceCloudLive'))).cloudLive(stream, { cap: liveCap.cap, call: (_m, p) => bridge!.talkLiveChunk!({ ...p, tab: to }), on: (text, usd) => phase === 'rec' && ((heardEl.textContent = liveLine(text, usd, 90)), (heardEl.hidden = !text)), capped: usd => ((capNote = `Stopped at your limit a recording (${liveUsd(usd)})`), stopRec?.(true)) }) : undefined
    const ctx = stream && new AudioContext()
    const an = ctx?.createAnalyser()
    if (an && ctx && stream) (an.fftSize = 512), ctx.createMediaStreamSource(stream).connect(an)
    const buf = new Uint8Array(512)
    const freq = new Uint8Array(256) // fftSize / 2
    const device = stream?.getAudioTracks()[0]?.label
    let loud = Date.now()
    let deaf = false // Q6: flat for QUIET_MS: "I can't hear you", the input named, until it hears something
    const tick = setInterval(() => {
      timeEl.textContent = talkTime(Date.now() - at)
      if (!an) return void setLevel(0, SHAPE.map((_, k) => 0.3 + 0.2 * Math.sin(Date.now() / 200 + k)))
      an.getByteTimeDomainData(buf)
      const l = levelOf(buf)
      an.getByteFrequencyData(freq)
      setLevel(l, l < FLAT ? undefined : bandsOf(freq, ctx!.sampleRate, an.fftSize))
      lv?.level(l) // B13: where a piece ends
      if (l >= FLAT) loud = Date.now()
      if (convo) {
        if (ep.from !== undefined) spoke = ep.from
        ep = convoEp(ep, l)
        return convoTick(ep)
      }
      const q = phase === 'rec' && Date.now() - loud >= QUIET_MS
      if (q !== deaf) (deaf = q), say(q ? quietSay(device) : recHint(), q)
    }, 60)
    if (smoke && convo) setTimeout(() => stopRec?.(true), 700) // the smoke's: an utterance, no mic
    const r = stream && !lv ? new MediaRecorder(stream) : undefined
    const chunks: Blob[] = []
    r?.addEventListener('dataavailable', e => chunks.push(e.data))
    r?.start()
    const limit = setTimeout(() => stopRec?.(true), VOICE_MAX_MS)
    stopRec = send => {
      stopRec = undefined
      clearTimeout(limit)
      clearInterval(tick)
      const done = () => {
        mic = false
        stream?.getTracks().forEach(t => t.stop()) // the mic off
        void ctx?.close()
        box.classList.remove('rec')
        setLevel(0)
        if (!send) return void lv?.drop(), convo ? next() : close() // Esc: every piece called off
        if (Date.now() - at < VOICE_SHORT_MS && !convo) return void (lv?.drop(), say('Too short: say it, then press the key again', true), setTimeout(close, 1500))
        if (lv) return void lvHeard(lv, capNote)
        void heard(smoke ? 'smoke test' : undefined, r && new Blob(chunks, { type: r.mimeType }), spoke === undefined ? 0 : Math.max(0, spoke - at - 400))
      }
      if (r && r.state !== 'inactive') (r.onstop = done), r.stop()
      else done()
    }
  }
  // the on-device engine: main's Laki Speech listens (the mic open while the pill is red), its level and words as it
  // goes; stopped, its final text is cleaned as Cloud's is (talkFix: fillers, word fixes), then routed and sent as Cloud's
  let onHeard: ((x: SpeechLine | { kind: 'end' }) => void) | undefined
  bridge?.onTalkHeard(x => onHeard?.(x))
  async function listen() {
    const at = Date.now()
    let partial = ''
    let ended = false
    let loud = Date.now()
    let deaf = false
    let ep: Ep = {}
    const tick = setInterval(() => {
      timeEl.textContent = talkTime(Date.now() - at)
      if (convo) return convoTick(ep)
      const q = phase === 'rec' && Date.now() - loud >= QUIET_MS
      if (q !== deaf) (deaf = q), say(q ? quietSay(undefined) : recHint(), q)
    }, 200)
    const limit = setTimeout(() => stopRec?.(true), VOICE_MAX_MS)
    const end = (text: string) => {
      if (ended) return
      ended = true
      onHeard = undefined
      void bridge?.talkFix(text, to).then(w => heard(w?.text ?? text, null, 0, w), () => heard(text))
    }
    onHeard = x => {
      if (x.kind === 'level') setLevel(x.level), x.level >= FLAT && (loud = Date.now()), convo && (ep = convoEp(ep, x.level))
      else if (x.kind === 'partial') (partial = x.text), phase === 'rec' && !deaf && say(x.text.length > 70 ? `…${x.text.slice(-70)}` : x.text)
      else if (x.kind === 'error') (ended = true), (convo = undefined), clearInterval(tick), clearTimeout(limit), stopRec?.(false), say(`${x.error}${x.code === 'no-on-device' || x.code === 'locale' ? ': Settings › Voice › Talk key, Cloud' : ''}`, true), setTimeout(close, 5000)
      else if (x.kind === 'final' || x.kind === 'end') {
        // B26: its own end while writing; while still recording it stopped by itself: the pill's timers and mic go, then
        // what it heard is written down, or it closes saying why
        const d = talkStopped(phase, x.kind, x.kind === 'final' ? x.text : '', partial)
        if (!d) return
        if (phase !== 'writing') (stopRec = undefined), (mic = false), clearInterval(tick), clearTimeout(limit), box.classList.remove('rec'), setLevel(0)
        if (d.act === 'finish') return void ((phase = 'writing'), end(d.text))
        ended = true
        onHeard = undefined
        say('The mic stopped: another window took it, or listening ended', true)
        after(1500)
      }
    }
    const over = phase === 'speak'
    phase = over ? 'speak' : 'rec'
    box.classList.add('rec')
    if (remind) say(recHint())
    else if (convo && !over) say(CONVO_HINT)
    const r = await bridge?.talkListen(to)
    if (r?.error) return void ((phase = 'wait'), (mic = false), (convo = undefined), box.classList.remove('rec'), say(r.error, true))
    stopRec = keep => {
      stopRec = undefined
      mic = false
      clearTimeout(limit)
      clearInterval(tick)
      box.classList.remove('rec')
      setLevel(0)
      if (!keep || Date.now() - at < VOICE_SHORT_MS) bridge?.talkListenStop(false)
      if (!keep) return void (ended || ((ended = true), (onHeard = undefined), convo ? next() : close()))
      if (Date.now() - at < VOICE_SHORT_MS) return void (say('Too short: say it, then press the key again', true), after(1500))
      phase = 'writing'
      say('Writing it down…')
      bridge?.talkListenStop(true)
    }
  }
  // B13: Cloud live's end: the last piece's words (or the recording from a piece that failed) written down, then as said
  async function lvHeard(lv: { stop: () => Promise<{ said: object }> }, note: string) {
    phase = 'writing'
    say(`${note ? `${note}. ` : ''}Writing it down…`)
    const w = await lv.stop().then(x => bridge!.talkLiveText!(x.said, to), (e: Error) => ({ error: e.message, text: undefined }))
    heardEl.hidden = true
    if (w?.error) return void ((convo = undefined), say(w.error, true), setTimeout(close, 4000))
    void heard(w?.text?.trim() || undefined, null, 0, w)
  }
  async function heard(given?: string, audio?: Blob | null, skip = 0, was?: Partial<Heard>) { // skip: ms of the recording before its speech; was: what came with the words given
    phase = 'writing'
    say('Writing it down…')
    let text = given ?? ''
    if (!given && audio) {
      try {
        const b = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await audio.arrayBuffer())
        const pcm = b.getChannelData(0)
        const w = await bridge?.talkText(base64(wavOf(pcm.subarray(Math.min(pcm.length, Math.floor((skip / 1000) * 16000))), 16000)), to) // billed by the second: not the wait before it
        if (w?.error) return void ((convo = undefined), say(w.error, true), setTimeout(close, 4000))
        text = w?.text?.trim() ?? ''
        was = w
      } catch (e) {
        return void ((convo = undefined), say((e as Error).message, true), setTimeout(close, 4000))
      }
    }
    if (!text) return convo ? void listenNow() : void (say([...heardNotes(was), 'Nothing heard'][0], true), setTimeout(close, was?.cut ? 4000 : 1500))
    aside = heardNotes({ aiSkipped: was?.aiSkipped })[0] ?? ''
    if (remind) {
      const w = was?.cut || (convo && convoEnd(text, lang)) ? undefined : remindWhen(remind, text)
      const { text: what } = remind
      remind = undefined
      bridge?.talkFollow?.(false)
      return w ? remindIt(w, `${what} ${text}`) : void (say(`No time in “${text.slice(0, 40)}”: no reminder set`, true), after(3500))
    }
    if (was?.cut) return cutShown(text, was)
    if (convo) {
      heardEl.textContent = `“${text}”`
      heardEl.hidden = false
      if (convoEnd(text, lang)) return endConvo('Conversation ended')
      convo.turns++
      show()
      const a = asking?.word ? asking : undefined
      asking = undefined
      if (a && spokenAnswer(text, lang) === a.word) return a.go()
      if (convo.later.length && convoNext(text)) return void later()
    }
    const keep = held && answers ? heldWord(text) : undefined
    if (keep) return answerHeld(keep, text)
    // Answer cards: an ask card on screen takes the words (main's talk-card: talk.ts cardPick), not Laki AI or an agent
    const heard = cardsOn ? await bridge?.talkCard?.(text) : undefined
    if (heard?.card) {
      phase = 'card'
      if (heard.pick) return void (say(`${heard.card}: ${heard.pick} in 2 s · any key stops it`), (cardT = setTimeout(() => ((cardT = undefined), convo ? next() : close()), 1800))) // main answers at 2 s (HEARD_MS): a key after it can't stop it, so the pill's gone by then
      return void (say(`${heard.card}: ${heard.refuse ? `click to answer (${heard.refuse})` : `“${text}” isn't one of its choices`}`, true), after(3500))
    }
    // X32: "until 9:00, don't push": a rule for the night (guardAdd), never a message
    if (guardOf(text) && bridge?.talkGuard) {
      phase = 'answer'
      const g = await bridge.talkGuard(text)
      if (g?.error) return void (say(g.error, true), after(3500))
      return void (say(`Until ${new Date(g.until!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: no ${g.pattern} without your word${g.silent ? `. ${neverAsk(g.silent)}` : ''}`), after(g.silent ? 4000 : 2500))
    }
    // W38: "remind me to … at 5pm": a reminder, never a message (Tab: a message after all); no time in it: asked once
    const rem = cfg && bridge?.talkRemind ? remindCall(text) : undefined
    if (rem && 'method' in rem) return remindIt(rem, text)
    if (rem) {
      remind = rem
      bridge?.talkFollow?.(true) // B34: Right Option held answers it
      phase = 'wait'
      mic = true
      return void (engine === 'mac' && !smokeRun ? listen() : record(smokeRun))
    }
    // B17: a window an agent opened that waits: a short pick among its choices answers it (popupAnswer), never a message
    const pp = popups[0] && popupPick(text, popups[0]) // the one the pill shows
    if (pp && bridge?.talkPopup) {
      phase = 'answer'
      const r = await bridge.talkPopup(pp.id, 'choice' in pp ? { choice: pp.choice } : { values: pp.values })
      if (r?.error) return void (say(r.error, true), after(3500))
      popups = popups.filter(x => x.id !== pp.id)
      popEl.hidden = !popups.length
      return void (say(`Picked: ${pp.label}`), after(1500))
    }
    // a spoken yes or no with an ask waiting (the pill's target's, else the newest): that ask's answer, not a message
    const yes = answers && spokenAnswer(text, lang)
    const waiting = list.filter(x => x.status === 'waiting' && x.ask && !convo?.later.some(l => l.tab === x.tab)) // never one kept for later: you haven't heard it
    const t = yes && (waiting.find(x => x.tab === to) ?? waiting.sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0])
    if (yes && t) return answerAsk(t, yes, text)
    // B12: "no, because …" to the ask of who it goes to: its no, with the words
    const why = answers ? spokenNo(text, lang) : undefined
    const asked = why ? waiting.find(x => x.tab === to) : undefined
    if (asked && why && denyOf(asked.ask!)) return answerAsk(asked, 'no', text, why)
    // B8: no agent asks: a workflow's question a word may answer
    const n = yes && runAsk && !list.some(x => x.status === 'waiting') ? flowSpoken(runAsk, yes) : undefined
    if (n !== undefined) return answerRun(runAsk!, n, text)
    // Q5: its first words name who gets it: shown a moment (Tab: another, ⏎: now, Esc: not at all), then the rest goes
    const r = cfg && routeOf(text, { tabs: list, bots: cfg.bots, projects: cfg.projects, aiOn: cfg.aiOn, aiWord: cfg.aiWord, note: cfg.note, todo: cfg.todo, last: cfg.last, flows })
    if (r?.target.kind === 'flow') return flowSaid(r.target.flows, r.rest, text)
    const at = r && routeTo(r)
    if (!r || !at) return send(text)
    if (!r.rest) return void (say(`Nothing after “${r.how}”: say it again with what to do`, true), after(3000))
    to = at.tab
    toProject = at.project
    show()
    toEl.classList.add('moved')
    phase = 'route'
    say(`${r.how}: sends in a moment · Tab: another · ⏎ now · Esc stops it`)
    routed = { text: r.rest, t: setTimeout(() => void send(r.rest), routeLong(r, list, cfg!)) }
  }
  // B27: its end wasn't written down: no answer, no command, nothing started; the words and who gets them shown CUT_MS
  // (Tab: another, ⏎: now, Esc: not at all), then they go
  function cutShown(text: string, was: Partial<Heard>) {
    const r = cfg && routeOf(text, { tabs: list, bots: cfg.bots, projects: cfg.projects, aiOn: cfg.aiOn, aiWord: cfg.aiWord, note: cfg.note, todo: cfg.todo, last: cfg.last })
    const at = r && routeTo(r)
    if (at && r.rest) (to = at.tab), (toProject = at.project), (text = r.rest)
    show()
    phase = 'route'
    heardEl.textContent = `“${text}”`
    heardEl.hidden = false
    say(`${heardNotes(was).join('. ')} · sends in ${CUT_MS / 1000} s · Tab: another · ⏎ now · Esc stops it`, true)
    routed = { text, t: setTimeout(() => void send(text), CUT_MS) }
  }
  // "Run <workflow>." (Q5): one that can start, as a spoken answer is shown (2 s · ⏎ now · Tab: the words as a message
  // instead · Esc stops it), then started; several: their names, nothing started; one with inputs to give, not allowed
  // yet or a workspace to pick: its Run sheet in Laki's Workflows
  function flowSaid(keys: string[], rest: string, text: string) {
    const fs = keys.map(k => flows.find(f => f.key === k)).filter((f): f is TalkFlow => !!f)
    show()
    phase = 'answer'
    if (fs.length !== 1) return void (say(`Which one? ${fs.map(f => f.name).join(', ')}: say “Run” and its whole name`, true), after(5000))
    const f = fs[0]
    if (f.ask) return void (void bridge?.talkFlow?.(f.key, 'open'), say(`${f.name} ${FLOW_ASKS[f.ask]}: opening it in Workflows`), after(2500))
    asking = {
      text,
      go: async () => {
        asking = undefined
        phase = 'sending'
        const r = await bridge?.talkFlow?.(f.key, 'start', rest)
        phase = 'sent'
        say(r?.error ? `Not started: ${r.error}` : `Started ${f.name}`, !!r?.error)
        after(r?.error ? 4000 : 2000)
      },
    }
    say(`Workflow ${f.name}: ${f.blocks} block${f.blocks === 1 ? '' : 's'}${f.budget ? ` · budget ${f.budget}` : ''} · starts in 2 s, ⏎ now · Tab: send it as a message · Esc stops it`)
    asking.t = setTimeout(() => asking?.go(), 2000)
  }
  function remindIt(r: RemindCall, text: string) {
    show()
    phase = 'answer'
    asking = {
      text,
      go: async () => {
        asking = undefined
        phase = 'sending'
        const x = await bridge?.talkRemind?.(r.params)
        phase = 'sent'
        say(x?.error ? `Not set: ${x.error}` : `Set ${r.to}`, !!x?.error)
        after(x?.error ? 4000 : 2000)
      },
    }
    say(`${r.to[2].toUpperCase()}${r.to.slice(3)}: “${r.params.text.slice(0, 80)}” · in 2 s, ⏎ now · Tab: send it as a message · Esc drops it`)
    asking.t = setTimeout(() => asking?.go(), 2000)
  }
  function answerRun(w: FlowAsk, n: number, text: string) {
    show()
    phase = 'answer'
    asking = {
      text,
      go: async () => {
        asking = undefined
        phase = 'sending'
        const r = await bridge?.flowPick?.(w.id, n, w.q)
        phase = 'sent'
        runAsk = r?.error ? runAsk : undefined
        say(r?.error ? `Not answered: ${r.error}` : `Answered ${w.options[n]}: ${w.name}`, !!r?.error)
        after(r?.error ? 4000 : 2000)
      },
    }
    say(`Answer ${w.options[n]} to workflow ${w.name}: ${w.q.replace(/\s+/g, ' ').slice(0, 120)} · in 2 s, ⏎ now · Tab: send it as a message · Esc drops it`)
    asking.t = setTimeout(() => asking?.go(), 2000)
  }
  // B11: a held turn kept or undone, as its card's button: shown a moment first
  function answerHeld(how: 'keep' | 'undo', text: string) {
    phase = 'answer'
    const id = held
    asking = {
      text,
      go: async () => {
        asking = undefined
        phase = 'sending'
        const r = await bridge?.talkAnswer(`alert:${id}`, 0, how)
        phase = 'sent'
        say(r?.error ? `Not ${how === 'keep' ? 'kept' : 'undone'}: ${r.error}` : how === 'keep' ? 'Kept: the turn goes on' : 'Undoing the turn', !!r?.error)
        if (convo && how === 'undo' && !r?.error && convo.held === convo.agent) convo.agent = undefined // an undone turn is never told as finished
        if (convo) convo.held = undefined
        if (convo?.agent && !convo.notes.length) return void (phase = 'agent') // back to the agent it waits on
        after(r?.error ? 4000 : 2000)
      },
    }
    say(`${how === 'keep' ? 'Keep' : 'Undo'} the held turn · in 2 s, ⏎ now · Tab: send it as a message · Esc drops it`)
    asking.t = setTimeout(() => asking?.go(), 2000)
  }
  function answerAsk(t: TalkTab, yes: 'yes' | 'no', text: string, why?: string) {
    const a = t.ask!
    const what = `${a.tool ?? ''}${a.tool && (a.what || a.question) ? ': ' : ''}${(a.what || a.question || '').split('\n')[0]}`.slice(0, 120)
    const mode = spokenMode({ status: 'waiting', ask: a, ...(t.held && { secret: true }) })
    to = t.tab
    show()
    phase = 'answer'
    const word = yes === 'yes' ? 'Yes' : 'No'
    if (mode === 'laki' && convo) return void (say(`${t.name} asks something to answer in Laki: ${what}`, true), after(4000)) // spokenMode keeps it there
    if (mode === 'laki') {
      asking = { text, go: () => void bridge?.talkClose() }
      return say(`${t.name} asks something to answer in Laki: ${what} · Tab: send “${text}” as a message · Esc`, true)
    }
    const opt = yes === 'yes' ? a.options[0] : ((why && denyOf(a)) || a.options.at(-1)!)
    asking = {
      text,
      go: async () => {
        asking = undefined
        phase = 'sending'
        const r = await bridge?.talkAnswer(t.tab, opt.n, opt.label, why)
        phase = 'sent'
        say(r?.error ? `Not answered: ${r.error}` : `Answered ${word}${why ? ', with why' : ''}: ${t.name}${convo ? ' · read out when it finishes' : ''}`, !!r?.error)
        if (convo && !r?.error) return void ((convo.agent = t.tab), (phase = 'agent')) // its finish: main's talk-note
        after(r?.error ? 4000 : 2000)
      },
    }
    // a conversation's: hands-free, the same word said again answers it (anything else drops it and goes on as usual)
    if (convo && mode === 'enter' && !why) return void ((asking.word = yes), say(`Answer ${word} to: ${what} · say “${word.toLowerCase()}” again to answer · Esc ends`), listenNow())
    const auto = mode === 'auto' || (convo && why) // a no said with its reason isn't asked again hands-free
    say(`Answer ${word}${why ? ` (“${why.slice(0, 60)}${why.length > 60 ? '…' : ''}”)` : ''} to: ${what} · ${auto ? 'in a moment, ⏎ now' : '⏎ answers'} · Tab: send it as a message · Esc drops it`)
    if (auto) asking.t = setTimeout(() => asking?.go(), 1500)
  }
  async function send(text: string) {
    if (phase === 'sending' || phase === 'sent') return
    phase = 'sending'
    const name = talkName(list, to, cfg?.projects.find(p => p.id === toProject)?.name, cfg?.bots)
    const r = await bridge?.talkSend(to, text, to && to !== TODO_TO ? undefined : toProject, withSel)
    phase = 'sent'
    if (ear) earcon(r?.error ? 'error' : 'send')
    if (convo && !r?.error) (withSel = false), (selEl.hidden = true) // a conversation's selection goes with its first message only
    if (r?.error) {
      const copied = await navigator.clipboard?.writeText(text).then(() => true, () => false)
      return void (say(`Not sent: ${r.error}${copied ? '. Copied, paste it' : ''}`, true), after(5000))
    }
    if (r?.new && aside && !convo) return void (say(`Started a new task · ${aside}`), after(2500))
    if (r?.new) return convo ? void (say(`Started a new task: ${name}`), after(2000)) : close() // the new task's window has it
    if (r?.kept) return void (say(`Added to ${name}${aside && ` · ${aside}`}`), (undo.hidden = false), after(4000)) // Q5b: a note's line, a Backlog's item; Undo takes it out
    if (r?.bot) return void (say(`${r.queued ? `Queued for ${name}` : `${name} has it`}${aside && ` · ${aside}`}`), after(2500)) // B39: its answer stays in its chat
    if (r?.ai && r.speak) return void ((phase = 'speak'), say(`Asked Laki AI${r.shot ? ' with your screen' : ''}: its answer is read out here · Esc stops${r.noShot ? ` (no screen: ${r.noShot})` : ''}`, !!r.noShot), (waitSpeak = setTimeout(() => (convo ? next() : close()), 120_000))) // a long answer, or one queued behind another: given up on
    if (r?.ai) return void (say(`Asked Laki AI${r.shot ? ' with your screen' : ''}: its answer is on the AI page${r.noShot ? ` (no screen: ${r.noShot})` : ''}`, !!r.noShot), after(r.noShot ? 5000 : 2500))
    say(`${r?.queued ? `In Laki's queue for ${name}: ${r.why ?? 'it goes as this turn ends'}` : r?.steered ? `Delivered: ${name} gets to it later` : `Sent to ${name}`}${convo && to ? ' · read out when it finishes · Esc ends' : ''}${aside && ` · ${aside}`}`)
    undo.hidden = !r?.queued
    if (convo && to) return void ((convo.agent = to), (phase = 'agent')) // an agent's: its finish read out (main's talk-note), then it listens
    after(4000)
  }
}

