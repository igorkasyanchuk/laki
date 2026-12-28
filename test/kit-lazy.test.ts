// F268: the UI kit (shared/widgetUi.ts, over 150 KB with its styles) is loaded once something is drawn with it: no static
// import from the main window reaches it
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'

const root = join(import.meta.dirname, '..')
const fileOf = (from: string, to: string) => ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map(x => join(dirname(from), to) + x).find(f => /\.tsx?$/.test(f) && existsSync(f))
// what a file imports as values, statically: import type and import() are left out
const imports = (f: string) => [...readFileSync(f, 'utf8').matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"](\.[^'"]+)['"]|;\s*import\s+(?!type\b)[^'";]*?\sfrom\s+['"](\.[^'"]+)['"]/gm)].flatMap(m => fileOf(f, m[1] ?? m[2]) ?? [])
// the way from one file to another, or none
function way(from: string, to: string): string[] | undefined {
  const came = new Map<string, string | undefined>([[from, undefined]])
  for (const f of came.keys()) {
    if (f === to) {
      const out: string[] = []
      for (let x: string | undefined = f; x; x = came.get(x)) out.unshift(relative(root, x))
      return out
    }
    for (const x of imports(f)) if (!came.has(x)) came.set(x, f)
  }
}

test('the UI kit is out of what the main window loads at once', () => {
  const app = join(root, 'src/renderer/src/App.tsx')
  for (const x of ['src/shared/widgetUi.ts', 'src/shared/widgetCss.ts', 'src/renderer/src/kitAll.ts']) assert.equal(way(app, join(root, x))?.join(' > '), undefined, `${x}: load it with kit.ts' useKit, or import type`)
  // the walk itself: it finds what's there
  assert.ok(way(app, join(root, 'src/renderer/src/Widgets.tsx')))
  assert.ok(way(join(root, 'src/renderer/src/kitAll.ts'), join(root, 'src/shared/widgetUi.ts')))
})
