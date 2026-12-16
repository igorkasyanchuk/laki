// Collision radar: a -U0 diff's base lines, where two diffs meet, and the daemon's marks on both worktrees and for a
// base that moved under one.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { overlaps, rangesOf, spanText } from '../src/shared/overlap.ts'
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
