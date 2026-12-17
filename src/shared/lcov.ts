// F24: an LCOV report (c8's, nyc's, vitest's, coverage.py's, cargo llvm-cov's, SimpleCov's…) against a diff: which of the
// lines it adds a test ran. The daemon reads the file (files.ts coverage), the window marks the lines (Covered.tsx). Pure:
// test/lcov.test.ts. Its paths are whatever wrote it: only ones inside the workspace, and asked for, are kept
import { diffPath } from './diffPath.ts'

export const LCOV_MAX = 32 << 20
export type FileCov = { hit: number[]; miss: number[]; old?: true } // old: the file changed after the report: its lines may have moved
export type Coverage = { path: string; at: number; files: Record<string, FileCov> }
const LINES_MAX = 200_000 // a file's

// a/./b, a/b/../c as one path inside the workspace; undefined: out of it, or none
function inner(path: string): string | undefined {
  const out: string[] = []
  for (const p of path.split('/')) {
    if (p === '..' ? !out.pop() : p.includes('\0')) return
    if (p && p !== '.' && p !== '..') out.push(p)
  }
  return out.join('/') || undefined
}

// want: the diff's files; roots: the workspace's folder, as it's named and as it really is; at: the report's own path in it,
// for paths said from a package's folder (packages/a/coverage/lcov.info's src/x.ts: packages/a/src/x.ts, before the
// repo's own src/x.ts)
export function parseLcov(text: string, roots: string[], want: ReadonlySet<string>, at = ''): Map<string, FileCov> {
  const counts = new Map<string, Map<number, number>>()
  if (text.length > LCOV_MAX) return new Map()
  const folders = at.split('/').slice(0, -1).map((_, i, all) => all.slice(0, all.length - i).join('/'))
  const fileOf = (said: string) => {
    const s = said.replaceAll('\\', '/')
    if (s.startsWith('/')) {
      const root = roots.find(r => s.startsWith(`${r}/`))
      const p = root && inner(s.slice(root.length + 1))
      return p && want.has(p) ? p : undefined
    }
    return [...folders, ''].map(f => inner(f ? `${f}/${s}` : s)).find(p => p && want.has(p))
  }
  let now: Map<number, number> | undefined
  for (const l of text.split('\n')) {
    if (l.startsWith('SF:')) {
      const f = fileOf(l.slice(3).trim())
      now = f ? (counts.get(f) ?? counts.set(f, new Map()).get(f)!) : undefined // twice: two runs' or two suites', added up
    } else if (now && l.startsWith('DA:')) {
      const m = /^DA:(\d{1,7}),(\d+)/.exec(l)
      if (m && Number(m[1]) && (now.size < LINES_MAX || now.has(Number(m[1])))) now.set(Number(m[1]), (now.get(Number(m[1])) ?? 0) + Number(m[2]))
    } else if (l.startsWith('end_of_record')) now = undefined
  }
  return new Map([...counts].map(([f, m]) => [f, { hit: [...m].flatMap(([n, c]) => (c ? [n] : [])), miss: [...m].flatMap(([n, c]) => (c ? [] : [n])) }]))
}

// E14: one file in two reports (a monorepo's packages, each its own): what either ran; a stale one gives way to a fresh one
export function mergeCov(a: FileCov | undefined, b: FileCov): FileCov {
  if (!a || (a.old && !b.old)) return b
  if (b.old && !a.old) return a
  const hit = new Set([...a.hit, ...b.hit])
  return { hit: [...hit], miss: [...new Set([...a.miss, ...b.miss])].filter(n => !hit.has(n)), ...(a.old && { old: true }) }
}
// the added lines a report knows (a blank, a comment, a type: none): how many a test ran, and the ones none did
export function covered(added: number[], c: FileCov | undefined): { hit: number; of: number; missed: number[] } {
  const [hit, miss] = [new Set(c?.hit), new Set(c?.miss)]
  const missed = added.filter(n => miss.has(n))
  const ran = added.filter(n => hit.has(n)).length
  return { hit: ran, of: ran + missed.length, missed }
}

// 3, 4, 5, 9: 3-5, 9
export function spans(lines: number[]): string {
  const out: [number, number][] = []
  for (const n of [...new Set(lines)].sort((a, b) => a - b)) (last => (last && n === last[1] + 1 ? (last[1] = n) : out.push([n, n])))(out.at(-1))
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ')
}
export function askTests(file: string, missed: number[]): string {
  const one = new Set(missed).size === 1
  return `Write tests for line${one ? '' : 's'} ${spans(missed)} of ${file}: no test runs ${one ? 'it' : 'them'} yet. Test what the code does, not only that it runs.`
}

// U49: a whole diff's: how many of its added lines a test ran, over the files whose report is fresh (stale: how many
// aren't), and what none did: blocks in the diff's order (a blank or a comment between two such lines doesn't end one)
export type DiffCov = { hit: number; of: number; stale: number; left: { file: string; line: number; end: number; missed: number[] }[] }
export function diffCov(added: Iterable<readonly [string, number[]]>, c: Coverage | null): DiffCov {
  const out: DiffCov = { hit: 0, of: 0, stale: 0, left: [] }
  for (const [file, lines] of added) {
    const f = c && Object.hasOwn(c.files, file) ? c.files[file] : undefined
    if (!f) continue
    const n = covered(lines, f)
    if (f.old) {
      if (n.of) out.stale++
      continue
    }
    out.hit += n.hit
    out.of += n.of
    const missed = new Set(n.missed)
    const hit = new Set(f.hit)
    let now: DiffCov['left'][number] | undefined
    let last = NaN
    for (const l of [...lines].sort((a, b) => a - b)) {
      if (l !== last + 1 || hit.has(l)) now = undefined
      last = l
      if (!missed.has(l)) continue
      if (now) (now.end = l), now.missed.push(l)
      else out.left.push((now = { file, line: l, end: l, missed: [l] }))
    }
  }
  return out
}
export function askTestsAll(left: DiffCov['left']): string {
  const by = new Map<string, number[]>()
  for (const b of left) by.set(b.file, [...(by.get(b.file) ?? []), ...b.missed])
  if (by.size === 1) return askTests(...[...by][0])
  return `Write tests for these lines: no test runs them yet. Test what the code does, not only that it runs.\n${[...by].map(([f, l]) => `- ${f}: ${spans(l)}`).join('\n')}`
}

// A38: a diff's added lines, by file, as the new side numbers them
export function addedIn(diff: string): Map<string, number[]> {
  const out = new Map<string, number[]>()
  let now: number[] | undefined
  let n = 0 // the next line's number; 0: in a file's header
  for (const l of diff.split('\n')) {
    if (l.startsWith('diff --git ')) (now = []), (n = 0), out.set(diffPath(l) ?? '', now)
    else if (l.startsWith('@@')) n = Number(/\+(\d+)/.exec(l)?.[1] ?? 0)
    else if (!n) continue
    else if (l[0] === '+') now?.push(n++)
    else if (l[0] === ' ') n++
  }
  return out
}
// A38: laki diff --untested, laki_diff's untested: what no test ran of the lines a branch adds, a line a file, by the
// report that's there (c: files.ts coverage; null: none). A file changed after it has moved lines: said, never counted
export function untestedText(diff: string, c: Coverage | null): string {
  const added = new Map([...addedIn(diff)].filter(([, l]) => l.length))
  if (!added.size) return 'no added lines'
  if (!c) return `No coverage report here: Laki reads coverage/lcov.info or lcov.info (or the path in .laki.json's "coverage"). Run the tests with coverage as LCOV, then ask again.`
  const all = [...added.keys()]
  const old = all.filter(f => c.files[f]?.old)
  const out = all.filter(f => !c.files[f])
  const rows = all.flatMap(f => {
    if (!c.files[f] || c.files[f].old) return []
    const r = covered(added.get(f)!, c.files[f])
    return r.of ? [`${f}: ${r.hit}/${r.of} covered${r.missed.length ? `, untested ${spans(r.missed)}` : ''}`] : []
  })
  return [
    ...(old.length ? [`${c.path} is older than the latest edit of ${old.slice(0, 10).join(', ')}${old.length > 10 ? ` and ${old.length - 10} more` : ''}: run the tests with coverage again for ${old.length === 1 ? 'it' : 'them'}.`] : []),
    ...rows,
    ...(out.length ? [`not in ${c.path} (no test loads them, or they have no code): ${out.slice(0, 20).join(', ')}${out.length > 20 ? ` and ${out.length - 20} more` : ''}`] : []),
  ].join('\n') || 'no added line has code a report counts'
}
