// The files of a folder a shell command names or runs through (S48: a task's Check first; S111: a fork's setup): a script,
// a task runner's own file (npm run x: package.json, make: its Makefile), each with its hash. Nothing is run
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

// its words in order, and whether each one runs: a command's first, or what a shell or an interpreter is given (sh x.txt,
// a pipe into sh: all of it); a quoted one whole, and its own words (sh -c "…")
const RUNS = /^(?:\S*\/)?(?:(?:ba|z|da|k|c|tc|fi)?sh|source|\.|eval|exec|xargs|node|deno|bun|tsx|ts-node|python[\d.]*|ruby|perl|php|lua|osascript|swift|Rscript)$/
const DATA = /\.(?:log|txt|md|jsonl?|csv|tsv|lock|html?|xml|ya?ml|toml|out|db|sqlite)$/i // read, not run: a change to one is why it checks
function wordsIn(cmd: string): { w: string; runs: boolean }[] {
  const out: { w: string; runs: boolean }[] = []
  let [before, op, fed] = ['', ';', false] // before: the word before it, flags passed over
  for (const [, dq, sq, bare, o] of cmd.matchAll(/"([^"]*)"|'([^']*)'|((?:\\.|[^\s;|&()<>"'`=\\])+)|([;|&()<>`])/g)) {
    if (o) [before, op] = [o === '<' || o === '>' ? before : '', o] // sh < x.txt runs it, ./x.sh < data doesn't
    else {
      const w = dq ?? sq ?? bare.replace(/\\(.)/g, '$1')
      if (op === '|' && RUNS.test(w)) fed = true
      out.push({ w, runs: !before || RUNS.test(before) })
      if (bare === undefined && /[\s;|&()<>"'`=]/.test(w)) out.push(...wordsIn(w.replace(/["']/g, ' ')))
      if (!w.startsWith('-') && op !== '<' && op !== '>') before = w
      op = ''
    }
  }
  return fed ? out.map(x => ({ ...x, runs: true })) : out
}
const MANIFESTS: [runner: RegExp, files: string[]][] = [
  [/^(?:npm|pnpm|yarn|bun|--run(?:=.*)?)$/, ['package.json']], // --run: node's
  [/^g?make$/, ['GNUmakefile', 'makefile', 'Makefile']],
  [/^just$/, ['justfile', 'Justfile', '.justfile']],
  [/^(?:uv|poetry)$/, ['pyproject.toml']],
  [/^bundle$/, ['Gemfile']],
  [/^rake$/, ['Rakefile']],
  [/^cargo$/, ['Cargo.toml']],
]
const TRIES = ['.js', '.mjs', '.cjs', '.ts', '.mts', '.cts', '.py', '.rb', '/index.js', '/__main__.py']
export const namedIn = (p: { path: string }, cmd: string): Record<string, string> => {
  const words = wordsIn(cmd).filter(x => x.w)
  const manifests = MANIFESTS.flatMap(([r, files]) => (words.some(x => r.test(x.w.slice(x.w.lastIndexOf('/') + 1))) ? files : []))
  const stat = (at: string) => {
    try {
      return at === p.path || at.startsWith(p.path + sep) ? statSync(at) : undefined
    } catch {}
  }
  const folders = [p.path, ...words.map(x => resolve(p.path, x.w)).filter(at => at !== p.path && stat(at)?.isDirectory())] // cd scripts && ./new.sh: scripts' too
  const files = new Set(folders.flatMap(f => words.flatMap(x => (at => ((t => t?.isFile() && (x.runs || !DATA.test(at) || !!(t.mode & 0o111)))(stat(at)) ? [at] : []))(resolve(f, x.w)))))
  for (const f of folders) {
    const there = manifests.length ? new Set(readdirSync(f)) : undefined // by its exact name: a Mac's disk finds makefile as Makefile
    for (const m of manifests) if (there!.has(m) && stat(join(f, m))?.isFile()) files.add(join(f, m))
    for (const { w, runs } of words) {
      if (!runs || w.startsWith('-') || stat(resolve(f, w))?.isFile()) continue
      for (const t of [...TRIES.map(e => w + e), `${w.replaceAll('.', '/')}.py` /* python -m a.b */]) (at => stat(at)?.isFile() && files.add(at))(resolve(f, t))
    }
  }
  return Object.fromEntries([...files].map(at => [at.slice(p.path.length + 1), createHash('sha256').update(readFileSync(at)).digest('hex')]))
}
