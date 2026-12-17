// F24: an LCOV report against a diff (shared/lcov.ts), and the daemon's read of it (files.ts coverage)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DIFF_SHOWN, diffText, statText } from '../src/shared/diffText.ts'
import { addedIn, untestedText, askTests, askTestsAll, covered, diffCov, LCOV_MAX, mergeCov, parseLcov, spans } from '../src/shared/lcov.ts'
import { fresh } from './helpers.ts'

const rec = (f: string, ...da: string[]) => `TN:\nSF:${f}\nFN:1,x\n${da.map(d => `DA:${d}`).join('\n')}\nLF:2\nend_of_record\n`
const got = (text: string, want: string[], at?: string) => Object.fromEntries(parseLcov(text, ['/w/app', '/real/app'], new Set(want), at))

test('F24: parseLcov: hit and missed lines, two records of a file added up, only what was asked for', () => {
  assert.deepEqual(got(rec('src/a.ts', '1,2', '2,0', '3,0') + rec('src/b.ts', '1,1') + rec('src/a.ts', '2,0', '3,4', '9,0,abc'), ['src/a.ts']), { 'src/a.ts': { hit: [1, 3], miss: [2, 9] } })
  assert.deepEqual(got(rec('src/a.ts', '1,1').replaceAll('\n', '\r\n'), ['src/a.ts']), { 'src/a.ts': { hit: [1], miss: [] } }, 'CRLF')
  assert.deepEqual(got('SF:a.ts\nDA:1,1\nend_of_record\nDA:5,1\n', ['a.ts']), { 'a.ts': { hit: [1], miss: [] } }, 'a line of no file')
  assert.deepEqual(got('SF:a.ts\nDA:0,1\nDA:-4,1\nDA:x,1\nDA:1e9,1\nDA:99999999,1\nDA:2,\nDA:3,7', ['a.ts']), { 'a.ts': { hit: [3], miss: [] } }, 'what is no line or count; cut short')
  assert.deepEqual(got('', ['a.ts']), {})
})

test('F24: parseLcov: its paths, as the runner said them, never out of the workspace', () => {
  const want = ['src/a.ts', 'pkg/ui/src/x.ts', 'constructor']
  for (const f of ['/w/app/src/a.ts', '/real/app/src/a.ts', './src/a.ts', 'src/lib/../a.ts', 'src\\a.ts', '/w/app//src/./a.ts']) assert.deepEqual(Object.keys(got(rec(f, '1,1'), want)), ['src/a.ts'], f)
  for (const f of ['/w/app2/src/a.ts', '/src/a.ts', '../app/src/a.ts', '/w/app/../app/src/a.ts', 'src/../../src/a.ts', '/etc/passwd', '', '/w/app/', 'src/a.ts\0']) assert.deepEqual(got(rec(f, '1,1'), [...want, '../app/src/a.ts', '/etc/passwd']), {}, JSON.stringify(f))
  assert.deepEqual(Object.keys(got(rec('src/x.ts', '1,1'), want, 'pkg/ui/coverage/lcov.info')), ['pkg/ui/src/x.ts'], "a package's own")
  assert.deepEqual(got(rec('src/x.ts', '1,1'), want, 'coverage/lcov.info'), {})
  assert.deepEqual(Object.keys(got(rec('constructor', '1,0'), want)), ['constructor'])
  assert.deepEqual(got(rec('src/a.ts', '1,1') + ' '.repeat(LCOV_MAX), want), {}, 'over the cap')
})

test('E14: a package’s report: its own src/x.ts before the repo’s; two reports of one file put together, a stale one out', () => {
  assert.deepEqual(Object.keys(got(rec('src/x.ts', '1,1'), ['src/x.ts', 'apps/web/src/x.ts'], 'apps/web/coverage/lcov.info')), ['apps/web/src/x.ts'])
  assert.deepEqual(Object.keys(got(rec('apps/web/src/x.ts', '1,1'), ['src/x.ts', 'apps/web/src/x.ts'], 'apps/web/coverage/lcov.info')), ['apps/web/src/x.ts'], 'said from the top')
  const c = (hit: number[], miss: number[], old?: true) => ({ hit, miss, ...(old && { old }) })
  assert.deepEqual(mergeCov(c([1], [2, 3]), c([2], [3, 4])), c([1, 2], [3, 4]))
  assert.deepEqual([mergeCov(c([1], [], true), c([], [1])), mergeCov(c([], [1]), c([1], [], true)), mergeCov(undefined, c([1], []))], [c([], [1]), c([], [1]), c([1], [])])
  assert.equal(mergeCov(c([1], [], true), c([2], [], true)).old, true)
})

test('U49: a whole diff: its total over the fresh files, the blocks no test ran in its order, one ask for all', () => {
  const c = { path: 'lcov.info', at: 1, files: { 'a.ts': { hit: [1, 6], miss: [2, 4, 8, 99] }, 'b.ts': { hit: [], miss: [5] }, 'old.ts': { hit: [1], miss: [2], old: true as const } } }
  const n = diffCov([['b.ts', [5]], ['a.ts', [1, 2, 3, 4, 6, 7, 8]], ['old.ts', [1, 2]], ['README.md', [1]], ['constructor', [1]]], c)
  assert.deepEqual([n.hit, n.of, n.stale], [2, 6, 1], 'a line the diff did not add, a stale file: not counted')
  assert.deepEqual(n.left, [{ file: 'b.ts', line: 5, end: 5, missed: [5] }, { file: 'a.ts', line: 2, end: 4, missed: [2, 4] }, { file: 'a.ts', line: 8, end: 8, missed: [8] }], 'a comment at 3 does not end the block')
  assert.equal(askTestsAll(n.left), 'Write tests for these lines: no test runs them yet. Test what the code does, not only that it runs.\n- b.ts: 5\n- a.ts: 2, 4, 8')
  assert.match(askTestsAll(n.left.slice(1)), /^Write tests for lines 2, 4, 8 of a\.ts: /)
  assert.deepEqual(diffCov([['a.ts', [1]]], null), { hit: 0, of: 0, stale: 0, left: [] })
})

test('E14: a project of some folders: each one’s report, put together; a link out is none; the repo’s own only with none of theirs', async t => {
  const rig = await fresh(t)
  for (const f of ['apps/web/src/a.ts', 'packages/ui/src/b.ts', 'src/a.ts']) mkdirSync(join(rig.repo, f, '..'), { recursive: true }), writeFileSync(join(rig.repo, f), 'x\n')
  execFileSync('git', ['add', '-A'], { cwd: rig.repo }), execFileSync('git', ['commit', '-qm', 'parts'], { cwd: rig.repo })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, paths: ['apps/web', 'packages/ui'] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const put = (f: string, text: string, at: number) => (mkdirSync(join(ws.path, f, '..'), { recursive: true }), writeFileSync(join(ws.path, f), text), utimesSync(join(ws.path, f), at, at))
  const read = () => rig.rpc('coverage', { ws: ws.id, paths: ['apps/web/src/a.ts', 'packages/ui/src/b.ts', 'src/a.ts'] })
  for (const f of ['apps/web/src/a.ts', 'packages/ui/src/b.ts']) put(f, 'x\n', 2000)
  put('lcov.info', rec('apps/web/src/a.ts', '1,0'), 5000)
  assert.equal((await read()).path, 'lcov.info', "the repo's own")
  put('apps/web/coverage/lcov.info', rec('src/a.ts', '1,1'), 3000)
  put('packages/ui/lcov.info', rec('src/b.ts', '1,0', '2,4'), 1000)
  assert.deepEqual(await read(), { path: 'apps/web/coverage/lcov.info, packages/ui/lcov.info', at: 3_000_000, files: { 'apps/web/src/a.ts': { hit: [1], miss: [] }, 'packages/ui/src/b.ts': { hit: [2], miss: [1], old: true } } })
  rmSync(join(ws.path, 'packages/ui/lcov.info'))
  writeFileSync(join(rig.home, 'out.info'), rec('src/b.ts', '1,9')), symlinkSync(join(rig.home, 'out.info'), join(ws.path, 'packages/ui/lcov.info'))
  assert.deepEqual(Object.keys((await read()).files), ['apps/web/src/a.ts'])
})

test('F24: what of the added lines a test ran, and the ask for the rest', () => {
  assert.deepEqual(covered([1, 2, 3, 4, 5], { hit: [1, 9], miss: [3, 4, 8] }), { hit: 1, of: 3, missed: [3, 4] })
  assert.deepEqual(covered([1], undefined), { hit: 0, of: 0, missed: [] })
  assert.equal(spans([9, 3, 4, 5, 4, 11]), '3-5, 9, 11')
  assert.match(askTests('src/a.ts', [3, 4, 8]), /^Write tests for lines 3-4, 8 of src\/a\.ts: /)
  assert.match(askTests('src/a.ts', [3]), /^Write tests for line 3 of src\/a\.ts: no test runs it yet/)
})

test('F24: coverage reads the report that is there: the usual places, .laki.json’s, older than a file, no link out', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const read = (paths: unknown = ['a.ts', 'b.ts']) => rig.rpc('coverage', { ws: ws.id, paths })
  assert.equal(await read(), null)
  const put = (f: string, text: string, at: number) => (writeFileSync(join(ws.path, f), text), utimesSync(join(ws.path, f), at, at))
  put('a.ts', 'x\n', 1000), put('b.ts', 'x\n', 3000)
  put('lcov.info', rec(join(ws.path, 'a.ts'), '1,1') + rec('b.ts', '1,0') + rec('c.ts', '1,0'), 2000)
  assert.deepEqual(await read(), { path: 'lcov.info', at: 2_000_000, files: { 'a.ts': { hit: [1], miss: [] }, 'b.ts': { hit: [], miss: [1], old: true } } })
  mkdirSync(join(ws.path, 'coverage'))
  put('coverage/lcov.info', rec('a.ts', '1,0'), 2000)
  assert.deepEqual((await read()).files, { 'a.ts': { hit: [], miss: [1] } }, "coverage/ first")
  assert.deepEqual((await read('a.ts')).files, {}, 'no list: none')
  // the project's own path: once trusted, inside the worktree alone
  const cfg = async (coverage: string) => {
    writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ coverage }))
    const { hash } = await rig.rpc('projectTrust', { id: p.id })
    await rig.rpc('projectTrust', { id: p.id, hash })
  }
  mkdirSync(join(ws.path, 'out'))
  put('out/cov.info', rec('b.ts', '1,5'), 4000)
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ coverage: 'out/cov.info' }))
  assert.equal((await read()).path, 'coverage/lcov.info', 'not trusted yet')
  await cfg('out/cov.info')
  assert.deepEqual((({ path, files }) => ({ path, files }))(await read()), { path: 'out/cov.info', files: { 'b.ts': { hit: [1], miss: [] } } })
  writeFileSync(join(rig.repo, 'secret.info'), rec('a.ts', '1,1'))
  symlinkSync(join(rig.repo, 'secret.info'), join(ws.path, 'link.info'))
  for (const out of ['link.info', join(rig.repo, 'secret.info'), '../secret.info']) {
    await cfg(out)
    assert.equal(await read().catch(e => /inside the workspace/.test(e.message) && null), null, out)
  }
})

test('A38: the added lines no test ran, by file; a stale report said and not counted; none there', () => {
  const diff = ['diff --git a/src/cart.ts b/src/cart.ts', '--- a/src/cart.ts', '+++ b/src/cart.ts', '@@ -1,2 +1,4 @@', ' a', '+b', '-c', '+d', ' e', '@@ -38,0 +40,4 @@ x', '+f', '+g', '+h', '+i', 'diff --git a/src/old.ts b/src/old.ts', '@@ -1 +1,2 @@', '+x', ' y', 'diff --git a/README.md b/README.md', '@@ -0,0 +1 @@', '+hi', 'diff --git a/gone.ts b/gone.ts', 'deleted file mode 100644', '@@ -1 +0,0 @@', '-z'].join('\n')
  assert.deepEqual([...addedIn(diff)], [['src/cart.ts', [2, 3, 40, 41, 42, 43]], ['src/old.ts', [1]], ['README.md', [1]], ['gone.ts', []]])
  const cov = { path: 'coverage/lcov.info', at: 1, files: { 'src/cart.ts': { hit: [2, 3], miss: [40, 41, 42, 43, 50] }, 'src/old.ts': { hit: [1], miss: [], old: true as const } } }
  assert.equal(untestedText(diff, cov), 'coverage/lcov.info is older than the latest edit of src/old.ts: run the tests with coverage again for it.\nsrc/cart.ts: 2/6 covered, untested 40-43\nnot in coverage/lcov.info (no test loads them, or they have no code): README.md')
  assert.equal(untestedText(diff.split('diff --git a/src/old')[0], { ...cov, files: { 'src/cart.ts': { hit: [2, 3, 40, 41, 42, 43], miss: [] } } }), 'src/cart.ts: 6/6 covered')
  assert.match(untestedText(diff, null), /^No coverage report here: .*coverage\/lcov\.info/)
  assert.equal(untestedText('', cov), 'no added lines')
})

test('A35: a diff for a model: its table; whole while it fits; past it the table, what is shown of how much, then its start; one file is whole', () => {
  const f = (path: string, status = 'M') => ({ path, add: 12, del: 3, status })
  assert.equal(statText([f('a.ts'), f('b.ts', 'A')]), 'M  a.ts  +12 −3\nA  b.ts  +12 −3\n2 files changed, +24 −6')
  assert.equal(statText(Array.from({ length: 500 }, (_, i) => f(`${i}.ts`))).split('\n').at(-2), '… 100 more files')
  const small = { files: [f('a.ts')], diff: 'diff --git a/a.ts b/a.ts' }
  assert.equal(diffText(small), small.diff)
  assert.equal(diffText(small, { stat: true }), statText(small.files))
  const big = { files: [f('a.ts'), f('z.ts')], diff: `diff --git a/a.ts b/a.ts\n${'+x\n'.repeat(60_000)}` }
  const t = diffText(big)
  assert.ok(t.startsWith('M  a.ts  +12 −3\nM  z.ts  +12 −3\n2 files changed, +24 −6\n\nShowing 60 KB of 176 KB — call laki_diff with path to inspect a specific file.\n\ndiff --git a/a.ts'), t.slice(0, 200))
  assert.ok(t.length < DIFF_SHOWN + 300)
  assert.equal(diffText(big, { path: 'a.ts' }), big.diff)
  assert.deepEqual([diffText({ files: [], diff: '' }), diffText({ files: [], diff: '' }, { path: 'x.ts' })], ['no changes', 'no changes in x.ts'])
})
