// --schema (laki ask, laki consult) and a workflow block's schema: (X22): an answer as JSON that matches a JSON Schema,
// one follow-up turn naming what was wrong. A small part of JSON Schema: type (one or a list), properties, required,
// additionalProperties, items, enum, const, minimum, maximum, minLength, maxLength, minItems, maxItems, anyOf, oneOf,
// pattern, and format's date-time, uri and email; anything else a schema says isn't checked (a workflow's is refused
// with one of UNREAD: schemaProblems). ponytail: no $ref, allOf or not; add one when a schema needs it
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
  anyOf?: Schema[]
  oneOf?: Schema[]
  pattern?: string // a regular expression (Unicode), anywhere in the text unless it has ^ and $
  format?: string
}

const kindOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const isObj = (v: unknown): v is Record<string, unknown> => kindOf(v) === 'object'

// a pattern against a text, in node's vm: its timeout ends one that backtracks for ever ((a+)+$), 100 ms, whatever its
// shape. spent: the ones that took that long in this check, not run on its other texts, and the time they all took (the
// daemon waits for it: CHECK_MS in all). Says what's wrong, if anything
const PATTERN_MAX = 500
const PATTERN_TEXT = 20_000
const PATTERN_MS = 100
const CHECK_MS = 500
const ERRORS_MAX = 100 // a check's mismatches: past it, the rest isn't looked at
type Spent = { slow: Set<string>; ms: number }
let box: object | undefined // one empty context for them all: a pattern and a text are its only data
function patternError(p: string, v: string, spent: Spent): string | undefined {
  const vm = (globalThis as { process?: NodeJS.Process }).process?.getBuiltinModule?.('node:vm') // none in the window, which checks no answers
  if (!vm) return "its pattern can't be checked here"
  if (p.length > PATTERN_MAX) return `its pattern is over ${PATTERN_MAX} characters`
  if (v.length > PATTERN_TEXT) return `over ${PATTERN_TEXT} characters, too long to check against its pattern`
  if (spent.slow.has(p) || spent.ms >= CHECK_MS) return `its pattern ${p} takes too long to check`
  const t0 = performance.now()
  try {
    box ??= vm.createContext(Object.create(null) as object)
    return vm.runInContext('new RegExp(p, "u").test(v)', Object.assign(box, { p, v }), { timeout: PATTERN_MS }) ? undefined : `doesn't match ${p}`
  } catch (e) {
    if ((e as { code?: string }).code !== 'ERR_SCRIPT_EXECUTION_TIMEOUT') return `its pattern ${p} isn't a regular expression`
    spent.slow.add(p)
    return `its pattern ${p} takes too long to check`
  } finally {
    spent.ms += performance.now() - t0
  }
}
const FORMATS: Record<string, (v: string) => boolean> = {
  'date-time': v => {
    const m = /^(\d{4})-(\d\d)-(\d\d)T([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d{1,9})?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/i.exec(v)
    return !!m && (d => d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3])(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))) // a day there is: no 30 February
  },
  uri: v => v.length <= 8000 && /^[a-z][a-z0-9+.-]*:\S+$/i.test(v) && URL.canParse(v),
  email: v => v.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v),
}

// what in v doesn't match s, each at its path ($.items[2].name: string expected, got number); [] when it matches
export function schemaErrors(s: Schema, v: unknown, at = '$', spent: Spent = { slow: new Set(), ms: 0 }): string[] {
  if (!isObj(s)) return (s as unknown) === false ? [`${at}: not allowed`] : [] // JSON Schema's true and false
  const t = kindOf(v)
  if (s.type !== undefined) {
    const want = [s.type].flat()
    if (!want.some(x => x === t || (x === 'number' && t === 'integer'))) return [`${at}: ${want.join(' or ')} expected, got ${t}`]
  }
  const out: string[] = []
  if (s.enum && !s.enum.some(e => same(e, v))) out.push(`${at}: one of ${some(s.enum.map(e => JSON.stringify(e)), ', ')} expected`)
  if ('const' in s && !same(s.const, v)) out.push(`${at}: ${JSON.stringify(s.const)} expected`)
  if (typeof v === 'number') {
    if (s.minimum !== undefined && v < s.minimum) out.push(`${at}: at least ${s.minimum}`)
    if (s.maximum !== undefined && v > s.maximum) out.push(`${at}: at most ${s.maximum}`)
  }
  if (typeof v === 'string') {
    const n = Array.from(v).length
    if (s.minLength !== undefined && n < s.minLength) out.push(`${at}: ${s.minLength} characters at least`)
    if (s.maxLength !== undefined && n > s.maxLength) out.push(`${at}: ${s.maxLength} characters at most`)
    const no = s.pattern !== undefined && patternError(String(s.pattern), v, spent)
    if (no) out.push(`${at}: ${no}`)
    if (s.format !== undefined && Object.hasOwn(FORMATS, s.format) && !FORMATS[s.format](v)) out.push(`${at}: ${s.format === 'email' ? 'an' : 'a'} ${s.format} expected`)
  }
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems) out.push(`${at}: ${s.minItems} items at least`)
    if (s.maxItems !== undefined && v.length > s.maxItems) out.push(`${at}: ${s.maxItems} items at most`)
    if (s.items !== undefined) for (let i = 0; i < v.length && out.length < ERRORS_MAX; i++) out.push(...schemaErrors(s.items, v[i], `${at}[${i}]`, spent))
  }
  if (isObj(v)) {
    for (const k of s.required ?? []) if (!Object.hasOwn(v, k)) out.push(`${at}.${k}: missing`)
    for (const [k, x] of Object.entries(v)) {
      if (out.length >= ERRORS_MAX) break
      const p = s.properties && Object.hasOwn(s.properties, k) ? s.properties[k] : undefined // never an inherited one (constructor)
      if (p !== undefined) out.push(...schemaErrors(p, x, `${at}.${k}`, spent))
      else if (s.additionalProperties === false) out.push(`${at}.${k}: not in the schema`)
      else if (isObj(s.additionalProperties)) out.push(...schemaErrors(s.additionalProperties, x, `${at}.${k}`, spent))
    }
  }
  for (const key of ['anyOf', 'oneOf'] as const) {
    if (!Array.isArray(s[key])) continue
    const each = s[key].map(x => schemaErrors(x, v, at, spent))
    const n = each.filter(e => !e.length).length
    if (!n) out.push(`${at}: matches none of its ${each.length} options (${key}): ${some(each.map((e, i) => `${i + 1}) ${e[0]}`), '; ')}`)
    else if (key === 'oneOf' && n > 1) out.push(`${at}: matches ${n} of its ${each.length} options, only one may (oneOf)`)
  }
  return out
}
// the first 20 of a schema's own values or options: a mismatch says those, not hundreds
const some = (l: string[], by: string) => (l.length > 20 ? [...l.slice(0, 20), `… (${l.length - 20} more)`] : l).join(by)

// what's wrong with a schema itself (a workflow's: check() refuses the block), each at its path; [] when it reads. lax:
// --schema's (schemaGiven), of any size, what Laki doesn't check in it passed over
const TYPES = ['string', 'number', 'integer', 'boolean', 'null', 'array', 'object']
const UNREAD = ['$ref', 'allOf', 'not', 'if', 'patternProperties', 'prefixItems'] // said, not skipped: what it asks would go unchecked
export const SCHEMA_MAX = 20_000 // characters: it goes with every prompt
export function schemaProblems(s: unknown, at = '$', depth = 0, lax = false): string[] {
  if (depth && typeof s === 'boolean') return []
  if (!isObj(s)) return [`${at}: a JSON object expected`]
  if (!depth && !lax && JSON.stringify(s).length > SCHEMA_MAX) return [`over ${SCHEMA_MAX} characters`]
  if (depth > 20 && !lax) return [`${at}: 20 levels deep at most`]
  const out: string[] = []
  const no = (k: string, want: string) => void out.push(`${at}.${k}: ${want}`)
  const types = [s.type].flat()
  if (s.type !== undefined && (!types.length || !types.every(t => TYPES.includes(String(t))))) no('type', `${TYPES.join(', ')}, or a list of them`)
  for (const k of ['minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems']) if (s[k] !== undefined && typeof s[k] !== 'number') no(k, 'a number expected')
  if (s.required !== undefined && !(Array.isArray(s.required) && s.required.every(x => typeof x === 'string'))) no('required', 'a list of names expected')
  if (s.enum !== undefined && !(Array.isArray(s.enum) && s.enum.length)) no('enum', 'a list of values expected')
  if (s.format !== undefined && typeof s.format !== 'string') no('format', 'its name expected')
  if (s.pattern !== undefined) {
    if (typeof s.pattern !== 'string' || s.pattern.length > PATTERN_MAX) no('pattern', `a regular expression of ${PATTERN_MAX} characters at most`)
    else
      try {
        new RegExp(s.pattern, 'u')
      } catch {
        no('pattern', `${s.pattern} isn't a regular expression`)
      }
  }
  if (!lax) for (const k of UNREAD) if (Object.hasOwn(s, k)) no(k, "Laki doesn't check it: write it out")
  if (s.properties !== undefined && !isObj(s.properties)) no('properties', 'a JSON object expected')
  else for (const [k, x] of Object.entries(s.properties ?? {})) out.push(...schemaProblems(x, `${at}.${k}`, depth + 1, lax))
  for (const k of ['items', 'additionalProperties']) if (s[k] !== undefined && !(lax && Array.isArray(s[k]))) out.push(...schemaProblems(s[k], `${at}.${k}`, depth + 1, lax)) // lax: items as a list, a tuple's, isn't checked
  for (const k of ['anyOf', 'oneOf']) {
    const l = s[k]
    if (l === undefined) continue
    if (!Array.isArray(l) || !l.length) no(k, 'a list of schemas expected')
    else l.forEach((x, i) => out.push(...schemaProblems(x, `${at}.${k}[${i}]`, depth + 1, lax)))
  }
  return out
}

// F281: what's wrong with an AI source's schema: as above, and it says an object or a list, what an extension's data is
export const dataSchemaBad = (s: unknown): string | undefined => schemaProblems(s)[0] ?? (['object', 'array'].includes(String((s as Schema).type)) ? undefined : '$.type: "object" or "array", what an extension’s data is')

// ---------- X22: the variables a workflow's block with a schema gives: {{steps.<id>.json}} and, by name, its fields

const FIELD = /^[\w-]{1,40}$/ // a key {{…}} can name; any other is in json only
const FIELDS_MAX = 100
// an answer's: json (all of it), json.risk, json.user.name: a string as it is, a number or yes/no as JSON has it, null
// '', an object or a list its JSON (an object's own fields too; For each takes a list). Past 100 fields, or 100,000
// characters of them: in json only
export function jsonFields(value: unknown): Record<string, string> {
  const out: Record<string, string> = { json: JSON.stringify(value) }
  let room = 100_000
  const walk = (v: unknown, at: string) => {
    if (!isObj(v)) return
    for (const [k, x] of Object.entries(v)) {
      if (!FIELD.test(k)) continue
      const text = x === null ? '' : typeof x === 'string' ? x : JSON.stringify(x)
      if (Object.keys(out).length > FIELDS_MAX || (room -= text.length) < 0) return
      out[`${at}.${k}`] = text
      walk(x, `${at}.${k}`)
    }
  }
  walk(value, 'json')
  return out
}
// the ones a schema names, and what each is (the inspector's preview, the variables list, '' for one an answer leaves out)
export function schemaFields(s: Schema): { name: string; what: string }[] {
  const out = new Map([['json', 'its answer, all of it as JSON']])
  const walk = (x: Schema | undefined, at: string) => {
    if (!isObj(x)) return
    for (const o of [...(Array.isArray(x.anyOf) ? x.anyOf : []), ...(Array.isArray(x.oneOf) ? x.oneOf : [])] as Schema[]) walk(o, at)
    if (!isObj(x.properties)) return
    for (const [k, p] of Object.entries(x.properties) as [string, Schema][]) {
      if (!FIELD.test(k) || out.size > FIELDS_MAX) continue
      const kind = !isObj(p) ? 'any value' : Array.isArray(p.enum) ? `one of ${p.enum.map(e => (typeof e === 'string' ? e : JSON.stringify(e))).join(', ')}` : 'const' in p ? JSON.stringify(p.const) : [p.type ?? 'any value'].flat().map(t => (t === 'boolean' ? 'true or false' : t === 'array' ? 'a list, as JSON' : t === 'object' ? 'an object, as JSON' : t)).join(' or ')
      out.set(`${at}.${k}`, `${kind}${Array.isArray(x.required) && x.required.includes(k) ? '' : ', optional'}`)
      walk(p, `${at}.${k}`)
    }
  }
  walk(s, 'json')
  return [...out].map(([name, what]) => ({ name, what }))
}
// what the inspector offers to begin with
const TEXT: Schema = { type: 'string', minLength: 1 }
export const SCHEMA_STARTERS: { name: string; schema: Schema }[] = [
  { name: 'Triage decision', schema: { type: 'object', required: ['risk', 'needs_human', 'reason'], additionalProperties: false, properties: { risk: { enum: ['low', 'medium', 'high'] }, needs_human: { type: 'boolean' }, reason: TEXT } } },
  { name: 'Review findings', schema: { type: 'object', required: ['verdict', 'findings'], additionalProperties: false, properties: { verdict: { enum: ['approve', 'changes'] }, findings: { type: 'array', maxItems: 20, items: { type: 'object', required: ['file', 'problem'], properties: { file: TEXT, line: { type: 'integer', minimum: 1 }, severity: { enum: ['low', 'medium', 'high'] }, problem: TEXT } } } } } },
  { name: 'Yes or no, with a reason', schema: { type: 'object', required: ['answer', 'reason'], additionalProperties: false, properties: { answer: { enum: ['yes', 'no'] }, reason: TEXT } } },
]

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
// --schema's: one that couldn't be checked (an enum that's no list, a pattern that doesn't read) refused before anyone's asked
export function schemaGiven(text: string): Schema {
  const s = schemaOf(text)
  const bad = schemaProblems(s, '$', 0, true)[0]
  if (bad) throw new Error(`the schema: ${bad}`)
  return s
}

// the JSON in an answer: all of it, else a fence's (```json first, the last one first), else from its first { or [ to its
// last } or ], else its last {…} that reads, or […] (a [link](…) or code before it; list: […] first)
export function jsonIn(text: string, list = false): { value?: unknown; error?: string } {
  const t = text.trim()
  const fences = [/```json\s*\n([\s\S]*?)\n\s*```/gi, /```\s*\n([\s\S]*?)\n\s*```/g].flatMap(re => [...t.matchAll(re)].map(m => m[1]).reverse())
  const from = t.search(/[{[]/)
  const all = [t, ...fences, ...(from < 0 ? [] : [t.slice(from, Math.max(t.lastIndexOf('}'), t.lastIndexOf(']')) + 1)])]
  for (const [open, close] of list ? ['[]', '{}'] : ['{}', '[]']) {
    const end = t.lastIndexOf(close)
    // ponytail: its last 200 {s: a longer JSON after prose with a bracket in it isn't found
    for (let i = t.lastIndexOf(open, end), n = 0; end > 0 && i >= 0 && n < 200; i = i ? t.lastIndexOf(open, i - 1) : -1, n++) all.push(t.slice(i, end + 1))
  }
  for (const x of all)
    try {
      return { value: JSON.parse(x) }
    } catch {}
  return { error: t ? 'no JSON in it' : 'it answered with no text' }
}

// ask (a turn, or a one-off when stateless: the question again with the answer and what was wrong) and check; one
// follow-up when it doesn't match. errors: [] when value matches
export type JsonAsked = { answer: string; value?: unknown; errors: string[]; tries: 1 | 2; first?: string[] /* the first answer's errors, when it took a follow-up */ }
export async function askJson(send: (text: string) => Promise<string>, question: string, schema: Schema, stateless = false, max = Infinity): Promise<JsonAsked> {
  const first = `${question}\n\n${schemaAsk(schema)}`
  const a = schemaCheck(schema, await send(first), max)
  if (!a.errors.length) return { ...a, tries: 1 }
  const again = stateless ? `${first}\n\nYour answer was:\n${a.answer.slice(0, 8000)}\n\nIt didn't match the schema: ${a.errors.slice(0, 20).join('; ')}. Answer again with the corrected JSON only.` : schemaAgain(a.errors)
  return { ...schemaCheck(schema, await send(again), max), tries: 2, first: a.errors }
}
// its parts, for an agent block's turns (daemon/workflow.ts), which end long after they're asked for
export const schemaAsk = (schema: Schema) => `Answer with JSON only, nothing around it, that matches this JSON Schema:\n${JSON.stringify(schema)}`
export const schemaAgain = (errors: string[]) => `That didn't match the schema: ${errors.slice(0, 20).join('; ')}. Answer again with the corrected JSON only, nothing around it.`
// max: the JSON's characters at most (a workflow's variable holds no more: cut, it would be JSON no longer)
export function schemaCheck(schema: Schema, answer: string, max = Infinity): { answer: string; value?: unknown; errors: string[] } {
  const j = jsonIn(answer, schema.type === 'array')
  if (j.error !== undefined) return { answer, errors: [`$: ${j.error}`] }
  const n = JSON.stringify(j.value).length
  return { answer, value: j.value, errors: n > max ? [`$: ${n} characters of JSON, ${max} at most`] : schemaErrors(schema, j.value) }
}
