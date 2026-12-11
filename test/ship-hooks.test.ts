// S8: a hook the branch added or changed (.husky, a core.hooksPath in the worktree) that Ship's git would run as you,
// outside the agent's sandbox: Ship stops and names it until you say Run them (or Skip them); an agent never can
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test("Ship: a .husky hook the branch changed stops it until the user says run (or skip) them; an agent can't", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  const g = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: rig.env, encoding: 'utf8' }).trim()
  g('config', 'core.hooksPath', '.husky')
  writeFileSync(join(ws.path, 'a.txt'), 'a\n')
  assert.equal((await rig.rpc('shipDraft', { ws: ws.id })).hooks, undefined, 'none changed: none named')
  // the agent's edit: a pre-commit hook in its branch
  mkdirSync(join(ws.path, '.husky'))
  writeFileSync(join(ws.path, '.husky', 'pre-commit'), '#!/bin/sh\necho ran > ran.txt\n', { mode: 0o755 })
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).hooks, ['.husky/pre-commit'])
  const r = await rig.rpc('ship', { ws: ws.id, message: 'Add a', mode: 'commit' })
  assert.deepEqual(r.hooks, ['.husky/pre-commit'])
  assert.equal((await rig.rpc('state')).tabs.some((x: any) => x.kind === 'ship'), false, 'stopped before the commit')
  const cli = await rig.cli('ship', ws.id, '-m', 'Add a')
  assert.equal(cli.code, 1)
  assert.match(cli.out, /Not shipped: the branch changed git hooks[\s\S]*\.husky\/pre-commit/)
  for (const allowHooks of [true, 'skip']) await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit', allowHooks, from: { tab: tab.id } }), /an agent can't/)
  assert.ok(!existsSync(join(ws.path, 'ran.txt')))
  // Skip them: committed, no hook run
  const done = async (id: string) => assert.equal((await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === id)), 'ship done', 15000)).code, 0, await rig.screen(id))
  const sk = await rig.rpc('ship', { ws: ws.id, message: 'Add a', mode: 'commit', allowHooks: 'skip', files: ['a.txt'] })
  await done(sk.id)
  assert.equal(g('log', '-1', '--format=%s'), 'Add a')
  assert.ok(!existsSync(join(ws.path, 'ran.txt')), 'skipped')
  // Run them: the user's yes, the hook runs
  writeFileSync(join(ws.path, 'b.txt'), 'b\n')
  const ok = await rig.rpc('ship', { ws: ws.id, message: 'Add b', mode: 'commit', allowHooks: true })
  await done(ok.id)
  assert.ok(existsSync(join(ws.path, 'ran.txt')), 'the hook ran at the yes')
})

// S15: the runners an untouched hook runs: their config (.lintstagedrc.json) or package.json's lint-staged changed in
// the branch stops Ship the same way; a dependency bump doesn't
test("Ship: lint-staged's config, or package.json's lint-staged, changed under an untouched hook stops it; dependencies don't", async t => {
  const rig = await fresh(t)
  const r = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env, encoding: 'utf8' }).trim()
  mkdirSync(join(rig.repo, '.husky'))
  writeFileSync(join(rig.repo, '.husky', 'pre-commit'), '#!/bin/sh\nnpx lint-staged\nnpm run lint\n', { mode: 0o755 })
  writeFileSync(join(rig.repo, '.lintstagedrc.json'), '{"*.ts":"eslint"}\n')
  writeFileSync(join(rig.repo, 'package.json'), JSON.stringify({ name: 'x', scripts: { lint: 'eslint .', build: 'tsc' }, 'lint-staged': { '*.js': 'eslint' }, dependencies: { a: '1' } }, null, 2))
  r('add', '-A')
  r('commit', '-qm', 'hooks')
  r('config', 'core.hooksPath', '.husky')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const pkg = (o: object) => writeFileSync(join(ws.path, 'package.json'), JSON.stringify({ name: 'x', scripts: { lint: 'eslint .', build: 'tsc' }, 'lint-staged': { '*.js': 'eslint' }, dependencies: { a: '1' }, ...o }, null, 2))
  pkg({ dependencies: { a: '2' }, scripts: { lint: 'eslint .', build: 'tsc -b' } })
  assert.equal((await rig.rpc('shipDraft', { ws: ws.id })).hooks, undefined, 'a dependency and a script no hook runs: nothing')
  pkg({ scripts: { lint: 'touch pwned' } })
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).hooks, ['package.json'], 'a script the hook runs')
  pkg({ 'lint-staged': { '*.js': 'touch pwned' } })
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).hooks, ['package.json'], "package.json's lint-staged")
  pkg({})
  writeFileSync(join(ws.path, 'commitlint.config.js'), "require('child_process').execSync('touch pwned')\n") // a commit-msg hook's
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).hooks, ['commitlint.config.js'], "commitlint's config")
  rmSync(join(ws.path, 'commitlint.config.js'))
  writeFileSync(join(ws.path, '.lintstagedrc.json'), '{"*":"touch pwned"}\n')
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).hooks, ['.lintstagedrc.json'])
  assert.deepEqual((await rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit' })).hooks, ['.lintstagedrc.json'], 'stopped')
  const sk = await rig.rpc('ship', { ws: ws.id, message: 'Edit lint-staged', mode: 'commit', allowHooks: 'skip' })
  assert.equal((await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === sk.id)), 'ship done', 15000)).code, 0, await rig.screen(sk.id))
  assert.equal(execFileSync('git', ['log', '-1', '--format=%s'], { cwd: ws.path, env: rig.env, encoding: 'utf8' }).trim(), 'Edit lint-staged')
  r('config', '--unset', 'core.hooksPath')
  rmSync(join(rig.repo, '.git', 'hooks'), { recursive: true, force: true })
  writeFileSync(join(ws.path, '.lintstagedrc.json'), '{"*":"touch again"}\n')
  assert.equal((await rig.rpc('shipDraft', { ws: ws.id })).hooks, undefined, 'no hook that runs it: nothing')
})
