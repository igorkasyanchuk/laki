// --schema (laki ask, laki consult): an answer as JSON that matches a JSON Schema, one follow-up turn naming what was
// wrong. A small part of JSON Schema: type (one or a list), properties, required, additionalProperties, items, enum,
// const, minimum, maximum, minLength, maxLength, minItems, maxItems; anything else a schema says isn't checked.
// ponytail: no $ref, oneOf/anyOf/allOf, pattern or format; add one when a schema needs it
export type Schema = {
  type?: string | string[]
  properties?: Record<string, Schema>
  required?: string[]
  additionalProperties?: boolean | Schema
  items?: Schema
  enum?: unknown[]
  const?: unknown
  minimum?: number
  maximum?: number
  minLength?: number
  maxLength?: number
  minItems?: number
  maxItems?: number
}

const kindOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const isObj = (v: unknown): v is Record<string, unknown> => kindOf(v) === 'object'

// what in v doesn't match s, each at its path ($.items[2].name: string expected, got number); [] when it matches
export function schemaErrors(s: Schema, v: unknown, at = '$'): string[] {
  const t = kindOf(v)
  if (s.type !== undefined) {
    const want = [s.type].flat()
    if (!want.some(x => x === t || (x === 'number' && t === 'integer'))) return [`${at}: ${want.join(' or ')} expected, got ${t}`]
  }
  const out: string[] = []
  if (s.enum && !s.enum.some(e => same(e, v))) out.push(`${at}: one of ${s.enum.map(e => JSON.stringify(e)).join(', ')} expected`)
  if ('const' in s && !same(s.const, v)) out.push(`${at}: ${JSON.stringify(s.const)} expected`)
  if (typeof v === 'number') {
    if (s.minimum !== undefined && v < s.minimum) out.push(`${at}: at least ${s.minimum}`)
    if (s.maximum !== undefined && v > s.maximum) out.push(`${at}: at most ${s.maximum}`)
  }
  if (typeof v === 'string') {
    const n = Array.from(v).length
    if (s.minLength !== undefined && n < s.minLength) out.push(`${at}: ${s.minLength} characters at least`)
    if (s.maxLength !== undefined && n > s.maxLength) out.push(`${at}: ${s.maxLength} characters at most`)
  }
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems) out.push(`${at}: ${s.minItems} items at least`)
    if (s.maxItems !== undefined && v.length > s.maxItems) out.push(`${at}: ${s.maxItems} items at most`)
    if (s.items) v.forEach((x, i) => out.push(...schemaErrors(s.items!, x, `${at}[${i}]`)))
  }
  if (isObj(v)) {
    for (const k of s.required ?? []) if (!Object.hasOwn(v, k)) out.push(`${at}.${k}: missing`)
    for (const [k, x] of Object.entries(v)) {
      const p = s.properties && Object.hasOwn(s.properties, k) ? s.properties[k] : undefined // never an inherited one (constructor)
      if (p) out.push(...schemaErrors(p, x, `${at}.${k}`))
      else if (s.additionalProperties === false) out.push(`${at}.${k}: not in the schema`)
      else if (isObj(s.additionalProperties)) out.push(...schemaErrors(s.additionalProperties, x, `${at}.${k}`))
    }
  }
  return out
}

// a schema as given (a file's text): an object, else what's wrong with it
export function schemaOf(text: string): Schema {
  let s: unknown
  try {
    s = JSON.parse(text)
  } catch (e) {
    throw new Error(`the schema isn't JSON: ${(e as Error).message}`)
  }
  if (!isObj(s)) throw new Error('the schema: a JSON object ({"type": "object", …})')
  return s as Schema
}

// the JSON in an answer: all of it, else a ```json fence's, else from its first { or [ to its last } or ]
export function jsonIn(text: string): { value?: unknown; error?: string } {
  const t = text.trim()
  const tries = [t, /```(?:json)?\s*\n([\s\S]*?)\n\s*```/.exec(t)?.[1], (i => (i < 0 ? undefined : t.slice(i, Math.max(t.lastIndexOf('}'), t.lastIndexOf(']')) + 1)))(t.search(/[{[]/))]
  for (const x of tries)
    if (x?.trim())
      try {
        return { value: JSON.parse(x) }
      } catch {}
  return { error: t ? 'no JSON in it' : 'it answered with no text' }
}

// ask (a turn, or a one-off when stateless: the question again with the answer and what was wrong) and check; one
// follow-up when it doesn't match. errors: [] when value matches
export type JsonAsked = { answer: string; value?: unknown; errors: string[]; tries: 1 | 2; first?: string[] /* the first answer's errors, when it took a follow-up */ }
export async function askJson(send: (text: string) => Promise<string>, question: string, schema: Schema, stateless = false): Promise<JsonAsked> {
  const first = `${question}\n\nAnswer with JSON only, nothing around it, that matches this JSON Schema:\n${JSON.stringify(schema)}`
  const check = (answer: string): { answer: string; value?: unknown; errors: string[] } => (j => (j.error !== undefined ? { answer, errors: [`$: ${j.error}`] } : { answer, value: j.value, errors: schemaErrors(schema, j.value) }))(jsonIn(answer))
  const a = check(await send(first))
  if (!a.errors.length) return { ...a, tries: 1 }
  const wrong = a.errors.slice(0, 20).join('; ')
  const again = stateless ? `${first}\n\nYour answer was:\n${a.answer.slice(0, 8000)}\n\nIt didn't match the schema: ${wrong}. Answer again with the corrected JSON only.` : `That didn't match the schema: ${wrong}. Answer again with the corrected JSON only, nothing around it.`
  return { ...check(await send(again)), tries: 2, first: a.errors }
}
