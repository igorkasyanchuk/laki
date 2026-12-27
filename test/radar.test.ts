// Collision radar: a -U0 diff's base lines, where two diffs meet, and the daemon's marks on both worktrees and for a
// base that moved under one.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { collisionsOf, migrationAsk, overlaps, rangesOf, spanText } from '../src/shared/overlap.ts'
import { fresh, until, sleep } from './helpers.ts'

const DIFF = `diff --git cart.ts cart.ts
index 1..2 100644
--- cart.ts
+++ cart.ts
@@ -3,2 +3,3 @@ x
-a
-b
+c
+d
+e
@@ -10,0 +12 @@ y
+f
@@ -0,0 +1,1 @@
+top
diff --git new.ts new.ts
new file mode 100644
--- /dev/null
+++ new.ts
@@ -0,0 +1,2 @@
+1
+2
diff --git gone.ts gone.ts
deleted file mode 100644
--- gone.ts
+++ /dev/null
@@ -1,4 +0,0 @@
-x
diff --git package-lock.json package-lock.json
--- package-lock.json
+++ package-lock.json
@@ -1 +1 @@
-a
+b`

test('rangesOf: the base lines each hunk changes; a new file whole; lockfiles left out', () => {
  // S11: files named as Object's own (constructor, __proto__) are files like any other
  const odd = rangesOf('diff --git constructor constructor\n--- constructor\n+++ constructor\n@@ -2 +2 @@\ndiff --git __proto__ __proto__\n--- __proto__\n+++ __proto__\n@@ -5,2 +5 @@\n')
  assert.deepEqual(Object.entries(odd), [['constructor', [[2, 2]]], ['__proto__', [[5, 6]]]])
  assert.deepEqual(overlaps(odd, odd).map(o => o.file), ['constructor', '__proto__'])
  assert.deepEqual(overlaps(odd, {}), [])
  assert.deepEqual(rangesOf(DIFF), { 'cart.ts': [[3, 4], [10, 10], [1, 1]], 'new.ts': [[0, 0]], 'gone.ts': [[1, 4]] })
})

test('overlaps: lines that meet or sit side by side, a new file both make, nothing apart', () => {
  const mine = { 'cart.ts': [[3, 4], [40, 50]] as [number, number][], 'a.ts': [[1, 2]] as [number, number][], 'new.ts': [[0, 0]] as [number, number][] }
  assert.deepEqual(overlaps(mine, { 'cart.ts': [[5, 6], [48, 60]], 'a.ts': [[4, 9]], 'new.ts': [[0, 0]] }), [
    { file: 'cart.ts', mine: [3, 50], theirs: [5, 60] },
    { file: 'new.ts', mine: [0, 0], theirs: [0, 0] },
  ])
  assert.deepEqual(overlaps(mine, { 'b.ts': [[1, 9]] }), [])
  assert.equal(spanText([40, 62]), 'lines 40–62')
  assert.equal(spanText([7, 7]), 'line 7')
  assert.equal(spanText([0, 0]), 'a new file')
})

test('Check overlaps asks for one now; the radar, turned on, marks two worktrees that change the same lines, and one whose base changed them since; off: none', async t => {
  const rig = await fresh(t, { env: { LAKI_OVERLAP_MS: '300' } })
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env })
  const lines = (n: number, f = (i: number) => `line ${i}`) => Array.from({ length: n }, (_, i) => f(i + 1)).join('\n') + '\n'
  writeFileSync(join(rig.repo, 'cart.ts'), lines(30))
  writeFileSync(join(rig.repo, 'other.ts'), lines(30))
  git(rig.repo, 'add', '-A')
  git(rig.repo, 'commit', '-qm', 'cart')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  writeFileSync(join(a.path, 'cart.ts'), lines(30, i => (i >= 10 && i <= 12 ? `a ${i}` : `line ${i}`)))
  writeFileSync(join(b.path, 'cart.ts'), lines(30, i => (i === 13 ? 'b 13' : `line ${i}`))) // right after a's: they'd conflict
  writeFileSync(join(c.path, 'other.ts'), lines(30, i => (i === 2 ? 'c 2' : `line ${i}`))) // apart from both
  const view = async (id: string) => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === id)
  // off unless turned on: no marks; the workspace menu's Check overlaps reads one now
  await sleep(900)
  assert.equal((await view(a.id)).overlaps, undefined)
  assert.deepEqual(await rig.rpc('overlapCheck', { ws: a.id }), [{ file: 'cart.ts', mine: [10, 12], theirs: [13, 13], ws: b.id }])
  assert.deepEqual(await rig.rpc('overlapCheck', { ws: c.id }), [])
  // A31: laki overlaps, in words: whose, where, and how to tell them; an agent asks of its own only
  const said = await rig.cli('overlaps', a.id)
  assert.match(said.out, new RegExp(`^cart\\.ts lines 10–12: .*${b.id}.* edits line 13 too\\n\\nTell them:\\n  laki send ${b.id} "\\.\\.\\."\\n$`))
  assert.equal((await rig.cli('overlaps', c.id)).out, 'No overlapping edits.\n')
  assert.deepEqual(JSON.parse((await rig.cli('overlaps', a.id, '--json')).out).map((x: { ws: string }) => x.ws), [b.id])
  const d = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const from = { ws: d.id, tab: (await rig.tab(d.id)).id }
  assert.deepEqual(await rig.rpc('overlapCheck', { ws: d.id, from }), [])
  await assert.rejects(rig.rpc('overlapCheck', { ws: b.id, from }), /its own workspace's files/)
  const local = await rig.rpc('wsNew', { project: p.id, preset: 'none', local: true })
  await assert.rejects(rig.rpc('overlapCheck', { ws: local.id }), /a live worktree on this Mac only/)
  await rig.rpc('settingsSet', { radar: true })
  const got = await until(async () => (await view(a.id)).overlaps, 'a marked')
  assert.deepEqual(got, [{ file: 'cart.ts', mine: [10, 12], theirs: [13, 13], ws: b.id }])
  assert.deepEqual((await view(b.id)).overlaps, [{ file: 'cart.ts', mine: [13, 13], theirs: [10, 12], ws: a.id }])
  assert.equal((await view(c.id)).overlaps, undefined)
  // main moves under c: other.ts line 2 changed there too
  writeFileSync(join(rig.repo, 'other.ts'), lines(30, i => (i === 2 ? 'main 2' : `line ${i}`)))
  git(rig.repo, 'commit', '-qam', 'main moves')
  assert.deepEqual(await until(async () => (await view(c.id)).overlaps, 'c marked'), [{ file: 'other.ts', mine: [2, 2], theirs: [2, 2], base: 'main' }])
  await rig.rpc('settingsSet', { radar: false })
  await until(async () => !(await view(a.id)).overlaps && !(await view(c.id)).overlaps, 'off: none')
})

test('F121: migrations that clash by their names: one number in one folder, late against the base; other folders, a rename, one migration of two files: none', () => {
  const news = (...l: string[]) => Object.fromEntries(l.map(f => [f, [[0, 0]]])) as Record<string, [number, number][]>
  const got = (a: string[], b: string[], at: { ws: string } | { base: string } = { ws: 'b' }) => collisionsOf(news(...a), news(...b), at).filter(c => c.migration).map(c => [c.file, c.migration!.theirs, c.migration!.why])
  assert.deepEqual(got(['db/migrations/0042_discount.sql'], ['db/migrations/0042_coupons.sql']), [['db/migrations/0042_discount.sql', 'db/migrations/0042_coupons.sql', 'same']])
  assert.deepEqual(got(['db/migrate/20261225101112_a.rb'], ['db/migrate/20261225101112_b.rb']).length, 1)
  assert.deepEqual(got(['prisma/migrations/20261225_a/migration.sql'], ['prisma/migrations/20261225_b/migration.sql']).length, 1)
  assert.deepEqual(got(['shop/migrations/0002_a.py'], ['cart/migrations/0002_b.py']), [], 'two folders')
  assert.deepEqual(got(['m/migrations/1_x.up.sql', 'm/migrations/1_x.down.sql'], ['m/migrations/01_y.up.sql', 'm/migrations/01_y.down.sql']).length, 1, 'one of two files')
  assert.deepEqual(got(['db/migrations/0042_a.sql'], ['db/migrations/0042_a.sql']), [], 'the same file: the lines say it')
  assert.deepEqual(got(['db/migrate/2_a.rb'], ['db/migrate/3_b.rb', 'db/migrate/10_c.rb'], { base: 'main' }), [['db/migrate/2_a.rb', 'db/migrate/10_c.rb', 'late']])
  assert.deepEqual(got(['db/migrate/2_a.rb'], ['db/migrate/3_b.rb']), [], "another workspace's later one is no matter")
  assert.deepEqual(got(['alembic/versions/ab12_x.py'], ['alembic/versions/ab12_y.py']), [])
  const both = collisionsOf({ ...news('db/migrate/5_a.rb'), 'db/schema.rb': [[13, 13]], 'app/cart.rb': [[1, 2]] }, { ...news('db/migrate/5_b.rb'), 'db/schema.rb': [[13, 13]], 'app/cart.rb': [[2, 2]] }, { ws: 'b' })
  assert.deepEqual(both.map(c => [c.file, c.migration?.schema]), [['db/migrate/5_a.rb', 'db/schema.rb'], ['app/cart.rb', undefined]], 'the schema said once, with them')
  assert.match(migrationAsk(both[0], ' in fix-cart'), /^5_a\.rb has the number of 5_b\.rb in fix-cart \(db\/migrate\/5_b\.rb\)\. Give yours, db\/migrate\/5_a\.rb, a new number after it.*regenerate db\/schema\.rb/)
})

test('F121: two worktrees that both add 0042: each is told, a renamed file is not new', async t => {
  const rig = await fresh(t)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env })
  mkdirSync(join(rig.repo, 'migrations'))
  writeFileSync(join(rig.repo, 'migrations/0041_first.sql'), 'create table a (id int, name text, made timestamp);\n')
  git(rig.repo, 'add', '-A')
  git(rig.repo, 'commit', '-qm', 'first')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [a, b, c] = [await rig.rpc('wsNew', { project: p.id, preset: 'none' }), await rig.rpc('wsNew', { project: p.id, preset: 'none' }), await rig.rpc('wsNew', { project: p.id, preset: 'none' })]
  writeFileSync(join(a.path, 'migrations/0042_discount.sql'), 'select 1;\n')
  writeFileSync(join(b.path, 'migrations/0042_coupons.sql'), 'select 2;\n')
  git(b.path, 'add', '-A')
  git(b.path, 'commit', '-qm', 'coupons')
  git(c.path, 'mv', 'migrations/0041_first.sql', 'migrations/0042_first.sql')
  const of = async (id: string) => (await rig.rpc('overlapCheck', { ws: id })).map((x: any) => [x.file, x.ws, x.migration?.theirs])
  assert.deepEqual(await of(a.id), [['migrations/0042_discount.sql', b.id, 'migrations/0042_coupons.sql']])
  assert.deepEqual(await of(b.id), [['migrations/0042_coupons.sql', a.id, 'migrations/0042_discount.sql']])
  assert.deepEqual(await of(c.id), [])
})
