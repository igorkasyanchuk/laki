// A7: Record in the agent browser's Take over (shared/browserRecord.ts): the page's events as laki browser batch's
// steps, each element by its steadiest selector, a secret never in the flow; a flow file's steps checked and its
// secrets refused till filled
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flowOf, flowSteps, type RecEv, selCands, slotOf, slotsIn } from '../src/shared/browserRecord.ts'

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
