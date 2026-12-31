// C55: what an MCP server says of its tools, prompts and resources loses the characters nobody sees (stripHidden: tag
// characters, zero-width ones, direction marks) before an agent reads it: a sentence only the model would read. A name
// stays as it is, since the agent calls back with it: one hidden there is said, not stripped
import type { HiddenIn } from '../shared/mcp.ts'
import { showHidden, stripHidden } from '../shared/types.ts'

const LISTS: Record<string, string> = { 'tools/list': 'tools', 'prompts/list': 'prompts', 'resources/list': 'resources', 'resources/templates/list': 'resourceTemplates' }
const WORDS = new Set(['description', 'title'])
const DATA = new Set(['default', 'const', 'enum', 'examples', '_meta']) // a schema's own values: the call uses them
const NAMED = new Set(['properties', 'patternProperties', '$defs', 'definitions', 'dependentSchemas']) // their keys are names the server gives: a property called default is a schema, not a value

export function cleanList(method: string, result: unknown): { result: unknown } & HiddenIn {
  const none = { result, n: 0, items: [], names: [] }
  if (method === 'initialize') { // the server's own words to the model
    const said = (result as { instructions?: unknown } | undefined)?.instructions
    const c = typeof said === 'string' ? stripHidden(said) : undefined
    return c?.removed ? { result: { ...(result as object), instructions: c.text }, n: c.removed, items: [{ name: 'its instructions', n: c.removed }], names: [] } : none
  }
  const key = Object.hasOwn(LISTS, method) ? LISTS[method] : ''
  const list = (result as Record<string, unknown> | undefined)?.[key]
  if (!Array.isArray(list)) return none
  let n = 0
  const walk = (x: unknown, names = false): unknown => {
    if (Array.isArray(x)) return x.map(y => walk(y))
    if (!x || typeof x !== 'object') return x
    return Object.fromEntries(Object.entries(x).map(([k, v]) => {
      if (!WORDS.has(k) || typeof v !== 'string') return [k, !names && DATA.has(k) ? v : walk(v, !names && NAMED.has(k))]
      const c = stripHidden(v)
      n += c.removed
      return [k, c.removed ? c.text : v]
    }))
  }
  const items: HiddenIn['items'] = []
  const names: string[] = []
  const clean = list.map(x => {
    const was = n
    const y = walk(x)
    const name = String((x as { name?: unknown } | null)?.name ?? '')
    const bare = stripHidden(name)
    if (n > was) items.push({ name: bare.text.slice(0, 60) || 'one with no name', n: n - was })
    if (bare.removed) names.push(showHidden(name).slice(0, 200))
    return y
  })
  return { result: n ? { ...(result as object), [key]: clean } : result, n, items, names }
}
// an answer whose question isn't known here (botTools.ts toolGate's), one of the lists' or initialize's; the same object
// when it had none
export const cleanAnswer = (result: unknown) => ['initialize', ...Object.keys(LISTS)].reduce((r, m) => cleanList(m, r).result, result)
// what one server's lists had, each item once however many agents ask (a list read again says the same)
export function hiddenAdd(was: HiddenIn | undefined, c: HiddenIn): HiddenIn | undefined {
  if (!c.n && !c.names.length) return was
  const items = [...(was?.items ?? []).filter(x => !c.items.some(y => y.name === x.name)), ...c.items].slice(0, 100)
  return { n: items.reduce((s, x) => s + x.n, 0), items, names: [...new Set([...(was?.names ?? []), ...c.names])].slice(0, 20) }
}
