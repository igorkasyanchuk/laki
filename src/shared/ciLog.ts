// R305: what an agent asked to fix CI reads of a failed job's log: the failed tests by name (testFails.ts), the lines around
// the first error, then a short end; nothing of these recognized: its last 80 lines, as ever. Jobs that fail the same way (a
// matrix) are one, with the others' names. Pure but for the reader it's given (test/ci-log.test.ts)
import { fenced } from './fence.ts'
import { failsLine, testFails, type TestFails } from './testFails.ts'

const TAIL = 80 // with nothing recognized
const END = 20
const BEFORE = 10
const AFTER = 30
const CHARS = 12_000
const LINE = 500
export const CI_JOBS = 6 // logs read
export const CI_TEXTS = 3 // told apart
const BAD = /##\[error\]|\berror TS\d+|\berror\[E\w+\]|\b(?:error|fatal):|^\s*Traceback \(most recent|\bAssertionError\b|^\s*(?:FAIL|✖|✗|×)\s|^\s*--- FAIL:|^\s*not ok \d+|^npm ERR!/i
const NONE = /\b(?:0|no) (?:errors?|failures?|failed)\b|\berrors?: 0\b/i
const OVER = /^(?:Post job cleanup|Cleaning up|##\[group\]Post )/ // what runs after the failure: not it
export type CiExcerpt = { tests?: TestFails; first?: { line: number; of: number; text: string }; tail: string }

export function ciExcerpt(log: string): CiExcerpt {
  const lines = log.trimEnd().split('\n').map(l => (l.length > LINE ? `${l.slice(0, LINE)}…` : l))
  const tests = testFails(log)
  const stop = lines.findIndex(l => OVER.test(l))
  const at = lines.slice(0, stop < 0 ? undefined : stop).findIndex(l => BAD.test(l) && !NONE.test(l))
  if (!tests && at < 0) return { tail: lines.slice(-TAIL).join('\n').trim() }
  const to = at < 0 ? 0 : Math.min(lines.length, at + AFTER + 1)
  const text = at < 0 ? '' : lines.slice(Math.max(0, at - BEFORE), to).join('\n').trim()
  const tail = lines.slice(Math.max(to, lines.length - END)).join('\n').trim() // never the same lines twice
  return { ...(tests && { tests }), ...(at >= 0 && { first: { line: at + 1, of: lines.length, text: text.slice(0, CHARS - 3000) } }), tail: tail.slice(-3000) }
}
// two jobs that fail alike: the same tests, else the same first error with its numbers out
const like = (x: CiExcerpt) =>
  x.tests?.tests.length ? x.tests.tests.map(t => t.name).toSorted().join('\n') : (x.first?.text.split('\n').find(l => BAD.test(l) && !NONE.test(l)) ?? x.tail).replace(/\d+/g, '#')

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
    if (x.tests) text += `${failsLine(x.tests)}\n`
    if (x.first) text += `Around the first error, line ${x.first.line} of ${x.first.of} of ${whose(c)}\n${fenced(x.first.text)}\n`
    if (x.tail) text += `${x.first ? 'Its end:' : `End of ${whose(c)}`}\n${fenced(x.tail)}\n`
  }
  return { text, logs: first.size }
}
