// X9: laki split --dry's planner (shared/split.ts), pure: kinds, imports read and resolved, layers by imports, circles
// together, small ones merged, SPLIT_MAX at most
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { importPath, importsIn, SPLIT_MAX, SPLIT_MIN, splitKind, splitPlan, splitText, type SplitFile } from '../src/shared/split.ts'

const f = (path: string, lines: number, imports: string[] = []): SplitFile => ({ path, add: lines, del: 0, imports })

test('split: what a file is, the imports its text names, and which changed file each is', () => {
  assert.deepEqual(['README.md', 'docs/dev/api.md', 'package.json', '.gitignore', 'src/a.ts', 'src/app.css', 'test/a.test.ts', 'src/a.spec.tsx', 'test/fixtures/x.json', 'pkg/a_test.go'].map(splitKind), ['docs', 'docs', 'docs', 'docs', 'code', 'code', 'tests', 'tests', 'tests', 'tests'])
  const text = `import a from './a'\nimport type { B } from "../shared/b.ts"\nexport * from './c.js'\nconst d = require('./d')\nconst e = await import('./e/index')\nimport fs from 'node:fs'\nimport './side.css'\n// from 'not/relative'`
  assert.deepEqual(importsIn(text), ['./a', '../shared/b.ts', './c.js', './d', './e/index', './side.css'])
  const all = new Set(['src/x/a.tsx', 'src/shared/b.ts', 'src/x/c.ts', 'src/x/d/index.ts', 'src/x/me.ts'])
  assert.deepEqual(['./a', '../shared/b.ts', './c.js', './d', './gone', '../../../out', './me'].map(s => importPath('src/x/me.ts', s, all)), ['src/x/a.tsx', 'src/shared/b.ts', 'src/x/c.ts', 'src/x/d/index.ts', undefined, undefined, undefined])
})

test('split: docs first, code by its imports, tests last; each layer says what it builds on', () => {
  const plan = splitPlan([
    f('test/ui.test.ts', 60, ['src/ui.ts']),
    f('src/ui.ts', 80, ['src/api.ts', 'src/types.ts']),
    f('src/api.ts', 70, ['src/types.ts']),
    f('src/types.ts', 50),
    f('docs/guide.md', 45),
  ])
  assert.deepEqual(plan.map(l => [l.n, l.files.map(x => x.path), l.lines, l.needs]), [
    [1, ['docs/guide.md'], 45, []],
    [2, ['src/types.ts'], 50, []],
    [3, ['src/api.ts'], 70, [2]],
    [4, ['src/ui.ts'], 80, [2, 3]],
    [5, ['test/ui.test.ts'], 60, [4]],
  ])
  assert.deepEqual(plan.map(l => l.title), ['Docs and config', 'Code: src', 'Code: src', 'Code: src', 'Tests'])
  assert.match(splitText({ name: 'cart', base: 'origin/main', layers: plan }), /^cart: 5 files, 305 changed lines against origin\/main, as 5 layers \(a plan only: nothing is changed\)\n\n1\. Docs and config · 45 lines\n {3}docs\/guide\.md {2}\+45 −0\n\n2\. Code: src · 50 lines\n/)
  assert.match(splitText({ name: 'cart', base: 'origin/main', layers: plan }), /\n4\. Code: src · 80 lines · builds on 2, 3\n/)
  assert.equal(splitText({ name: 'cart', base: 'main', layers: [] }), 'cart: nothing changed against main')
})

test('split: a circle of imports stays together; small layers join a neighbour; never more than SPLIT_MAX; one small diff is one layer', () => {
  // a and b import each other: one layer, after what they import
  const ring = splitPlan([f('src/a.ts', 50, ['src/b.ts', 'src/base.ts']), f('src/b.ts', 50, ['src/a.ts']), f('src/base.ts', 60)])
  assert.deepEqual(ring.map(l => l.files.map(x => x.path).sort()), [['src/base.ts'], ['src/a.ts', 'src/b.ts']])
  assert.deepEqual(ring[1].needs, [1])
  // a small docs change and small tests join the code beside them
  const small = splitPlan([f('README.md', 3), f('src/a.ts', 100), f('src/b.ts', 90, ['src/a.ts']), f('test/b.test.ts', 10, ['src/b.ts'])])
  assert.deepEqual(small.map(l => l.files.map(x => x.path)), [['README.md', 'src/a.ts'], ['src/b.ts', 'test/b.test.ts']])
  assert.ok(small.every(l => l.lines >= SPLIT_MIN))
  assert.deepEqual(small.map(l => l.title), ['Docs and config, code: src', 'Code, tests: src'])
  // a chain of 9: merged to SPLIT_MAX, the order kept (each file after the one it imports)
  const chain = Array.from({ length: 9 }, (_, i) => f(`src/m${i}.ts`, 50 + i, i ? [`src/m${i - 1}.ts`] : []))
  const plan = splitPlan(chain)
  assert.equal(plan.length, SPLIT_MAX)
  assert.deepEqual(plan.flatMap(l => l.files.map(x => x.path)), chain.map(x => x.path))
  assert.equal(plan.reduce((n, l) => n + l.lines, 0), chain.reduce((n, x) => n + x.add, 0))
  assert.deepEqual(splitPlan([f('src/a.ts', 5), f('test/a.test.ts', 4, ['src/a.ts'])]).map(l => [l.files.length, l.lines]), [[2, 9]], 'under SPLIT_MIN in all: one layer')
  assert.deepEqual(splitPlan([]), [])
  // a test helper a script imports is planned as code: before its user, not with the tests
  const helper = splitPlan([f('test/helpers.ts', 60), f('scripts/smoke.ts', 70, ['test/helpers.ts']), f('test/a.test.ts', 50, ['test/helpers.ts'])])
  assert.deepEqual(helper.map(l => [l.files.map(x => x.path), l.needs]), [[['test/helpers.ts'], []], [['scripts/smoke.ts'], [1]], [['test/a.test.ts'], [1]]])
})
