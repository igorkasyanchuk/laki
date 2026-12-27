// R301: a diff for a reviewer that reads PART_MAX characters a call: its files in parts, the code first, then the tests,
// then the docs, PARTS_MAX of them. What it won't read is named (left), so no one takes a part for the whole, one too long
// with how far it was read: Read the rest goes on from there; lock files and generated ones are named to the reviewer and
// never sent. Pure (test/review-parts.test.ts)
import { LOCKFILE } from './overlap.ts'

export const PART_MAX = 60_000
export const PARTS_MAX = 4
// left: the ones not read, every one (Read the rest reads these alone); one read in part says how far. ponytail: all of
// them are in the view, 5,000 are some 300 KB; a count and the diff again if that's ever too much
export type PartsRead = { files: number; of: number; left?: string[] }
const GENERATED = /(^|\/)(dist|vendor|__generated__|generated)\/|\.(min\.(js|css)|map|snap|pb\.go|g\.dart)$|[._]generated\.[a-z]+$/i
const TESTS = /(^|\/)(tests?|__tests__|specs?)\/|[._-](test|spec)s?\.[a-z0-9]+$/i
const DOCS = /\.(md|mdx|markdown|txt|rst|adoc)$/i
const nameOf = (d: string) => (/^\+\+\+ "?b\/(.+?)"?\t?$/m.exec(d) ?? /^--- "?a\/(.+?)"?\t?$/m.exec(d) ?? /^diff --git "?a\/(.+?)"? "?b\//.exec(d))?.[1] ?? 'a file'
const upTo = (name: string, n: number) => (n ? `${name} (its first ${n} characters only)` : name)
const UP_TO = /^(.*) \(its first (\d+) characters only\)$/s
// only: the files named left before (Read the rest)
export function reviewParts(diff: string, only?: string[]): { parts: string[]; read: PartsRead } {
  const want = only && new Map(only.map(f => (m => (m ? ([m[1], Number(m[2])] as const) : ([f, 0] as const)))(UP_TO.exec(f))))
  const all = diff.split(/^(?=diff --git )/m).filter(d => d.trim()).map(text => ({ text, name: nameOf(text) })).filter(f => !want || want.has(f.name))
  const made = all.filter(f => LOCKFILE.test(f.name) || GENERATED.test(f.name))
  const rank = (f: { name: string }) => (DOCS.test(f.name) ? 2 : TESTS.test(f.name) ? 1 : 0)
  const files = all.filter(f => !made.includes(f)).sort((a, b) => rank(a) - rank(b)) // a stable sort: git's order in each
  const parts: string[] = []
  const left: string[] = []
  let read = 0
  for (const f of files) {
    const from = want?.get(f.name) ?? 0
    const rest = f.text.slice(from)
    const long = rest.length > PART_MAX
    const text = `${from ? `\n(${f.name}'s diff, from its character ${from} on)\n` : ''}${long ? `${rest.slice(0, PART_MAX)}\n… (cut at ${PART_MAX} characters)\n` : rest}`
    let at = parts.findIndex(p => p.length + text.length <= PART_MAX)
    if (at < 0) at = parts.length
    if (at >= PARTS_MAX) {
      left.push(upTo(f.name, from))
      continue
    }
    parts[at] = (parts[at] ?? '') + text
    if (long) left.push(upTo(f.name, from + PART_MAX))
    else read++
  }
  if (made.length) parts[0] = `${parts[0] ?? ''}\n(Changed too, generated or a lock file, not shown: ${made.slice(0, 20).map(f => f.name).join(', ')}${made.length > 20 ? ` and ${made.length - 20} more` : ''})\n`
  return { parts, read: { files: read, of: files.length, ...(left.length && { left }) } }
}
// "read 140 of 215 files"; all of it read: ''
export const readWords = (r?: PartsRead) => (r?.left?.length ? `read ${r.files} of ${r.of} files` : '')
// two reads of one diff as one: the rest, once it's read
export const readMore = (was: PartsRead, more: PartsRead): PartsRead => ({ files: Math.min(was.of, was.files + more.files), of: was.of, ...(more.left && { left: more.left }) })

// A55, over the parts: a line each part answered for the same item: done once one part shows it; not done only when no
// part does and nothing was left out, else not known
export type AskedItem = { done: boolean; text: string; unknown?: true }
export function askedMerge(parts: AskedItem[][], all: boolean): AskedItem[] {
  const by = new Map<string, AskedItem>()
  for (const x of parts.flat()) {
    const k = x.text.toLowerCase().replace(/[\W_]+/g, ' ').trim()
    const was = by.get(k)
    by.set(k, { done: x.done || !!was?.done, text: was?.text ?? x.text })
  }
  return [...by.values()].slice(0, 8).map(x => (x.done || all ? x : { ...x, unknown: true as const }))
}
