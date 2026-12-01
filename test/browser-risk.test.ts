// #8: which agent browser steps wait for the user's yes
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FACTS, riskOf, type Facts } from '../src/shared/browserRisk.ts'

const f = (o: Partial<Facts>): Facts => ({ label: '', tag: 'button', type: 'submit', submits: false, card: false, password: false, action: '', ...o })
test('#8 risk: payment, deletion, account and sending by their words; card or password fields; a plain click or form passes unless forms', () => {
  assert.equal(riskOf(f({ label: 'Place order', submits: true }), 'risky')?.kind, 'payment')
  assert.equal(riskOf(f({ label: 'Continue', submits: true, card: true }), 'risky')?.why, 'looks like a payment: the form has card fields')
  assert.equal(riskOf(f({ label: 'Delete project' }), 'risky')?.kind, 'delete')
  assert.equal(riskOf(f({ label: 'Save', submits: true, password: true }), 'risky')?.kind, 'account')
  assert.equal(riskOf(f({ label: 'Send message' }), 'risky')?.kind, 'send')
  assert.equal(riskOf(f({ label: 'Next page' }), 'risky'), undefined)
  assert.equal(riskOf(f({ label: 'Save draft', submits: true }), 'risky'), undefined)
  assert.equal(riskOf(f({ label: 'Save draft', submits: true }), 'forms')?.kind, 'form')
  assert.equal(riskOf(f({ label: 'Delete' }), 'off'), undefined)
  assert.equal(riskOf(f({ label: 'Removed items: 3' }), 'risky'), undefined) // whole words: "removed" isn't "remove"
})

// FACTS runs in the page: here on a stand-in DOM (a field with the focus in a form, Enter's case)
test('#8 facts: the words are one string; Enter in a field takes its form\'s submit button', () => {
  const button = { innerText: 'Pay now' }
  const form = { querySelectorAll: () => [{ autocomplete: 'cc-number', name: '', id: '', type: 'text' }], querySelector: () => button, getAttribute: () => '/pay' }
  const field = { tagName: 'INPUT', type: 'text', value: '4242', form, innerText: '', closest: () => null, getAttribute: () => null }
  const g = globalThis as { document?: unknown }
  g.document = { activeElement: field, querySelector: () => field }
  try {
    const got = FACTS('')!
    assert.equal(got.label, 'Pay now')
    assert.deepEqual([got.submits, got.card], [true, true])
    assert.equal(riskOf(got, 'risky')?.kind, 'payment')
    Object.assign(field, { getAttribute: (k: string) => (k === 'aria-label' ? 'Card  number' : null) })
    assert.equal(FACTS('#card')!.label, 'Card number')
  } finally {
    delete g.document
  }
})
