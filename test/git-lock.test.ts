// F280: a lock git left behind (daemon/gitLock.ts): git's own words read, left over or held, what may be removed
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { gitDirs, lockLook, lockOf, lockRemove } from '../src/daemon/gitLock.ts'
import { lockIn } from '../src/shared/gitLocked.ts'
import { tmp } from './tmp.ts'

const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@x', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@x', LC_ALL: 'C' }
const old = (f: string) => utimesSync(f, new Date(Date.now() - 3600e3), new Date(Date.now() - 3600e3))
function repo(t: TestContext) {
  const root = realpathSync(tmp(t, 'laki-lock'))
  const main = join(root, 'main repo') // a space in its path, as folders have
  const wt = join(root, 'wt')
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env, encoding: 'utf8' })
  mkdirSync(main)
  g(main, 'init', '-q'), writeFileSync(join(main, 'a.txt'), 'a\n'), g(main, 'add', '.'), g(main, 'commit', '-qm', 'one')
  g(main, 'worktree', 'add', '-q', '-b', 'two', wt)
  return { main, wt, lock: join(main, '.git', 'worktrees', 'wt', 'index.lock') }
}
const addFails = (wt: string) => (writeFileSync(join(wt, 'b.txt'), 'b\n'), spawnSync('git', ['add', '.'], { cwd: wt, env, encoding: 'utf8' }).stderr)

test('F280: git’s real words name the lock; an hour old with no git at work: left over, removed, and git goes on', async t => {
  const { main, wt, lock } = repo(t)
  assert.deepEqual(gitDirs(wt), { own: join(main, '.git/worktrees/wt'), common: join(main, '.git') })
  writeFileSync(lock, ''), old(lock)
  const said = addFails(wt)
  assert.equal(lockIn(said), lock)
  assert.equal(lockOf(said, wt), lock)
  const l = await lockLook(lock, wt)
  assert.deepEqual([l.stale, l.holder, l.path], [true, undefined, lock])
  assert.equal(await lockRemove(said, wt), lock)
  assert.equal(addFails(wt), '')
  assert.equal(lockIn('fatal: not a git repository'), undefined)
})

test('F280: a git at work in the worktree holds it: named, never removed; one under a minute old waits', async t => {
  const { main, wt, lock } = repo(t)
  writeFileSync(lock, ''), old(lock)
  const said = addFails(wt)
  const git = spawn('git', ['cat-file', '--batch'], { cwd: wt, env, stdio: ['pipe', 'pipe', 'ignore'] })
  t.after(() => git.kill('SIGKILL'))
  git.stdin.write('HEAD\n')
  await new Promise(ok => git.stdout.once('data', ok)) // up
  const l = await lockLook(lock, wt)
  assert.equal(l.stale, false)
  assert.equal(l.holder?.pid, git.pid)
  assert.match(l.holder!.cmd, /git cat-file --batch/)
  await assert.rejects(lockRemove(said, wt), /git is at work/)
  assert.ok(existsSync(lock))
  // the repository's own lock (packed-refs): any of its worktrees' git holds it
  const refs = join(main, '.git', 'packed-refs.lock')
  writeFileSync(refs, ''), old(refs)
  assert.equal((await lockLook(refs, main)).holder?.pid, git.pid)
  const gone = new Promise(ok => git.once('exit', ok))
  git.stdin.end(), await gone
  assert.equal((await lockLook(refs, main)).stale, true)
  rmSync(lock), writeFileSync(lock, '')
  assert.equal((await lockLook(lock, wt)).stale, false, 'just made')
  await assert.rejects(lockRemove(said, wt), /under a minute old/)
})

test('F280: a path outside the workspace’s git folders, a link, or no lock there: refused', async t => {
  const { main, wt, lock } = repo(t)
  const words = (p: string) => `fatal: Unable to create '${p}': File exists.`
  const other = join(main, '..', 'other.lock')
  writeFileSync(other, 'mine'), old(other)
  assert.equal(lockOf(words(other), wt), undefined)
  assert.equal(lockOf(words(join(main, '.git/../../other.lock')), wt), undefined)
  symlinkSync(other, lock)
  assert.equal(lockOf(words(lock), wt), undefined, 'a link')
  await assert.rejects(lockRemove(words(lock), wt), /gone, or not one of/)
  assert.ok(existsSync(other))
  assert.equal(lockOf(words(join(main, '.git', 'HEAD.lock')), wt), undefined, 'not there')
})
