// A6: laki browser snapshot: the page's interactive elements, a line each with a short ref (e13) that click, fill,
// hover, select, check and drag take instead of a CSS selector (--ref e13). SNAP runs in the page (self-contained, as
// browserRisk.ts' FACTS): it marks each element it lists with REF_ATTR, its marks before gone, so a ref is that
// attribute's selector (refSel) and every op, the gate's FACTS too, finds the element the same way as by a selector.
// A page that moved on or re-rendered the element has no such mark: refGone. Never a field's value (a password's
// least): only whether it's filled. Pure but SNAP: test/browse-snapshot.test.ts
export const REF_ATTR = 'data-laki-ref'
export const SNAP_MAX = 300
export const isRef = (s: unknown): s is string => typeof s === 'string' && /^e\d{1,4}$/.test(s.trim())
export const refSel = (ref: string) => `[${REF_ATTR}="${ref.trim()}"]`
export const refGone = (ref: string) => `no element ${ref.trim()} on this page any more (it moved on, or the element was drawn again): run snapshot again for fresh refs`

// an element as SNAP reads it: its words, never a field's value
export type SnapEl = { tag: string; type?: string; role?: string; label?: string; text?: string; placeholder?: string; title?: string; alt?: string; button?: string /* an <input type=submit|button|reset>'s value: its words */; chosen?: string /* a <select>'s option */; checked?: boolean | 'mixed'; disabled?: boolean; expanded?: boolean; filled?: boolean }
export type Snap = { els: SnapEl[]; total: number }

// in the page: up to max visible interactive elements, in document order, each marked e1, e2…
export const SNAP = (attr: string, max: number) => {
  for (const el of document.querySelectorAll(`[${attr}]`)) el.removeAttribute(attr)
  const els: SnapEl[] = []
  let total = 0
  const clip = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  for (const n of document.querySelectorAll('a[href], button, input, select, textarea, summary, [role], [tabindex], [contenteditable=""], [contenteditable=true]')) {
    const el = n as HTMLElement
    const role = el.getAttribute('role')?.trim().toLowerCase() || undefined
    if (role === 'none' || role === 'presentation' || role === 'generic' || (el instanceof HTMLInputElement && el.type === 'hidden')) continue
    // a [role] alone: only a control's (a landmark, a list or a heading is no element to act on)
    const native = /^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) || el.isContentEditable || (el.hasAttribute('tabindex') && el.getAttribute('tabindex') !== '-1')
    if (role && !native && !/^(button|link|checkbox|radio|switch|tab|menuitem|menuitemcheckbox|menuitemradio|option|textbox|searchbox|combobox|listbox|slider|spinbutton|treeitem|gridcell)$/.test(role)) continue
    if (!role && el.getAttribute('tabindex') === '-1' && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName)) continue
    const box = el.getBoundingClientRect()
    if (!box.width || !box.height || (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))) continue
    if (++total > max) continue
    el.setAttribute(attr, `e${total}`)
    const input = el instanceof HTMLInputElement ? el : null
    const type = input?.type.toLowerCase()
    const by = el.getAttribute('aria-labelledby')
    const named = by ? by.split(/\s+/).map(id => document.getElementById(id)?.innerText ?? '').join(' ') : ''
    const field = !!input || el instanceof HTMLTextAreaElement || el.isContentEditable
    const aria = el.getAttribute('aria-checked')
    els.push({
      tag: el.tagName.toLowerCase(),
      ...(type && { type }),
      ...(role && { role }),
      label: clip(el.getAttribute('aria-label') || named || ((input || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) && (el as HTMLInputElement).labels?.[0]?.innerText) || ''),
      ...(!field && !(el instanceof HTMLSelectElement) && { text: clip(el.innerText) }),
      placeholder: clip(el.getAttribute('placeholder')),
      title: clip(el.getAttribute('title')),
      alt: clip((el.querySelector('img[alt]') as HTMLImageElement | null)?.alt),
      ...(type && /^(submit|button|reset)$/.test(type) && { button: clip(input!.value) }),
      ...(el instanceof HTMLSelectElement && { chosen: clip(el.selectedOptions[0]?.text) }),
      ...(input && /^(checkbox|radio)$/.test(type ?? '') ? { checked: input.indeterminate ? 'mixed' : input.checked } : aria && { checked: aria === 'mixed' ? 'mixed' : aria === 'true' }),
      ...((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true' ? { disabled: true } : {}),
      ...(el.hasAttribute('aria-expanded') && { expanded: el.getAttribute('aria-expanded') === 'true' }),
      ...(field && !/^(checkbox|radio|submit|button|reset|range|color|file)$/.test(type ?? '') && { filled: !!(el.isContentEditable ? el.innerText.trim() : (el as HTMLInputElement).value) }),
    })
  }
  return { els, total } satisfies Snap
}

// its role: the page's own, else the tag's (an input's by its type)
export function roleOf(e: SnapEl): string {
  if (e.role) return e.role
  const t = e.type ?? ''
  if (e.tag === 'a') return 'link'
  if (e.tag === 'button' || e.tag === 'summary') return 'button'
  if (e.tag === 'select') return 'combobox'
  if (e.tag === 'textarea') return 'textbox'
  if (e.tag === 'input') return /^(submit|button|reset|image)$/.test(t) ? 'button' : t === 'checkbox' ? 'checkbox' : t === 'radio' ? 'radio' : t === 'range' ? 'slider' : t === 'search' ? 'searchbox' : t === 'number' ? 'spinbutton' : t === 'file' ? 'file' : 'textbox'
  return e.tag
}
// its name, as a screen reader's: aria-label (or labelledby), its <label>, its text, then placeholder, title, alt; a
// submit input's own words; 80 characters at most. Never a field's value
export function nameOf(e: SnapEl): string {
  const n = [e.label, e.text, e.button && /^(submit|button|reset)$/.test(e.type ?? '') ? e.button : '', e.placeholder, e.title, e.alt].find(s => s?.trim()) ?? ''
  return n.length > 80 ? `${n.slice(0, 79)}…` : n
}
// a line: [e13] button "Sign in" disabled
export function snapLine(ref: string, e: SnapEl): string {
  const t = e.type ?? ''
  const state = [
    e.tag === 'input' && t && !/^(text|submit|button|reset|checkbox|radio)$/.test(t) && `type=${t}`,
    e.chosen && `"${e.chosen.slice(0, 40)}" chosen`,
    e.checked === 'mixed' ? 'mixed' : e.checked === true ? 'checked' : e.checked === false && 'unchecked',
    e.expanded !== undefined && (e.expanded ? 'expanded' : 'collapsed'),
    e.filled !== undefined && (e.filled ? 'filled' : 'empty'),
    e.disabled && 'disabled',
  ].filter(Boolean)
  return [`[${ref}]`, roleOf(e), JSON.stringify(nameOf(e)), ...state].join(' ')
}
// the whole answer's text: a line each, then how many weren't listed
export const snapText = (s: Snap, max = SNAP_MAX) =>
  [...s.els.map((e, i) => snapLine(`e${i + 1}`, e)), ...(s.total > max ? [`(${s.total - max} more not listed: ${max} at most; scroll or open a narrower page)`] : []), ...(s.total ? [] : ['(no interactive elements)'])].join('\n')
