// #1: an MCP server's question in the middle of a tool call (MCP elicitation), as claude's Elicitation hook gives it:
// a form (requested_schema: an object of flat fields, MCP's primitive types) or a link to open. The daemon holds the
// hook while the card waits (core.ts elicitWait); the card's answer goes back as claude's JSON. Pure: test/elicit.test.ts
export type ElicitField = {
  name: string
  title: string
  type: 'string' | 'number' | 'integer' | 'boolean' | 'enum'
  description?: string
  options?: { value: string; label: string }[] // enum's
  more?: number // U58: options past OPTIONS_MAX, not shown
  required: boolean
  default?: string | number | boolean
  min?: number // a number's, a string's length
  max?: number
  format?: string // email, uri, date, date-time
  cards?: { value: string; label: string; text?: string; image?: string | number }[] // A45: an enum's options as cards, laki_show's (image: the file it names, then its place in the popup's)
}
export type ElicitView = { id: string; server: string; message: string; mode: 'form' | 'url'; url?: string; fields: ElicitField[]; at: number }
export type ElicitAction = 'accept' | 'decline' | 'cancel'

export const OPTIONS_MAX = 50
const str = (x: unknown, n: number) => (typeof x === 'string' ? x.slice(0, n) : undefined)
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)

// the hook's payload as a card; undefined: not one Laki can show (claude's own dialog then)
export function elicitOf(pl: unknown, id: string, at = Date.now()): ElicitView | undefined {
  const p = pl as { mcp_server_name?: unknown; message?: unknown; mode?: unknown; url?: unknown; requested_schema?: unknown }
  if (!p || typeof p !== 'object' || typeof p.mcp_server_name !== 'string') return
  const mode = p.mode === 'url' || (p.mode === undefined && typeof p.url === 'string' && !p.requested_schema) ? 'url' : 'form'
  const base = { id, server: p.mcp_server_name.slice(0, 80), message: str(p.message, 2000) ?? '', mode, at } as const
  if (mode === 'url') {
    const url = str(p.url, 2000)
    return url && /^https?:\/\//i.test(url) ? { ...base, url, fields: [] } : undefined // a link Laki opens: the web's only
  }
  const s = p.requested_schema as { properties?: Record<string, unknown>; required?: unknown } | undefined
  const props = s && typeof s === 'object' && s.properties && typeof s.properties === 'object' ? Object.entries(s.properties).slice(0, 30) : []
  const req = new Set(Array.isArray(s?.required) ? s.required.filter(x => typeof x === 'string') : [])
  const fields: ElicitField[] = []
  for (const [name, raw] of props) {
    const f = raw as { type?: unknown; title?: unknown; description?: unknown; enum?: unknown; enumNames?: unknown; oneOf?: unknown; default?: unknown; minimum?: unknown; maximum?: unknown; minLength?: unknown; maxLength?: unknown; format?: unknown }
    if (!f || typeof f !== 'object') return // a field it can't read: the whole form goes to claude's own dialog
    const one = Array.isArray(f.oneOf) ? f.oneOf.filter((o): o is { const: string; title?: string } => typeof o?.const === 'string') : []
    const en = Array.isArray(f.enum) ? f.enum.filter((x): x is string => typeof x === 'string') : one.map(o => o.const)
    const names = Array.isArray(f.enumNames) ? f.enumNames : one.map(o => o.title)
    const type = en.length ? 'enum' : f.type === 'string' || f.type === 'number' || f.type === 'integer' || f.type === 'boolean' ? f.type : undefined
    if (!type) return
    const d = f.default
    fields.push({
      name: name.slice(0, 80),
      title: str(f.title, 120) || name,
      type,
      ...(str(f.description, 500) && { description: str(f.description, 500) }),
      ...(type === 'enum' && { options: en.slice(0, OPTIONS_MAX).map((v, i) => ({ value: v, label: (typeof names[i] === 'string' && names[i]) || v })), ...(en.length > OPTIONS_MAX && { more: en.length - OPTIONS_MAX }) }),
      required: req.has(name),
      ...((typeof d === 'string' || typeof d === 'boolean' || num(d) !== undefined) && { default: d as string | number | boolean }),
      ...((x => x !== undefined && { min: x })(num(f.minimum) ?? num(f.minLength))),
      ...((x => x !== undefined && { max: x })(num(f.maximum) ?? num(f.maxLength))),
      ...(str(f.format, 20) && { format: str(f.format, 20) }),
    })
  }
  return { ...base, fields }
}

// a field's start value on the card
export const fieldStart = (f: ElicitField): string | boolean => (f.type === 'boolean' ? f.default === true : f.default !== undefined ? String(f.default) : '')

// the card's values as the content to send, each as its type; error: the first one that won't do (said on the card)
export function elicitContent(fields: ElicitField[], values: Record<string, unknown>): { content?: Record<string, string | number | boolean>; error?: string } {
  const content: Record<string, string | number | boolean> = {}
  for (const f of fields) {
    const v = values[f.name]
    if (f.type === 'boolean') {
      content[f.name] = v === true
      continue
    }
    const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
    if (!s) {
      if (f.required) return { error: `${f.title} is needed` }
      continue
    }
    if (f.type === 'enum') {
      if (!f.options?.some(o => o.value === s)) return { error: `${f.title}: pick one of the list` }
      content[f.name] = s
    } else if (f.type === 'number' || f.type === 'integer') {
      const n = Number(s)
      if (!Number.isFinite(n) || (f.type === 'integer' && !Number.isInteger(n))) return { error: `${f.title}: ${f.type === 'integer' ? 'a whole number' : 'a number'}` }
      if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) return { error: `${f.title}: ${f.min ?? '…'} to ${f.max ?? '…'}` }
      content[f.name] = n
    } else {
      if ((f.min !== undefined && s.length < f.min) || (f.max !== undefined && s.length > f.max)) return { error: `${f.title}: ${f.min ?? 0} to ${f.max ?? '…'} characters` }
      if (f.format === 'email' && !/^[^\s@]+@[^\s@]+$/.test(s)) return { error: `${f.title}: an email address` }
      if (f.format === 'uri' && !/^[a-z][\w+.-]*:\S+$/i.test(s)) return { error: `${f.title}: a link` }
      content[f.name] = s
    }
  }
  return { content }
}

// what claude's hook prints: the answer as its JSON (accept with the content; decline; cancel)
export const elicitOut = (action: ElicitAction, content?: Record<string, unknown>) => ({ hookSpecificOutput: { hookEventName: 'Elicitation', action, ...(action === 'accept' && content && { content }) } })
