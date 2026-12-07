// npm run size: the window's first load, a local gate (npm run dmg runs it after the build; no CI): out/renderer's
// index.html, its entry script and stylesheets and the chunks they import statically (an import(): not first load),
// summed and held to package.json's lakiSize { js, css } in KB, 3% allowed. Then the main window (lakiSize.window, KB):
// the App chunk main.tsx imports once the first load has run (`import("./App-….js")`), what it imports statically and
// the stylesheets the bundler preloads with it (__vite__mapDeps), less what the first load counted. Over either: the
// total, the budget, the five largest chunks of it with the source files they hold (a sourcemap's sources, else the
// bundler's // path comments), exit 1. --write sets every budget to what it is now, on purpose
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const STATIC = /\b(?:import|export)\s*(?:[\w$*{}\s,]+?\bfrom\s*)?["']([^"']+)["']/g // never import("…"): a ( after import

// what index.html loads first: { js, css }, paths as files has them (relative to the html's folder). files: a path's text
const at = (from: string, p: string) => normalize(join(dirname(from), p)).replace(/^\.\//, '')
// a chunk and what it imports statically, into js and css (paths as files has them)
function graph(files: Record<string, string>, js: string[], css: string[]) {
  const style = (p: string) => void (!css.includes(p) && p in files && css.push(p))
  const take = (p: string) => {
    if (js.includes(p) || !(p in files)) return
    js.push(p)
    for (const m of files[p].matchAll(STATIC)) if (m[1].startsWith('.')) (m[1].endsWith('.css') ? style : take)(at(p, m[1]))
  }
  return { style, take }
}
export function firstLoad(html: string, files: Record<string, string>): { js: string[]; css: string[] } {
  const attr = (tag: string, name: string) => new RegExp(`\\b${name}=["']([^"']+)["']`).exec(tag)?.[1]
  const js: string[] = []
  const css: string[] = []
  const { style, take } = graph(files, js, css)
  for (const tag of html.match(/<(?:script|link)\b[^>]*>/g) ?? []) {
    const src = tag.startsWith('<script') ? attr(tag, 'src') : /\brel=["'](?:modulepreload|stylesheet)["']/.test(tag) ? attr(tag, 'href') : undefined
    if (!src || /^[a-z]+:/i.test(src)) continue
    const p = at('index.html', src)
    ;(p.endsWith('.css') ? style : take)(p)
  }
  return { js, css }
}

const DYNAMIC = /\bimport\(\s*[`"']([^`"']+)[`"']\s*\)/g
// the main window: the App chunk a first-load script imports dynamically (its name App-<hash>.js, else the one whose
// sources hold src/renderer/src/App.tsx: sources, a chunk's), what it imports statically, and the stylesheets the bundler
// preloads with that import (`__vite__mapDeps([i…])` after it, indexes into the file's `m.f=[…]` list); less first's
export function windowLoad(files: Record<string, string>, first: { js: string[]; css: string[] }, sources: (p: string) => string[] = () => []): { chunk?: string; js: string[]; css: string[] } {
  const found = first.js.flatMap(f => [...files[f].matchAll(DYNAMIC)].map(m => ({ f, p: at(f, m[1]), end: (m.index ?? 0) + m[0].length })))
  const app = found.find(x => /(^|\/)App-[\w-]+\.js$/.test(x.p)) ?? found.find(x => sources(x.p).some(s => s.endsWith('src/renderer/src/App.tsx')))
  if (!app || !(app.p in files)) return { js: [], css: [] }
  const js: string[] = []
  const css: string[] = []
  const { style, take } = graph(files, js, css)
  take(app.p)
  const ids = /^[^;]{0,400}?__vite__mapDeps\(\[([\d,\s]*)\]\)/.exec(files[app.f].slice(app.end))?.[1]
  const list = /\bm\.f=\[([^\]]*)\]/.exec(files[app.f])?.[1]
  if (ids && list) {
    const deps = [...list.matchAll(/["']([^"']+)["']/g)].map(m => m[1])
    for (const i of ids.split(',').map(Number)) if (deps[i]?.endsWith('.css')) style(at(app.f, deps[i]))
  }
  return { chunk: app.p, js: js.filter(p => !first.js.includes(p)), css: css.filter(p => !first.css.includes(p)) }
}

// a chunk's source files: its sourcemap's, else the bundler's leading "// src/…" comments
const sourcesOf = (file: string, text: string) => {
  try {
    if (existsSync(`${file}.map`)) return (JSON.parse(readFileSync(`${file}.map`, 'utf8')).sources as string[]).map(s => s.replace(/^(\.\.\/)+/, ''))
  } catch {}
  return [...new Set([...text.matchAll(/^\/\/(?:#region)? ((?:src|node_modules)\/\S+)$/gm)].map(m => m[1]))]
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const out = join(root, 'out/renderer')
  if (!existsSync(join(out, 'index.html'))) throw new Error('no out/renderer/index.html: npm run build first')
  const files: Record<string, string> = {}
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(m?js|css)$/.test(f)) files[relative(out, p)] = readFileSync(p, 'utf8')
    }
  }
  walk(out)
  const load = firstLoad(readFileSync(join(out, 'index.html'), 'utf8'), files)
  const win = windowLoad(files, load, p => sourcesOf(join(out, p), files[p] ?? ''))
  if (!win.chunk) throw new Error("no main window chunk: the first load imports no App-….js (main.tsx' import('./App'))")
  const kb = (ps: string[]) => ps.reduce((n, p) => n + statSync(join(out, p)).size, 0) / 1024
  const now = { js: Math.ceil(kb(load.js)), css: Math.ceil(kb(load.css)), window: Math.ceil(kb([...win.js, ...win.css])) }
  const pkgPath = join(root, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  if (process.argv.includes('--write')) {
    pkg.lakiSize = now
    writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
    return console.log(`budgets written: first load js ${now.js} KB, css ${now.css} KB; the main window ${now.window} KB`)
  }
  const budget = pkg.lakiSize as { js: number; css: number; window?: number } | undefined
  if (!budget) throw new Error('package.json has no lakiSize: npm run size -- --write sets it')
  if (budget.window === undefined) throw new Error('package.json\'s lakiSize has no window: npm run size -- --write sets it')
  const over = (['js', 'css', 'window'] as const).filter(k => now[k] > budget[k]! * 1.03)
  console.log(`first load: js ${now.js} KB of ${budget.js}, css ${now.css} KB of ${budget.css} (${load.js.length} scripts, ${load.css.length} stylesheets; 3% allowed)`)
  console.log(`the main window: ${now.window} KB of ${budget.window} (${win.chunk} and ${Math.max(0, win.js.length - 1)} more scripts, ${win.css.length} stylesheets, past the first load)`)
  if (!over.length) return
  const big = [...(over.some(k => k !== 'window') ? [...load.js, ...load.css] : []), ...(over.includes('window') ? [...win.js, ...win.css] : [])]
  console.log(`over the budget: ${over.join(', ')}. The largest chunks of it:`)
  for (const p of big.sort((a, b) => statSync(join(out, b)).size - statSync(join(out, a)).size).slice(0, 5)) {
    const src = sourcesOf(join(out, p), files[p])
    console.log(`  ${(statSync(join(out, p)).size / 1024).toFixed(0).padStart(6)} KB  ${p}${src.length ? `  (${src.slice(0, 6).join(', ')}${src.length > 6 ? `, +${src.length - 6}` : ''})` : ''}`)
  }
  console.log("Make it smaller (a lazy import(), a page that loads later), or raise the budget on purpose: npm run size -- --write")
  process.exitCode = 1
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
