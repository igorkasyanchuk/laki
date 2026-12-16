// U3: tests an agent may have weakened to pass the Done check, read from a unified diff (-U0, deletes without their text:
// git diff -D -M): in test files only, a deleted one (a moved one isn't, unless it moved out of the tests); an added skip, ignore or only (focus skips the rest); and a file
// whose assertion lines went (not moved: the same line added elsewhere in the diff) well past the ones it gained. Ship's
// sheet warns with it (never stops), the Proof card counts it. Pure, no dependencies: test/ship-tests.test.ts
import { diffPath } from './diffPath.ts'

export type Weakened = { file: string; kind: 'deleted' | 'skip' | 'asserts'; line?: number; text?: string; lost?: number }

export const TEST_PATH = /(^|\/)(__tests__|__test__)\/|\.(test|spec)\.[^/]+$|_test\.go$|(^|\/)test_[^/]*\.py$|_test\.py$|_spec\.rb$/
// a skip, an ignore or a focus added: JS (it.skip, xit, describe.only, test.todo), Python, Go, Java and Kotlin, Rust
const SKIP = /\b(?:it|test|describe|context|suite|specify)\.(?:skip|only|todo)\s*\(|(?<![.\w$])x(?:it|describe|test|context)\s*\(|(?<![.\w$])f(?:it|describe)\s*\(|@(?:Ignore|Disabled)\b|\bpytest\.mark\.(?:skip|skipif|xfail)\b|@unittest\.skip|\bt\.Skip(?:Now|f)?\s*\(|#\[ignore\]|\{\s*skip:\s*true/
const ASSERT = /\b(?:expect\s*\(|assert(?:\.\w+|_\w+)?\s*\(|assert\s+\S|assert(?:Equal|True|False|Raises|In|Is|Not|Greater|Less|That)\w*\s*\(|t\.(?:Error|Errorf|Fatal|Fatalf)\s*\(|require\.\w+\s*\(|XCTAssert\w*\s*\()|\.should\b|\bshould\./
// assertions lost past this many, and at least twice the ones added: a clear margin, not a rewrite
const LOST_MIN = 3

export function findWeakenedTests(diff: string): Weakened[] {
  type F = { path: string; from?: string; deleted: boolean; added: { text: string; line: number }[]; removed: string[] }
  const files: F[] = []
  let f: F | undefined
  let next = 0
  let hunk = false // past a file's header: a removed "-- x" line isn't its --- line
  for (const l of diff.split('\n')) {
    if (l.startsWith('diff --git ')) {
      files.push((f = { path: diffPath(l) ?? '', deleted: false, added: [], removed: [] }))
      hunk = false
    } else if (!f) continue
    else if (l.startsWith('@@')) (hunk = true), (next = Number(/\+(\d+)/.exec(l)?.[1] ?? 0))
    else if (!hunk) {
      if (l.startsWith('deleted file mode')) f.deleted = true
      else if (l.startsWith('rename from ')) f.from = l.slice(12)
      else if (l.startsWith('+++ ') && l.slice(4) !== '/dev/null') f.path = l.slice(4).replace(/^b\//, '')
    } else if (l[0] === '+') f.added.push({ text: l.slice(1), line: next++ })
    else if (l[0] === '-') f.removed.push(l.slice(1))
  }
  const addedAnywhere = new Set(files.flatMap(x => x.added.map(a => a.text.trim())))
  const out: Weakened[] = []
  for (const x of files.filter(x => TEST_PATH.test(x.path) || (x.from && TEST_PATH.test(x.from)))) {
    if (x.deleted || (x.from && TEST_PATH.test(x.from) && !TEST_PATH.test(x.path))) {
      out.push({ file: x.from ?? x.path, kind: 'deleted' }) // a test file moved out of the tests: as good as deleted
      continue
    }
    for (const a of x.added) if (SKIP.test(a.text)) out.push({ file: x.path, kind: 'skip', line: a.line, text: a.text.trim().slice(0, 120) })
    const gone = x.removed.filter(r => ASSERT.test(r) && !addedAnywhere.has(r.trim())).length
    const gained = x.added.filter(a => ASSERT.test(a.text)).length
    if (gone - gained >= LOST_MIN && gone >= 2 * Math.max(1, gained)) out.push({ file: x.path, kind: 'asserts', lost: gone - gained })
  }
  return out
}

// one line each, for the sheet, a log and the agent's message
export const weakenedLine = (w: Weakened) => (w.kind === 'deleted' ? `${w.file}: deleted` : w.kind === 'skip' ? `${w.file}:${w.line}: ${w.text}` : `${w.file}: ${w.lost} assertions fewer`)
