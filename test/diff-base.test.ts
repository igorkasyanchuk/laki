// U363: what a workspace's changes count from (files.ts baseRef): origin's base when the local one is only behind it, its
// open PR's base when that's another branch, the base you picked over it; no origin: the local base, as before
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'
import { tmp } from './tmp.ts'

test('U363: a stale local main counts nothing of origin/main as yours; an open PR on another base counts from it; no origin: the local base', async t => {
  const rig = await fresh(t)
  const git = (...a: string[]) => execFileSync('git', ['-C', rig.repo, ...a], { encoding: 'utf8' }).trim()
  const commit = (at: string, name: string) => (writeFileSync(join(at, name), `${name}\n`), execFileSync('git', ['-C', at, 'add', '-A']), execFileSync('git', ['-C', at, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', name]))
  const main = git('rev-parse', '--abbrev-ref', 'HEAD')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const files = async (ws: string) => (await rig.rpc('diff', { ws })).files.map((f: { path: string }) => f.path).sort()
  // no origin: against the local base
  const lone = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'lone' })
  commit(lone.path, 'mine.txt')
  assert.deepEqual(await files(lone.id), ['mine.txt'])
  const cut = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cut' })
  // origin's main two commits on, the local one where it was
  const far = tmp(t, 'origin')
  execFileSync('git', ['init', '-q', '--bare', far])
  git('remote', 'add', 'origin', far)
  const old = git('rev-parse', 'HEAD')
  git('checkout', '-q', '--detach')
  commit(rig.repo, 'theirs-1.txt')
  commit(rig.repo, 'theirs-2.txt')
  git('push', '-q', 'origin', `HEAD:refs/heads/${main}`)
  commit(rig.repo, 'release.txt')
  git('push', '-q', 'origin', 'HEAD:refs/heads/release')
  git('fetch', '-q', 'origin')
  git('checkout', '-q', main)
  assert.equal(git('rev-parse', main), old)
  execFileSync('git', ['-C', lone.path, 'reset', '-q', '--hard', `origin/${main}`])
  commit(lone.path, 'mine.txt')
  assert.deepEqual(await files(lone.id), ['mine.txt'], "origin's commits aren't this branch's")
  const c = await rig.rpc('commits', { ws: lone.id })
  assert.deepEqual([c.base, c.commits.length], [`origin/${main}`, 1])
  assert.equal((await rig.rpc('shipDraft', { ws: lone.id })).ahead, 1)
  // a split counts from there too: a workspace a layer, none of origin's commits in the first
  execFileSync('git', ['-C', cut.path, 'reset', '-q', '--hard', `origin/${main}`])
  commit(cut.path, 'a.txt')
  commit(cut.path, 'b.txt')
  const split = await rig.rpc('wsSplitApply', { ws: cut.id, layers: [['a.txt'], ['b.txt']] })
  assert.deepEqual(await Promise.all(split.made.map((m: { ws: string }) => files(m.ws))), [['a.txt'], ['b.txt']])
  // its PR goes into release: counted from there, until you pick a base yourself
  execFileSync('git', ['-C', lone.path, 'reset', '-q', '--hard', 'origin/release'])
  commit(lone.path, 'mine.txt')
  assert.deepEqual(await files(lone.id), ['mine.txt', 'release.txt'])
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 7, state: 'OPEN', url: 'https://github.com/o/r/pull/7', title: 'T', headRefOid: 'x', baseRefName: 'release', headRefName: lone.branch, statusCheckRollup: [], reviews: [], comments: [] }))
  await rig.rpc('prRefresh', { ws: lone.id }).catch(() => {})
  await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === lone.id)?.pr?.base === 'release', 'its PR')
  assert.deepEqual(await files(lone.id), ['mine.txt'])
  await rig.rpc('wsBase', { ws: lone.id, base: main })
  assert.deepEqual(await files(lone.id), ['mine.txt', 'release.txt'])
  // a local base with commits of its own stays the base
  commit(rig.repo, 'local.txt')
  assert.equal((await rig.rpc('commits', { ws: lone.id })).base, main)
})
