// R232: a forked workspace starts with the files its chat remembers: uncommitted ones too, still uncommitted, the
// source untouched; a snapshot that can't be put there leaves no worktree
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

const g = (at: string, ...a: string[]) => execFileSync('git', ['-C', at, ...a], { encoding: 'utf8' })
const status = (at: string) => g(at, 'status', '--porcelain', '--no-renames').split('\n').filter(Boolean).map(l => `${l.slice(0, 2).trim()} ${l.slice(3)}`).sort()

test('a fork has the source’s modified, new, deleted and renamed files, uncommitted, before its setup runs; the source stays as it was; its last commit when asked; a clean one is as before', async t => {
  const rig = await fresh(t)
  for (const f of ['a.txt', 'gone.txt', 'old-name.txt']) writeFileSync(join(rig.repo, f), `${f}\n`)
  g(rig.repo, 'add', '.'), g(rig.repo, 'commit', '-qm', 'files')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { setup: 'ls > setup-saw' } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'src', noSetup: true })
  const clean = await rig.rpc('wsFork', { id: ws.id })
  assert.equal(g(clean.path, 'rev-parse', 'HEAD'), g(ws.path, 'rev-parse', 'HEAD'))
  writeFileSync(join(ws.path, 'a.txt'), 'changed\n')
  writeFileSync(join(ws.path, 'new.txt'), 'new\n')
  rmSync(join(ws.path, 'gone.txt'))
  renameSync(join(ws.path, 'old-name.txt'), join(ws.path, 'new-name.txt'))
  const index = join(g(ws.path, 'rev-parse', '--absolute-git-dir').trim(), 'index')
  const dirty = status(ws.path)
  const was = [readFileSync(index), g(rig.repo, 'for-each-ref', 'refs/heads')] as const
  const fork = await rig.rpc('wsFork', { id: ws.id })
  assert.deepEqual(readFileSync(index), was[0], "the source's index")
  assert.deepEqual(status(ws.path), dirty)
  assert.equal(g(fork.path, 'rev-parse', 'HEAD'), g(ws.path, 'rev-parse', 'HEAD'), 'no commit of its own')
  assert.equal(readFileSync(join(fork.path, 'a.txt'), 'utf8'), 'changed\n')
  await until(() => existsSync(join(fork.path, 'setup-saw')) && readFileSync(join(fork.path, 'setup-saw'), 'utf8').includes('new-name.txt'), 'its setup saw them')
  assert.deepEqual(status(fork.path).filter(l => !l.includes('setup-saw')), dirty)
  assert.equal(g(rig.repo, 'for-each-ref', 'refs/heads').split('\n').filter(l => !l.includes(fork.branch)).join('\n'), was[1], 'no other branch moved or made')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === fork.id).base, ws.branch)
  const last = await rig.rpc('wsFork', { id: ws.id, files: 'commit' })
  assert.equal(readFileSync(join(last.path, 'a.txt'), 'utf8'), 'a.txt\n')
  // a kept snapshot is the daemon's own: an RPC can't name one
  const named = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'named', snap: 'HEAD' })
  assert.deepEqual(status(named.path).filter(l => !l.includes('setup-saw')), [])
})

test('a fork of an archived workspace: off its branch, as its folder is gone', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'src' })
  await rig.rpc('wsArchive', { id: ws.id })
  const fork = await rig.rpc('wsFork', { id: ws.id })
  assert.equal(g(fork.path, 'rev-parse', 'HEAD'), g(rig.repo, 'rev-parse', ws.branch))
})

test('a fork whose files cannot be put there: said, with no worktree or branch left', async t => {
  // a git whose reset fails in a new worktree
  const bin = mkdtempSync(join(tmpdir(), 'laki-git-'))
  t.after(() => rmSync(bin, { recursive: true, force: true }))
  const real = execFileSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).trim()
  writeFileSync(join(bin, 'git'), `#!/bin/sh\ncase "$*" in *"reset -q "*^) echo "fatal: no room" >&2; exit 128;; esac\nexec ${real} "$@"\n`)
  chmodSync(join(bin, 'git'), 0o755)
  const rig = await fresh(t, { env: { PATH: `${bin}:${process.env.PATH}` } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'src' })
  writeFileSync(join(ws.path, 'new.txt'), 'new\n')
  const [refs, folders] = [g(rig.repo, 'for-each-ref', 'refs/heads'), readdirSync(dirname(ws.path))]
  await assert.rejects(rig.rpc('wsFork', { id: ws.id }), /its files didn't come along: .*no room/)
  assert.equal(g(rig.repo, 'for-each-ref', 'refs/heads'), refs)
  assert.deepEqual(readdirSync(dirname(ws.path)), folders)
  assert.equal((await rig.rpc('state')).workspaces.length, 1)
})
