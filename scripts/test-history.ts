// node --test's reporter beside spec (npm test, npm run test:one): as each test file ends, a JSON line in
// the history (test-report.ts historyPaths: <git common dir>/laki/test-history.jsonl, every worktree's): date, the git sha, the file, its time, pass or fail, its failed tests' names, the
// SLOW multiplier (test/helpers.ts' way) and the load average as it began; the newest HISTORY_MAX lines kept. At the
// run's end two lines: its slowest file, and any that failed now but passed on this sha before (likely flaky).
// npm run test:report reads it (scripts/test-report.ts)
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { cpus, loadavg } from 'node:os'
import { join, relative } from 'node:path'
import { capped, historyPaths, historyText, parse, type Run, rewrite, runEnd } from './test-report.ts'

type Ev = { type: string; data: { file?: string; name?: string; nesting?: number; duration_ms?: number; success?: boolean; todo?: string | boolean } }
const paths = historyPaths()
const at = paths.history
// fresh()'s time per call (test/helpers.ts), beside it: each line with its checkout's folder (cwd), read for this one's
const FRESH = paths.fresh
const readLines = (f: string) => {
  try {
    return readFileSync(f, 'utf8').split('\n').filter(Boolean)
  } catch {
    return []
  }
}
// a run's lines are read as its files end: older ones (6 hours: no run takes that long) dropped as one starts
const freshTrim = () => rewrite(FRESH, lines => lines.filter(l => (j => j && Date.now() - j.at < 6 * 3600e3)((() => { try { return JSON.parse(l) } catch { return null } })())))
const cap = () => rewrite(at, lines => capped(lines)) // E5: other worktrees' runs append to it too
// a run of some tests only (a name pattern, --test-only): not the file's time, so not kept
const part = process.argv.some(a => /^--test-(name-pattern|skip-pattern|only)\b/.test(a)) || process.execArgv.some(a => /^--test-(name-pattern|skip-pattern|only)\b/.test(a))
export default async function* history(source: AsyncIterable<Ev>) {
  const sha = (() => {
    try {
      return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
    } catch {
      return '?'
    }
  })()
  cap()
  freshTrim()
  // uncommitted changes (a tracked file's, a new file under src, test or scripts): the sha isn't what ran (test-report.ts
  // leaves such runs out of the flaky list)
  const dirty = (() => {
    try {
      return execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).split('\n').some(l => (l && !l.startsWith('??')) || /^\?\? "?(src|test|scripts)\//.test(l))
    } catch {
      return false
    }
  })()
  const before = parse(historyText())
  const t0 = Date.now() // fresh()'s lines from this run on (test/helpers.ts' .test-fresh.jsonl)
  const freshOf = (file: string) => {
    const mine = readLines(FRESH).flatMap(l => {
      try {
        const j = JSON.parse(l)
        return j.file === file && j.at >= t0 && (!j.cwd || j.cwd === process.cwd()) ? [Number(j.ms) || 0] : []
      } catch {
        return []
      }
    })
    return mine.length ? { fresh: { n: mine.length, ms: mine.reduce((a, b) => a + b, 0) } } : {}
  }
  const slow = () => Number(process.env.LAKI_TEST_SLOW) || Math.max(1, Math.min(3, Math.round(loadavg()[0] / cpus().length)))
  const began = new Map<string, { load: number; slow: number }>()
  const failed = new Map<string, Set<string>>()
  const now: Run[] = []
  const save = (r: Run) => {
    if (part) return
    try {
      appendFileSync(at, `${JSON.stringify(r)}\n`)
    } catch {}
  }
  for await (const e of source) {
    const f = e.data?.file
    if (!f) {
      if (e.type === 'test:summary') yield `${runEnd(now, before).join('\n')}${now.length ? '\n' : ''}`
      continue
    }
    const file = relative(process.cwd(), f)
    if (!began.has(file)) began.set(file, { load: Math.round(loadavg()[0] * 100) / 100, slow: slow() })
    if (e.type === 'test:fail' && e.data.name && (e.data.todo === undefined || e.data.todo === false)) {
      const names = failed.get(file) ?? failed.set(file, new Set()).get(file)!
      names.add(e.data.name)
      // its process failed once its tests had passed (its exit code, a crash): said after its line, so a line that says so
      const r = now.find(x => x.file === file && x.pass)
      if (r) save(Object.assign(r, { pass: false, failed: [...names] }))
    }
    if (e.type !== 'test:summary') continue
    const r: Run = { date: new Date().toISOString(), sha, ...(dirty && { dirty: true }), file, ms: Math.round(e.data.duration_ms ?? 0), pass: e.data.success === true && !failed.has(file) /* an after() that threw: a success all the same */, ...freshOf(file), ...(failed.get(file)?.size && { failed: [...failed.get(file)!] }), slow: began.get(file)!.slow, load: began.get(file)!.load, ...(process.env.LAKI_TEST_RERUN === '1' && { rerun: true }) } // rerun: test-rerun.ts' second try of a file
    now.push(r)
    save(r)
  }
  cap()
}
