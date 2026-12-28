// U346: an extension drawn again with new data (Widgets.tsx WidgetBody) keeps what you did in it: its filters, ticked rows,
// open tabs, what's unfolded, half-filled forms, scroll, the keyboard's place. viewState reads it off the old DOM, as
// little as differs from how it was drawn, viewRestore puts it in the new one: by an element's kind and its place among
// that kind (a form's or box's: in its own row of an each, data-of), a ticked row by its id, a form's field by its name.
// The filter and the ticks go through uiBehave's own listeners (an input or change event), so hidden rows and the bulk
// bar follow. What isn't there any more is skipped; a secret shown closes; a form just sent (data-sent, uiBehave's)
// starts empty. Standard DOM only
// ponytail: a text being composed (an IME's) as the data comes is cut short, as by any redraw
type Root = { querySelectorAll: (q: string) => Iterable<Element>; activeElement?: Element | null }
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
type Place = { kind: 'filter'; i: number } | { kind: 'box'; i: number; row: string } | { kind: 'field'; i: number; row: string; name: string } | { kind: 'tick'; i: number; id: string } | { kind: 'other'; i: number; of: number; does: string }
export type ViewState = {
  filters: [number, string][]
  chips: [number, string][]
  ticks: [number, string[]][]
  tabs: [number, number][]
  unfolded: number[]
  rows: [number, number][] // a long table's: how many were shown by scrolling
  folds: { i: number; of: number; words: string; n: number; open: boolean }[]
  fields: { form: number; row?: string; name: string; value: string | boolean }[]
  boxes: [number, string, string?][] // its place, what's typed, its row
  scrolls: { i: number; of: number; q: string; top: number; left: number }[]
  focus?: Place & { from?: number; to?: number }
}
const FOLDS = 'details:not(.k-sc)'
const FORMS = '[data-form]'
const BOXES = '[data-inbox] input, [data-inbox] textarea'
const FIELDS = 'input[name], select[name], textarea[name]'
const OTHER = 'button, a[href], summary, select, input, textarea'
const TABS = '[role="tablist"]'
const all = <E extends Element = HTMLElement>(r: { querySelectorAll: (q: string) => Iterable<Element> }, q: string) => [...r.querySelectorAll(q)] as E[]
const valueOf = (f: Field) => (f.type === 'checkbox' || f.type === 'radio' ? (f as HTMLInputElement).checked : f.value)
const drawnAs = (f: Field) =>
  f.type === 'checkbox' || f.type === 'radio' ? (f as HTMLInputElement).defaultChecked : f.localName === 'select' ? ((o => (o.find(x => x.defaultSelected) ?? o[0])?.value ?? '')([...(f as HTMLSelectElement).options])) : (f as HTMLInputElement).defaultValue
// one of these by its row and its place among that row's: a new row above moves the others on
const rowOf = (x: Element) => x.closest('[data-of]')?.getAttribute('data-of') ?? ''
const placeIn = (l: Element[], x: Element) => l.filter(y => rowOf(y) === rowOf(x)).indexOf(x)
const inRow = <E extends Element>(l: E[], i: number, row = ''): E | undefined => l.filter(y => rowOf(y) === row)[i]
// what a button or link does: the keyboard goes back to one that does the same only (a stepper's arg is its value: it moves on)
const does = (x: Element) => ['data-run', 'data-change', 'data-do', 'data-open', 'href', ...(x.closest('.k-step') ? [] : ['data-arg'])].map(k => x.getAttribute(k) ?? '').join('|')
const words = (d: Element) => (d.querySelector('summary')?.textContent ?? '').trim()
const nth = (list: Element[], i: number) => list.slice(0, i).filter(x => words(x) === words(list[i])).length

// how it was drawn: which folds were open. Taken right after each draw, so only what you opened or closed since counts
export const viewDrawn = (root: Root) => all<HTMLDetailsElement>(root, FOLDS).map(d => d.open)

function placeOf(root: Root, el: Element): Place | undefined {
  const at = (q: string) => all(root, q).indexOf(el as HTMLElement)
  if (at(BOXES) >= 0) return { kind: 'box', i: placeIn(all(root, BOXES), el), row: rowOf(el) }
  const filter = at('[data-filter]')
  if (filter >= 0) return { kind: 'filter', i: filter }
  const form = el.closest(FORMS)
  if (form && (el as Field).name) return { kind: 'field', i: placeIn(all(root, FORMS), form), row: rowOf(form), name: (el as Field).name }
  if (el.hasAttribute('data-sel')) return { kind: 'tick', i: all(root, '.k-table').indexOf(el.closest('.k-table') as HTMLElement), id: (el as HTMLInputElement).value }
  const other = at(OTHER)
  return other < 0 ? undefined : { kind: 'other', i: other, of: all(root, OTHER).length, does: does(el) }
}
function elAt(root: Root, p: Place): HTMLElement | undefined {
  if (p.kind === 'box') return inRow(all(root, BOXES), p.i, p.row)
  if (p.kind === 'filter') return all(root, '[data-filter]')[p.i]
  if (p.kind === 'field') return (f => f && all<Field>(f, FIELDS).find(x => x.name === p.name))(inRow(all(root, FORMS), p.i, p.row))
  if (p.kind === 'tick') return (t => t && all<HTMLInputElement>(t, '[data-sel]').find(x => x.value === p.id))(all(root, '.k-table')[p.i])
  const l = all(root, OTHER)
  return p.kind === 'other' && l.length === p.of && l[p.i] && does(l[p.i]) === p.does ? l[p.i] : undefined
}

// drawn: viewDrawn's; scrolled: what scrolled since (its scroll events' targets). undefined: nothing to keep
export function viewState(root: Root, drawn: boolean[], scrolled: Iterable<Element> = []): ViewState | undefined {
  const pairs = <T>(list: Element[], f: (x: HTMLElement) => T | undefined) => list.flatMap((x, i) => (v => (v === undefined ? [] : [[i, v] as [number, T]]))(f(x as HTMLElement)))
  const forms = all(root, FORMS)
  const folds = all<HTMLDetailsElement>(root, FOLDS)
  const s: ViewState = {
    filters: pairs(all(root, '[data-filter]'), x => (x as HTMLInputElement).value || undefined),
    chips: pairs(all(root, '[data-filt]'), x => x.querySelector('[data-chip].on')?.getAttribute('data-chip') || undefined),
    ticks: pairs(all(root, '.k-table'), x => (l => (l.length ? l : undefined))(all<HTMLInputElement>(x, '[data-sel]').filter(c => c.checked).map(c => c.value))),
    tabs: pairs(all(root, TABS), x => (n => (n > 0 ? n : undefined))(all<HTMLInputElement>(x, 'input[type="radio"]').findIndex(r => r.checked))),
    unfolded: pairs(all(root, '[data-rows]'), x => x.hasAttribute('data-unfolded') || undefined).map(([i]) => i),
    rows: pairs(all(root, '.k-table'), x => (x.querySelector('[data-lazy-more]') ? all(x, 'tr[data-row]').filter(r => !r.hasAttribute('data-lazy')).length : undefined)).filter(([, n]) => n > 200),
    folds: folds.flatMap((d, i) => (d.open === (drawn[i] ?? d.open) ? [] : [{ i, of: folds.length, words: words(d), n: nth(folds, i), open: d.open }])),
    fields: forms.flatMap(f => (f.hasAttribute('data-sent') ? [] : all<Field>(f, FIELDS).flatMap(x => (valueOf(x) === drawnAs(x) ? [] : [{ form: placeIn(forms, f), row: rowOf(f), name: x.name, value: valueOf(x) }])))),
    boxes: all<HTMLInputElement>(root, BOXES).flatMap((x, _, l) => (valueOf(x) === drawnAs(x) ? [] : [[placeIn(l, x), x.value, rowOf(x)] as [number, string, string]])),
    scrolls: [...scrolled].flatMap(x => {
      if (!(x.scrollTop || x.scrollLeft) || !x.localName) return []
      const q = x.classList.length ? `.${typeof CSS === 'undefined' ? x.classList[0] : CSS.escape(x.classList[0])}` : x.localName // a template's own class may be no selector as it is (w-1/2)
      const list = all(root, q)
      return list.includes(x as HTMLElement) ? [{ i: list.indexOf(x as HTMLElement), of: list.length, q, top: x.scrollTop, left: x.scrollLeft }] : []
    }),
  }
  const on = root.activeElement
  const at = on && placeOf(root, on)
  if (at) {
    const caret = (() => { try { return { from: (on as HTMLInputElement).selectionStart ?? undefined, to: (on as HTMLInputElement).selectionEnd ?? undefined } } catch { return {} } })() // a number's field has none
    s.focus = { ...at, ...caret }
  }
  return s.focus || Object.values(s).some(x => Array.isArray(x) && x.length) ? s : undefined
}

export function viewRestore(root: Root, s: ViewState) {
  const tell = (x: Element | undefined, type: 'input' | 'change') => x?.dispatchEvent(new Event(type, { bubbles: true }))
  const tables = all(root, '.k-table')
  for (const [i, n] of s.tabs) (r => r && (r.checked = true))(all<HTMLInputElement>(all(root, TABS)[i] ?? { querySelectorAll: () => [] }, 'input[type="radio"]')[n])
  const boxes = all(root, '[data-rows]')
  for (const b of s.unfolded.flatMap(i => boxes[i] ?? [])) {
    b.setAttribute('data-unfolded', '')
    for (const x of all(b, '[data-extra]')) x.hidden = false
    b.querySelector('[data-more]')?.remove()
  }
  for (const [i, n] of s.rows) for (const r of all(tables[i] ?? { querySelectorAll: () => [] }, 'tr[data-row]').slice(0, n)) if (r.hasAttribute('data-lazy')) r.removeAttribute('data-lazy'), (r.hidden = false)
  const folds = all<HTMLDetailsElement>(root, FOLDS)
  for (const f of s.folds) (d => d && (d.open = f.open))(folds.filter(x => words(x) === f.words)[f.n] ?? (folds.length === f.of ? folds[f.i] : undefined))
  for (const [i, v] of s.chips) (c => c && !c.classList.contains('on') && c.click())(all(all(root, '[data-filt]')[i] ?? { querySelectorAll: () => [] }, '[data-chip]').find(c => c.getAttribute('data-chip') === v))
  for (const [i, v] of s.filters) (f => f && ((f.value = v), tell(f, 'input')))(all<HTMLInputElement>(root, '[data-filter]')[i])
  for (const [i, ids] of s.ticks) {
    const its = tables[i] ? all<HTMLInputElement>(tables[i], '[data-sel]').filter(x => ids.includes(x.value)) : []
    for (const x of its) x.checked = true
    tell(its[0], 'change') // the bulk bar's count
  }
  const forms = all(root, FORMS)
  for (const f of s.fields) {
    const form = inRow(forms, f.form, f.row)
    const x = form && all<Field>(form, FIELDS).find(y => y.name === f.name)
    if (!x) continue
    if (typeof f.value === 'boolean') (x as HTMLInputElement).checked = f.value
    else if (x.localName !== 'select' || [...(x as HTMLSelectElement).options].some(o => o.value === f.value)) x.value = f.value
    if (x.type === 'range') tell(x, 'input') // its number beside it
  }
  for (const [i, v, row] of s.boxes) (x => x && (x.value = v))(inRow(all<HTMLInputElement>(root, BOXES), i, row))
  const scroll = () => {
    for (const x of s.scrolls) (l => l.length === x.of && Object.assign(l[x.i], { scrollTop: x.top, scrollLeft: x.left }))(all(root, x.q))
  }
  scroll()
  if (s.scrolls.length) void Promise.resolve().then(scroll) // once more after uiBehave sorted a table again (its MutationObserver)
  const f = s.focus && elAt(root, s.focus)
  if (!f) return
  f.focus({ preventScroll: true })
  try {
    if (s.focus!.from !== undefined) (f as HTMLInputElement).setSelectionRange(s.focus!.from, s.focus!.to ?? s.focus!.from)
  } catch {} // a number's
}
