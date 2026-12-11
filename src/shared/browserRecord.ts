// A7: Record in the agent browser's Take over (main's agentBrowser.ts agent-record): what you do on the page, kept as a
// flow that laki browser batch runs again. REC runs in the page (self-contained, as browserSnap.ts' SNAP): your clicks,
// a field's text as it's committed (its change, or Enter), a select's option, a checkbox or radio, Enter; each element
// by the steadiest selector that finds it alone (selCands, then its nth-of-type path). A password's, a card's or a
// one-time code's value never leaves the page (secret: its kind); stepOf masks text the secret check flags too. Either
// is a SLOT in the flow, which batch refuses to run till it's filled (in the file, or $LAKI_SECRET_<KIND>). Pure but
// REC: test/browser-record.test.ts
import { secretsIn } from './secrets.ts'
import { redactUrl } from './pageLog.ts'

export type RecEv = { kind: 'open' | 'click' | 'fill' | 'select' | 'check' | 'press'; sel?: string; text?: string; secret?: string; off?: boolean; key?: string; url?: string }
export type FlowStep = { op: string; url?: string; selector?: string; text?: string; off?: true; key?: string; [k: string]: unknown }
export const REC_BIND = '__lakiRec'
export const REC_MAX = 500 // the page's events kept; more are dropped
export const REC_OPS = ['open', 'click', 'fill', 'select', 'check', 'press']
const SLOT = /\{\{secret:([a-z]{1,20})\}\}/g
export const slotOf = (kind: string) => `{{secret:${/^[a-z]{1,20}$/.test(kind) ? kind : 'secret'}}}`

// an element's selectors, steadiest first: its id (not one that looks generated), a test id, its aria-label, its name,
// a class that looks hand-written; the page keeps the first that finds it alone. Self-contained: it runs in the page too
export const selCands = (el: { tag: string; id?: string; testid?: [string, string]; aria?: string; name?: string; cls?: string[] }) => {
  const q = (s: string) => JSON.stringify(s)
  const out: string[] = []
  if (el.id && !/\d{3,}|^:|^(radix|react|headlessui|mui|ember|ext-gen)[-:]?/i.test(el.id)) out.push(/^[A-Za-z][\w-]*$/.test(el.id) ? `#${el.id}` : `[id=${q(el.id)}]`)
  if (el.testid) out.push(`[${el.testid[0]}=${q(el.testid[1])}]`)
  if (el.aria) out.push(`${el.tag}[aria-label=${q(el.aria)}]`)
  if (el.name) out.push(`${el.tag}[name=${q(el.name)}]`)
  const cls = (el.cls ?? []).filter(c => /^[a-zA-Z][a-zA-Z_-]{2,40}$/.test(c) && !/^(css|sc|jsx|emotion|svelte|tw)-|^(active|selected|hover|focus|focused|open|disabled|checked|show|visible|hidden)$|^(is|has)-/.test(c))
  for (const c of cls) out.push(`${el.tag}.${c}`)
  if (cls.length > 1) out.push(`${el.tag}.${cls.join('.')}`)
  return out
}

// in the page: what you do, each to the binding as JSON (a RecEv); trusted events only (none a script made). Off with
// window.__lakiRecOff()
export const REC = (bind: string, cands: (el: object) => string[]) => {
  const w = window as unknown as Record<string, unknown>
  if (w.__lakiRecOff) return
  const say = (e: object) => (w[bind] as ((s: string) => void) | undefined)?.(JSON.stringify(e))
  const path = (el: Element) => {
    const parts: string[] = []
    for (let n: Element | null = el; n && n !== document.documentElement; n = n.parentElement) {
      const same = n.parentElement ? [...n.parentElement.children].filter(x => x.tagName === n!.tagName) : []
      parts.unshift(same.length > 1 ? `${n.tagName.toLowerCase()}:nth-of-type(${same.indexOf(n) + 1})` : n.tagName.toLowerCase())
    }
    return parts.join(' > ')
  }
  const sel = (el: Element) => {
    const tk = ['data-testid', 'data-test', 'data-cy', 'data-qa'].find(k => el.getAttribute(k))
    const a = (k: string) => el.getAttribute(k) || undefined
    for (const s of cands({ tag: el.tagName.toLowerCase(), id: el.id || undefined, testid: tk && [tk, el.getAttribute(tk)], aria: a('aria-label'), name: a('name'), cls: [...el.classList] }))
      try {
        if (document.querySelectorAll(s).length === 1) return s
      } catch {} // one the page's CSS can't read: the next
    return path(el)
  }
  const kind = (el: Element) =>
    el.matches('input[type=password], [autocomplete$="password"], [name*="pass" i]') ? 'password'
    : el.matches('[autocomplete^="cc-"], [name*="card" i], [name*="cvc" i], [name*="cvv" i]') ? 'card'
    : el.matches('[autocomplete="one-time-code"], [name*="otp" i]') ? 'code'
    : el.matches('[name*="secret" i], [name*="token" i], [name*="apikey" i], [name*="api_key" i], [name*="api-key" i]') ? 'secret' : undefined
  const textish = (t: EventTarget | null): t is HTMLInputElement | HTMLTextAreaElement => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !/^(checkbox|radio|submit|button|reset|file|hidden|image|range|color)$/.test(t.type))
  const said = new WeakMap<Element, string>() // a field's text as last told
  const fill = (el: HTMLInputElement | HTMLTextAreaElement) => {
    if (said.get(el) === el.value) return
    said.set(el, el.value)
    const k = kind(el)
    say({ kind: 'fill', sel: sel(el), ...(k ? { secret: k } : { text: el.value }) })
  }
  const on: [string, (e: Event) => void][] = [
    ['click', e => {
      if (!e.isTrusted || !(e.target instanceof Element)) return
      const el = e.target.closest('a, button, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=option], input, select, textarea, label') ?? e.target
      if (el.matches('input:not([type=submit]):not([type=button]):not([type=reset]):not([type=image]), select, textarea, option, label')) return // their change says it
      say({ kind: 'click', sel: sel(el) })
    }],
    ['change', e => {
      const t = e.target
      if (!e.isTrusted) return
      if (textish(t)) fill(t)
      else if (t instanceof HTMLSelectElement) say({ kind: 'select', sel: sel(t), text: t.selectedOptions[0]?.text.trim() || t.value })
      else if (t instanceof HTMLInputElement && (t.type === 'checkbox' || t.type === 'radio')) say({ kind: 'check', sel: sel(t), ...(!t.checked && { off: true }) })
    }],
    ['keydown', e => {
      const k = e as KeyboardEvent
      if (k.isTrusted && k.key === 'Enter' && !k.isComposing && k.target instanceof HTMLInputElement && textish(k.target)) fill(k.target), say({ kind: 'press', key: 'Enter' })
    }],
  ]
  for (const [k, f] of on) document.addEventListener(k, f, true)
  w.__lakiRecOff = () => {
    for (const [k, f] of on) document.removeEventListener(k, f, true)
    delete w.__lakiRecOff
  }
}

// an event as batch's step; text the secret check flags, or a field REC called secret, as a SLOT
export function stepOf(e: RecEv): FlowStep | undefined {
  const selector = typeof e.sel === 'string' && e.sel.trim() ? e.sel.trim().slice(0, 500) : undefined
  const text = typeof e.text === 'string' ? e.text.slice(0, 2000) : undefined
  if (e.kind === 'open') return typeof e.url === 'string' && /^\/|^https?:\/\//.test(e.url) ? { op: 'open', url: redactUrl(e.url) } : undefined
  if (!selector && e.kind !== 'press') return undefined
  if (e.kind === 'click') return { op: 'click', selector }
  if (e.kind === 'fill') return { op: 'fill', selector, text: e.secret !== undefined || text === undefined ? slotOf(String(e.secret ?? 'secret')) : secretsIn(text).length ? slotOf('secret') : text }
  if (e.kind === 'select') return text ? { op: 'select', selector, text } : undefined
  if (e.kind === 'check') return { op: 'check', selector, ...(e.off === true && { off: true as const }) }
  if (e.kind === 'press') return e.key === 'Enter' ? { op: 'press', key: 'Enter' } : undefined
}
// the flow: each event's step; a field filled again with nothing between, only its last text
export function flowOf(evs: RecEv[]): FlowStep[] {
  const out: FlowStep[] = []
  for (const e of evs.slice(0, REC_MAX)) {
    const s = stepOf(e)
    if (!s) continue
    const last = out.at(-1)
    if (s.op === 'fill' && last?.op === 'fill' && last.selector === s.selector) out[out.length - 1] = s
    else out.push(s)
  }
  return out
}
export const slotsIn = (steps: FlowStep[]) => steps.filter(s => typeof s.text === 'string' && /\{\{secret:/.test(s.text)).length

// a flow file's steps (batch's JSON: { steps: [...] } or the list), each a known op with known keys; a SLOT filled from
// fill(kind) ($LAKI_SECRET_<KIND>) or refused, saying which step. ops: the ops it may run
const KEYS = new Set(['op', 'url', 'selector', 'ref', 'text', 'off', 'key', 'to', 'px', 'edge', 'expect', 'leave', 'act', 'n', 'keep', 'failed'])
export function flowSteps(raw: string, ops: string[], fill?: (kind: string) => string | undefined): FlowStep[] {
  let x: unknown
  try {
    x = JSON.parse(raw)
  } catch {
    throw new Error('laki browser batch: a flow file is JSON ({ "steps": [...] }), or a step a line')
  }
  const list = Array.isArray(x) ? x : (x as { steps?: unknown })?.steps
  if (!Array.isArray(list)) throw new Error('laki browser batch: no steps in that JSON ({ "steps": [...] })')
  return list.map((s, i) => {
    const at = `laki browser batch: step ${i + 1}`
    if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error(`${at}: not a step ({ "op": … })`)
    const step = s as FlowStep
    if (!ops.includes(step.op)) throw new Error(`${at}: ${String(step.op)} is no op (${ops.join(', ')})`)
    const odd = Object.keys(step).find(k => !KEYS.has(k))
    if (odd) throw new Error(`${at}: ${odd}? its keys: ${[...KEYS].join(', ')}`)
    if (typeof step.text !== 'string' || !/\{\{secret:/.test(step.text)) return step
    const text = step.text.replace(SLOT, (_, kind: string) => {
      const v = fill?.(kind)
      if (v === undefined) throw new Error(`${at} fills a secret left out when it was recorded (${slotOf(kind)}): put it in the flow file, or set $LAKI_SECRET_${kind.toUpperCase()}`)
      return v
    })
    return { ...step, text }
  })
}
