// npm run test:changed: the tests for what changed (against origin/main, plus what isn't committed), run as
// npm run test:one runs them. Picked: a changed test file; for a changed source file, every test that imports it,
// directly or through one source file it imports (never through test/helpers.ts: it reaches it all), the tests whose
// name holds its basename, and INDIRECT's; for one with none of these, the tests npm run test:cov last saw run it (E13:
// test-map.ts). A changed source file with nothing at all is named (unmapped; the renderer's .tsx apart: test:ui's) and test:fast
// runs too. Not a CI: a local shortcut
import './leave-tab.ts'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, normalize } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mapPath, type TestMap } from './test-map.ts'

const isTest = (f: string) => /^test\/[^/]+\.test\.ts$/.test(f)
// a name's words (camelCase and kebab-case alike): widgetEvents.ts and widget-events.test.ts are both widget, events
const words = (f: string) => basename(f).replace(/\.(test\.)?tsx?$/, '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().split(/[-_.]/)
const named = (test: string, f: string) => {
  const [t, w] = [words(test), words(f)]
  return t.some((_, i) => w.every((x, j) => t[i + j] === x))
}

// the daemon's modules whose tests drive them through the daemon alone: no import to follow, no name in common
export const INDIRECT: Record<string, string[]> = {
  'src/daemon/aiAcp.ts': ['test/ai.test.ts'],
  'src/daemon/botTools.ts': ['test/bot-powers.test.ts'],
  'src/daemon/botWork.ts': ['test/bot-powers.test.ts', 'test/bot-shell.test.ts'],
  'src/daemon/claudeProxy.ts': ['test/bot-powers.test.ts'],
  'src/daemon/claudeSignIn.ts': ['test/bot-powers.test.ts'],
  'src/daemon/clientBots.ts': ['test/clients-bot-webhook.test.ts'],
  'src/daemon/clientLog.ts': ['test/clients.test.ts'],
  'src/daemon/conflicts.ts': ['test/gitop.test.ts'],
  'src/daemon/dataBackup.ts': ['test/backup-auto.test.ts'],
  'src/daemon/dbWorker.ts': ['test/db.test.ts'],
  'src/daemon/devCapture.ts': ['test/agent-cli.test.ts'],
  'src/daemon/flowEvalWorker.ts': ['test/workflow.test.ts'],
  'src/daemon/flowHeard.ts': ['test/workflow-events.test.ts'],
  'src/daemon/flowJs.ts': ['test/workflow.test.ts'],
  'src/daemon/flowSchema.ts': ['test/json-schema.test.ts'],
  'src/daemon/folderMove.ts': ['test/worktrees.test.ts'],
  'src/daemon/mcpApps.ts': ['test/reader.test.ts', 'test/bot-powers.test.ts'],
  'src/daemon/rpcGates.ts': ['test/agent-gates.test.ts', 'test/gates-snapshot.test.ts'],
  'src/daemon/sheetWorker.ts': ['test/sheet.test.ts', 'test/slides.test.ts', 'test/doc.test.ts'],
  'src/daemon/verify.ts': ['test/check.test.ts'],
  'src/daemon/widgetFiles.ts': ['test/widget-edit.test.ts'],
}

// a local import as written, from the file it's in, to the repo path it names: exact, with its extension left out (the
// renderer's), a folder's index, or a .js that is a .ts here; undefined: not a file of the repo's
export function resolveModule(from: string, spec: string, has: (p: string) => boolean) {
  if (!spec.startsWith('.')) return undefined
  const p = normalize(join(dirname(from), spec))
  const bare = p.replace(/\.jsx?$/, '')
  return [...(/\.\w+$/.test(p) ? [p] : []), `${p}.ts`, `${p}.tsx`, `${bare}.ts`, `${bare}.tsx`, join(p, 'index.ts'), join(p, 'index.tsx')].find(has)
}

// the changed source files no picked test is for
export const unmapped = (changed: string[], picks: { why: string[] }[]) => changed.filter(f => /^src\/.*\.tsx?$/.test(f) && !f.endsWith('.d.ts') && !picks.some(p => p.why.some(w => w.endsWith(` ${f}`) || w === covMap(f))))
const covMap = (f: string) => `(cov map: ${f})`
// of those, what only the window draws: npm run test:ui opens it, no unit test does
export const uiOnly = (f: string) => /^src\/renderer\/.*\.tsx$/.test(f)

// imports: a file's local imports (repo paths: test/x.test.ts, src/…) for each test and source file. Returns each test
// picked with why, in name order
export function pickTests(changed: string[], imports: Record<string, string[]>, indirect = INDIRECT, cov: TestMap = {}): { test: string; why: string[] }[] {
  const tests = Object.keys(imports).filter(isTest)
  const why = new Map<string, string[]>()
  const add = (t: string, w: string) => (why.get(t) ?? why.set(t, []).get(t)!).push(w)
  for (const f of changed) {
    if (isTest(f)) {
      if (f in imports) add(f, 'changed')
      continue
    }
    if (!/\.tsx?$/.test(f) || f.startsWith('test/')) continue
    for (const t of tests) {
      const direct = imports[t] ?? []
      if (direct.includes(f)) add(t, `imports ${f}`)
      else {
        const via = direct.find(d => !d.startsWith('test/') && imports[d]?.includes(f))
        if (via) add(t, `imports ${via}, which imports ${f}`)
      }
      if (named(t, f) && !why.get(t)?.some(w => w.endsWith(` ${f}`))) add(t, `named for ${f}`)
      if (indirect[f]?.includes(t) && !why.get(t)?.some(w => w.endsWith(` ${f}`))) add(t, `drives ${f}`)
    }
    if (![...why.values()].some(l => l.some(w => w.endsWith(` ${f}`)))) for (const { test } of cov[f] ?? []) if (tests.includes(test)) add(test, covMap(f))
  }
  return [...why].sort(([a], [b]) => a.localeCompare(b)).map(([test, w]) => ({ test, why: w }))
}

const IMPORT = /^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm

function importMap(root: string): Record<string, string[]> {
  const files: string[] = []
  const walk = (d: string) => {
    for (const f of readdirSync(join(root, d))) {
      const p = join(d, f)
      if (statSync(join(root, p)).isDirectory()) f !== 'node_modules' && walk(p)
      else if (/\.tsx?$/.test(f)) files.push(p)
    }
  }
  walk('src')
  for (const f of readdirSync(join(root, 'test'))) if (/\.test\.ts$/.test(f)) files.push(`test/${f}`)
  const map: Record<string, string[]> = {}
  for (const f of files) {
    const text = readFileSync(join(root, f), 'utf8')
    map[f] = [...text.matchAll(IMPORT)]
      .map(m => m[1] ?? m[2])
      .flatMap(s => resolveModule(f, s, p => statSync(join(root, p), { throwIfNoEntry: false })?.isFile() === true) ?? [])
  }
  return map
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const git = (...a: string[]) => {
    try {
      return execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    } catch {
      return ''
    }
  }
  const base = git('rev-parse', '--verify', '-q', 'origin/main').trim() ? 'origin/main' : 'main'
  const changed = [...new Set([...git('diff', '--name-only', base).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(f => f && existsSync(join(root, f))))]
  const cov = (() => { try { return JSON.parse(readFileSync(mapPath(root), 'utf8')) as TestMap } catch { return {} } })()
  const picks = pickTests(changed, importMap(root), INDIRECT, cov)
  const none = unmapped(changed, picks)
  const ui = none.filter(uiOnly)
  if (ui.length) console.log(`UI only: ${ui.join(', ')}: npm run test:ui opens ${ui.length === 1 ? 'it' : 'them'}`)
  const left = none.filter(f => !uiOnly(f))
  if (left.length) console.log(`unmapped: ${left.join(', ')}: no test imports or is named for ${left.length === 1 ? 'it' : 'them'}, so test:fast runs too`)
  const fast = () => spawnSync('npm', ['run', 'test:fast'], { cwd: root, stdio: 'inherit' }).status ?? 1
  if (!picks.length) {
    console.log(`${changed.length} changed against ${base}; no test maps to them: npm run test:fast`)
    process.exitCode = fast()
    return
  }
  console.log(`${changed.length} changed against ${base}; ${picks.length} test file${picks.length === 1 ? '' : 's'}:`)
  for (const p of picks) console.log(`  ${p.test}: ${p.why.slice(0, 3).join('; ')}${p.why.length > 3 ? ` (+${p.why.length - 3})` : ''}`)
  process.exitCode = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--test', ...process.argv.slice(2), ...picks.map(p => p.test)], { cwd: root, stdio: 'inherit' }).status ?? 1 // test:one's runner; more args (--test-name-pattern=…) go to it
  if (none.length) process.exitCode = Math.max(Number(process.exitCode), fast())
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
