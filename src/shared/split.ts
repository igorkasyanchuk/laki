// X9: a plan to split one big diff into a stack of small ones, read only (laki split <workspace> --dry; the daemon's
// splitPlan gathers the files): layers by imports, so each one builds on the ones before it. Docs and config first,
// tests last; code by how deep its imports of other changed files go (files that import each other in a circle stay
// together); SPLIT_MAX layers at most, none under SPLIT_MIN changed lines unless it's the only one (small neighbours
// are merged, which keeps the order). Pure: no fs, no git.
// ponytail: imports are JS/TS relative ones only (import, export from, require, import()); another language's files
// are one layer by kind. A real resolver (tsconfig paths, Python, Go) when a split is built on this
export const SPLIT_MAX = 5
export const SPLIT_MIN = 40

export type SplitFile = { path: string; add: number; del: number; imports?: string[] /* the other changed files it imports */ }
export type SplitLayer = { n: number; title: string; files: SplitFile[]; lines: number; needs: number[] /* the layers before it that its files import */ }
type Kind = 'docs' | 'code' | 'tests'

const TESTS = /(^|\/)(tests?|__tests__|spec|e2e)\/|\.(test|spec)(-d)?\.[a-z]+$|_test\.[a-z]+$/i
const DOCS = /(^|\/)docs?\/|\.(md|mdx|txt|rst|json|jsonc|ya?ml|toml|ini|lock|env\.example)$|(^|\/)\.[^/]+$|(^|\/)(LICENSE|NOTICE|Makefile|Dockerfile)[^/]*$/i
export const splitKind = (path: string): Kind => (TESTS.test(path) ? 'tests' : DOCS.test(path) ? 'docs' : 'code')

// the relative imports a JS/TS file's text names (./x, ../y), as written
export function importsIn(text: string): string[] {
  const out = new Set<string>()
  for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])(\.{1,2}\/[^'"\n]+)\1/g)) out.add(m[2])
  return [...out]
}
// one of them, from the file that names it, as a path among `all` (the changed files): as it is, with an extension, a
// .js written for a .ts, or a folder's index; undefined: not a changed file
const EXT = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts']
export function importPath(from: string, spec: string, all: Set<string>): string | undefined {
  const parts = from.split('/').slice(0, -1)
  for (const s of spec.split('/')) {
    if (s === '..') {
      if (!parts.length) return undefined // out of the repo
      parts.pop()
    } else if (s && s !== '.') parts.push(s)
  }
  const p = parts.join('/')
  const bare = p.replace(/\.(m|c)?jsx?$/, '')
  return [p, ...EXT.map(e => p + e), ...EXT.map(e => bare + e), ...EXT.map(e => `${p}/index${e}`)].find(x => x !== from && all.has(x))
}

const linesOf = (f: SplitFile[]) => f.reduce((n, x) => n + x.add + x.del, 0)
const TITLE: Record<Kind, string> = { docs: 'Docs and config', code: 'Code', tests: 'Tests' }
// a group's title: its kinds, and the folders its code is in (three at most)
function titleOf(files: SplitFile[], kindOf: (path: string) => Kind) {
  const kinds = (['docs', 'code', 'tests'] as Kind[]).filter(k => files.some(f => kindOf(f.path) === k))
  const dirs = [...new Set(files.filter(f => kindOf(f.path) === 'code').map(f => f.path.split('/').slice(0, -1).slice(0, 2).join('/') || '.'))]
  const where = dirs.length ? `: ${dirs.slice(0, 3).join(', ')}${dirs.length > 3 ? ` and ${dirs.length - 3} more` : ''}` : ''
  return kinds.map((k, i) => (i ? TITLE[k].toLowerCase() : TITLE[k])).join(', ') + (kinds.includes('code') ? where : '')
}

export function splitPlan(files: SplitFile[]): SplitLayer[] {
  if (!files.length) return []
  const by = new Map(files.map(f => [f.path, f]))
  // what each is planned as: a tests file that code imports (a helper a script uses) is code, so it lands before its user
  const kinds = new Map(files.map(f => [f.path, splitKind(f.path)]))
  for (let moved = true; moved; ) {
    moved = false
    for (const f of files) if (kinds.get(f.path) === 'code') for (const p of f.imports ?? []) if (kinds.get(p) === 'tests') kinds.set(p, 'code'), (moved = true)
  }
  const kindOf = (path: string) => kinds.get(path)!
  const code = files.filter(f => kindOf(f.path) === 'code')
  const inCode = new Set(code.map(f => f.path))
  const deps = (f: SplitFile) => (f.imports ?? []).filter(p => p !== f.path && inCode.has(p))
  // Tarjan: the files that import each other in a circle are one group; a group's depth is one past its deepest import's
  const index = new Map<string, number>(), low = new Map<string, number>(), group = new Map<string, number>()
  const stack: string[] = []
  const groups: string[][] = []
  let next = 0
  const visit = (v: string) => {
    index.set(v, next), low.set(v, next++), stack.push(v)
    for (const w of deps(by.get(v)!)) {
      if (!index.has(w)) visit(w), low.set(v, Math.min(low.get(v)!, low.get(w)!))
      else if (!group.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!))
    }
    if (low.get(v) !== index.get(v)) return
    const g: string[] = []
    for (let w = ''; w !== v; ) (w = stack.pop()!), group.set(w, groups.length), g.push(w)
    groups.push(g)
  }
  for (const f of code) if (!index.has(f.path)) visit(f.path)
  // Tarjan ends a group after every group it imports: depths in that order are already known
  const depth: number[] = []
  groups.forEach((g, i) => (depth[i] = Math.max(-1, ...g.flatMap(v => deps(by.get(v)!).map(w => group.get(w)!)).filter(j => j !== i).map(j => depth[j])) + 1))
  const byDepth: SplitFile[][] = []
  for (const f of code) (byDepth[depth[group.get(f.path)!]] ??= []).push(f)
  let layers = [files.filter(f => kindOf(f.path) === 'docs'), ...byDepth, files.filter(f => kindOf(f.path) === 'tests')].filter(l => l?.length)
  // neighbours merged (the order holds): first what's under SPLIT_MIN lines, then the smallest pairs past SPLIT_MAX
  const merge = (i: number) => layers.splice(i, 2, [...layers[i], ...layers[i + 1]])
  const pair = (i: number) => linesOf(layers[i]) + linesOf(layers[i + 1])
  for (;;) {
    const small = layers.findIndex(l => linesOf(l) < SPLIT_MIN)
    if (layers.length < 2 || (small < 0 && layers.length <= SPLIT_MAX)) break
    if (small >= 0) merge(small === layers.length - 1 || (small > 0 && linesOf(layers[small - 1]) < linesOf(layers[small + 1])) ? small - 1 : small)
    else merge(layers.slice(0, -1).reduce((best, _, i) => (pair(i) < pair(best) ? i : best), 0))
  }
  const at = new Map(layers.flatMap((l, i) => l.map(f => [f.path, i] as const)))
  return layers.map((l, i) => ({
    n: i + 1,
    title: titleOf(l, kindOf),
    files: l,
    lines: linesOf(l),
    needs: [...new Set(l.flatMap(f => (f.imports ?? []).map(p => at.get(p)).filter((j): j is number => j !== undefined && j < i)))].sort((a, b) => a - b).map(j => j + 1),
  }))
}

// what laki split --dry prints
export function splitText(p: { name: string; base: string; layers: SplitLayer[]; note?: string }) {
  if (!p.layers.length) return `${p.name}: nothing changed against ${p.base}`
  const files = p.layers.reduce((n, l) => n + l.files.length, 0)
  const out = [`${p.name}: ${files} file${files === 1 ? '' : 's'}, ${p.layers.reduce((n, l) => n + l.lines, 0)} changed lines against ${p.base}, as ${p.layers.length} layer${p.layers.length === 1 ? '' : 's'} (a plan only: nothing is changed)`]
  for (const l of p.layers) {
    out.push('', `${l.n}. ${l.title} · ${l.lines} lines${l.needs.length ? ` · builds on ${l.needs.join(', ')}` : ''}`)
    for (const f of l.files) out.push(`   ${f.path}  +${f.add} −${f.del}`)
  }
  if (p.note) out.push('', p.note)
  return out.join('\n')
}
