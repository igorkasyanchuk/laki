// E13: which tests run a source file, from what V8 saw them run (npm run test:cov, scripts/cov.ts): .git/laki/test-map.json,
// test:changed's last word on a file no test imports, is named for or is listed in INDIRECT. A file merely loaded, or a
// function most tests run (a daemon starting), says nothing. Pure but for the paths: test/units-more.test.ts
import { dirname, join } from 'node:path'
import { historyPaths } from './test-report.ts'

export const mapPath = (cwd?: string) => join(dirname(historyPaths(cwd).history), 'test-map.json')
export type TestMap = Record<string, { test: string; ms: number }[]>
export const MAP_TESTS = 5 // a file's, the fastest

type V8 = { url: string; functions: { functionName: string; ranges: { startOffset: number; count: number }[] }[] }[]
// the functions of src/ one process ran, by file: each by where it starts; a file's first is the file itself, loaded
export function ran(result: V8, root: string): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>()
  for (const { url, functions } of result) {
    const file = url.startsWith(`file://${root}/src/`) ? decodeURI(url.slice(`file://${root}/`.length)) : ''
    if (!file) continue
    for (const f of functions.slice(1)) if (f.ranges[0]?.count) (out.get(file) ?? out.set(file, new Set()).get(file)!).add(f.ranges[0].startOffset)
  }
  return out
}
// what each test file ran and how long it took → each source file's tests. Over MANY files, a function over half of them
// run is the daemon's own start: not a reason to run a test
const MANY = 8
export function mapOf(tests: { test: string; ms: number; ran: Map<string, Set<number>> }[]): TestMap {
  const times = new Map<string, number>()
  for (const t of tests) for (const [f, at] of t.ran) for (const n of at) (k => times.set(k, (times.get(k) ?? 0) + 1))(`${f}:${n}`)
  const common = (f: string, n: number) => tests.length > MANY && times.get(`${f}:${n}`)! > tests.length / 2
  const out: TestMap = {}
  for (const t of tests) for (const [f, at] of t.ran) if ([...at].some(n => !common(f, n))) (out[f] ??= []).push({ test: t.test, ms: t.ms })
  return top(out)
}
const top = (m: TestMap): TestMap => Object.fromEntries(Object.entries(m).sort(([a], [b]) => a.localeCompare(b)).flatMap(([f, l]) => (l.length ? [[f, [...l].sort((a, b) => a.ms - b.ms).slice(0, MAP_TESTS)]] : [])))
// a run of some files: what they say now over what they said before, the others' kept
export function mergeMap(old: TestMap, now: TestMap, tests: readonly string[]): TestMap {
  const out: TestMap = {}
  for (const f of new Set([...Object.keys(old), ...Object.keys(now)])) out[f] = [...(old[f] ?? []).filter(x => !tests.includes(x.test)), ...(now[f] ?? [])]
  return top(out)
}
