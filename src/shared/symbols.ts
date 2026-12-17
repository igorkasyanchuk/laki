// F27: a name in the Review tab looked up in the workspace's files by their text (daemon/files.ts fileSearch, whole word,
// its case as written): where it's declared, by how the line reads, then its uses by file, the ones this branch didn't
// change marked: a change here may not have reached them. Text alone, no parser and no language server, and the card says
// so. Pure: test/symbols.test.ts
export type SymbolHit = { path: string; line: number; text: string }
export type SymbolUses = { path: string; untouched?: true; hits: { line: number; text: string }[]; more?: number }
export type SymbolRank = { decls: (SymbolHit & { untouched?: true })[]; uses: SymbolUses[]; more: number /* files past the cap */; total: number; untouched: number /* files with a use the branch didn't change */ }
export const SYMBOL_DECLS = 12
export const SYMBOL_FILES = 40
export const SYMBOL_HITS = 6 // a file's
const ID = /[\p{L}\p{N}_$]/u

// the identifier at i of a line (its own end counts: a caret after its last letter); a number or a lone mark is none
export function symbolAt(line: string, i: number): string | undefined {
  let a = i
  let b = i
  while (a > 0 && ID.test(line[a - 1])) a--
  while (b < line.length && ID.test(line[b])) b++
  const name = line.slice(a, b)
  return name.length > 1 && name.length <= 120 && !/^\d/.test(name) && /[\p{L}]/u.test(name) ? name : undefined
}

// each path by its name, with as many of its folders as tell it from the others of that name (daemon/index.ts beside
// main/index.ts): the whole path when nothing shorter does
export function shortPaths(paths: string[]): Map<string, string> {
  const all = [...new Set(paths)]
  const tail = (p: string, n: number) => p.split('/').slice(-n).join('/')
  return new Map(all.map(p => {
    let n = 1
    while (n < p.split('/').length && all.some(q => q !== p && tail(q, n) === tail(p, n))) n++
    return [p, tail(p, n)]
  }))
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const WORDS = 'function\\*?|const|let|var|val|class|interface|type|def|fn|fun|func|struct|enum|trait|protocol|module|namespace|record|object'
// a line that declares name: one of WORDS before it (Go's receiver, Ruby's self. and Rust's mut between), never in a comment
export function declares(name: string, text: string): boolean {
  const t = text.trim()
  if (/^(\/\/|\/?\*|#(?!\[)|--|<!--)/.test(t)) return false
  return new RegExp(`(?:^|[^\\p{L}\\p{N}_$.])(?:${WORDS})\\s+(?:\\([^)]*\\)\\s*|self\\.|mut\\s+)?${esc(name)}(?![\\p{L}\\p{N}_$])`, 'u').test(t)
}

export function rankSymbolMatches(name: string, matches: { path: string; hits: { line: number; text: string }[] }[], changedFiles: Iterable<string>): SymbolRank {
  const changed = new Set(changedFiles)
  const off = (path: string) => (changed.has(path) ? {} : { untouched: true as const })
  const decls: SymbolRank['decls'] = []
  const uses: SymbolUses[] = []
  let total = 0
  for (const f of matches) {
    const rest: SymbolUses['hits'] = []
    for (const h of f.hits) {
      total++
      if (decls.length < SYMBOL_DECLS && declares(name, h.text)) decls.push({ path: f.path, ...h, ...off(f.path) })
      else rest.push(h)
    }
    if (rest.length) uses.push({ path: f.path, ...off(f.path), hits: rest.slice(0, SYMBOL_HITS), ...(rest.length > SYMBOL_HITS && { more: rest.length - SYMBOL_HITS }) })
  }
  const mine = <T extends { untouched?: true }>(l: T[]) => [...l.filter(x => !x.untouched), ...l.filter(x => x.untouched)] // the branch's own first
  return { decls: mine(decls), uses: mine(uses).slice(0, SYMBOL_FILES), more: Math.max(0, uses.length - SYMBOL_FILES), total, untouched: uses.filter(u => u.untouched).length }
}
