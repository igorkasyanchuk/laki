// Broadcast mode (settings.broadcast: ⌘K, the menu bar, Settings › Notifications; on by itself as a share starts with
// While sharing the screen): what this window draws of secrets and private details (shared/secrets.ts privateSpans) is
// covered, the text itself as it was: Copy, the agent, files and logs get the real words. Text on the page: a CSS
// highlight over each span (::highlight(laki-broadcast), nothing in the DOM changed); a text box with one in it (the
// prompt as you type): a copy of its text over it (.bc-mirror, highlighted the same), its own letters see-through;
// [data-private] (remote access's link and code): blurred whole. A terminal draws on a canvas: termBc.ts covers it (U68)
import { privateSpans, spansAcross } from '../../shared/secrets'
import './broadcast.css'

const NAME = 'laki-broadcast'
const QUICK = /@|\d\.\d|[0-9a-f]:[0-9a-f]|\/(?:Users|home)\/|[\w-]{16}|BEGIN|[=:]\s*\S/i // a cheap first look: a span needs one of these
const BOXES = 'textarea, input:not([type]), input[type=text], input[type=search], input[type=url], input[type=email]'
let on = false
let obs: MutationObserver | undefined
let due = 0
const mirrors = new Map<HTMLTextAreaElement | HTMLInputElement, HTMLDivElement>()

export const broadcastOn = () => on
const heard = new Set<() => void>() // U68: the terminals (termBc.ts), told as it turns on or off
export const onBroadcast = (f: () => void) => (heard.add(f), () => void heard.delete(f))
export function setBroadcast(v: boolean) {
  if (v === on || typeof CSS === 'undefined' || !CSS.highlights) return
  on = v
  heard.forEach(f => f())
  document.documentElement.classList.toggle('broadcast', v)
  if (v) {
    obs = new MutationObserver(soon)
    obs.observe(document.body, { subtree: true, childList: true, characterData: true })
    for (const ev of ['input', 'scroll', 'resize', 'focusin']) window.addEventListener(ev, soon, true)
    soon()
  } else {
    obs?.disconnect()
    clearTimeout(due), (due = 0)
    for (const ev of ['input', 'scroll', 'resize', 'focusin']) window.removeEventListener(ev, soon, true)
    CSS.highlights.delete(NAME)
    for (const [box, m] of mirrors) box.classList.remove('bc-see-through'), m.remove()
    mirrors.clear()
  }
}
// at most every 120 ms (a streaming answer changes the page each frame), and again while a copy is up (a box's value
// set by the app, its text sent: no DOM change says so)
let last = 0
function soon() {
  if (due) return
  const wait = Math.max(0, 120 - (performance.now() - last))
  due = window.setTimeout(() => requestAnimationFrame(() => ((due = 0), (last = performance.now()), on && paint())), wait)
}

// R72: a line's text nodes together (highlighted code: password, ": " and its value each a token), by the nearest
// ancestor that isn't an inline element; a group of one, or past 400 nodes, each node alone as before
const INLINE = new Set(['SPAN', 'A', 'B', 'I', 'EM', 'STRONG', 'CODE', 'MARK', 'SMALL', 'SUB', 'SUP', 'U', 'S', 'DEL', 'INS', 'KBD', 'SAMP', 'VAR', 'ABBR', 'CITE', 'Q', 'TIME', 'LABEL', 'FONT', 'BDI', 'BDO', 'WBR'])
const lineOf = (el: Element | null) => {
  while (el && INLINE.has(el.tagName)) el = el.parentElement
  return el
}
function each(n: Text, ranges: Range[]) {
  const text = n.nodeValue ?? ''
  if (text.length < 5 || !QUICK.test(text)) return
  for (const s of privateSpans(text)) {
    const r = new Range()
    r.setStart(n, s.start)
    r.setEnd(n, s.end)
    ranges.push(r)
  }
}
function group(nodes: Text[], ranges: Range[]) {
  if (nodes.length === 1 || nodes.length > 400) return nodes.forEach(n => each(n, ranges))
  const parts = nodes.map(n => n.nodeValue ?? '')
  const joined = parts.join('')
  if (joined.length < 5 || !QUICK.test(joined)) return
  for (const pieces of spansAcross(parts)) {
    const a = pieces[0], z = pieces.at(-1)
    if (!a || !z) continue
    const r = new Range()
    r.setStart(nodes[a.part], a.start)
    r.setEnd(nodes[z.part], z.end)
    ranges.push(r)
  }
}

function paint() {
  boxes()
  const ranges: Range[] = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let nodes: Text[] = []
  let line: Element | null = null
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    if (!n.nodeValue?.trim() || n.parentElement?.closest('script, style, textarea, .xterm')) continue // blank: nothing to cover, \s* in the patterns joins past it
    const l = lineOf(n.parentElement)
    if (l !== line && nodes.length) group(nodes, ranges), (nodes = [])
    line = l
    nodes.push(n)
  }
  if (nodes.length) group(nodes, ranges)
  CSS.highlights.set(NAME, new Highlight(...ranges))
  if (mirrors.size) setTimeout(soon, 400)
}

// a text box with a span in it: its text again, over it, in its place and its look; its own letters see-through (the caret
// stays). Above whatever holds it (its ancestors' z-index), on the page's body: never inside React's own nodes
const COPY = ['font', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textAlign', 'textIndent', 'textTransform', 'tabSize', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'boxSizing', 'direction'] as const
function boxes() {
  const live = new Set<HTMLTextAreaElement | HTMLInputElement>()
  for (const box of document.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>(BOXES)) {
    const r = box.getBoundingClientRect()
    if (!r.width || !r.height || !box.value || !QUICK.test(box.value) || !privateSpans(box.value).length) continue
    live.add(box)
    let m = mirrors.get(box)
    if (!m) {
      m = document.createElement('div')
      m.className = 'bc-mirror'
      m.setAttribute('aria-hidden', 'true')
      m.dataset.color = getComputedStyle(box).color // its own, before its letters go see-through
      document.body.append(m)
      mirrors.set(box, m)
      box.classList.add('bc-see-through')
    }
    box.classList.add('bc-see-through') // again: a render of the app's that set its className took it off
    const cs = getComputedStyle(box)
    for (const k of COPY) m.style[k] = cs[k]
    // over whatever holds it (its ancestors' z-index), cut to what its scrolling ancestors show of it
    let z = 0
    const v = { t: r.top, l: r.left, b: r.bottom, r: r.right }
    for (let a: Element | null = box.parentElement; a; a = a.parentElement) {
      const st = getComputedStyle(a)
      z = Math.max(z, Number(st.zIndex) || 0)
      if (st.overflow !== 'visible') (c => Object.assign(v, { t: Math.max(v.t, c.top), l: Math.max(v.l, c.left), b: Math.min(v.b, c.bottom), r: Math.min(v.r, c.right) }))(a.getBoundingClientRect())
    }
    const bar = Math.max(0, box.offsetWidth - box.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth)) // R164: a scrolled box's scrollbar takes room from its text: the copy wraps as it does, or the caret sits off its letters
    const clip = `inset(${v.t - r.top}px ${Math.max(0, r.right - bar - v.r)}px ${r.bottom - v.b}px ${v.l - r.left}px)`
    Object.assign(m.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width - bar}px`, height: `${r.height}px`, zIndex: String(z + 1), color: m.dataset.color ?? '', whiteSpace: box instanceof HTMLTextAreaElement ? 'pre-wrap' : 'pre', clipPath: clip, display: v.b > v.t && v.r > v.l ? '' : 'none' })
    const text = box.value + (box.value.endsWith('\n') ? '​' : '') // a last empty line keeps its height
    if (m.textContent !== text) m.textContent = text
    m.scrollTop = box.scrollTop
    m.scrollLeft = box.scrollLeft
  }
  for (const [box, m] of mirrors) if (!live.has(box)) box.classList.remove('bc-see-through'), m.remove(), mirrors.delete(box)
}
