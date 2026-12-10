// S8: a hook the branch added or changed (.husky, a core.hooksPath in the worktree) that Ship's git would run as you,
// outside the agent's sandbox: Ship stops and names it until you say Run them (or Skip them); an agent never can
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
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
