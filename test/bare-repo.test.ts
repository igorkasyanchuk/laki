// R5: a project's repo whose config says core.bare=true (an accident: every worktree breaks at once): its card's
// Repair, laki doctor's row and --fix's repair, and a git that fails for it saying so, not git's "must be run in a work tree"
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { bareSet, bareWhy } from '../src/daemon/gitFence.ts'
import { doctorRows } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

test("core.bare=true on a checkout: the doctor and the card say so, its git's failure says why, --fix and Repair set it back", async t => {
  const rig = await fresh(t)
  const g = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env, encoding: 'utf8' }).trim()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.equal(bareSet(rig.repo), false)
  g('config', 'core.bare', 'true')
  assert.equal(bareSet(rig.repo), true)
  await until(async () => (await rig.rpc('state')).projects.find((x: any) => x.id === p.id).bare === true, "the card's")
  // a git that fails for it in the checkout (core's git: every caller's): said as such
  const e = (() => {
    try {
      g('status')
    } catch (x) {
      return x as { stderr: string; message: string }
    }
  })()!
  assert.match(e.stderr, /must be run in a work tree/)
  assert.match(bareWhy({ path: rig.repo }, e).message!, /core\.bare=true, so git there says it isn't a work tree: laki doctor --fix/)
  assert.match(bareWhy({ path: rig.repo, host: 'box' }, { stderr: 'fatal: this operation must be run in a work tree' }).stderr!, /^fatal/, "an SSH host's: as git said")
  const d = await rig.rpc('doctor')
  assert.deepEqual(d.bare, [p.name])
  assert.ok(doctorRows(d).some(([m, what, fix]) => m === '✗' && what.includes('core.bare=true') && fix?.includes('laki doctor --fix')))
  const fixed = await rig.rpc('doctorFix', {})
  assert.ok(fixed.some((l: string) => l.includes(`${p.name}: set core.bare back to false`)), fixed.join('\n'))
  assert.equal(g('config', '--bool', 'core.bare'), 'false')
  assert.equal((await rig.rpc('doctor')).bare, undefined)
  assert.ok((await rig.rpc('wsNew', { project: p.id, preset: 'none' })).path)
  // the card's Repair
  g('config', 'core.bare', 'yes')
  assert.equal((await rig.rpc('folderMove', { project: p.id, fixBare: true })).gone, false)
  assert.equal(g('config', '--bool', 'core.bare'), 'false')
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === p.id).bare, undefined)
})
