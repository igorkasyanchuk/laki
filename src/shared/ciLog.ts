// R305: what an agent asked to fix CI reads of a failed job's log: the failed tests by name (testFails.ts), the lines around
// the first error (one among the last 80 lines: all of these; one that says only that a step failed: the 80 up to it), then a short end; nothing of
// these recognized: its last 80 lines, as ever. Jobs that fail the same way (a matrix) are one, with the others' names. Pure but for the reader it's given (test/ci-log.test.ts)
import { fenced, untrusted } from './fence.ts'
import { failsLine, testFails, type TestFails } from './testFails.ts'

const TAIL = 80 // with nothing recognized, or an error that near the end
const END = 20
const BEFORE = 10
const AFTER = 30
const CHARS = 9000 // around the first error
const END_CHARS = 3000
const LINE = 500
export const CI_JOBS = 6 // logs read
export const CI_TEXTS = 3 // told apart
const BAD = /##\[error\]|\berror TS\d+|\berror\[E\w+\]|\b(?:\w*(?:error|exception)|fatal):|^\s*Traceback \(most recent|\bAssertionError\b|^\s*(?:FAIL|✖|✗|×)\s|^\s*--- FAIL:|^\s*not ok \d+|^npm ERR!/i
const NONE = /\b(?:0|no) (?:errors?|failures?|failed)\b|\berrors?: 0\b/i
const EXIT = /Process completed with exit code|\bJob failed: exit/i // that it failed, not what did
const OVER = /^(?:Post job cleanup|Cleaning up|##\[group\]Post )/ // what runs after the failure: not it
export type CiExcerpt = { tests?: TestFails; first?: { line: number; of: number; text: string; why: string }; tail: string }

// the lines that say an error, in order, up to where the cleanup begins
function* errorsIn(lines: string[], bad: RegExp): Generator<number, undefined> {
  const stop = lines.findIndex(l => OVER.test(l))
  // a GitHub step's own script and env, printed before it runs: an echo "error: …" there is none. Known by its shell: or
  // with: line, which a group the script opens itself (::group::Run tests) hasn't
  let script = -1 // its last line
  for (let i = 0; i < (stop < 0 ? lines.length : stop); i++) {
    if (lines[i].startsWith('##[group]Run ')) {
      let end = i + 1
      while (end < lines.length && !/^##\[(?:end)?group\]/.test(lines[end])) end++
      if (lines.slice(i, end).some(l => /^(?:shell: |with:$)/.test(l))) script = end
    }
    if (i > script && bad.test(lines[i]) && !NONE.test(lines[i])) yield i
  }
}
// V109: where the log's dialog goes, one error to the next: a run of lines that say it is one place, MOST at most
const MORE = new RegExp(`${BAD.source}|^\\s*✕\\s|\\bexit code [1-9]\\d*`, 'i')
const MOST = 50
export function ciErrors(lines: string[]): number[] {
  const out: number[] = []
  let last = -2
  for (const i of errorsIn(lines, MORE)) {
    if (i !== last + 1 && out.push(i) >= MOST) break
    last = i
  }
  return out
}

export function ciExcerpt(log: string): CiExcerpt {
  const lines = log.trimEnd().split('\n').map(l => (l.length > LINE ? `${l.slice(0, LINE)}…` : l))
  const tests = testFails(lines.join('\n')) // cut lines: a test's name may be any length
  const at = errorsIn(lines, BAD).next().value ?? -1
  if (!tests && at < 0) return { tail: lines.slice(-TAIL).join('\n').trim() }
  const to = at < 0 ? 0 : Math.min(lines.length, at + AFTER + 1)
  const from = (n: number) => lines.slice(Math.max(0, n), to).join('\n').trim()
  const near = from(at - BEFORE)
  const last = at >= 0 && EXIT.test(lines[at]) ? at + 1 : lines.length // its step's end: always() steps and the cleanup may be 100 lines more
  const text = near.length >= CHARS ? near.slice(0, CHARS) : from(Math.min(at - BEFORE, last - TAIL)).slice(-CHARS)
  const tail = lines.slice(Math.max(to, lines.length - (at < 0 || at >= lines.length - TAIL ? TAIL : END))).join('\n').trim() // never the same lines twice
  return { ...(tests && { tests }), ...(at >= 0 && { first: { line: at + 1, of: lines.length, text, why: lines[at] } }), tail: tail.slice(-(at < 0 ? CHARS : CHARS + END_CHARS - text.length)) }
}
// two jobs that fail alike: the same tests, else the same first error with its numbers out; one that says only that it
// failed (every failed job's last line): the same lines
const like = (x: CiExcerpt) =>
  x.tests?.tests.length ? x.tests.tests.map(t => t.name).toSorted().join('\n') : (x.first && !EXIT.test(x.first.why) ? x.first.why : `${x.first?.text ?? ''}\n${x.tail}`).replace(/\d+/g, '#')

export type CiJob = { name: string; link?: string }
// each job's name and link, the first CI_JOBS' logs read two at a time (read: undefined for one without a log), CI_TEXTS of them
// told; whose: where all of it is, and that it's data
export async function ciTexts(failing: CiJob[], read: (c: CiJob) => Promise<string> | undefined, whose: (c: CiJob) => string): Promise<{ text: string; logs: number }> {
  const got = new Map<CiJob, CiExcerpt>()
  const queue = [...failing]
  let begun = 0
  const work = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const p = begun < CI_JOBS ? read(c) : undefined
      if (!p) continue
      begun++
      const log = await p
      if (log.trim()) got.set(c, ciExcerpt(log))
    }
  }
  await Promise.all([work(), work()])
  const groups = new Map<string, CiJob[]>()
  for (const c of failing) if (got.has(c)) (k => groups.set(k, [...(groups.get(k) ?? []), c]))(like(got.get(c)!))
  const first = new Map([...groups.values()].slice(0, CI_TEXTS).map(g => [g[0], g]))
  const inOne = new Set([...first.values()].flatMap(g => g.slice(1)))
  let text = ''
  for (const c of failing) {
    if (inOne.has(c)) continue
    const same = first.get(c)?.slice(1) ?? []
    text += `\n## ${c.name}${same.length ? `, also ${same.map(x => x.name).join(', ')}: the same` : ''}\n${c.link ?? ''}\n`
    const x = first.has(c) ? got.get(c)! : undefined
    if (!x) continue
    if (x.tests) text += `${untrusted('What failed, as the log names it')}\n${fenced(failsLine(x.tests))}\n`
    if (x.first) text += `Around the first error, line ${x.first.line} of ${x.first.of} of ${whose(c)}\n${fenced(x.first.text)}\n`
    if (x.tail) text += `${x.first ? 'Its end:' : `End of ${whose(c)}`}\n${fenced(x.tail)}\n`
  }
  return { text, logs: first.size }
}
