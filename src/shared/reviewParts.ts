// R301: a diff for a reviewer that reads PART_MAX characters a call: its files in parts, the code first, then the tests,
// then the docs, PARTS_MAX of them. What it won't read is named (left), so no one takes a part for the whole; lock files and
// generated ones are named to the reviewer and never sent. Pure (test/review-parts.test.ts)
import { LOCKFILE } from './overlap.ts'

export const PART_MAX = 60_000
export const PARTS_MAX = 4
const LEFT_MAX = 200
export type PartsRead = { files: number; of: number; left?: string[] /* the ones not read, LEFT_MAX named; one read in part says so */ }
const GENERATED = /(^|\/)(dist|vendor|__generated__|generated)\/|\.(min\.(js|css)|map|snap|pb\.go|g\.dart)$|[._]generated\.[a-z]+$/i
const TESTS = /(^|\/)(tests?|__tests__|specs?)\/|[._-](test|spec)s?\.[a-z0-9]+$/i
const DOCS = /\.(md|mdx|markdown|txt|rst|adoc)$/i
const nameOf = (d: string) => (/^\+\+\+ "?b\/(.+?)"?\t?$/m.exec(d) ?? /^--- "?a\/(.+?)"?\t?$/m.exec(d) ?? /^diff --git "?a\/(.+?)"? "?b\//.exec(d))?.[1] ?? 'a file'
const CUT = ' (its start only)'
// only: the files named left before (Read the rest)
export function reviewParts(diff: string, only?: string[]): { parts: string[]; read: PartsRead } {
  const want = only && new Set(only.map(f => f.replace(CUT, '')))
  const all = diff.split(/^(?=diff --git )/m).filter(d => d.trim()).map(text => ({ text, name: nameOf(text) })).filter(f => !want || want.has(f.name))
  const made = all.filter(f => LOCKFILE.test(f.name) || GENERATED.test(f.name))
  const rank = (f: { name: string }) => (DOCS.test(f.name) ? 2 : TESTS.test(f.name) ? 1 : 0)
  const files = all.filter(f => !made.includes(f)).sort((a, b) => rank(a) - rank(b)) // a stable sort: git's order in each
  const parts: string[] = []
  const left: string[] = []
  let read = 0
  for (const f of files) {
    const long = f.text.length > PART_MAX
    const text = long ? `${f.text.slice(0, PART_MAX)}\n… (cut at ${PART_MAX} characters)\n` : f.text
    let at = parts.findIndex(p => p.length + text.length <= PART_MAX)
    if (at < 0) at = parts.length
    if (at >= PARTS_MAX) {
      left.push(f.name)
      continue
    }
    parts[at] = (parts[at] ?? '') + text
    if (long) left.push(f.name + CUT)
    else read++
  }
  if (made.length && parts.length) parts[0] += `\n(Changed too, generated or a lock file, not shown: ${made.slice(0, 20).map(f => f.name).join(', ')}${made.length > 20 ? ` and ${made.length - 20} more` : ''})\n`
  return { parts, read: { files: read, of: files.length, ...(left.length && { left: left.slice(0, LEFT_MAX) }) } }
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
