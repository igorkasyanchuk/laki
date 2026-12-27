// F100: a workspace says when its PR's branch on GitHub has commits it hasn't, and pulls them in: a fast-forward, a clean
// merge, its agent asked on a conflict; never a rebase, never a push
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('the view says how many, by whom; Pull fast-forwards, merges what diverged, hands a conflict to its agent; its own unpushed and rebased commits say nothing; an agent at work refuses', async t => {
  const rig = await fresh(t)
  const g = (at: string, ...a: string[]) => execFileSync('git', ['-C', at, ...a], { encoding: 'utf8' }).trim()
  const bare = join(rig.home, 'origin.git')
  execFileSync('git', ['init', '-q', '--bare', bare])
  g(rig.repo, 'remote', 'add', 'origin', bare)
  g(rig.repo, 'push', '-q', 'origin', 'HEAD:refs/heads/main')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'login' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const commit = (at: string, file: string, text: string, msg: string) => (writeFileSync(join(at, file), text), g(at, 'add', file), g(at, 'commit', '-qm', msg), g(at, 'rev-parse', 'HEAD'))
  commit(ws.path, 'a.txt', 'a\n', 'mine')
  g(ws.path, 'push', '-q', 'origin', `HEAD:refs/heads/${ws.branch}`)
  const other = join(rig.home, 'other')
  execFileSync('git', ['clone', '-q', '-b', ws.branch, bare, other])
  g(other, 'config', 'user.name', 'Olena'), g(other, 'config', 'user.email', 'o@example.com')
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  const pr = (head: string, o = {}) => (g(bare, 'update-ref', 'refs/pull/17/head', head), writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 17, title: 'Login', state: 'OPEN', url: 'https://github.com/o/r/pull/17', headRefOid: head, mergeable: 'MERGEABLE', statusCheckRollup: [], ...o })))
  const push = (file: string, text: string, msg: string) => (h => (g(other, 'push', '-q', '-f', 'origin', `HEAD:refs/heads/${ws.branch}`), pr(h), h))(commit(other, file, text, msg))
  const ahead = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).remoteAhead
  const scan = () => rig.rpc('prRefresh', { ws: ws.id })
  const pull = () => rig.rpc('wsUpdate', { ws: ws.id, how: 'pull' })
  const refs = () => g(bare, 'for-each-ref')

  // nothing of anyone else's: the same head; a commit not pushed yet
  pr(g(ws.path, 'rev-parse', 'HEAD'))
  await scan()
  assert.equal(await ahead(), undefined)

  const h = push('b.txt', 'b\n', 'Fix the typo')
  await scan()
  const a = await until(ahead, 'said') as any
  assert.deepEqual([a.n, a.by, a.subject, a.head], [1, 'Olena', 'Fix the typo', h])
  // an agent at work: refused
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await assert.rejects(pull(), /work/)
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: {} })
  const was = refs()
  assert.deepEqual(await pull(), { pulled: 1 })
  assert.equal(g(ws.path, 'rev-parse', 'HEAD'), h, 'a fast-forward')
  assert.equal(await ahead(), undefined)

  // diverged, clean: merged
  const mine = commit(ws.path, 'c.txt', 'c\n', 'mine again')
  const d = push('d.txt', 'd\n', 'theirs')
  await scan()
  await until(async () => (await ahead())?.head === d, 'said again')
  assert.match((await rig.cli('update', ws.id, '--pull')).out, /1 commit pulled from its PR's branch/)
  assert.equal(g(ws.path, 'rev-list', '--count', '--merges', `${mine}..HEAD`), '1')
  assert.equal(g(ws.path, 'status', '--porcelain'), '')

  // diverged, in conflict: its agent's, nothing half merged
  commit(ws.path, 'a.txt', 'mine\n', 'one way')
  const e = push('a.txt', 'theirs\n', 'another way')
  await scan()
  await until(async () => (await ahead())?.head === e, 'said once more')
  assert.equal((await pull()).told, true)
  await until(async () => /merging them in conflicts/.test(await rig.screen(tab.id)), 'its agent asked')
  assert.equal(g(ws.path, 'status', '--porcelain'), '')

  // its own commit amended here since it was pushed: not someone else's
  g(ws.path, 'push', '-q', '-f', 'origin', `HEAD:refs/heads/${ws.branch}`)
  pr(g(ws.path, 'rev-parse', 'HEAD'))
  g(ws.path, 'commit', '-q', '--amend', '-m', 'better words')
  await scan()
  await until(async () => !(await ahead()), 'nothing')
  // a fork's
  push('e.txt', 'e\n', 'more')
  pr(g(other, 'rev-parse', 'HEAD'), { isCrossRepository: true })
  await scan()
  assert.equal(await ahead(), undefined)
  // said, then its PR is gone (a branch switched, a PR detached): nothing of the old one's is left to pull
  push('f.txt', 'f\n', 'still more')
  await scan()
  await until(ahead, 'said again')
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  await scan()
  await until(async () => !(await ahead()), 'gone with its PR')
  await assert.rejects(pull(), /has every commit/)
  assert.ok(was !== refs() && !refs().includes('forced'), 'only the other clone pushed')
})
