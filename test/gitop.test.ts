// a paused rebase, merge, cherry-pick or revert in a workspace's folder (pr.ts gitOps, opOf): the view's gitOp with the
// files still conflicted; wsUpdate's resolve (to its agent), continue and abort, and continue refused over a planted todo
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('gitOp: a merge stopped on a conflict shows with its files; resolve tells the agent; continue and abort run git; a todo exec line refuses', async t => {
  const rig = await fresh(t, { env: { GIT_EDITOR: 'false' } }) // an editor in Laki's environment (your shell's): Continue never opens it
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const fails = (cwd: string, ...a: string[]) => assert.throws(() => g(cwd, ...a))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const base = g(rig.repo, 'branch', '--show-current')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'paused', base })
  const tab = await rig.tab(ws.id)
  const opOf = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).gitOp
  // both change one line, the base merged in by hand: git stops
  const clash = (n: string) => {
    writeFileSync(join(rig.repo, 'clash.txt'), `main ${n}\n`)
    g(rig.repo, 'add', '-A')
    g(rig.repo, 'commit', '-qm', `main ${n}`)
    writeFileSync(join(ws.path, 'clash.txt'), `mine ${n}\n`)
    g(ws.path, 'add', '-A')
    g(ws.path, 'commit', '-qm', `mine ${n}`)
  }
  await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id, how: 'continue' }), /has no paused rebase, merge, cherry-pick or revert/)
  clash('1')
  fails(ws.path, 'merge', base)
  assert.deepEqual(await until(opOf, 'the paused merge'), { kind: 'merge', conflicts: ['clash.txt'] })

  // Resolve: its agent is told, with the files
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
  assert.equal((await rig.rpc('wsUpdate', { ws: ws.id, how: 'resolve' })).told, true)
  await until(async () => (await rig.screen(tab.id)).includes('git stopped in the middle of a merge') || ((await rig.tab(ws.id)).queue ?? []).some((q: string) => q.includes('git stopped in the middle of a merge')), 'its agent was told')

  // resolved by hand: no conflicts left; Continue commits the merge (no editor)
  writeFileSync(join(ws.path, 'clash.txt'), 'both 1\n')
  g(ws.path, 'add', 'clash.txt')
  await until(async () => (await opOf())?.conflicts.length === 0, 'no conflicts left')
  await until(async () => (await rig.tab(ws.id)).status !== 'running', 'its turn over') // not under a turn
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, how: 'continue' }), { continued: 'merge' })
  assert.equal(g(ws.path, 'rev-list', '--parents', '-n1', 'HEAD').split(' ').length, 3, 'a merge commit')
  await until(async () => (await opOf()) === undefined, 'gone once done')

  // a rebase stopped: its branch named; Abort puts it back
  clash('2')
  const head = g(ws.path, 'rev-parse', 'HEAD')
  fails(ws.path, 'rebase', base)
  const op = await until(async () => (o => o?.kind === 'rebase' && o.conflicts?.length && o)(await opOf()), 'the paused rebase') // its conflicts too: under load the scan can see the rebase first
  assert.deepEqual(op, { kind: 'rebase', branch: ws.branch, conflicts: ['clash.txt'] })
  // a todo with an exec line (what a sandboxed agent could leave): continue and abort refused, said where
  const todo = join(g(ws.path, 'rev-parse', '--absolute-git-dir'), 'rebase-merge', 'git-rebase-todo')
  const was = execFileSync('cat', [todo], { encoding: 'utf8' })
  appendFileSync(todo, 'exec touch planted\n')
  await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id, how: 'continue' }), /exec line/)
  writeFileSync(todo, was)
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, how: 'abort' }), { aborted: 'rebase' })
  assert.equal(g(ws.path, 'rev-parse', 'HEAD'), head)
  await until(async () => (await opOf()) === undefined, 'gone once aborted')
})
