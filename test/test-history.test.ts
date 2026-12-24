// E5: the test history in the repo's shared git folder (scripts/test-report.ts historyPaths): a linked worktree's is the
// main checkout's, outside a repo it's the folder's own; a legacy .test-history.jsonl read beside it, never deleted; the
// cap rewrites it whole, keeping the newest. No daemon: test:fast
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { historyPaths, historyText, rewrite } from '../scripts/test-report.ts'

const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_PARAMETERS: '' }
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env, stdio: 'pipe' })

test('test history: one file in the git common dir for every worktree; the folder\'s own outside a repo; legacy lines merged, kept', t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'laki-hist-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const repo = join(root, 'repo')
  execFileSync('mkdir', ['-p', repo])
  git(repo, 'init', '-q', '-b', 'main')
  git(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'x')
  const linked = join(root, 'linked')
  git(repo, 'worktree', 'add', '-q', linked, '-b', 'other')

  const main = historyPaths(repo)
  assert.equal(main.history, join(repo, '.git', 'laki', 'test-history.jsonl'))
  assert.equal(main.fresh, join(repo, '.git', 'laki', 'test-fresh.jsonl'))
  assert.equal(historyPaths(linked).history, main.history, "a linked worktree's: the same")
  assert.equal(historyPaths(join(repo, 'sub-missing-ok')).history, join(repo, 'sub-missing-ok', '.test-history.jsonl'), 'no such folder: its own')
  const plain = join(root, 'plain')
  execFileSync('mkdir', ['-p', plain])
  assert.equal(historyPaths(plain).history, join(plain, '.test-history.jsonl'), 'outside a repo')
  assert.equal(historyPaths(plain).fresh, join(plain, '.test-fresh.jsonl'))

  // legacy: the worktree's own old file, its lines the shared one hasn't got first; never deleted
  const line = (file: string, ms: number) => JSON.stringify({ date: '2026-12-01T00:00:00Z', sha: 'abc', file, ms, pass: true })
  writeFileSync(join(linked, '.test-history.jsonl'), `${line('test/a.test.ts', 1)}\n${line('test/b.test.ts', 2)}\n`)
  writeFileSync(main.history, `${line('test/b.test.ts', 2)}\n${line('test/c.test.ts', 3)}\n`)
  assert.deepEqual(historyText(linked).split('\n').filter(Boolean), [line('test/a.test.ts', 1), line('test/b.test.ts', 2), line('test/c.test.ts', 3)])
  assert.deepEqual(historyText(repo).split('\n').filter(Boolean), [line('test/b.test.ts', 2), line('test/c.test.ts', 3)], "the main checkout has no legacy one")
  assert.ok(existsSync(join(linked, '.test-history.jsonl')), 'kept')

  // the cap: the newest kept, written whole through a sibling (none left behind)
  writeFileSync(main.history, `${[1, 2, 3, 4, 5].map(n => line(`test/${n}.test.ts`, n)).join('\n')}\n`)
  rewrite(main.history, lines => lines.slice(-2))
  assert.deepEqual(readFileSync(main.history, 'utf8'), `${line('test/4.test.ts', 4)}\n${line('test/5.test.ts', 5)}\n`)
  assert.deepEqual(execFileSync('ls', [join(repo, '.git', 'laki')], { encoding: 'utf8' }).trim().split('\n').sort(), ['test-history.jsonl'])
})

// the runner's own summary of such a file says success: npm run test:release would take it as passed
test('test history: a file whose tests passed and whose after() threw, or whose process failed after them, did not pass; a todo that fails did', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'laki-hist-')))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const files = { ok: '', todo: "test('later', { todo: true }, () => { throw new Error('x') })", hook: "after(() => { throw new Error('x') })", code: "process.on('exit', () => { process.exitCode = 3 })", crash: "process.on('exit', () => process.kill(process.pid, 'SIGKILL'))" }
  for (const [f, s] of Object.entries(files)) writeFileSync(join(dir, `${f}.test.mjs`), `import { after, test } from 'node:test'\ntest('passes', () => {})\n${s}\n`)
  const { NODE_TEST_CONTEXT: _c, LAKI_TEST_RERUN: _r, ...own } = process.env // not a test run's child: it would run nothing
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--test', `--test-reporter=${fileURLToPath(new URL('../scripts/test-history.ts', import.meta.url))}`, '--test-reporter-destination=stdout', ...Object.keys(files).map(f => `${f}.test.mjs`)], { cwd: dir, encoding: 'utf8', env: { ...own, GIT_CEILING_DIRECTORIES: tmpdir() } })
  assert.equal(r.status, 1, r.stderr)
  const last = Object.fromEntries(readFileSync(join(dir, '.test-history.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).map(l => [l.file.split('.')[0], l.pass]))
  assert.deepEqual(last, { ok: true, todo: true, hook: false, code: false, crash: false })
})
