// A7: Record in the agent browser's Take over (shared/browserRecord.ts): the page's events as laki browser batch's
// steps, each element by its steadiest selector, a secret never in the flow; a flow file's steps checked and its
// secrets refused till filled
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flowOf, flowSteps, REC, type RecEv, secretKind, selCands, slotOf, slotsIn, stepOf } from '../src/shared/browserRecord.ts'

test('A7: selectors, steadiest first: an id (not a generated one), a test id, aria-label, name, a hand-written class', () => {
  assert.deepEqual(selCands({ tag: 'button', id: 'save', testid: ['data-testid', 'save-btn'], aria: 'Save "draft"', name: 'go', cls: ['btn', 'btn-primary', 'css-1x2y3z', 'active', 'is-busy'] }), [
    '#save',
    '[data-testid="save-btn"]',
    'button[aria-label="Save \\"draft\\""]',
    'button[name="go"]',
    'button.btn',
    'button.btn-primary',
    'button.btn.btn-primary',
  ])
  assert.deepEqual(selCands({ tag: 'input', id: ':r1:' }), [], "React's useId: no")
  assert.deepEqual(selCands({ tag: 'div', id: 'ember1234' }), [])
  assert.deepEqual(selCands({ tag: 'div', id: 'a b' }), ['[id="a b"]'])
  assert.deepEqual(selCands({ tag: 'span', cls: ['x9', 'sc-abc', 'selected'] }), [], 'no class that looks hand-written')
})

test('A7: events to batch steps: an open, clicks, a field once (its last text), a select, a checkbox off, Enter; a secret never in the flow', () => {
  const evs: RecEv[] = [
    { kind: 'open', url: '/login?next=%2Fhome' },
    { kind: 'fill', sel: '#email', text: 'a@b.co' },
    { kind: 'fill', sel: '#email', text: 'ann@b.co' },
    { kind: 'fill', sel: 'input[name="password"]', secret: 'password' },
    { kind: 'fill', sel: '#note', text: 'key sk-ant-api03-fakefakefakefakefakefakefakefakefakefakefakefake' },
    { kind: 'select', sel: '#country', text: 'Ukraine' },
    { kind: 'check', sel: '#terms', off: true },
    { kind: 'press', key: 'Enter' },
    { kind: 'press', key: 'Tab' },
    { kind: 'click', sel: 'button.submit' },
    { kind: 'click', sel: '' },
    { kind: 'fill', sel: '#card', secret: 'card' },
    { kind: 'open', url: 'javascript:alert(1)' },
  ]
  const steps = flowOf(evs)
  assert.deepEqual(steps, [
    { op: 'open', url: '/login?next=%2Fhome' },
    { op: 'fill', selector: '#email', text: 'ann@b.co' },
    { op: 'fill', selector: 'input[name="password"]', text: '{{secret:password}}' },
    { op: 'fill', selector: '#note', text: '{{secret:secret}}' },
    { op: 'select', selector: '#country', text: 'Ukraine' },
    { op: 'check', selector: '#terms', off: true },
    { op: 'press', key: 'Enter' },
    { op: 'click', selector: 'button.submit' },
    { op: 'fill', selector: '#card', text: '{{secret:card}}' },
  ])
  assert.equal(slotsIn(steps), 3)
  assert.ok(!JSON.stringify(steps).includes('sk-ant'), 'the secret check masks what it flags')
  assert.equal(slotOf('Weird Kind!'), '{{secret:secret}}')
  // a URL's token masked (pageLog.ts redactUrl)
  assert.doesNotMatch(JSON.stringify(flowOf([{ kind: 'open', url: 'http://localhost:3000/cb?token=abc123secret' }])), /abc123secret/)
})

test("A7: a flow file's steps: known ops and keys; a secret's slot refused till filled, from $LAKI_SECRET_<KIND> or the file", () => {
  const ops = ['open', 'click', 'fill', 'press']
  const flow = JSON.stringify({ laki: 'browser-flow', steps: [{ op: 'open', url: '/login' }, { op: 'fill', selector: '#pw', text: '{{secret:password}}' }, { op: 'press', key: 'Enter' }] })
  assert.throws(() => flowSteps(flow, ops), /step 2 fills a secret left out when it was recorded \(\{\{secret:password\}\}\): put it in the flow file, or set \$LAKI_SECRET_PASSWORD/)
  assert.deepEqual(flowSteps(flow, ops, k => (k === 'password' ? 'fake-secret' : undefined))[1], { op: 'fill', selector: '#pw', text: 'fake-secret' })
  assert.deepEqual(flowSteps('[{"op":"click","selector":"a"}]', ops), [{ op: 'click', selector: 'a' }], 'a plain list too')
  assert.throws(() => flowSteps('[{"op":"rm","selector":"a"}]', ops), /step 1: rm is no op/)
  assert.throws(() => flowSteps('[{"op":"click","selector":"a","files":["/etc/passwd"]}]', ops), /step 1: files\?/)
  assert.throws(() => flowSteps('{"steps":"no"}', ops), /no steps in that JSON/)
  assert.throws(() => flowSteps('{oops', ops), /a flow file is JSON/)
})

// S20: a secret field by what the page says of it, never only its name: a password field a Show password toggle made
// text, an id or aria-label alone (apiKey, One-time code), its label's words; plain fields stay plain
test('S20: secretKind: a revealed password, an id, aria-label, placeholder or label alone; plain ones stay plain', () => {
  assert.equal(secretKind({ wasPassword: true, type: 'text' }), 'password', 'a revealed password, no name')
  assert.equal(stepOf({ kind: 'fill', sel: '#x', secret: secretKind({ wasPassword: true, type: 'text' }) })?.text, '{{secret:password}}')
  assert.equal(secretKind({ id: 'apiKey' }), 'secret')
  assert.equal(secretKind({ aria: 'One-time code' }), 'code')
  assert.equal(secretKind({ label: 'Card number' }), 'card')
  assert.equal(secretKind({ placeholder: 'Passcode' }), 'password')
  assert.equal(secretKind({ autocomplete: 'cc-number' }), 'card')
  assert.equal(secretKind({ autocomplete: 'one-time-code' }), 'code')
  assert.equal(secretKind({ name: 'access_token' }), 'secret')
  assert.equal(secretKind({ name: 'user_pass1' }), 'password')
  assert.equal(secretKind({ label: '2FA' }), 'code')
  for (const m of [{ name: 'passenger' }, { id: 'discard' }, { label: 'Email (cc)' }, { aria: 'Search' }, { name: 'tokenizer_mode' }, {}]) assert.equal(secretKind(m), undefined, JSON.stringify(m))
})

// REC in a page of its own (a few DOM classes, enough for it): a password field typed in, then a Show password toggle
// (the page makes it text on the click), then committed: its kind kept, never its value; a switch by its role
test('S20: REC keeps a revealed password a password; a role=switch records its own selector', () => {
  const g = globalThis as Record<string, unknown>
  const listeners: Record<string, ((e: object) => void)[]> = {}
  class El {
    tagName: string; id = ''; attrs: Record<string, string> = {}; parentElement: El | null = null; children: El[] = []; classList: string[] = []; role?: string
    constructor(tag: string, attrs: Record<string, string> = {}) { this.tagName = tag.toUpperCase(); this.attrs = attrs; this.id = attrs.id ?? '' }
    getAttribute(k: string) { return this.attrs[k] ?? null }
    matches(s: string) { return s.split(',').some(x => x.trim().split(':')[0] === this.tagName.toLowerCase() || (this.role && x.trim() === `[role=${this.role}]`)) }
    closest(s: string): El | null { return this.matches(s) ? this : (this.parentElement?.closest(s) ?? null) }
  }
  class Input extends El { type: string; value = ''; labels = []; constructor(attrs: Record<string, string>) { super('input', attrs); this.type = attrs.type ?? 'text' } }
  const root = new El('html')
  const body = new El('body')
  body.parentElement = root
  const field = new Input({ type: 'password' })
  const toggle = new El('button', { 'aria-label': 'Show' })
  const sw = new El('div', { 'aria-label': 'Dark mode' })
  sw.role = 'switch'
  const icon = new El('svg')
  icon.parentElement = sw
  for (const x of [field, toggle, sw]) (x.parentElement = body), body.children.push(x)
  const said: RecEv[] = []
  Object.assign(g, {
    window: { __lakiRec: (j: string) => said.push(JSON.parse(j)) },
    Element: El, HTMLInputElement: Input, HTMLTextAreaElement: class {}, HTMLSelectElement: class {},
    document: {
      documentElement: root,
      addEventListener: (k: string, f: (e: object) => void) => (listeners[k] ??= []).push(f),
      removeEventListener: () => {},
      querySelectorAll: (s: string) => (s === 'input[type=password]' ? [field].filter(f => f.type === 'password') : [field, toggle, sw].filter(x => s === `${x.tagName.toLowerCase()}[aria-label=${JSON.stringify(x.attrs['aria-label'])}]`)),
      getElementById: () => null,
    },
  })
  try {
    REC('__lakiRec', selCands as (el: object) => string[], secretKind as (m: object) => string | undefined)
    const fire = (type: string, target: object) => listeners[type]?.forEach(f => f({ type, target, isTrusted: true }))
    fire('focusin', field)
    field.value = 'hunter2'
    fire('input', field)
    fire('click', toggle)
    field.type = 'text' // the page's own handler, after the capture
    fire('change', field)
    fire('click', icon)
    assert.deepEqual(said.find(e => e.kind === 'fill'), { kind: 'fill', sel: 'body > input', secret: 'password' })
    assert.ok(!JSON.stringify(said).includes('hunter2'), 'its value never leaves the page')
    assert.equal(said.at(-1)?.sel, 'div[aria-label="Dark mode"]', 'the switch, not its svg')
  } finally {
    for (const k of ['window', 'Element', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'document']) delete g[k]
  }
})
