// copied.ts: the files copyIncludes copied into a worktree, followed against the project's checkout: behind, diverged
// (an .env's keys by name), a deleted source, Update (a diverged one only when named), a project's Update all; a
// workspace on an SSH host has none
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test('copied files: behind, diverged (an .env by key names), a deleted source, Update; the user’s alone; a host’s none', async t => {
  const rig = await fresh(t, { env: { LAKI_COPIED_MS: '150' } })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env })
  writeFileSync(join(rig.repo, '.gitignore'), '.env\nconf.json\n')
  writeFileSync(join(rig.repo, '.worktreeinclude'), '.env\nconf.json\n')
  git('add', '.gitignore', '.worktreeinclude')
  git('commit', '-qm', 'include')
  writeFileSync(join(rig.repo, '.env'), 'A=1\nB=2\n')
  writeFileSync(join(rig.repo, 'conf.json'), '{"x":1}')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const at = (f: string) => readFileSync(join(ws.path, f), 'utf8')
  assert.equal(at('.env'), 'A=1\nB=2\n')
  const flag = async (id = ws.id) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id).copied
  await sleep(400)
  assert.equal(await flag(), undefined, 'as copied')

  // behind: the checkout's changed, the worktree's as copied; its keys by name, never a value
  writeFileSync(join(rig.repo, '.env'), 'A=1\nB=3\nC=4\n')
  await until(async () => (await flag())?.behind.join() === '.env', '.env behind')
  const keys = await rig.rpc('copiedKeys', { ws: ws.id, file: '.env' })
  assert.deepEqual(keys, { added: ['C'], removed: [], changed: ['B'] })
  // diverged: both changed
  writeFileSync(join(ws.path, 'conf.json'), '{"x":2}')
  writeFileSync(join(rig.repo, 'conf.json'), '{"x":3}')
  await until(async () => (await flag())?.diverged.join() === 'conf.json', 'conf.json diverged')
  await assert.rejects(rig.rpc('copiedKeys', { ws: ws.id, file: 'conf.json' }), /isn't an \.env file/)
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await assert.rejects(rig.rpc('copiedUpdate', { ws: ws.id, from: { ws: ws.id, tab: tab.id } }), /it's the user's/)
  await assert.rejects(rig.rpc('copiedKeys', { ws: ws.id, file: '.env', from: { ws: ws.id, tab: tab.id } }), /it's the user's/)

  // Update: the behind one; the diverged one stays until named
  assert.deepEqual((await rig.rpc('copiedUpdate', { ws: ws.id })).updated, [{ ws: ws.id, file: '.env' }])
  assert.deepEqual([at('.env'), at('conf.json')], ['A=1\nB=3\nC=4\n', '{"x":2}'])
  assert.deepEqual(await flag(), { behind: [], diverged: ['conf.json'] })
  assert.deepEqual((await rig.rpc('copiedUpdate', { ws: ws.id, files: ['conf.json'] })).updated, [{ ws: ws.id, file: 'conf.json' }])
  assert.equal(at('conf.json'), '{"x":3}')
  assert.equal(await flag(), undefined)

  // the project's Update all: every workspace's behind ones
  const ws2 = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  writeFileSync(join(rig.repo, '.env'), 'A=5\n')
  await until(async () => (await flag())?.behind.join() === '.env' && (await flag(ws2.id))?.behind.join() === '.env', 'both behind')
  assert.equal((await rig.rpc('copiedUpdate', { project: p.id })).updated.length, 2)
  assert.equal(readFileSync(join(ws2.path, '.env'), 'utf8'), 'A=5\n')

  // a deleted source: no longer followed, a new one of that name isn't either
  rmSync(join(rig.repo, '.env'))
  await sleep(400)
  writeFileSync(join(rig.repo, '.env'), 'NEW=1\n')
  await sleep(400)
  assert.equal(await flag(), undefined)

  // a workspace on an SSH host: nothing copied there, nothing followed
  const hp = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  const hw = await rig.rpc('wsNew', { project: hp.id, preset: 'none' })
  writeFileSync(join(rig.repo, 'conf.json'), '{"x":4}')
  await until(async () => (await flag())?.behind.join() === 'conf.json', 'the local one sees it')
  assert.equal(await flag(hw.id), undefined)
})
