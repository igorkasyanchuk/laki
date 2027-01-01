// Cards on screen (ask.html; what's marked important: a workspace's asks and finishes, a timer, a reminder): main's
// panel at the bottom right of the screen, a card each, the newest on top. Each: its title, its words, an Edit's or Write's diff, a button
// per choice, Open, ×; its edge's color by tone (an ask amber, a finish green, a limit red); Close all over two or more.
// Keys once it's clicked: 1-9 the top card's choices, E a command's ? (Laki AI's words for it), Esc its ×.
// A laki alert's words as Markdown (links open in the browser: main's window-open handler), a line break kept as one
// ?window=inbox: the menu bar's Inbox (main's inboxOpen): the same cards under the tray, no ×, then New task… (the
// quick bar with what's typed) and its Today line (what agents cost today, a click: the Usage page); Esc closes it,
// nothing waiting says so. Over them Quiet (Do not disturb: 30m, 1h, End); a finished one's Reply: a line to its agent
// sent from here (Laki's window left as it is), with a mic when Settings › Voice is Cloud; its height follows what's in it.
// Four cards or more: a Filter field (by title and words, kept as the list is drawn again); two safe asks or more (tray.ts
// inboxOf: shared/ask.ts bulkOk): Allow N safe, main checking each again (cards.ts inbox-allow-safe)
import { imgsAsLinks, lineBreaks, markdownHtml } from '../../shared/markdown'
import type { Peek } from '../../shared/tray'
import type { RiskLine } from '../../shared/walk'
import { noAt } from '../../shared/tray'
import { askScope, OPEN_TAB, sayable } from '../../shared/ask'
import { type Heard, heardNotes } from '../../shared/talk'
import { sayWhy, whyKey } from './sayWhy'
import { recordMic, wavB64 } from './voiceRec'
import { setBroadcast } from './broadcast'
import { clock, clockPrefs } from './clock' // the app's hour cycle comes with the cards
type Action = { text: string; label?: string; scope?: string } // scope: a standing permission's choice in full (askScope): its rule drawn whole
type Said = 'loading' | { err: string } | { does: string; outside: boolean; undo: string; cut?: boolean }
type Card = { pic?: string; thumb?: string; progress?: { at: number; label?: string }; note?: true; to?: string; click?: boolean; peek?: Peek; safe?: boolean; reply?: boolean; key: string; tab: string; ask: boolean; tone: 'ask' | 'ok' | 'bad' | 'info' | 'alert'; at: number; title: string; body: string; diff?: string; origin?: string; actions: Action[]; error?: string; explain?: boolean; secret?: string; said?: Said; heard?: { said: string; pick?: string; refuse?: string; none?: boolean } }
type Bridge = {
  ask: {
    onCards(cb: (cards: Card[], colors: Record<string, string>, sum?: Sum, cycle?: string) => void): void
    size(h: number): void
    act(key: string, i: number, say?: string): Promise<void>
    explain(key: string): Promise<void>
    close(key: string): void
    closeAll(): void
    open(key: string, risk?: boolean /* its risk line's file, in Changes (U44) */): void
    pic(key: string): void
    newTask(text: string): void
    usage(): void
    quiet(minutes: number): void
    sharePause(): void
    reply(key: string, text: string): Promise<{ error?: string; queued?: number }>
    voiceText(audio: string, key: string): Promise<Partial<Heard> & { error?: string }>
    allowSafe(): Promise<{ allowed: number; left: number }>
  }
}
type Sum = { today?: string; quiet?: { until: number; open?: boolean }; voice?: boolean; bc?: boolean; share?: string /* B32: what a screen share holds on, in words */ }
const bridge = (window as unknown as { laki?: Bridge }).laki?.ask
const el = (tag: string, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls })
let shown: Card[] = []
// #30: the card the keys go to (↑ ↓ pick it; 1–9, E, R, ⏎ and Esc act on it), by its key so a redraw keeps it; gone or
// none: the top one. Ringed in the accent while there are two or more and the keys come here (the window in front)
let at = ''
let voiceOn = false
const picked = () => shown.find(c => c.key === at) ?? shown[0]
const boxOf = (key: string) => document.querySelector<HTMLElement>(`.card[data-key="${CSS.escape(key)}"]`)
function mark() {
  const k = picked()?.key
  const keys = shown.length > 1 && document.hasFocus()
  for (const b of document.querySelectorAll<HTMLElement>('.card')) b.classList.toggle('sel', keys && b.dataset.key === k)
}
addEventListener('focus', mark)
addEventListener('blur', mark)
const params = new URLSearchParams(location.search)
const inbox = params.get('window') === 'inbox'
if (inbox) document.documentElement.classList.add('inbox', ...(params.has('solid') ? ['solid'] : []))
function newTask() {
  const f = el('form', '', 'new-task') as HTMLFormElement
  const i = Object.assign(el('input') as HTMLInputElement, { placeholder: 'New task…', ariaLabel: 'New task' })
  f.append(i)
  f.onsubmit = e => (e.preventDefault(), bridge?.newTask(i.value))
  return f
}
function todayEl(today: string) {
  const b = el('button', today, 'today') as HTMLButtonElement
  b.type = 'button'
  b.title = 'What agents cost today: the Usage page'
  b.onclick = () => bridge?.usage()
  return b
}
// Quiet: Do not disturb (the daemon's dndSet) for 30 minutes or an hour; on, until when and End
function quietEl(q?: Sum['quiet']) {
  const row = el('div', '', 'quiet')
  const on = !!q && q.until > Date.now()
  const btn = (text: string, m: number, tip: string) => Object.assign(el('button', text, 'q-btn') as HTMLButtonElement, { type: 'button', title: tip, onclick: () => bridge?.quiet(m) })
  row.append(el('span', on ? (q.open ? 'Quiet' : `Quiet until ${clock(q.until)}`) : 'Quiet', `q-label${on ? ' on' : ''}`))
  row.append(...(on ? [btn('End', 0, 'Notifications again')] : [btn('30m', 30, 'No notifications for 30 minutes'), btn('1h', 60, 'No notifications for an hour')]))
  return row
}
// B32: the screen shared: what's on for it (its tip), and the menu bar's Pause Once
function shareEl(on: string) {
  const row = el('div', '', 'quiet')
  const pause = Object.assign(el('button', 'Pause once', 'q-btn') as HTMLButtonElement, { type: 'button', title: `${on} off, for this share only`, onclick: () => bridge?.sharePause() })
  row.append(Object.assign(el('span', 'Screen shared', 'q-label on'), { title: `${on} on while it is` }), pause)
  return row
}
// the Inbox's Filter (four cards or more) and Allow N safe, with what the last one left
let filter = ''
let safeNote = '' // the last Allow N safe's: shown 8 s, the button gone or not
let noteT: ReturnType<typeof setTimeout> | undefined
const FILTER_AT = 4
const matches = (c: Card) => !filter.trim() || `${c.title} ${c.body}`.toLowerCase().includes(filter.trim().toLowerCase())
function filterEl() {
  const i = Object.assign(el('input', '', 'inbox-filter') as HTMLInputElement, { placeholder: 'Filter', ariaLabel: 'Filter', value: filter, type: 'search' })
  i.oninput = () => ((filter = i.value), draw())
  return i
}
function safeEl(n: number) {
  const row = el('div', '', 'safe-row')
  const b = Object.assign(el('button', `Allow ${n} safe`, 'q-btn safe') as HTMLButtonElement, { type: 'button', title: 'Allow the plain permission asks: none risky, none outside its worktree, never an always-allow; each checked again first' })
  b.onclick = () => {
    b.disabled = true
    void bridge?.allowSafe().then(r => ((safeNote = r.left ? `Allowed ${r.allowed}; ${r.left} ask${r.left === 1 ? 's' : ''} something else now` : ''), clearTimeout(noteT), (noteT = setTimeout(() => ((safeNote = ''), draw()), 8000)), draw()), () => (b.disabled = false))
  }
  row.append(...(n >= 2 ? [b] : []), ...(safeNote ? [el('span', safeNote, 'safe-note')] : []))
  return row
}
// a finished one's Reply: the card it's open on, what's typed (kept as the list is drawn again), the mic while it records
let replying = ''
let replyText = ''
let rec: Awaited<ReturnType<typeof recordMic>> | null = null
const recDrop = () => rec && (void rec.stop(false), (rec = null))
addEventListener('blur', recDrop) // the popover hides as it loses the focus: the mic let go
// the reply box's part on screen now: the list may be drawn again while the mic or its writing down is waited for
const onScreen = <T extends Element>(sel: string, was: T) => document.querySelector<T>(`.reply-box ${sel}`) ?? was
function replyEl(c: Card, voice: boolean) {
  const f = el('form', '', 'reply') as HTMLFormElement
  const i = Object.assign(el('input') as HTMLInputElement, { placeholder: 'Reply…', ariaLabel: `Reply to ${c.title}`, value: replyText })
  const note = el('span', '', 'reply-note')
  i.oninput = () => (replyText = i.value)
  f.append(i)
  if (voice) {
    const mic = Object.assign(el('button', '', `mic${rec ? ' rec' : ''}`) as HTMLButtonElement, { type: 'button', title: 'Say it (Settings › Voice: Cloud)', ariaLabel: 'Say it' })
    mic.onclick = async () => {
      if (!rec) {
        try {
          const r = (rec = await recordMic())
          if (!document.hasFocus()) return recDrop() // the popover hid meanwhile (the mic's permission ask): let it go
          void r.ended.then(() => rec === r && document.querySelector<HTMLButtonElement>('.reply .mic')?.click()) // its cap reached: written down
          onScreen('.mic', mic).classList.add('rec')
          onScreen('.reply-note', note).textContent = 'Listening… click to stop'
        } catch {
          onScreen('.reply-note', note).textContent = "Couldn't open the mic"
        }
        return
      }
      const r = rec
      rec = null
      mic.classList.remove('rec')
      note.textContent = 'Writing it down…'
      const audio = await r.stop(true)
      const w = audio ? await bridge?.voiceText(await wavB64(audio), c.key) : { error: 'Nothing heard', text: undefined }
      const [box, said] = [onScreen('input', i), onScreen('.reply-note', note)]
      said.textContent = w?.error ?? heardNotes(w).join('. ')
      if (w?.text) (box.value = replyText = `${box.value.trim()} ${w.text}`.trim()), box.focus()
    }
    f.append(mic)
  }
  f.onsubmit = e => {
    e.preventDefault()
    if (!i.value.trim() || i.disabled) return
    i.disabled = true
    void bridge?.reply(c.key, i.value).then(r => {
      i.disabled = false
      if (r.error) return void (note.textContent = r.error)
      replying = replyText = ''
      f.replaceChildren(el('span', r.queued ? 'Queued' : 'Sent', 'reply-note'))
    })
  }
  const box = el('div', '', 'reply-box')
  box.append(f, note)
  return box
}
const seen = new Set<string>() // cards already drawn (key and time): only a new one slides in
const id = (c: Card) => `${c.key}@${c.at}`

function diffEl(diff: string) {
  const pre = el('pre', '', 'diff')
  pre.append(...diff.split('\n').map(l => el('div', l || ' ', l[0] === '+' ? 'a' : l[0] === '-' ? 'd' : l[0] === '…' ? 'm' : '')))
  return pre
}
// a finished turn's files (the Inbox's Reply cards): its sum, a click shows the files; open ones stay open on a redraw
const folds = new Set<string>()
// Peek (a finished one's button): its last answer in a line and its top files, under it, as text; the panel takes no
// focus for it (Open tab brings Laki up); open ones stay open on a redraw
const peeks = new Set<string>()
function peekEl(p: Peek) {
  const box = el('div', '', 'peek')
  if (p.summary) box.append(el('div', p.summary, 'peek-said'))
  for (const f of p.files) {
    const row = el('div', '', 'peek-file')
    row.append(el('span', f.path, 'peek-path'), el('span', `+${f.add}`, 'a'), el('span', `−${f.del}`, 'd'))
    box.append(row)
  }
  return box
}
// B1: its turn's riskiest changed line, why it's one before it (masked and cut by the daemon): text, never HTML
function riskEl(r: RiskLine, key: string) {
  const row = el('button', '', 'risk') as HTMLButtonElement
  row.type = 'button'
  row.title = `Open ${r.file} in Changes: read it with care (${r.reason})`
  row.onclick = e => (e.stopPropagation(), bridge?.open(key, true))
  row.append(el('span', r.reason, 'risk-tag'), el('code', r.line))
  return row
}
function filesEl(c: Card, diff: string) {
  const [sum, ...rest] = diff.split('\n')
  const d = el('details', '', 'files') as HTMLDetailsElement
  d.open = folds.has(c.key)
  d.ontoggle = () => (d.open ? folds.add(c.key) : folds.delete(c.key), bridge?.size(document.body.scrollHeight)) // an attribute: the MutationObserver below doesn't see it
  d.append(el('summary', sum), ...(rest.length ? [diffEl(rest.join('\n'))] : []))
  return d
}

// a standing permission's choice: its words, then the rule it grants on a line of its own, whole (scrolls past 4
// lines), a broad one in the warning color with what it covers in words
function scoped(b: HTMLElement, text?: string, agent?: string) {
  const s = text ? askScope(text, agent) : null
  if (!s || !text) return
  b.replaceChildren(el('span', s.label, 'choice-label'), el('span', s.rule, 'choice-rule'), ...(s.plain ? [el('span', s.plain, 'choice-plain')] : []))
  b.classList.add('choice')
  if (s.broad) b.dataset.scope = 'broad'
  b.title = text
  b.setAttribute('aria-label', text)
}

// a command ask's ? (E): Laki AI's words for what it will do (main's ask-explain), under the command; it answers nothing
function explainEl(c: Card) {
  const row = el('div', '', 'explain')
  const s = c.said
  if (!s || (typeof s === 'object' && 'err' in s)) {
    const b = el('button', '?', 'q')
    b.title = 'What will this do? Laki AI says it in a line (E)'
    b.setAttribute('aria-label', 'What will this do?')
    b.onclick = () => void bridge?.explain(c.key)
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
  return row
}

// a finished one's Reply (its button, or R on the picked card): its box under it, the words' field focused
function replyTo(c: Card) {
  if (replying !== c.key) (replying = c.key), (replyText = ''), recDrop()
  boxOf(c.key)?.replaceWith(cardEl(c, voiceOn))
  mark()
  document.querySelector<HTMLInputElement>('.reply input')?.focus()
}

// U57: a laki alert's picture, small (a click: the whole one in Laki's window, the card still waiting), and how far it is
function picEl(c: Card) {
  const b = el('button', c.thumb ? '' : c.pic, 'pic') as HTMLButtonElement
  b.type = 'button'
  b.title = `${c.pic}: open it in Laki`
  if (c.thumb) b.append(Object.assign(document.createElement('img'), { src: c.thumb, alt: c.pic, onload: () => bridge?.size(document.body.scrollHeight) }))
  b.onclick = () => bridge?.pic(c.key)
  return b
}
function progressEl(p: { at: number; label?: string }) {
  const row = el('div', '', 'progress')
  const bar = el('div', '', 'bar')
  bar.setAttribute('role', 'progressbar')
  bar.setAttribute('aria-valuenow', String(p.at))
  bar.setAttribute('aria-label', p.label ?? 'Progress')
  const fill = el('i')
  fill.style.width = `${p.at}%`
  bar.append(fill)
  row.append(...(p.label ? [el('span', p.label, 'progress-said')] : []), el('span', `${p.at}%`, 'progress-at'), bar)
  return row
}

function cardEl(c: Card, voice = false) {
  const box = el('div', '', `card ${c.tone}${seen.has(id(c)) ? '' : ' new'}`)
  box.dataset.key = c.key
  const x = el('button', '×', 'x')
  x.title = 'Close (Esc)'
  x.onclick = () => bridge?.close(c.key)
  const head = el('div', '', 'head')
  head.append(el('span', '', 'dot'), el('span', c.title, 'title'))
  head.title = c.title
  if (!inbox) box.append(x)
  if (c.tone === 'alert') box.append(el('div', c.origin ?? 'message from an agent or a script', 'origin')) // S10: the daemon's words, first: it's a message, not Laki asking
  box.append(head)
  // a laki alert's words as Markdown (markdownHtml escapes every word); any other card's as written: an ask's command
  // next to its Allow must read as it runs (no * or backslash taken as formatting)
  if (c.body) box.append(c.key.startsWith('alert:') ? Object.assign(el('div', '', 'what md'), { innerHTML: imgsAsLinks(markdownHtml(lineBreaks(c.body))) }) : el('pre', c.body, 'what'))
  if (c.pic) box.append(picEl(c))
  if (c.progress) box.append(progressEl(c.progress))
  if (c.explain) box.append(explainEl(c))
  if (c.peek?.risk) box.append(riskEl(c.peek.risk, c.key))
  if (c.peek && peeks.has(c.key)) box.append(peekEl(c.peek))
  else if (c.diff) box.append(c.reply ? filesEl(c, c.diff) : diffEl(c.diff))
  // Answer cards: what the talk key heard for it: the choice it answers in 2 s (main's HEARD_MS; the pill's any key
  // stops it), or why it won't (click to answer)
  const h = c.heard
  if (h) box.append(el('div', h.pick ? `Heard “${h.said}”: ${h.pick}` : h.refuse ? `Heard “${h.said}”: click to answer (${h.refuse})` : `Heard “${h.said}”: not one of its choices`, `heard${h.pick ? ' go' : ''}`))
  if (c.secret) box.append(el('div', c.secret, 'secret')) // X1: over its choices
  if (c.actions.length) {
    const opts = el('div', '', 'opts')
    c.actions.forEach((a, i) => {
      const b = el('button', a.text, `opt${i || c.tone === 'alert' ? '' : ' first'}`) as HTMLButtonElement // an alert's choices are all alike
      b.title = a.text
      scoped(b, a.scope)
      if (c.secret && !sayable(a.label ?? a.text)) b.dataset.risk = 'secret'
      const go = (say?: string) => {
        for (const o of opts.querySelectorAll('button')) o.disabled = true
        bridge?.act(c.key, i, say).finally(() => opts.querySelectorAll('button').forEach(o => (o.disabled = false)))
      }
      b.onclick = () => go()
      opts.append(b)
      const fit = () => bridge?.size(document.body.scrollHeight)
      if (c.note) sayWhy(b, opts, `${c.key}\n${a.text}`, go, fit, { tip: 'With a note: your words go with it', label: `${a.text}, with a note`, hint: 'A note with it (optional)', go: 'Send', max: 500 })
      else if (i === noAt(c)) sayWhy(b, opts, `${c.key}\n${c.body}`, go, fit)
    })
    box.append(opts)
  }
  const foot = el('div', '', 'foot')
  const waits = c.tone === 'ask'
  foot.append(el('span', c.error ?? (waits ? (c.actions.length ? 'Waiting for you' : `Waiting for you: ${c.tab ? 'its tab' : 'Laki'} has the choices`) : clock(c.at)), c.error ? 'err' : ''))
  const open = el('button', c.tab ? OPEN_TAB : c.to ? (c.to.startsWith('laki://bots/') ? 'Open its chat' : 'Open its run') : 'Open Laki', 'open')
  open.onclick = () => bridge?.open(c.key)
  if (inbox && c.peek) {
    const p = el('button', peeks.has(c.key) ? 'Less' : 'Peek', 'open')
    p.title = 'Its last answer and the files it changed, here'
    p.onclick = () => (peeks.has(c.key) ? peeks.delete(c.key) : peeks.add(c.key), boxOf(c.key)?.replaceWith(cardEl(c, voiceOn)), mark())
    foot.append(p)
  }
  if (inbox && c.reply && replying !== c.key) {
    const r = el('button', 'Reply', 'open')
    r.title = 'Reply (R)'
    r.onclick = () => replyTo(c)
    foot.append(r)
  }
  if (!c.actions.some(a => a.text === OPEN_TAB)) foot.append(open) // one of its choices does it
  box.append(foot)
  if (inbox && c.reply && replying === c.key) box.append(replyEl(c, voice))
  return box
}

let all: Card[] = []
let sumNow: Sum | undefined
bridge?.onCards((cards, colors, sum, cycle) => {
  clockPrefs({ sys: cycle }) // Settings › Time, else the Mac's (App.tsx' floats)
  for (const [k, v] of Object.entries(colors ?? {})) if (/^[a-z]+$/.test(k) && typeof v === 'string') document.documentElement.style.setProperty(`--${k}`, v)
  // T25: a light theme's cards lifted as light-mode floats are (ask.html [data-light]: a hairline and two soft drops)
  ;(hex => hex && document.documentElement.toggleAttribute('data-light', (n => 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150)(parseInt(hex, 16))))(/^#([0-9a-f]{6})$/i.exec(String(colors?.bg ?? ''))?.[1])
  ;[all, sumNow] = [cards, sum]
  setBroadcast(sum?.bc === true) // before it's drawn: a secret never shows first
  draw()
})
function draw() {
  const [cards, sum] = [all, sumNow]
  if (!bridge) return
  const filtering = inbox && cards.length >= FILTER_AT
  if (!filtering) filter = ''
  shown = filtering ? cards.filter(matches) : cards
  const safe = inbox ? cards.filter(c => c.ask && c.safe).length : 0
  voiceOn = !!sum?.voice
  const closeAll = el('div', '', 'all')
  const shut = el('button', `Close all ${cards.length}`, 'open')
  shut.onclick = () => bridge.closeAll()
  closeAll.append(shut)
  const typing = document.activeElement?.closest('.reply') // a reply being typed: its focus kept as the list is drawn again
  const finding = document.activeElement?.classList.contains('inbox-filter') // the filter's too
  if (!cards.some(c => c.key === replying && c.reply)) (replying = replyText = ''), recDrop() // it's at work again, or gone
  const empty = cards.length ? (shown.length ? [] : [el('div', `None matches “${filter.trim()}”`, 'empty')]) : [el('div', 'Nothing waits on you', 'empty')]
  document.body.replaceChildren(...(inbox ? [...(sum?.share ? [shareEl(sum.share)] : []), quietEl(sum?.quiet), ...(safe >= 2 || safeNote ? [safeEl(safe)] : []), ...(filtering ? [filterEl()] : [])] : []), ...(cards.length > 1 && !inbox ? [closeAll] : []), ...shown.map(c => cardEl(c, !!sum?.voice)), ...(inbox ? [...empty, newTask(), ...(sum?.today ? [todayEl(sum.today)] : [])] : []))
  if (typing) document.querySelector<HTMLInputElement>('.reply input')?.focus()
  if (finding) (i => i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)))(document.querySelector<HTMLInputElement>('.inbox-filter'))
  mark()
  const now = new Set(cards.map(id))
  for (const c of now) seen.add(c)
  for (const t of seen) if (!now.has(t)) seen.delete(t)
  bridge.size(document.body.scrollHeight) // now: a hidden window gets no animation frames
}
// a Reply opened, a note under it: the popover fits (a ResizeObserver wouldn't see it: the body is as tall as the window)
if (inbox) new MutationObserver(() => bridge?.size(document.body.scrollHeight)).observe(document.body, { childList: true, subtree: true, characterData: true })

addEventListener('keydown', e => {
  if (inbox && e.key === 'Escape') return bridge?.closeAll()
  if (e.target instanceof HTMLInputElement) return // New task…'s words
  const top = picked()
  if (!top || !bridge || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const n = shown.indexOf(top) + (e.key === 'ArrowDown' ? 1 : -1)
    at = shown[Math.max(0, Math.min(shown.length - 1, n))].key
    mark()
    return boxOf(at)?.scrollIntoView({ block: 'nearest' })
  }
  if (e.key === 'Escape') return bridge.close(top.key)
  if (e.key === 'Enter' && !(e.target instanceof Element && e.target.closest('a, button, select, textarea'))) return bridge.open(top.key) // a focused button's or link's ⏎ is its own
  if ((e.key === 'e' || e.key === 'E') && top.explain) return void bridge.explain(top.key)
  if ((e.key === 'r' || e.key === 'R') && inbox && top.reply) return void (e.preventDefault(), replyTo(top)) // its R not typed in the field
  if (whyKey(boxOf(top.key), e)) return
  const i = Number(e.key) - 1
  if (i >= 0 && i < top.actions.length && !top.click) boxOf(top.key)?.querySelectorAll<HTMLButtonElement>('button.opt')[i]?.click()
})
