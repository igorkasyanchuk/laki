// F24: an LCOV report (c8's, nyc's, vitest's, coverage.py's, cargo llvm-cov's, SimpleCov's…) against a diff: which of the
// lines it adds a test ran. The daemon reads the file (files.ts coverage), the window marks the lines (Covered.tsx). Pure:
// test/lcov.test.ts. Its paths are whatever wrote it: only ones inside the workspace, and asked for, are kept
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
// for paths said from a package's folder (packages/a/coverage/lcov.info's src/x.ts: packages/a/src/x.ts)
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
    return ['', ...folders].map(f => inner(f ? `${f}/${s}` : s)).find(p => p && want.has(p))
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
