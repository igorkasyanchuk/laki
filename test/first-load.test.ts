// F272: what the window's first load may not reach: the entry's value imports, file by file (an import type is none, an
// import() is a load of its own)
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'"();]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm

test('F272: the first load reads neither the price table nor the bot starters', () => {
  const by = new Map<string, string>() // a file, and the one that brought it
  const walk = (file: string, from: string) => {
    if (by.has(file)) return
    by.set(file, from)
    if (!/\.tsx?$/.test(file)) return
    for (const [, to] of readFileSync(join(root, file), 'utf8').matchAll(IMPORT)) {
      const at = join(dirname(join(root, file)), to)
      const real = ['', '.ts', '.tsx', '/index.ts'].map(x => at + x).find(x => /\.\w+$/.test(x) && existsSync(x))
      if (real) walk(relative(root, real), file)
    }
  }
  walk('src/renderer/src/main.tsx', '')
  assert.ok(by.has('src/shared/types.ts') && by.size > 10, `the walk works: ${by.size} files`)
  const why = (f: string): string => (by.get(f) ? `${why(by.get(f)!)} > ${f}` : f)
  assert.deepEqual(['src/shared/prices.ts', 'src/shared/prices.json', 'src/shared/botTeams.ts'].filter(f => by.has(f)).map(why), [])
})
