// #8: an agent browser step that looks consequential (pay, send, delete, change an account) waits for the user's yes:
// main reads the element's facts in the page (FACTS, run there: self-contained) and riskOf says what it looks like;
// the daemon asks on a card (daemon/browserGate.ts). By the words on the element and its form, never by what the page
// says it is. Pure: test/browser-risk.test.ts
export type GateMode = 'off' | 'risky' | 'forms' // forms: every form sent too
export type RiskKind = 'payment' | 'send' | 'delete' | 'account' | 'form'
export type Risk = { kind: RiskKind; what: string; why: string }
export type Facts = { label: string; tag: string; type: string; submits: boolean; card: boolean; password: boolean; action: string }
export const RISKY = 'RISKY ' // main's error: the risk after it, as JSON

// in the page: the element (none: the focused one, as Enter's), its words and its form's
export const FACTS = (sel: string) => {
  const el = (sel ? document.querySelector(sel) : document.activeElement) as HTMLElement | null
  if (!el) return null
  const target = (el.closest('button, a, [role=button], input[type=submit], input[type=button], label') as HTMLElement | null) ?? el
  const form = (target as HTMLInputElement).form ?? target.closest('form')
  const input = target as HTMLInputElement
  // a select's words: its own, not every option's
  const words = [target.getAttribute('aria-label'), input.type === 'submit' || input.type === 'button' ? input.value : '', target.tagName === 'SELECT' ? target.getAttribute('name') : target.innerText, target.getAttribute('title')].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 120)
  const fields = form ? [...form.querySelectorAll('input')] : []
  const tag = target.tagName.toLowerCase()
  const editing = !sel && (tag === 'input' || tag === 'textarea') // Enter in a field: its form goes
  return {
    label: words || (editing && form ? (form.querySelector('[type=submit], button:not([type=button])') as HTMLElement | null)?.innerText?.trim().slice(0, 120) || '' : ''),
    tag,
    type: (input.type ?? '').toLowerCase(),
    submits: !!form && (editing ? tag === 'input' : (tag === 'button' && (input.type || 'submit') === 'submit') || (tag === 'input' && input.type === 'submit')),
    card: fields.some(f => /^cc-/.test(f.autocomplete) || /card.?(number|num)|cvc|cvv/i.test(`${f.name} ${f.id}`)),
    password: fields.some(f => f.type === 'password'),
    action: form?.getAttribute('action') ?? '',
  }
}

const WORDS: [RiskKind, RegExp][] = [
  ['payment', /\b(pay|payment|checkout|check out|place (your )?order|buy|purchase|order now|subscribe|upgrade|donate|confirm (order|purchase|payment)|transfer)\b/i],
  ['delete', /\b(delete|remove|destroy|erase|drop|wipe|deactivate|close (my |your )?account|cancel (my |your )?(subscription|plan|account))\b/i],
  ['account', /\b(change (password|email)|reset password|two.factor|2fa|security|revoke|api key|access token|transfer ownership|make (owner|admin))\b/i],
  ['send', /\b(send|post|publish|tweet|reply|comment|share|invite|submit (review|order|application))\b/i],
]
const WHY: Record<RiskKind, string> = { payment: 'looks like a payment', delete: 'looks like a deletion', account: "changes an account's access", send: 'sends or posts something', form: 'sends a form' }

export function riskOf(f: Facts | null, mode: GateMode): Risk | undefined {
  if (!f || mode === 'off') return
  const said = `${f.label} ${f.action}`
  const hit = WORDS.find(([, re]) => re.test(said))?.[0]
  const kind: RiskKind | undefined = f.submits && f.card ? 'payment' : hit ?? (f.submits && f.password ? 'account' : mode === 'forms' && f.submits ? 'form' : undefined)
  if (!kind) return
  const why = `${WHY[kind]}${f.card && kind === 'payment' ? ': the form has card fields' : f.password && kind === 'account' ? ': the form has a password field' : ''}`
  return { kind, what: f.label ? `"${f.label.slice(0, 60)}"` : `a ${f.tag}`, why }
}
// an op in a line (the live frame's caption, a lent tab's log: S61): its op and what it's on; a fill's text never shown
export const opLine = (r: { op: string; url?: string; ref?: string; selector?: string; key?: string; text?: string }) => [r.op, r.url ?? r.ref ?? r.selector, r.op === 'fill' ? '…' : r.key ?? r.text].filter(Boolean).join(' ').slice(0, 120)
