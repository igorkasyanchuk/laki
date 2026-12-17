// A45: laki_show's form: a flat JSON Schema (properties, required), its fields as an MCP server's question has them; a
// property's options ([{ value, label, text, image }]) are cards to pick from. Throws what's wrong, in the agent's words;
// a field that asks for a secret is refused: what you type goes to the
// agent. Pure: test/elicit.test.ts
import { type ElicitField, elicitOf } from './elicit.ts'
import { secretField } from './env.ts'
import { HIDDEN } from './types.ts'

export function askForm(schema: unknown): ElicitField[] {
  const s = schema as { properties?: Record<string, unknown>; required?: unknown } | null
  if (!s || typeof s !== 'object' || !s.properties || typeof s.properties !== 'object') throw new Error('form: a flat JSON Schema: { "properties": { "env": { "type": "string", "enum": ["staging", "prod"] } }, "required": ["env"] }')
  const props = Object.entries(s.properties)
  if (!props.length || props.length > 30) throw new Error('form: 1 to 30 fields')
  const cards = new Map<string, NonNullable<ElicitField['cards']>>()
  const plain = props.map(([name, raw]) => {
    const p = raw as { options?: unknown; title?: unknown; format?: unknown } | null
    if (secretField(name) || (typeof p?.title === 'string' && secretField(p.title)) || p?.format === 'password') throw new Error(`form: "${name}" asks for a secret, and what's typed comes back to you. Use laki_secret (laki secret request): the user types it where no agent sees it`)
    if (!p || !Array.isArray(p.options)) return [name, raw]
    const l = p.options.flatMap(o => (o && typeof o === 'object' && typeof o.value === 'string' && o.value ? [{ value: o.value, label: seen(o.label, 120) || seen(o.value, 120), ...(seen(o.text, 300) && { text: seen(o.text, 300) }), ...(typeof o.image === 'string' && o.image.trim() && { image: o.image.trim() }) }] : []))
    if (!l.length || l.length !== p.options.length || l.length > 12) throw new Error(`form: ${name}'s options: 1 to 12 of { value, label, text, image }`)
    cards.set(name, l)
    return [name, { ...p, type: 'string', enum: l.map(x => x.value), enumNames: l.map(x => x.label) }]
  })
  const v = elicitOf({ mcp_server_name: 'laki', mode: 'form', requested_schema: { ...s, properties: Object.fromEntries(plain) } }, 'form')
  if (!v || v.fields.length !== props.length) throw new Error('form: each field a string, number, integer, boolean or an enum of strings: nothing nested')
  return v.fields.map(f => ({ ...f, title: seen(f.title, 120) || f.name, ...(f.description && { description: seen(f.description, 500) }), ...(f.options && { options: f.options.map(o => ({ value: o.value, label: seen(o.label, 120) || o.value })) }), ...(cards.has(f.name) && { cards: cards.get(f.name)! }) }))
}
// words as you'd read them: no character that hides or turns what's beside it
const UNSEEN = new RegExp(HIDDEN.source, 'gu')
const seen = (x: unknown, n: number) => (typeof x === 'string' ? x.replace(UNSEEN, ' ').trim().slice(0, n) : '')
