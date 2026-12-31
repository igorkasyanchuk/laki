// F265: a GitHub suggestion of yours, written from the diff (SuggestButton.tsx) and told to an agent in words. Pure:
// test/units-more.test.ts, test/review-notes.test.ts; read back by text.ts' suggestionOf
import type { ReviewNote } from '../../shared/reviewNotes.ts'
import type { DiffLine } from './Diff'
import { suggestionOf } from './text.ts'

// a fence longer than any run of backticks in it
const fence = (lines: string[]) => '`'.repeat(Math.max(2, ...lines.flatMap(l => [...l.matchAll(/`+/g)].map(m => m[0].length))) + 1)
const block = (lines: string[], info = '') => (f => [`${f}${info}`, ...lines, f].join('\n'))(fence(lines))
export const suggestionFor = (lines: string[]) => block(lines, 'suggestion')

// the lines a comment on `line` (from `from`, a range) would replace, or why there can be none: GitHub takes a suggestion
// for lines of the new file alone, all of them in the diff
export function suggestLines(diff: DiffLine[], line: DiffLine, from?: number): { lines: string[] } | { no: string } {
  if (line.new === undefined) return { no: 'A removed line: suggest on a line that is still there' }
  const at = (n: number) => diff.findIndex(l => l.new === n && !l.text.startsWith('@@'))
  const [a, b] = [at(from ?? line.new), at(line.new)]
  const rows = a < 0 || b < a ? [] : diff.slice(a, b + 1)
  if (rows.some(l => l.new === undefined && l.old !== undefined)) return { no: 'Removed lines are among these: suggest on lines that are still there' }
  if (rows.length !== line.new - (from ?? line.new) + 1) return { no: "These lines aren't all in the diff" }
  if (rows.at(-1)?.text !== line.text) return { no: 'This line changed since: open a comment on it again' } // the box stays as the diff is read again
  return { lines: rows.map(l => l.text.slice(1).replace(/\r$/, '')) } // a CRLF file's: the box holds none, GitHub and Apply keep the file's own
}

// a comment as an agent reads it: its block as "Replace lines 12-14 of src/a.ts with:" and the code
export function forAgent({ path, line, startLine, side, body }: Pick<ReviewNote, 'path' | 'line' | 'startLine' | 'side' | 'body'>): string {
  const s = side === 'RIGHT' ? suggestionOf(body) : null
  if (!s) return body
  const where = `${startLine !== undefined && startLine !== line ? `lines ${startLine}-${line}` : `line ${line}`} of ${path}`
  return [s.rest, s.lines.length ? `Replace ${where} with:\n${block(s.lines)}` : `Delete ${where}.`].filter(Boolean).join('\n\n')
}
