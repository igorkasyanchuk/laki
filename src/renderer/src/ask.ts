// Cards on screen (ask.html; what's marked important: a workspace's asks and finishes, a timer, a reminder): main's
// panel at the bottom right of the screen, a card each, the newest on top. Each: its title, its words, an Edit's or Write's diff, a button
// per choice, Open, ×; its edge's color by tone (an ask amber, a finish green, a limit red); Close all over two or more.
// Keys once it's clicked: 1-9 the top card's choices, E a command's ? (Laki AI's words for it), Esc its ×.
// A laki alert's words as Markdown (links open in the browser: main's window-open handler), a line break kept as one
// ?window=inbox: the menu bar's Inbox (main's inboxOpen): the same cards under the tray, no ×, then New task… (the
// quick bar with what's typed) and its Today line (what agents cost today, a click: the Usage page); Esc closes it,
// nothing waiting says so
import { imgsAsLinks, lineBreaks, markdownHtml } from '../../shared/markdown'
import { askScope } from '../../shared/ask'
type Action = { text: string; scope?: string } // scope: a standing permission's choice in full (askScope): its rule drawn whole
type Said = 'loading' | { err: string } | { does: string; outside: boolean; undo: string; cut?: boolean }
type Card = { key: string; tab: string; ask: boolean; tone: 'ask' | 'ok' | 'bad' | 'info' | 'alert'; at: number; title: string; body: string; diff?: string; origin?: string; actions: Action[]; error?: string; explain?: boolean; said?: Said; heard?: { said: string; pick?: string; refuse?: string; none?: boolean } }
type Bridge = {
  ask: {
    onCards(cb: (cards: Card[], colors: Record<string, string>, sum?: { today: string }) => void): void
    size(h: number): void
    act(key: string, i: number): Promise<void>
    explain(key: string): Promise<void>
    close(key: string): void
    closeAll(): void
    open(key: string): void
    newTask(text: string): void
    usage(): void
  }
}
const bridge = (window as unknown as { laki?: Bridge }).laki?.ask
const el = (tag: string, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls })
let shown: Card[] = []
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
const seen = new Set<string>() // cards already drawn (key and time): only a new one slides in
const id = (c: Card) => `${c.key}@${c.at}`
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

function diffEl(diff: string) {
  const pre = el('pre', '', 'diff')
  pre.append(...diff.split('\n').map(l => el('div', l || ' ', l[0] === '+' ? 'a' : l[0] === '-' ? 'd' : l[0] === '…' ? 'm' : '')))
  return pre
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

function cardEl(c: Card) {
  const box = el('div', '', `card ${c.tone}${seen.has(id(c)) ? '' : ' new'}`)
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
  if (c.explain) box.append(explainEl(c))
  if (c.diff) box.append(diffEl(c.diff))
  // Answer cards: what the talk key heard for it: the choice it answers in 2 s (main's HEARD_MS; the pill's any key
  // stops it), or why it won't (click to answer)
  const h = c.heard
  if (h) box.append(el('div', h.pick ? `Heard “${h.said}”: ${h.pick}` : h.refuse ? `Heard “${h.said}”: click to answer (${h.refuse})` : `Heard “${h.said}”: not one of its choices`, `heard${h.pick ? ' go' : ''}`))
  if (c.actions.length) {
    const opts = el('div', '', 'opts')
    c.actions.forEach((a, i) => {
      const b = el('button', a.text, `opt${i || c.tone === 'alert' ? '' : ' first'}`) as HTMLButtonElement // an alert's choices are all alike
      b.title = a.text
      scoped(b, a.scope)
      b.onclick = () => {
        for (const o of opts.querySelectorAll('button')) o.disabled = true
        bridge?.act(c.key, i).finally(() => opts.querySelectorAll('button').forEach(o => (o.disabled = false)))
      }
      opts.append(b)
    })
    box.append(opts)
  }
  const foot = el('div', '', 'foot')
  const waits = c.tone === 'ask'
  foot.append(el('span', c.error ?? (waits ? (c.actions.length ? 'Waiting for you' : `Waiting for you: ${c.tab ? 'its tab' : 'Laki'} has the choices`) : time(c.at)), c.error ? 'err' : ''))
  const open = el('button', c.tab ? 'Open tab' : 'Open Laki', 'open')
  open.onclick = () => bridge?.open(c.key)
  foot.append(open)
  box.append(foot)
  return box
}

bridge?.onCards((cards, colors, sum) => {
  for (const [k, v] of Object.entries(colors ?? {})) if (/^[a-z]+$/.test(k) && typeof v === 'string') document.documentElement.style.setProperty(`--${k}`, v)
  shown = cards
  const all = el('div', '', 'all')
  const shut = el('button', `Close all ${cards.length}`, 'open')
  shut.onclick = () => bridge.closeAll()
  all.append(shut)
  document.body.replaceChildren(...(cards.length > 1 && !inbox ? [all] : []), ...cards.map(cardEl), ...(inbox ? [...(cards.length ? [] : [el('div', 'Nothing waits on you', 'empty')]), newTask(), ...(sum?.today ? [todayEl(sum.today)] : [])] : []))
  const now = new Set(cards.map(id))
  for (const c of now) seen.add(c)
  for (const t of seen) if (!now.has(t)) seen.delete(t)
  bridge.size(document.body.scrollHeight) // now: a hidden window gets no animation frames
})

addEventListener('keydown', e => {
  if (inbox && e.key === 'Escape') return bridge?.closeAll()
  if (e.target instanceof HTMLInputElement) return // New task…'s words
  const top = shown[0]
  if (!top || !bridge) return
  if (e.key === 'Escape') return bridge.close(top.key)
  if ((e.key === 'e' || e.key === 'E') && top.explain) return void bridge.explain(top.key)
  const i = Number(e.key) - 1
  if (i >= 0 && i < top.actions.length) document.querySelector('.card')?.querySelectorAll<HTMLButtonElement>('button.opt')[i]?.click()
})
