// Widgets' templates (daemon/widgets.ts renders them, the CLI and tests too): HTML with {{…}} filled from the widget's
// stored JSON. {{a.b}} (escaped; a list's .length), {{#each a}}…{{else}}…{{/each}} (inside: the item's fields, this,
// @index), {{#if a}}…{{else}}…{{/if}}, {{#unless a}}…{{/unless}} (an empty list is false), and helpers: {{date a}},
// {{ago a}}, {{spark a}} (a line chart of numbers, as SVG), {{num a}} (1.2k), {{pct a}} (42%), {{bytes a}} (1.5 KB),
// {{dur a}} (ms as 2m 3s), {{upper a}}, {{lower a}}. No other code runs: the app shows the result as HTML.

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = (v: unknown) => (v === undefined || v === null ? '' : String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/[&<>"']/g, c => ESC[c]))

type Node = string | { tag: string; arg: string; body: Node[]; alt: Node[] } | { get: string }
const BLOCKS = new Set(['each', 'if', 'unless'])

// parsed once: the UI kit fills the same props for every row
const parsed = new Map<string, Node[]>()
function parseOnce(src: string): Node[] {
  let n = parsed.get(src)
  if (!n) {
    if (parsed.size > 2000) parsed.clear() // ponytail: the whole cache goes past 2000 templates, an LRU if that ever shows
    parsed.set(src, (n = parse(src)))
  }
  return n
}

function parse(src: string): Node[] {
  const root: Node[] = []
  const stack: { tag: string; body: Node[]; alt: Node[]; inAlt: boolean; node: Node }[] = []
  const into = () => (stack.length ? (stack.at(-1)!.inAlt ? stack.at(-1)!.alt : stack.at(-1)!.body) : root)
  const re = /\{\{\s*([#/]?)([^{}]*?)\s*\}\}/g
  let last = 0
  for (let m; (m = re.exec(src)); last = re.lastIndex) {
    if (m.index > last) into().push(src.slice(last, m.index))
    const [, mark, inner] = m
    const [tag, ...rest] = inner.split(/\s+/)
    if (mark === '#' && !BLOCKS.has(tag)) throw new Error(`no block {{#${tag}}}: each, if or unless`)
    if (mark === '#') {
      const node = { tag, arg: rest.join(' '), body: [] as Node[], alt: [] as Node[] }
      into().push(node)
      stack.push({ tag, body: node.body, alt: node.alt, inAlt: false, node })
    } else if (mark === '/') {
      if (stack.at(-1)?.tag !== tag) throw new Error(`{{/${tag}}} doesn't close ${stack.length ? `{{#${stack.at(-1)!.tag}}}` : 'anything'}`)
      stack.pop()
    } else if (!mark && inner === 'else' && stack.length) stack.at(-1)!.inAlt = true
    else into().push({ get: inner })
  }
  if (last < src.length) into().push(src.slice(last))
  if (stack.length) throw new Error(`{{#${stack.at(-1)!.tag}}} isn't closed`)
  return root
}

// F131: a name on a list of objects is that field of each ({{spark history.open}}); none of them has it: nothing, as ever
const columnOf = (v: unknown, k: string) => (Array.isArray(v) && v.some(x => x !== null && typeof x === 'object' && Object.hasOwn(x, k)) ? v.map(x => (x !== null && typeof x === 'object' && Object.hasOwn(x, k) ? (x as Record<string, unknown>)[k] : undefined)) : undefined)

// a dotted path, looked up in the innermost scope that has its first part
function lookup(scopes: Record<string, unknown>[], path: string): unknown {
  if (path === 'this') return scopes[0].this
  const [head, ...rest] = path.split('.')
  const scope = scopes.find(s => s && typeof s === 'object' && Object.hasOwn(s, head))
  let v: unknown = scope?.[head]
  for (const k of rest) v = v !== null && v !== undefined && (Object.hasOwn(Object(v), k) || (k === 'length' && Array.isArray(v))) ? Object(v)[k] : columnOf(v, k)
  return v
}

// a prop the UI kit reads as a path (each, items, a chart's values): looked up raw, {{braces}} or not; anything else
// (a list written in widget.json) is itself
export const valueAt = (path: unknown, scopes: Record<string, unknown>[]) => (typeof path === 'string' ? lookup(scopes, path.trim().replace(/^\{\{\s*([^{}]*?)\s*\}\}$/, '$1')) : path)

export const truthy = (v: unknown) => (Array.isArray(v) ? v.length > 0 : !!v)

export const date = (v: unknown) => {
  const d = new Date(v as string)
  return isNaN(+d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
export function ago(v: unknown, now = Date.now()) {
  const t = +new Date(v as string)
  if (isNaN(t)) return ''
  const s = Math.max(0, (now - t) / 1000)
  const [n, unit] = s < 60 ? [0, ''] : s < 3600 ? [s / 60, 'minute'] : s < 86400 ? [s / 3600, 'hour'] : s < 86400 * 30 ? [s / 86400, 'day'] : s < 86400 * 365 ? [s / 86400 / 30, 'month'] : [s / 86400 / 365, 'year']
  return unit ? `${Math.floor(n)} ${unit}${Math.floor(n) === 1 ? '' : 's'} ago` : 'just now'
}
// how long, to the minute (a countdown's)
export const howLong = (ms: number) => (m => (d => (d ? `${d}d ${Math.floor((m % 1440) / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : m ? `${m}m` : 'under a minute'))(Math.floor(m / 1440)))(Math.floor(ms / 60_000))
// numbers (or objects' .value) as a line across a 100×30 box, stretched to the width it's given
export function spark(v: unknown) {
  const ns = (Array.isArray(v) ? v : []).map(x => Number(x && typeof x === 'object' ? ('value' in x ? x.value : undefined) : x)).filter(Number.isFinite)
  if (!ns.length) return ''
  const lo = Math.min(...ns)
  const span = Math.max(...ns) - lo || 1
  const pts = ns.map((n, i) => `${ns.length === 1 ? 50 : ((i / (ns.length - 1)) * 100).toFixed(1)},${(28 - ((n - lo) / span) * 26).toFixed(1)}`).join(' ')
  return `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" width="100%" height="30"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`
}
const trim1 = (n: number) => n.toFixed(1).replace(/\.0$/, '')
const isNum = (v: unknown) => v !== null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v))
// 1234 → 1.2k, 1500000 → 1.5M
export const num = (v: unknown) => {
  if (!isNum(v)) return ''
  const n = Number(v)
  const a = Math.abs(n)
  return a >= 1e9 ? `${trim1(n / 1e9)}B` : a >= 1e6 ? `${trim1(n / 1e6)}M` : a >= 1e3 ? `${trim1(n / 1e3)}k` : String(Math.round(n * 100) / 100)
}
// 0.42 or 42 → 42% (a fraction up to 1, else a percentage already)
export const pct = (v: unknown) => {
  if (!isNum(v)) return ''
  const n = Math.abs(Number(v)) <= 1 ? Number(v) * 100 : Number(v)
  return `${Math.abs(n) < 10 && !Number.isInteger(n) ? trim1(n) : Math.round(n)}%`
}
export const bytes = (v: unknown) => {
  if (!isNum(v)) return ''
  let n = Number(v)
  let u = 0
  while (Math.abs(n) >= 1024 && u < 4) (n /= 1024), u++
  return u ? `${trim1(n)} ${['B', 'KB', 'MB', 'GB', 'TB'][u]}` : `${n} B`
}
// ms → 450 ms, 45s, 2m 3s, 1h 2m, 3d 4h
export const dur = (v: unknown) => {
  if (!isNum(v)) return ''
  const ms = Math.abs(Number(v))
  if (ms < 1000) return `${Math.round(ms)} ms`
  const s = Math.round(ms / 1000)
  const [d, h, m] = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60)]
  return d ? `${d}d${h ? ` ${h}h` : ''}` : h ? `${h}h${m ? ` ${m}m` : ''}` : m ? `${m}m${s % 60 ? ` ${s % 60}s` : ''}` : `${s}s`
}
// plain text, escaped where it goes into HTML; spark is SVG (nothing in plain text)
const HELPERS: Record<string, (v: unknown) => string> = { date, ago: v => ago(v), num, pct, bytes, dur, upper: v => (v == null ? '' : String(v).toUpperCase()), lower: v => (v == null ? '' : String(v).toLowerCase()), spark }
const plainOf = (v: unknown) => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))

// text: plain text (the UI kit's props, escaped by it), not HTML
function run(nodes: Node[], scopes: Record<string, unknown>[], text = false): string {
  let out = ''
  for (const n of nodes) {
    if (typeof n === 'string') out += n
    else if ('get' in n) {
      const [a, b] = n.get.split(/\s+/)
      if (b !== undefined && Object.hasOwn(HELPERS, a)) out += a === 'spark' ? (text ? '' : spark(lookup(scopes, b))) : text ? HELPERS[a](lookup(scopes, b)) : esc(HELPERS[a](lookup(scopes, b)))
      else out += text ? plainOf(lookup(scopes, n.get)) : esc(lookup(scopes, n.get))
    } else {
      const v = lookup(scopes, n.arg)
      if (n.tag === 'each') {
        const list = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []
        out += list.length ? list.map((item, i) => run(n.body, [{ ...(item && typeof item === 'object' ? item : {}), this: item, '@index': i }, ...scopes], text)).join('') : run(n.alt, scopes, text)
      } else out += run(truthy(v) === (n.tag === 'if') ? n.body : n.alt, scopes, text)
    }
  }
  return out
}

export const render = (template: string, ctx: Record<string, unknown>) => run(parseOnce(template), [ctx])
// a template as plain text, over scopes (the innermost first): the UI kit's props
export const fill = (template: string, scopes: Record<string, unknown>[]) => run(parseOnce(template), scopes, true)
// why a template doesn't read (an unclosed {{#each}}…), or nothing: dev mode keeps the last good version over it
export function templateError(src: string) {
  try {
    parse(src)
  } catch (e) {
    return (e as Error).message
  }
}

// a widget's HTML file: <template preview>…</template> is what the sidebar shows, <template full>…</template> what
// opens on a click (none: no full view); what's outside both (a <style>) goes with either. No templates: it's all
// the preview.
// A view ends at its own </template>: one inside it (a JS widget's row template) nests.
export function viewOf(html: string, full: boolean): string | undefined {
  const parts: Record<string, string> = {}
  let shared = ''
  let at = 0
  const start = /<template\s+(preview|full)\s*>/gi
  for (let m; (m = start.exec(html)); ) {
    shared += html.slice(at, m.index)
    const tags = /<(\/?)template\b[^>]*>/gi
    tags.lastIndex = start.lastIndex
    let depth = 1
    let t: RegExpExecArray | null = null
    while (depth && (t = tags.exec(html))) depth += t[1] ? -1 : 1
    parts[m[1].toLowerCase()] = html.slice(start.lastIndex, depth ? html.length : t!.index)
    at = start.lastIndex = depth ? html.length : tags.lastIndex
  }
  shared += html.slice(at)
  if (!Object.keys(parts).length) return full ? undefined : html
  const body = parts[full ? 'full' : 'preview']
  return body === undefined ? undefined : shared + body
}
// F261: a line of a view's page as widget.html's own (shared and the view's part are put together: viewOf); none when that
// line's words are there twice, or a template before it made more lines or fewer
export function fileLine(html: string, full: boolean, line: number): number | undefined {
  const l = viewOf(html, full)?.split('\n')[line - 1]?.trim()
  const at = l ? html.split('\n').flatMap((x, i) => (x.trim() === l ? [i + 1] : [])) : []
  return at.length === 1 ? at[0] : undefined
}
export const hasFull = (html: string) => /<template\s+full\s*>/i.test(html)
export const hasScript = (html: string) => /<script\b/i.test(html)

// what a widget asks the app to show (`laki.toast`, `laki.modal`, `laki.close` in a JS widget's page, or an action that
// prints it as JSON): a toast, bottom right, and a dialog: its words, a UI kit element drawn over its own data (its
// buttons run the extension's actions), and up to 6 buttons, each running one of its actions (arg), opening a link
// (http(s), mailto, laki://) or only closing it (style primary, danger or quiet; close false: it stays, 'done': once
// the action is done); none: OK, [] none. An id: a later dialog with it is drawn in its place; close (true, or that
// id) closes it. Anything else is dropped.
export type WidgetButton = { label: string; run?: string; arg?: string; open?: string; style?: 'primary' | 'danger' | 'quiet'; close?: false | 'done' }
export type SayModal = { id?: string; title: string; text?: string; ui?: Record<string, unknown>; data?: unknown; size?: 's' | 'm' | 'l'; buttons: WidgetButton[] }
export type WidgetSay = { toast?: string; modal?: SayModal; close?: true | string }
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
const fits = (v: unknown, max: number) => {
  try {
    return JSON.stringify(v).length <= max
  } catch {
    return false
  }
}
const STYLES = ['primary', 'danger', 'quiet']
// a link an extension may open (a button's, an action's open): http(s), mailto or laki://
export const openOk = (u: unknown): u is string => typeof u === 'string' && /^(https?:|mailto:|laki:\/\/)/i.test(u)
export function sayOf(x: unknown): WidgetSay | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null
  const o = x as Record<string, unknown>
  const toast = text(o.toast, 300)
  const m = o.modal && typeof o.modal === 'object' && !Array.isArray(o.modal) ? (o.modal as Record<string, unknown>) : undefined
  const buttons = (Array.isArray(m?.buttons) ? m.buttons : [])
    .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object' && !!text(b.label, 40))
    .slice(0, 6)
    .map(b => ({ label: text(b.label, 40)!, run: text(b.run, 100), arg: typeof b.arg === 'string' || typeof b.arg === 'number' ? String(b.arg).slice(0, 2000) : undefined, open: [text(b.open, 2000)].find(openOk), style: STYLES.includes(String(b.style)) ? b.style : b.primary === true ? 'primary' : undefined, close: b.close === false ? false : b.close === 'done' ? 'done' : undefined }))
  const ui = m && m.ui && typeof m.ui === 'object' && !Array.isArray(m.ui) && typeof (m.ui as Record<string, unknown>).type === 'string' && fits(m.ui, 64_000) ? m.ui : undefined
  const none = Array.isArray(m?.buttons) && !m.buttons.length // [] : no buttons, the ✕ and Esc close it
  const modal = m && (text(m.title, 120) || text(m.text, 2000) || ui)
    ? { id: text(m.id, 60), title: text(m.title, 120) ?? '', text: text(m.text, 2000), ui, data: ui && m.data !== undefined && fits(m.data, 512_000) ? m.data : undefined, size: ['s', 'm', 'l'].includes(String(m.size)) ? m.size : undefined, buttons: buttons.length || none ? buttons : [{ label: 'OK', style: 'primary' }] }
    : undefined
  const close = o.close === true ? true : text(o.close, 60)
  return toast || modal || close ? JSON.parse(JSON.stringify({ toast, modal, close })) : null // without the undefined fields
}

// what a click in a widget does, for a template widget's shadow root (Widgets.tsx) and a JS page (pageOf embeds it as
// text: it uses nothing from outside itself). send tells the app: { laki: 'run', action, arg, label, confirm },
// 'open' (url), 'copy' (text), 'refresh', 'full'; a run's button waits (data-busy) until send's promise settles, or the
// app's done message (a page). Links and data-open open; data-run (data-arg, data-confirm, data-submit: the nearest
// [data-form]'s fields as JSON) runs an action; data-laki asks for refresh or the full view; data-copy copies; a
// [data-filter] box hides the [data-row]s of its [data-rows] whose words (not their buttons') don't match; data-more
// shows the rows a limit hid (a preview: its full view); a click elsewhere on a preview opens the full view (the app
// knows whether there is one)
// root: a shadow root, or a JS page's window (its document's elements)
type Root = { addEventListener: (t: string, f: (e: Event) => void, c?: boolean) => void; removeEventListener: (t: string, f: (e: Event) => void, c?: boolean) => void; querySelectorAll?: ParentNode['querySelectorAll']; document?: Document }
// words: what the tick says times with (U348): the functions above, given to a page as text too (pageOf)
export function uiBehave(root: Root, send: (m: Record<string, unknown>) => unknown, words: { ago: (v: unknown) => string; howLong: (ms: number) => string } = { ago, howLong }) {
  const said = (x: globalThis.Node): string => [...x.childNodes].map(c => (c.nodeType === 3 ? (c as Text).data : c.nodeType === 1 && (c as Element).localName !== 'button' && (c as Element).localName !== 'kbd' ? said(c) : '')).join('') // a row's words, not its buttons'
  // an event's element (none: a text node's, a window's); what send gave back when it's a promise
  const elOf = <E extends Element = HTMLElement>(x: EventTarget | null | undefined) => (x && typeof (x as Element).closest === 'function' ? (x as E) : null)
  const sent = (m: Record<string, unknown>) => (p => (p && typeof (p as Promise<unknown>).then === 'function' ? (p as Promise<unknown>) : null))(send(m))
  // the rows of a box: those whose words have q (none: all but the extra ones, unless it's open)
  const sift = (box: Element, q: string) => {
    const open = box.hasAttribute('data-unfolded')
    box.querySelectorAll<HTMLElement>('[data-row]').forEach(x => (x.hidden = q ? !said(x).toLowerCase().includes(q) : (x.hasAttribute('data-extra') && !open) || x.hasAttribute('data-lazy'))) // no words: a table's rows past 200 wait for its scroll again
    box.querySelectorAll<HTMLElement>('[data-group]').forEach(g => (g.hidden = !g.querySelector('[data-row]:not([hidden])')))
    // a heading among its rows (a menu's): shown while a row up to the next one is
    box.querySelectorAll<HTMLElement>('[data-sect]').forEach(hd => {
      let x = hd.nextElementSibling as HTMLElement | null
      while (x && !x.hasAttribute('data-sect') && !(x.hasAttribute('data-row') && !x.hidden)) x = x.nextElementSibling as HTMLElement | null
      hd.hidden = !x || x.hasAttribute('data-sect')
    })
    const more = box.querySelector<HTMLElement>('[data-more]')
    if (more) more.hidden = !!q
    const none = box.querySelector<HTMLElement>('[data-none]') // a palette's "Nothing matches"
    if (none) none.hidden = !q || !!box.querySelector('[data-row]:not([hidden])')
  }
  const all = <E extends Element = HTMLElement>(q: string): E[] => (d => (d?.querySelectorAll ? [...d.querySelectorAll<E>(q)] : []))(root.querySelectorAll ? root : root.document) // a shadow root's, a page's
  // K3: a table's header sorts it (numbers, then ISO dates, then words; again: the other way), kept by the table's place
  // in the view and done again as it's drawn anew; sorted, every row shows (its filter's words still hold)
  const sorted = new Map<number, [number, number]>()
  const sortBy = (tbl: Element, j: number, dir: number) => {
    const tb = tbl.querySelector('tbody')
    if (!tb) return
    const off = tbl.querySelector('thead th.k-sel') ? 1 : 0
    const key = (r: Element): string => (c => (c ? (c.getAttribute('data-v') ?? c.textContent ?? '') : ''))(r.children[j + off])
    const num = (x: string) => (/^\s*[-−]?[\d,]*\.?\d+(e[-+]?\d+)?\s*%?\s*$/i.test(x) ? Number(x.replace(/[,%\s]/g, '').replace('−', '-')) : NaN)
    const day = (x: string) => (/^\d{4}-\d\d-\d\d/.test(x) ? Date.parse(x) : NaN)
    const order = (x: string, y: string) => (([p, q], [d, e]) => (p === p && q === q ? p - q : d === d && e === e ? d - e : x.localeCompare(y, undefined, { numeric: true })))([num(x), num(y)], [day(x), day(y)])
    const rows = [...tb.children].sort((a, b) => order(key(a), key(b)) * dir)
    rows.forEach(r => (r.removeAttribute('data-lazy'), r.removeAttribute('data-extra')))
    tb.append(...rows)
    tbl.setAttribute('data-unfolded', '')
    tbl.querySelector('[data-more]')?.remove()
    tbl.querySelector('[data-lazy-more]')?.remove()
    sift(tbl, String(tbl.querySelector<HTMLInputElement>('[data-filter]')?.value ?? '').trim().toLowerCase())
    tbl.querySelectorAll('th[data-sort]').forEach(th => th.setAttribute('aria-sort', Number(th.getAttribute('data-sort')) === j ? (dir > 0 ? 'ascending' : 'descending') : 'none'))
  }
  // its boxes: the ids picked (shown rows only by its all box), said on its bulk bar, shown while any is
  const picked = (tbl: Element): string[] => {
    const ids = [...tbl.querySelectorAll<HTMLInputElement>('[data-sel]:checked')].map(x => x.value)
    const bar = tbl.querySelector<HTMLElement>('[data-bulk]')
    if (bar) (bar.hidden = !ids.length), (n => n && (n.textContent = `${ids.length} selected`))(bar.querySelector('[data-bulk-n]'))
    return ids
  }
  // rows past the first 200: 200 more as its end comes near (the full view's table scrolls in itself; scroll doesn't
  // bubble: caught on the way down)
  const scroll = (e: Event) => {
    const tbl = (t => (t?.matches?.('.k-table') ? t : null))(e.target as Element | null)
    if (!tbl || !tbl.querySelector('[data-lazy-more]') || tbl.scrollTop + tbl.clientHeight < tbl.scrollHeight - 300) return
    ;[...tbl.querySelectorAll<HTMLElement>('tr[data-lazy]')].slice(0, 200).forEach(r => r.removeAttribute('data-lazy'))
    sift(tbl, String(tbl.querySelector<HTMLInputElement>('[data-filter]')?.value ?? '').trim().toLowerCase()) // shown as its filter says
    if (!tbl.querySelector('tr[data-lazy]')) tbl.querySelector('[data-lazy-more]')?.remove()
  }
  // a table drawn anew (new data): sorted again as it was
  const drawn = () => {
    if (!sorted.size) return // nothing sorted: every other change (a clock, a tooltip) costs nothing
    const ts = all('.k-table')
    sorted.forEach(([j, dir], i) => ts[i] && !ts[i].querySelector('th[aria-sort$="ending"]') && sortBy(ts[i], j, dir))
  }
  // a form's fields as its action gets them; U346: drawn again while its action ran, its box or form is the same row's (data-of) now in its place
  const FIELDS = 'input[name], select[name], textarea[name]'
  const BOXES = '[data-inbox] input, [data-inbox] textarea'
  const valuesOf = (form: Element) => {
    const v: Record<string, unknown> = {}
    form.querySelectorAll<HTMLInputElement>(FIELDS).forEach(f => (v[f.name] = f.type === 'checkbox' ? f.checked : f.type === 'number' ? (f.value === '' ? null : Number(f.value)) : f.value))
    return JSON.stringify(v)
  }
  const nowOf = <E extends Element>(q: string, x: E) => {
    const row = (y: Element) => y.closest('[data-of]')?.getAttribute('data-of') ?? ''
    const of = row(x)
    const its = () => all<E>(q).filter(y => row(y) === of)
    const i = its().indexOf(x)
    return () => its()[i] ?? x
  }
  const emptied = (x: { value: string }, was: string) => void (x.value.trim() === was && (x.value = ''))
  const formSent = (now: Element, form: Element, was: string) => {
    if (valuesOf(now) !== was) return
    if (now === form) return now.setAttribute('data-sent', '') // drawn again: empty (widgetState.ts)
    now.querySelectorAll<HTMLInputElement>(FIELDS).forEach(f => (f.type === 'checkbox' ? (f.checked = f.defaultChecked) : isSelect(f) ? [...(f as unknown as HTMLSelectElement).options].forEach(o => (o.selected = o.defaultSelected)) : (f.value = f.defaultValue)))
  }
  const target = (r => (r.nodeType ? r : typeof document !== 'undefined' ? document : null))(root as unknown as globalThis.Node) // a shadow root's, a page's (its window: the document)
  const mo = target && typeof MutationObserver !== 'undefined' ? new MutationObserver(() => (drawn(), times())) : null
  if (target) mo?.observe(target, { childList: true, subtree: true })
  const click = (e: Event) => {
    const t = elOf(e.target)
    if (!t) return
    // an open dropdown closes at a click outside it or in its menu (its own summary toggles it)
    let shut = false
    for (const dd of all<HTMLDetailsElement>('details.k-dd[open]')) if (!dd.contains(t) || t.closest('.k-dd-m')) (dd.open = false), (shut = true)
    // a hover card opened by the pointer: a click on its button keeps it open (it would toggle it shut)
    const pin = t.closest('.k-pop[data-hov] > [popovertarget]')
    if (pin) return void (e.preventDefault(), (pin.parentNode as Element).removeAttribute('data-hov'))
    const th = t.closest('th[data-sort]')
    if (th) {
      const tbl = th.closest('.k-table')!
      const i = all<Element>('.k-table').indexOf(tbl)
      const j = Number(th.getAttribute('data-sort'))
      const was = sorted.get(i)
      const dir = was && was[0] === j ? -was[1] : 1
      sorted.set(i, [j, dir])
      return sortBy(tbl, j, dir)
    }
    const chip = t.closest('[data-chip]')
    if (chip) {
      // a filter's chip: the rows under it with its words; clicked again (or All), every row
      const box = chip.closest('[data-filt]')
      if (!box) return
      const v = chip.classList.contains('on') ? '' : chip.getAttribute('data-chip') || ''
      box.querySelectorAll('[data-chip]').forEach(c => (on => (c.classList.toggle('on', on), c.setAttribute('aria-pressed', String(on))))((c.getAttribute('data-chip') || '') === v))
      box.querySelectorAll('[data-rows]').forEach(r => sift(r, v.toLowerCase()))
      return
    }
    // the innermost thing to click wins: a button in a row that runs an action is the button's
    const hit = t.closest('[data-more], [data-run], [data-do], [data-copy], a[href], [data-open], [data-laki]')
    const at = (q: string) => (hit && hit.matches(q) ? hit : null)
    const more = at('[data-more]')
    const r = at('[data-run]')
    const d = at('[data-do]')
    const c = at('[data-copy]')
    const a = at('a[href]')
    const o = at('[data-open]')
    const b = at('[data-laki]')
    if (more) {
      e.preventDefault()
      const box = more.closest('[data-rows]')
      if (!more.closest('[data-kit="full"]') || !box) return void send({ laki: 'full' })
      box.setAttribute('data-unfolded', '') // not data-open: that's a link a click opens
      box.querySelectorAll<HTMLElement>('[data-extra]').forEach(x => (x.hidden = false))
      more.remove()
    } else if (r) {
      e.preventDefault()
      if (r.hasAttribute('data-busy')) return
      let arg = r.getAttribute('data-arg') ?? ''
      // an input's button: what's typed is the arg; nothing typed, the box gets the keyboard
      const box = r.hasAttribute('data-input') && r.closest('[data-inbox]')?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
      if (box) {
        arg = String(box.value).trim()
        if (!arg) return void box.focus()
      }
      const form = r.hasAttribute('data-submit') && r.closest('[data-form]')
      if (form) arg = valuesOf(form)
      const now = form ? nowOf('[data-form]', form) : box ? nowOf<Element>(BOXES, box) : undefined
      if (r.hasAttribute('data-bulk-run')) arg = JSON.stringify({ ids: picked(r.closest('.k-table')!) }) // K3: the picked rows'
      r.setAttribute('data-busy', '')
      const p = sent({ laki: 'run', action: r.getAttribute('data-run'), arg, label: (r.getAttribute('data-label') || r.textContent || '').trim(), confirm: r.getAttribute('data-confirm') || undefined })
      const clear = () => (form ? formSent(now!(), form, arg) : box && !r.hasAttribute('data-keep') && emptied(now!() as HTMLInputElement, arg))
      if (p) p.then(ok => (r.removeAttribute('data-busy'), ok !== false && clear()), () => r.removeAttribute('data-busy'))
      else if (box) clear() // a JS page's: the app says when it's done
    } else if (d) {
      // a Laki command: the app says what it will do and asks first
      e.preventDefault()
      let cmd = null
      try {
        cmd = JSON.parse(d.getAttribute('data-do') || 'null')
      } catch {}
      if (!cmd || typeof cmd !== 'object') return
      // a prompt box's button: what's typed is the prompt; nothing typed, the box gets the keyboard
      const box = d.hasAttribute('data-input') && d.closest('[data-inbox]')?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
      if (box) {
        if (d.hasAttribute('data-busy')) return
        cmd.prompt = String(box.value).trim()
        if (!cmd.prompt) return void box.focus()
        d.setAttribute('data-busy', '')
      }
      const p = sent({ laki: 'do', cmd, label: (d.getAttribute('data-label') || d.textContent || d.getAttribute('aria-label') || '').trim(), confirm: d.getAttribute('data-confirm') || undefined })
      // emptied once it went. ponytail: a JS page's box keeps its words (the app doesn't say back when a do went)
      const now = box ? nowOf<Element>(BOXES, box) : undefined
      const done = (ok: unknown) => box && (d.removeAttribute('data-busy'), ok === true && !d.hasAttribute('data-keep') && emptied(now!() as HTMLInputElement, cmd.prompt))
      if (p) p.then(done, () => done(false))
      else done(false)
    } else if (c) e.preventDefault(), send({ laki: 'copy', text: c.getAttribute('data-copy') })
    else if (a) e.preventDefault(), send({ laki: 'open', url: a.getAttribute('href'), label: (a.textContent || '').trim() })
    else if (o) e.preventDefault(), send({ laki: 'open', url: o.getAttribute('data-open'), label: (o.textContent || '').trim() })
    else if (b) e.preventDefault(), send({ laki: b.getAttribute('data-laki') })
    else if (!shut && !t.closest('button, input, select, textarea, label, summary, .k-sc, .k-dd-m, .k-pop-b, .k-cmp, [data-kit="full"]')) send({ laki: 'full' }) // .k-sc: a secret shown, to select; .k-cmp: a drag between pictures
  }
  const input = (e: Event) => {
    const t = elOf<HTMLInputElement>(e.target)
    if (!t) return
    t.closest('[data-form]')?.removeAttribute('data-sent') // typed in again
    if (t.type === 'range') return void (v => v && (v.textContent = t.value))(t.closest('.k-range')?.querySelector('[data-rv]')) // a slider's number as it moves
    const f = t.closest<HTMLInputElement>('[data-filter]')
    const box = f && f.closest('[data-rows]')
    if (box) sift(box, String(f!.value).trim().toLowerCase())
  }
  // a slider let go, an option picked: runs its action with the value
  const isSelect = (x: Element): x is HTMLSelectElement => x.localName === 'select'
  const change = (e: Event) => {
    const sel = elOf(e.target)?.closest<HTMLInputElement>('[data-sel], [data-sel-all]') ?? null
    if (sel?.type === 'checkbox') {
      const tbl = sel.closest('.k-table')!
      if (sel.hasAttribute('data-sel-all')) tbl.querySelectorAll<HTMLInputElement>('[data-sel]').forEach(x => !x.closest('tr')?.hidden && (x.checked = sel.checked))
      return void picked(tbl)
    }
    const t = elOf(e.target)?.closest<HTMLInputElement | HTMLSelectElement>('[data-change]') ?? null
    if (!t) return
    const pick = isSelect(t) ? (t.selectedOptions?.[0]?.textContent ?? '').trim() : `${t.getAttribute('aria-label') || ''} ${t.value}`.trim() // its confirm's and note's words
    const p = sent({ laki: 'run', action: t.getAttribute('data-change'), arg: String(t.value), label: pick, confirm: t.getAttribute('data-confirm') || undefined })
    // declined or failed: back to what the data says (a done one is drawn again from the new data)
    const back = () => {
      if (isSelect(t)) for (const o of t.options) o.selected = o.defaultSelected
      else t.value = t.defaultValue
      const v = t.closest('.k-range')?.querySelector('[data-rv]')
      if (v) v.textContent = t.value
    }
    if (!p) return
    t.disabled = true // one run at a time: a second pick meanwhile would race it
    p.then(ok => ok === false && back(), back).finally(() => (t.disabled = false))
  }
  // a dropdown left for somewhere else, the rest of the app too: closed
  const blur = (ev: Event) => {
    const e = ev as FocusEvent
    const dd = elOf(e.target)?.closest<HTMLDetailsElement>('details.k-dd[open]') ?? null
    if (dd && !(e.relatedTarget && dd.contains(e.relatedTarget as globalThis.Node))) dd.open = false
  }
  // Enter in an input's box clicks its button, ⌘ Enter in a textarea's; in a palette ↑ ↓ go through its rows and Enter
  // in its box runs the first
  const key = (ev: Event) => {
    const e = ev as KeyboardEvent
    const t = elOf(e.target)
    if (!t || e.isComposing) return
    if ((e.key === 'Enter' || e.key === ' ') && t.matches?.('th[data-sort]')) return void (e.preventDefault(), t.click()) // K3: a header's sort from the keyboard
    // Esc closes an open popover or dropdown first, not the full view's dialog under it (it waits for a key not taken)
    if (e.key === 'Escape') {
      const open = all<HTMLDetailsElement>('.k-pop-b:popover-open, details.k-dd[open]')
      if (open.length) e.preventDefault(), open.forEach(x => (x.localName === 'details' ? (x.open = false) : x.hidePopover()))
      return
    }
    const cmd = t.closest('.k-cmd')
    if (cmd && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.key === 'Enter' && t.localName === 'input'))) {
      const rows = [...cmd.querySelectorAll<HTMLElement>('.k-mn-i:not([hidden]):not(:disabled)')]
      const i = rows.indexOf(t)
      const to = e.key === 'Enter' ? rows[0] : e.key === 'ArrowDown' ? rows[i + 1] : i > 0 ? rows[i - 1] : i === 0 ? cmd.querySelector('input') : null
      if (!to) return
      e.preventDefault()
      return void (e.key === 'Enter' ? to.click() : to.focus())
    }
    if (e.key !== 'Enter') return
    const b = t.closest('[data-inbox]')?.querySelector<HTMLElement>('[data-input]')
    if (b && (t.localName === 'input' || (t.localName === 'textarea' && (e.metaKey || e.ctrlKey)))) e.preventDefault(), b.click()
  }
  // a hover card: open while the pointer is on it, unless a click pinned it (data-hov: opened by the pointer); it goes
  // a moment after the pointer leaves, so the pointer can cross the gap to the card
  // K6: a chart's tooltip: its point's (a slot's, a bar's, a slice's) data-tip by it, a line's dot where it is
  const chartTip = (e: MouseEvent) => {
    const t = (e.target as Element | null)?.closest?.('.k-chart [data-tip]')
    const ch = t?.closest('.k-chart')
    if (!t || !ch) return
    if (e.type === 'mouseout') {
      const to = (e.relatedTarget as Element | null)?.closest?.('.k-chart [data-tip]')
      if (to?.closest('.k-chart') !== ch) ch.querySelectorAll('.k-ch-tip, .k-ch-hov').forEach(x => x.remove()) // off its points, or onto another chart's
      return
    }
    const doc = ch.ownerDocument
    const tip = ch.querySelector<HTMLElement>('.k-ch-tip') || ch.appendChild(Object.assign(doc.createElement('div'), { className: 'k-ch-tip' }))
    tip.setAttribute('role', 'tooltip')
    tip.textContent = t.getAttribute('data-tip')
    const plot = t.closest('.k-ch-plot')
    const px = t.getAttribute('data-px')
    let dot = ch.querySelector<HTMLElement>('.k-ch-hov')
    if (plot && px !== null) {
      dot = dot || plot.appendChild(Object.assign(doc.createElement('i'), { className: 'k-ch-hov' }))
      dot.style.left = `${px}%`
      dot.style.top = `${t.getAttribute('data-py')}%`
      dot.style.background = plot.getAttribute('data-hc') || ''
    } else if (dot) (dot.remove(), (dot = null))
    const cb = ch.getBoundingClientRect()
    const r = (dot || t).getBoundingClientRect()
    const big = !dot && r.width > 24 // a bar's slot, a slice, a row: by the pointer
    const x = (big ? e.clientX : r.left + r.width / 2) - cb.left
    tip.style.left = `${Math.max(0, Math.min(cb.width - tip.offsetWidth, x - tip.offsetWidth / 2))}px`
    tip.style.top = `${Math.max(0, (big ? e.clientY - 6 : r.top - 4) - cb.top - tip.offsetHeight)}px`
  }
  const hover = (ev: Event) => {
    const e = ev as MouseEvent
    chartTip(e)
    const pop = elOf(e.target)?.closest<HTMLElement & { kHide?: ReturnType<typeof setTimeout> }>('.k-pop.hover') ?? null // kHide: its close a moment after the pointer left
    const b = pop && pop.querySelector<HTMLElement>('[popover]')
    if (!pop || !b || (e.relatedTarget && pop.contains(e.relatedTarget as globalThis.Node))) return
    clearTimeout(pop.kHide)
    const shut = () => {
      try {
        if (pop.hasAttribute('data-hov')) b.hidePopover(), pop.removeAttribute('data-hov')
      } catch {} // gone from the page meanwhile
    }
    try {
      if (e.type === 'mouseover' && !b.matches(':popover-open')) b.showPopover(), pop.setAttribute('data-hov', '')
    } catch {}
    if (e.type === 'mouseout') pop.kHide = setTimeout(shut, 250)
  }
  // a clock's time, every 15 s (its options are widgetUi.ts' CLOCK's)
  const tick = () =>
    all('[data-clock]').forEach(c => {
      try {
        const h12 = c.hasAttribute('data-h12')
        c.textContent = new Intl.DateTimeFormat('en-US', { timeZone: c.getAttribute('data-clock') || undefined, hour: h12 ? 'numeric' : '2-digit', minute: '2-digit', hourCycle: h12 ? 'h12' : 'h23' }).format(new Date())
      } catch {}
    })
  // U348: relative times stay true between fetches: [data-ago] (ms or an ISO date; one that isn't a time stays as it is), and
  // a countdown's [data-until] with its past words and, with no tone of its own, its colors. Only words that differ are
  // written: each write wakes the observers
  const times = () => {
    const put = (el: Element, t: string) => el.textContent !== t && (el.textContent = t)
    all('[data-ago]').forEach(el => {
      const v = (el.getAttribute('data-ago') ?? '').trim()
      const t = v ? words.ago(/^\d+$/.test(v) ? Number(v) : v) : ''
      if (t) put(el, t)
    })
    all('[data-until]').forEach(el => {
      const ms = Number(el.getAttribute('data-until'))
      if (!ms) return
      const left = ms - Date.now()
      put(el, left > 0 ? `in ${words.howLong(left)}` : (el.getAttribute('data-past') ?? words.ago(ms)))
      const soon = el.getAttribute('data-soon')
      const box = soon === null ? null : el.closest('.k-cd')
      box?.classList.toggle('t-muted', left <= 0)
      box?.classList.toggle('t-warn', left > 0 && left < Number(soon) * 3_600_000)
    })
  }
  const clock = setInterval(() => (tick(), times()), 15_000)
  times()
  clock?.unref?.() // node's (the tests'): it never holds the process
  // a full view's dropdown opened near its bottom: its menu scrolled into sight (toggle doesn't bubble: caught on the way down)
  const toggle = (e: Event) => {
    const t = elOf<HTMLDetailsElement>(e.target)
    if (t && t.open && t.matches && t.matches('details.k-dd') && t.closest('[data-kit="full"]')) t.querySelector('.k-dd-m')?.scrollIntoView({ block: 'nearest' })
  }
  const on: [string, (e: Event) => void, boolean?][] = [['click', click], ['input', input], ['change', change], ['keydown', key], ['toggle', toggle, true], ['scroll', scroll, true], ['focusout', blur], ['mouseover', hover], ['mouseout', hover]]
  for (const [k, f, c] of on) root.addEventListener(k, f, c)
  return () => (clearInterval(clock), mo?.disconnect(), on.forEach(([k, f, c]) => root.removeEventListener(k, f, c)))
}
