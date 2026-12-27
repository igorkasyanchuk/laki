// F112: do a branch's new tests fail on the code before it: a real fix, a test that proves nothing, one that needs a new
// file, none; the worktree it's tried in is gone after, one a dead daemon left too
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { filesCmd } from '../src/shared/testOne.ts'
import { fresh, until } from './helpers.ts'

test('F112: the command for whole test files: yours, by their kind, by the test script; none to guess', () => {
  assert.equal(filesCmd(['a b.test.ts', '-x.test.ts'], 'npx foo {files}'), "npx foo 'a b.test.ts' ./-x.test.ts")
  assert.equal(filesCmd(['p/a_test.go', 'p/b_test.go', 'c_test.go']), 'go test ./p .')
  assert.equal(filesCmd(['t/test_a.py']), 'pytest t/test_a.py')
  assert.equal(filesCmd(['a.test.ts'], undefined, 'vitest run'), 'npx vitest run a.test.ts')
  assert.equal(filesCmd(['a.test.js'], undefined, 'node --test test/'), 'node --test a.test.js')
  assert.deepEqual([filesCmd(['a.test.ts'], undefined, 'make test'), filesCmd(['a.test.ts', 'b_test.go'], undefined, 'vitest'), filesCmd(['a\n.test.ts'], 'x {files}'), filesCmd(['a.test.ts'], 'npm test')], [undefined, undefined, undefined, undefined])
})

test('F112: a real fix is proved, a tautology is told, a new import says nothing, red here is red; its worktree always goes', async t => {
  delete process.env.NODE_TEST_CONTEXT // node --test in one runs nothing, and passes
  const rig = await fresh(t)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { encoding: 'utf8' })
  mkdirSync(join(rig.repo, 'test'))
  writeFileSync(join(rig.repo, 'package.json'), '{"type":"module","scripts":{"test":"node --test"}}')
  writeFileSync(join(rig.repo, 'sum.js'), 'export const sum = (a, b) => a - b\n')
  writeFileSync(join(rig.repo, 'test/old.test.js'), "import { test } from 'node:test'\ntest('old', () => {})\n")
  writeFileSync(join(rig.repo, '.gitignore'), 'node_modules\n.env\n')
  writeFileSync(join(rig.repo, '.worktreeinclude'), '.env\n')
  writeFileSync(join(rig.repo, '.env'), 'A=1\n')
  git(rig.repo, 'add', '-A')
  git(rig.repo, 'commit', '-qm', 'a bug')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id })
  const put = (f: string, s: string) => writeFileSync(join(ws.path, f), s)
  const prove = () => rig.rpc('testProve', { ws: ws.id })
  const clean = () => {
    assert.equal(git(rig.repo, 'worktree', 'list').trim().split('\n').length, 2, 'the checkout and the workspace')
    assert.deepEqual(existsSync(join(rig.data, 'prove')) ? readdirSync(join(rig.data, 'prove')) : [], [])
  }
  await assert.rejects(prove(), /adds or changes no test file/)

  // the checkout moved on since the workspace was made: its own dependencies and copied files are what counts
  writeFileSync(join(rig.repo, '.env'), 'A=1\nB=2\n')
  mkdirSync(join(rig.repo, 'node_modules/one'), { recursive: true })
  await rig.rpc('settingsSet', { cloneDeps: true })
  const copied = () => readFileSync(join(rig.data, 'storage', readdirSync(join(rig.data, 'storage')).find(d => d.includes(ws.id))!, '.laki-copied.json'), 'utf8')
  const was = copied()

  // the fix, uncommitted, its test using a helper of its own and a dependency installed only in the workspace
  put('sum.js', 'export const sum = (a, b) => a + b\n')
  mkdirSync(join(ws.path, 'node_modules/two'), { recursive: true })
  put('node_modules/two/package.json', '{"name":"two","type":"module","main":"i.js"}')
  put('node_modules/two/i.js', 'export default 2\n')
  put('test/helper.js', "export { sum } from '../sum.js'\n")
  const good = "import { test } from 'node:test'\nimport assert from 'node:assert'\nimport two from 'two'\nimport { sum } from './helper.js'\n"
  put('test/sum.test.js', `${good}test('adds', () => assert.equal(sum(1, 1), two))\ntest('adds more', () => assert.equal(sum(2, 2), 4))\n`)
  const ok = await prove()
  assert.deepEqual([ok.verdict, ok.n, ok.files], ['proved', 2, ['test/sum.test.js']], JSON.stringify(ok))
  assert.equal(copied(), was, "the workspace's own record of what it copied stays")
  clean()

  // a snapshot and a fixture beside it are no test files: they aren't run, nor do they hide the runner
  mkdirSync(join(ws.path, '__tests__'))
  put('__tests__/data.json', '{}\n')
  put('test/sum.test.js.snap', 'x\n')
  assert.deepEqual((await prove()).files, ['test/sum.test.js'])

  // a test that passes either way
  put('test/sum.test.js', `${good}test('adds', () => assert.equal(sum(two, 0), 2))\n`)
  assert.equal((await prove()).verdict, 'same')
  // one that needs a file the branch adds: it never ran there
  put('more.js', 'export const more = 1\n')
  put('test/sum.test.js', "import '../more.js'\nimport { test } from 'node:test'\ntest('more', () => {})\n")
  const no = await prove()
  assert.deepEqual([no.verdict, no.why], ['unsure', 'on the old code they need something the branch adds: they never ran'])
  // red on the branch
  put('test/sum.test.js', "import { test } from 'node:test'\ntest('no', () => { throw new Error('no') })\n")
  assert.equal((await prove()).verdict, 'red')
  clean()

  // a dead daemon's: gone at the next one; a runner nobody knows: what to set
  git(rig.repo, 'worktree', 'add', '-q', '--detach', join(rig.data, 'prove', ws.id), 'HEAD')
  put('test/sum.test.js', `${good}test('adds', () => assert.equal(sum(1, 1), two))\n`)
  assert.equal((await prove()).verdict, 'proved')
  clean()
  put('package.json', '{"type":"module","scripts":{"test":"make test"}}')
  await assert.rejects(prove(), /Set "testFiles" in \.laki\.json/)
  clean()
  // an agent's call: no
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)?.status === 'idle', 'claude up')
  await assert.rejects(rig.rpc('testProve', { ws: ws.id, from: { ws: ws.id, tab: tab.id } }), /run a branch's tests on the code before it/)
})
