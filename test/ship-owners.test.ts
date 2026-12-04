// Ship's reviewers from CODEOWNERS (ship.ts ownersFor): the sheet's draft suggests the owners of the PR's paths, without
// you; an agent's ship asks them all when it names none, and can't name anyone else. gh gets them as --reviewer. The
// base's CODEOWNERS, never the branch's
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test("CODEOWNERS: the draft suggests the owners of what the PR changes, not you; an agent's ship asks them (only them) as gh's --reviewer", async t => {
  const rig = await fresh(t)
  const git = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env })
  mkdirSync(join(rig.repo, '.github'), { recursive: true })
  writeFileSync(join(rig.repo, '.github', 'CODEOWNERS'), '* @lead\n/src/ @me @acme/web\n*.md @docs-team docs@example.com\n')
  git('add', '.github')
  git('commit', '-qm', 'owners')
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  git('remote', 'add', 'origin', remote)
  git('push', '-q', 'origin', 'HEAD:main')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'owners' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  mkdirSync(join(ws.path, 'src'), { recursive: true })
  writeFileSync(join(ws.path, 'src', 'a.ts'), 'export {}\n')
  writeFileSync(join(ws.path, 'notes.md'), '# notes\n')

  // the sheet's suggestion: src/ and *.md's owners (the last match wins: not @lead), you (gh's login: me) and the email left out
  const d = await rig.rpc('shipDraft', { ws: ws.id })
  assert.deepEqual([...d.owners].sort(), ['acme/web', 'docs-team'])
  // the branch's own CODEOWNERS counts for nothing (GitHub's: the base's): an agent's edit to it names no one
  writeFileSync(join(ws.path, '.github', 'CODEOWNERS'), '* @stranger\n')
  execFileSync('git', ['commit', '-qam', 'mine now'], { cwd: ws.path, env: rig.env })
  assert.deepEqual([...(await rig.rpc('shipDraft', { ws: ws.id })).owners].sort(), ['acme/web', 'docs-team', 'lead'], "its file's own owner (*) by the base's rules, no stranger")
  execFileSync('git', ['reset', '-q', '--hard', 'HEAD~1'], { cwd: ws.path, env: rig.env }) // the new files untracked: kept

  // an agent: no one outside the suggestion
  const from = { tab: tab.id }
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', reviewers: ['stranger'], from }), /only the CODEOWNERS owners of its changes to review \(docs-team, acme\/web\): stranger isn.t one/)
  // none named: all of them, to gh
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, `pr-${ws.branch.replace(/\//g, '_')}.json`), 'no pull requests found')
  const s = await rig.rpc('ship', { ws: ws.id, message: 'Add a and notes', from })
  const x = await until(async () => (y => y?.status === 'exited' && y)((await rig.rpc('state')).tabs.find((y: { id: string }) => y.id === s.id)), 'ship done', 15000)
  assert.equal(x.code, 0, await rig.screen(s.id))
  const created = readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').find(l => l.startsWith('gh pr create'))!
  assert.match(created, / --reviewer (docs-team,acme\/web|acme\/web,docs-team) /)
})
