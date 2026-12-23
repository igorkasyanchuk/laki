import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { branchesLike, branchLine } from '../src/renderer/src/text.ts'
import { fresh } from './helpers.ts'

test('#5 commits only on the local main: counted; Sync moves them to main-backup and main to origin/main (its checkout too), Undo while untouched; refused once moved, in another worktree', async t => {
  const rig = await fresh(t)
  const git = (at: string, ...a: string[]) => execFileSync('git', a, { cwd: at, stdio: 'pipe', encoding: 'utf8' }).trim()
  const remote = join(rig.home, 'remote.git')
  git(rig.home, 'init', '-q', '--bare', remote)
  git(rig.repo, 'remote', 'add', 'origin', remote)
  const main = git(rig.repo, 'rev-parse', '--abbrev-ref', 'HEAD')
  git(rig.repo, 'push', '-q', 'origin', main)
  const theirs = git(rig.repo, 'rev-parse', `origin/${main}`)
  writeFileSync(join(rig.repo, 'stray.txt'), 'only here\n')
  git(rig.repo, 'add', 'stray.txt')
  git(rig.repo, 'commit', '-qm', 'a commit origin has not')
  const mine = git(rig.repo, 'rev-parse', 'HEAD')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const b = await rig.rpc('branches', { project: p.id })
  assert.deepEqual(b.stray, { branch: main, n: 1, at: mine })

  await assert.rejects(rig.rpc('baseSync', { project: p.id, branch: main, at: theirs }), /moved since it was counted/)
  const r = await rig.rpc('baseSync', { project: p.id, branch: main, at: mine })
  assert.deepEqual(r, { branch: main, backup: `${main}-backup`, n: 1, was: mine, to: theirs })
  assert.equal(git(rig.repo, 'rev-parse', main), theirs)
  assert.equal(git(rig.repo, 'rev-parse', `${main}-backup`), mine, 'the commit kept')
  assert.equal(git(rig.repo, 'status', '--porcelain'), '', 'its checkout moved with it, clean')
  assert.equal((await rig.rpc('branches', { project: p.id })).stray, undefined)

  await rig.rpc('baseSync', { project: p.id, branch: main, undo: r })
  assert.equal(git(rig.repo, 'rev-parse', main), mine)
  assert.equal(git(rig.repo, 'rev-parse', `${main}-backup`), mine, 'never deleted')
  await assert.rejects(rig.rpc('baseSync', { project: p.id, branch: main, undo: r }), /moved since it was synced/)

  // a second Sync: the next free name; checked out in another worktree: refused, the backup it made gone again
  git(rig.repo, 'checkout', '-q', '-b', 'side')
  git(rig.repo, 'worktree', 'add', '-q', join(rig.home, 'wt'), main)
  await assert.rejects(rig.rpc('baseSync', { project: p.id, branch: main, at: mine }), /checked out in .*wt: switch that worktree/)
  assert.equal(git(rig.repo, 'branch', '--list', `${main}-backup-2`), '')
  git(rig.repo, 'worktree', 'remove', join(rig.home, 'wt'))
  assert.equal((await rig.rpc('baseSync', { project: p.id, branch: main, at: mine })).backup, `${main}-backup-2`)
  assert.equal(git(rig.repo, 'rev-parse', main), theirs, 'not checked out: the ref alone')
})

test('V88: Existing branch: what matches is counted as you type, one that is not there warns only after, a taken one names its workspace', () => {
  const branches = ['main', 'fix/login', 'login-form', 'Login', 'old']
  const out = { main: { path: '/repo' }, login: undefined, 'login-form': { ws: 'w1', path: '/wt/a' } } as unknown as Parameters<typeof branchLine>[0]['out']
  assert.deepEqual(branchesLike(branches, ' LOGIN ', out), ['Login', 'fix/login', 'login-form'], 'free first, then the ones it starts')
  assert.deepEqual(branchesLike(branches, 'nope', out), [])
  const line = (typed: string, done = false, ahead?: number) => branchLine({ typed, branches, out, done, ahead, project: 'shop', base: 'main', nameOf: id => (id === 'w1' ? 'Checkout' : id) })
  assert.deepEqual(line('log'), { kind: 'like', text: '3 branches match' })
  assert.deepEqual(line('old '), { kind: 'free', text: 'Reuses old. No new branch.' })
  assert.equal(line('fix/').text, '1 branch matches')
  assert.deepEqual(line('nope'), { kind: 'like', text: 'No branch matches' }) // while you type
  assert.deepEqual(line('nope', true), { kind: 'none', warn: true, text: 'No local branch nope in shop.' })
  assert.deepEqual(line('log', true).kind, 'none', 'half a name, left there')
  assert.deepEqual(line('login-form'), { kind: 'taken', warn: true, text: 'login-form is checked out in Checkout.' })
  assert.match(line('main').text, /^main is checked out in \/repo: switch that folder/)
  assert.equal(line('Login', true, 1).text, 'Reuses Login (1 commit ahead of main). No new branch.')
})
