// JsonView's finding and paths (U35), with no React so node tests it: a node's JSONPath, what a filter keeps of a tree
// or a log's rows, and what Unfold all opens
export const jsonPath = (parent: string, key: string, inArray: boolean) =>
  inArray ? `${parent}[${key}]` : /^[A-Za-z_\u0080-￿][\w\u0080-￿]*$/.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`
const isBox = (v: unknown): v is object => v !== null && typeof v === 'object'
export const kidsOf = (v: object): [string, unknown][] => (Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v))
const textOf = (v: unknown) => (typeof v === 'string' ? v : (JSON.stringify(v) ?? ''))

// what a filter finds in a tree: hits, how many keys (an object's, never an array's index) or values have the words; keep, each object or
// array that leads to one → the keys under it to show. ponytail: the first FOUND_MAX are kept to show (the rest are
// counted), and nothing under DEEP levels is looked at
export const FOUND_MAX = 500
const DEEP = 500
export const hasWords = (v: unknown, q: string) => textOf(v).toLowerCase().includes(q)
export function jsonFind(root: unknown, words: string): { hits: number; keep: Map<object, Set<string>> } {
  const q = words.trim().toLowerCase()
  const keep = new Map<object, Set<string>>()
  let hits = 0
  const look = (v: unknown, depth: number): boolean => {
    if (!isBox(v)) return hasWords(v, q) && ++hits <= FOUND_MAX
    if (depth > DEEP) return false
    const on = new Set<string>()
    const arr = Array.isArray(v)
    for (const k of Object.keys(v)) {
      const x = (v as Record<string, unknown>)[k]
      const named = !arr && k.toLowerCase().includes(q)
      // one hit a row: its key or its value
      if (named && !isBox(x) ? ++hits <= FOUND_MAX : [named && ++hits <= FOUND_MAX, look(x, depth + 1)].some(Boolean)) on.add(k)
    }
    if (on.size) keep.set(v, on)
    return on.size > 0
  }
  if (q) look(root, 0)
  return { hits, keep }
}
// a log's rows with the words in any of their values
export const rowsWith = <T extends Record<string, unknown>>(rows: T[], words: string): T[] => (q => (q ? rows.filter(r => Object.values(r).some(v => hasWords(v, q))) : rows))(words.trim().toLowerCase())

// Unfold all: the objects and arrays to open, the outer ones first, till about `max` rows are drawn (a big file stays quick)
export function unfoldAll(root: unknown, max = 2000): Set<object> {
  const open = new Set<object>()
  const todo = isBox(root) ? [root] : []
  let rows = 0
  for (let i = 0; i < todo.length && rows < max; i++) {
    open.add(todo[i])
    const kids = Object.values(todo[i])
    rows += Math.min(kids.length, 200) // a node draws its first 200
    for (const x of kids.slice(0, 200)) if (isBox(x)) todo.push(x)
  }
  return open
}

// a path inside another's value (a row folded away with it), by jsonPath's own steps
export const within = (path: string, outer: string) => path.startsWith(outer) && /^[.[]/.test(path.slice(outer.length))
