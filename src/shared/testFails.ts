// A test script's failed tests, read from its output by patterns only (the Done check's card and what goes back to the
// agent: daemon/verify.ts): node:test (TAP's not ok and its # counts, the spec reporter's failing tests), jest and
// vitest (FAIL, a ● bullet or a > path, the file:line under it, the Tests: line), pytest (FAILED path::name, its
// section's path:line, the === line), rspec (rspec ./path:line # name, examples and failures) and go test (--- FAIL:,
// the _test.go:line under it). Nothing recognized: undefined. ponytail: one runner's output at a time; a mix (a
// monorepo's npm test running two) reads as whichever matched first
export type Runner = 'node' | 'jest' | 'vitest' | 'pytest' | 'rspec' | 'go'
// cmd (F122): what runs it alone (testOne.ts), now: how that went, till the files change
export type FailedTest = { name: string; file?: string; line?: number; cmd?: string; now?: 'run' | 'pass' | 'fail' }
export type TestFails = { failed: number; total?: number; tests: FailedTest[]; runner?: Runner }

export const FAILS_MAX = 20
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g
const SRC = /([\w@./-]+\.(?:[cm]?[jt]sx?|py|rb|go))(?::(\d+))?/ // a path as the output has it (verify.ts makes one inside the worktree relative)

const done = (tests: FailedTest[], failed?: number, total?: number): TestFails | undefined => {
  const seen = new Set<string>()
  const list = tests.filter(t => t.name && !seen.has(`${t.file}|${t.name}`) && seen.add(`${t.file}|${t.name}`))
  const n = failed ?? list.length
  if (!n && !list.length) return
  return { failed: Math.max(n, list.length), ...(total !== undefined && { total }), tests: list.slice(0, FAILS_MAX) }
}
const num = (re: RegExp, s: string) => (m => (m ? Number(m[1]) : undefined))(re.exec(s))
const lineNo = (s?: string) => (s ? Number(s) : undefined)

// node:test: TAP (not ok n - name, its YAML's location, # fail n / # tests n), or the spec reporter (✖ failing tests:,
// each ✖ name, then test at path:line:col)
function nodeTest(lines: string[], text: string) {
  const tap = lines.some(l => /^\s*not ok \d+ - /.test(l))
  const spec = lines.findIndex(l => /^✖ failing tests:/.test(l))
  if (!tap && spec < 0) return
  const tests: FailedTest[] = []
  if (tap) {
    lines.forEach((l, i) => {
      const m = /^(\s*)not ok \d+ - (.+?)(?:\s+#\s*(?:SKIP|TODO).*)?$/.exec(l)
      if (!m || /\.(?:[cm]?[jt]sx?)$/.test(m[2])) return // a file's own line (several files in one run): its tests say which
      // its YAML block (to its ...): location: 'path:line:col'; a parent's own (failureType subtestsFailed) isn't a test's
      const end = (k => (k < 0 ? -1 : i + 1 + k))(lines.slice(i + 1, i + 200).findIndex(x => /^\s*\.\.\.$/.test(x)))
      const yaml = lines.slice(i + 1, end > i ? end : i + 30)
      if (yaml.some(x => /failureType: 'subtestsFailed'/.test(x))) return
      const at = (loc => loc && SRC.exec(loc))(yaml.find(x => /^\s*location:/.test(x)))
      tests.push({ name: m[2].replace(/\\([\\#])/g, '$1') /* TAP's escapes: testOne.ts matches the test's own name, and node passes when none has it */, ...(at && { file: at[1], line: lineNo(at[2]) }) })
    })
  } else {
    for (let i = spec + 1; i < lines.length; i++) {
      const m = /^✖ (.+?)(?: \([\d.]+m?s\))?$/.exec(lines[i])
      if (!m) continue
      const at = lines.slice(Math.max(spec + 1, i - 3), i).reverse().find(x => /^test at /.test(x))
      const loc = at && SRC.exec(at.slice(8))
      tests.push({ name: m[1], ...(loc && { file: loc[1], line: lineNo(loc[2]) }) })
    }
  }
  return done(tests, num(/^(?:#|ℹ) fail (\d+)/m, text), num(/^(?:#|ℹ) tests (\d+)/m, text))
}

// jest (FAIL path, ● Suite › name, at … (path:line:col)) and vitest (FAIL path > suite > name, ❯ path:line:col)
function jestish(lines: string[], text: string) {
  const vitest = lines.filter(l => /^\s*(?:FAIL|×|✗)\s+\S+\.(?:[cm]?[jt]sx?)\s+>\s+/.test(l))
  const jest = lines.some(l => /^\s*FAIL\s+\S+/.test(l)) && lines.some(l => /^\s*● /.test(l))
  if (!vitest.length && !jest) return
  const tests: FailedTest[] = []
  if (vitest.length) {
    lines.forEach((l, i) => {
      const m = /^\s*(?:FAIL|×|✗)\s+(\S+\.(?:[cm]?[jt]sx?))\s+>\s+(.+?)(?:\s+\d+m?s)?$/.exec(l)
      if (!m) return
      const at = lines.slice(i + 1, i + 40).find(x => /^\s*❯ /.test(x) && x.includes(m[1]))
      const loc = at && SRC.exec(at)
      tests.push({ name: m[2].replace(/\s+>\s+/g, ' › '), file: m[1], ...(loc?.[2] && { line: lineNo(loc[2]) }) })
    })
    return done(tests, num(/Tests\s+(\d+) failed/, text), num(/Tests\s+[^\n]*\((\d+)\)/, text))
  }
  let file: string | undefined
  lines.forEach((l, i) => {
    const f = /^\s*FAIL\s+(\S+)/.exec(l)
    if (f) return void (file = f[1])
    const m = /^\s*● (.+)$/.exec(l)
    if (!m || /^Test suite failed to run/.test(m[1])) return
    const at = file && lines.slice(i + 1, i + 60).find(x => x.includes(`${file}:`))
    const loc = at && new RegExp(`${file!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+)`).exec(at)
    tests.push({ name: m[1], ...(file && { file }), ...(loc && { line: lineNo(loc[1]) }) })
  })
  return done(tests, num(/^Tests:\s+(\d+) failed/m, text), num(/^Tests:.*?(\d+) total/m, text))
}

// pytest: FAILED path::Class::name - why; the line from its section (_____ Class.name _____, then path:line: )
function pytest(lines: string[], text: string) {
  const failed = lines.filter(l => /^FAILED \S+\.py::/.test(l))
  if (!failed.length) return
  const lineOf = new Map<string, number>()
  let cur: string | undefined
  for (const l of lines) {
    const h = /^_{3,} (.+?) _{3,}$/.exec(l)
    if (h) cur = h[1].trim()
    const at = cur && /^(\S+\.py):(\d+): /.exec(l)
    if (at && cur && !lineOf.has(cur)) lineOf.set(cur, Number(at[2]))
  }
  const tests = failed.map(l => {
    const [path, ...rest] = (/^FAILED (\S+?\.py::.+?(?:\[.*?\])?)(?: - .*)?$/.exec(l)?.[1] ?? l.slice(7)).split('::') // a parameter's id may have spaces
    const name = rest.join('::')
    const line = lineOf.get(name.replace(/::/g, '.')) ?? lineOf.get(rest.at(-1) ?? '')
    return { name, file: path, ...(line && { line }) }
  })
  const summary = /^=+ (.*\d+ (?:failed|passed).*) =+$/m.exec(text)?.[1] ?? ''
  const count = (w: string) => num(new RegExp(`(\\d+) ${w}`), summary) ?? 0
  return done(tests, count('failed') || undefined, summary ? count('failed') + count('passed') + count('errors?') + count('skipped') : undefined)
}

// rspec: rspec ./spec/x_spec.rb:12 # Name of it; 24 examples, 1 failure
function rspec(lines: string[], text: string) {
  const tests = lines.flatMap(l => (m => (m ? [{ name: m[3].trim(), file: m[1], line: Number(m[2]) }] : []))(/^rspec \.\/(\S+?):(\d+) # (.+)$/.exec(l)))
  if (!tests.length) return
  return done(tests, num(/(\d+) failures?/, text), num(/(\d+) examples?/, text))
}

// go test: --- FAIL: TestName (0.00s), then its log lines (    x_test.go:12: why)
function goTest(lines: string[]) {
  const tests: FailedTest[] = []
  lines.forEach((l, i) => {
    const m = /^\s*--- FAIL: (\S+)/.exec(l)
    if (!m) return
    // its log lines: after it (go test), or before it, since its === RUN (go test -v)
    const runRe = new RegExp(`^=== (?:RUN|CONT)\\s+${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
    const run = lines.slice(0, i).findLastIndex(x => runRe.test(x))
    const at = [...lines.slice(i + 1, i + 20), ...(run >= 0 ? lines.slice(run + 1, i) : [])].find(x => /^\s+\S+_test\.go:\d+:/.test(x))
    const loc = at && /(\S+_test\.go):(\d+):/.exec(at)
    tests.push({ name: m[1], ...(loc && { file: loc[1], line: Number(loc[2]) }) })
  })
  if (!tests.length) return
  const passed = lines.filter(l => /^\s*--- PASS: /.test(l)).length
  return done(tests, tests.length, passed ? passed + tests.length : undefined)
}

export function testFails(output: string): TestFails | undefined {
  const text = String(output ?? '').replace(ANSI, '').replace(/\r\n?/g, '\n')
  const lines = text.split('\n')
  const as = (runner: Runner, f?: TestFails) => f && { ...f, runner }
  return as('node', nodeTest(lines, text)) ?? as(lines.some(l => /^\s*(?:FAIL|×|✗)\s+\S+\s+>\s+/.test(l)) ? 'vitest' : 'jest', jestish(lines, text)) ?? as('pytest', pytest(lines, text)) ?? as('rspec', rspec(lines, text)) ?? as('go', goTest(lines))
}

// F172: more went wrong than the failed tests it names: a test file that never ran (it won't load or build), a fixture's
// error, a coverage threshold
const BROKE = /Test suite failed to run|Failed Suites \d|outside of examples|\[(?:build|setup) failed\]|^ERROR \S+\.py|^=+ .*\b\d+ errors?\b.* =+$|coverage .*threshold/im
export const unnamed = (out: string, f: TestFails) => BROKE.test(out) || (num(/(?:Test Suites:|Test Files)\s+(\d+) failed/, out) ?? 0) > new Set(f.tests.map(t => t.file)).size

// the first line before the output sent back to the agent
export const failsLine = (f: TestFails) => `Failed tests${f.total ? ` (${f.failed} of ${f.total})` : ''}: ${f.tests.map(t => `${t.name}${t.file ? ` (${t.file}${t.line ? `:${t.line}` : ''})` : ''}`).join('; ')}${f.tests.length >= FAILS_MAX && f.failed > f.tests.length ? `; and ${f.failed - f.tests.length} more` : ''}`
// F122: and how to run one of them alone, the first three
export const oneLine = (f: TestFails) => (l => (l.length ? `Run one alone: ${l.slice(0, 3).join(' ; ')}\n` : ''))(f.tests.flatMap(t => t.cmd ?? []))
