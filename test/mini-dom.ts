// A DOM small enough to read, for the UI kit's HTML in node (no jsdom: no new dependency): parse (well-formed HTML of the
// kit's own), the selectors it uses (tag, .class, [attr], [attr="v"], :checked, :not(.x), :not([x]), descendants, commas), form
// fields with their defaults, details, focus and events that bubble to the root. What a real browser does is test:ui's to say
const VOID = new Set(['input', 'br', 'img', 'hr', 'path', 'circle', 'rect', 'line'])
type Fn = (e: any) => void
export class El {
  nodeType = 1
  childNodes: (El | { nodeType: 3; data: string })[] = []
  parentNode: El | null = null
  attrs: Record<string, string> = {}
  scrollTop = 0
  scrollLeft = 0
  selectionStart: number | null = null
  selectionEnd: number | null = null
  _value?: string
  _checked?: boolean
  on: Record<string, Fn[]> = {}
  localName: string
  constructor(localName: string) {
    this.localName = localName
  }
  get children() { return this.childNodes.filter((c): c is El => c.nodeType === 1) }
  get textContent(): string { return this.childNodes.map(c => (c instanceof El ? c.textContent : c.data)).join('') }
  set textContent(t: string) { this.childNodes = [{ nodeType: 3, data: t }] }
  getAttribute(k: string) { return this.attrs[k] ?? null }
  hasAttribute(k: string) { return k in this.attrs }
  setAttribute(k: string, v: string) { this.attrs[k] = String(v) }
  removeAttribute(k: string) { delete this.attrs[k] }
  toggle(k: string, on: boolean) { on ? this.setAttribute(k, '') : this.removeAttribute(k) }
  get hidden() { return 'hidden' in this.attrs }
  set hidden(v: boolean) { this.toggle('hidden', v) }
  get open() { return 'open' in this.attrs }
  set open(v: boolean) { this.toggle('open', v) }
  get name() { return this.attrs.name ?? '' }
  get type() { return this.localName === 'input' ? (this.attrs.type ?? 'text') : this.localName === 'select' ? 'select-one' : this.localName }
  get options() { return this.querySelectorAll('option') }
  get defaultSelected() { return 'selected' in this.attrs }
  get defaultChecked() { return 'checked' in this.attrs }
  get defaultValue() { return this.localName === 'textarea' ? this.textContent : (this.attrs.value ?? '') }
  get checked() { return this._checked ?? this.defaultChecked }
  set checked(v: boolean) {
    if (v && this.type === 'radio') for (const r of this.root.querySelectorAll('input')) if (r.type === 'radio' && r.name === this.name) r._checked = false
    this._checked = v
  }
  get value(): string {
    if (this.localName === 'option') return this.attrs.value ?? this.textContent
    if (this.localName === 'select') return this._value ?? (this.options.find(o => o.defaultSelected) ?? this.options[0])?.value ?? ''
    return this._value ?? this.defaultValue
  }
  set value(v: string) { this._value = v }
  get classList() {
    const l = () => (this.attrs.class ?? '').split(/\s+/).filter(Boolean)
    return { length: l().length, 0: l()[0], contains: (c: string) => l().includes(c), toggle: (c: string, on: boolean) => this.setAttribute('class', [...l().filter(x => x !== c), ...(on ? [c] : [])].join(' ')) }
  }
  get root(): El { return this.parentNode?.root ?? this }
  get nextElementSibling(): El | null { return (l => l[l.indexOf(this) + 1] ?? null)(this.parentNode?.children ?? []) }
  append(...c: El[]) { for (const x of c) (x.remove(), (x.parentNode = this), this.childNodes.push(x)) }
  remove() { if (this.parentNode) (this.parentNode.childNodes = this.parentNode.childNodes.filter(c => c !== this)), (this.parentNode = null) }
  replaceChildren(...c: El[]) { this.childNodes = []; this.activeElement = null; this.append(...c) }
  contains(x: El) { for (let e: El | null = x; e; e = e.parentNode) if (e === this) return true; return false }
  matches(q: string) { return q.split(',').some(one => this.is(one.trim())) }
  private is(sel: string): boolean {
    const parts = sel.match(/(?:[^\s[(]|\[[^\]]*\]|\([^)]*\))+/g) ?? []
    const last = parts.pop()!
    if (!this.one(last)) return false
    let up = this.parentNode
    for (const p of parts.reverse()) {
      while (up && !up.one(p)) up = up.parentNode
      if (!up) return false
      up = up.parentNode
    }
    return true
  }
  private one(s: string): boolean {
    const re = /^([a-z][\w-]*)|\.([\w-]+)|\[([\w-]+)(?:(\$?=)"([^"]*)")?\]|:not\(([^)]*)\)|:checked|:scope/g
    for (const m of s.matchAll(re)) {
      if (m[1] && m[1] !== this.localName) return false
      if (m[2] && !this.classList.contains(m[2])) return false
      if (m[3] && !(m[3] in this.attrs && (!m[4] || (m[4] === '=' ? this.attrs[m[3]] === m[5] : this.attrs[m[3]].endsWith(m[5]))))) return false
      if (m[6] && this.one(m[6])) return false
      if (m[0] === ':checked' && !this.checked) return false
    }
    return true
  }
  querySelectorAll(q: string): El[] { return this.children.flatMap(c => [...(c.matches(q) ? [c] : []), ...c.querySelectorAll(q)]) }
  querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null }
  closest(q: string): El | null { return this.matches(q) ? this : (this.parentNode?.closest(q) ?? null) }
  addEventListener(k: string, f: Fn) { (this.on[k] ??= []).push(f) }
  removeEventListener(k: string, f: Fn) { this.on[k] = (this.on[k] ?? []).filter(x => x !== f) }
  dispatchEvent(e: { type: string }) {
    const ev = { type: e.type, target: this, preventDefault() {}, stopPropagation() {} }
    for (let x: El | null = this; x; x = x.parentNode) for (const f of x.on[e.type] ?? []) f(ev)
    return true
  }
  click() { this.dispatchEvent({ type: 'click' }) }
  activeElement: El | null = null // the root's
  focus() { this.root.activeElement = this }
  setSelectionRange(a: number, b: number) { (this.selectionStart = a), (this.selectionEnd = b) }
}
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }
const un = (s: string) => s.replace(/&(\w+|#\d+);/g, (m, k) => ENT[k] ?? m)
export function parse(html: string): El[] {
  const top = new El('top')
  let at = top
  for (const m of html.matchAll(/<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?|\s*\/)*)\s*>|([^<]+)/g)) {
    if (m[1]) at = at.parentNode ?? top
    else if (m[2]) {
      const e = new El(m[2])
      for (const a of m[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) e.attrs[a[1]] = un(a[2] ?? '')
      at.append(e)
      if (!VOID.has(m[2]) && !/\/\s*$/.test(m[3])) at = e
    } else at.childNodes.push({ nodeType: 3, data: un(m[4]) })
  }
  return top.children
}
