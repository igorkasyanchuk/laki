// R162: Ship's script is POSIX sh, run by /bin/sh whatever the login shell is: zsh read "$w:refs/…" as its :r modifier,
// so no push from a Mac's default shell went through (the rig's tsh is bash)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('Ship pushes the commit it checked under a zsh login shell', { skip: !existsSync('/bin/zsh') && 'no /bin/zsh here' }, async t => {
  const rig = await fresh(t, { env: { SHELL: '/bin/zsh' } })
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' }).trim()
  const bare = join(rig.home, 'origin.git')
  g(rig.home, 'init', '-q', '--bare', bare)
  g(rig.repo, 'remote', 'add', 'origin', bare)
  g(rig.repo, 'push', '-q', 'origin', 'main')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  writeFileSync(join(ws.path, 'a.txt'), 'a\n')
  const tab = await rig.rpc('ship', { ws: ws.id, message: "Add a's file", mode: 'push' })
  const x = await until(async () => (await rig.rpc('state')).tabs.find((x: { id: string; status: string }) => x.id === tab.id && x.status === 'exited'), 'ship done')
  assert.equal(x.code, 0, await rig.screen(tab.id))
  const head = g(ws.path, 'rev-parse', 'HEAD')
  assert.equal(g(ws.path, 'log', '-1', '--format=%s'), "Add a's file")
  assert.equal(g(bare, 'rev-parse', `refs/heads/${ws.branch}`), head)
})
