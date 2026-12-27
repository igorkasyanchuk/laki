import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { landWhy } from '../src/shared/landWhy.ts'
import { nextStep } from '../src/shared/nextStep.ts'
import type { PR, WorkspaceView } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'
import { tmp } from './tmp.ts'

const green = { number: 9, state: 'OPEN', url: 'https://github.com/o/r/pull/9', head: 'aaa', checks: 'pass', conflict: false, base: 'main' } as unknown as PR

test('R302: why it does not merge yet: a review before behind, behind before blocked', () => {
  const key = (o: object, on = {}) => landWhy({ ...green, ...o } as PR, on)?.key
  assert.equal(key({}), undefined)
  assert.equal(key({ ready: false, behind: true }), 'behind')
  assert.equal(key({ ready: false, behind: true, review: 'REVIEW_REQUIRED' }), 'review')
  assert.equal(key({ ready: false }), 'blocked')
  assert.equal(key({ ready: false, behind: true, checks: 'pending' }), 'checks')
  assert.equal(key({ ready: false, behind: true }, { working: true }), 'working')
  assert.equal(key({}, { tried: true }), 'tried')
  const label = (pr: object, w: object = {}) => nextStep({ kind: 'worktree', pr: { ...green, ...pr }, ...w } as unknown as WorkspaceView, [], { merge: true })?.label
  assert.equal(label({ ready: false, behind: true }), 'Behind main')
  assert.equal(label({ ready: false, behind: true }, { autoLand: true, fix: { pr: 9, updated: 'aaa', updates: 2 } }), 'Updating from main · 2 of 3')
  assert.equal(label({ ready: false, behind: true }, { autoLand: true, fix: { pr: 9, updated: 'aaa', updates: 4, updateNo: 'aaa' } }), 'Behind main', 'refused, or past the third: nothing is under way')
  assert.equal(label({ ready: false, review: 'APPROVED' }), 'Blocked on GitHub')
  assert.equal(label({ ready: false, review: 'REVIEW_REQUIRED', behind: true }), 'In review')
})

test('R302: merge when green asks GitHub to update a PR that is only behind, once a head, three times, then it is yours; never for a missing review or with commits not pushed', async t => {
  const rig = await fresh(t)
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' })
  const origin = join(tmp(t, 'land-origin'), 'o.git')
  g(rig.repo, 'init', '-q', '--bare', origin)
  g(rig.repo, 'remote', 'add', 'origin', origin)
  g(rig.repo, 'push', '-q', 'origin', 'HEAD:main')
  g(rig.repo, 'fetch', '-q', 'origin')
  const pr = { number: 9, state: 'OPEN', url: 'https://github.com/o/r/pull/9', headRefOid: 'aaa', baseRefName: 'main', mergeable: 'MERGEABLE', mergeStateStatus: 'BEHIND', statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion: 'SUCCESS' }] }
  const now = (o: object) => writeFileSync(join(gh, 'pr.json'), JSON.stringify({ ...pr, ...o }))
  now({ reviewDecision: 'REVIEW_REQUIRED' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { pr: { land: true } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its agent') as any
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'up')
  const calls = (what: string) => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith(`gh pr ${what}`))
  const scan = () => rig.rpc('prRefresh')
  await rig.rpc('wsSet', { id: ws.id, autoLand: true })
  await scan()
  assert.equal(calls('update-branch').length, 0, 'a review it needs: nothing to update for')
  // a commit here that isn't pushed: not under it
  writeFileSync(join(ws.path, 'x.txt'), 'x')
  g(ws.path, 'add', '-A')
  g(ws.path, 'commit', '-qm', 'mine')
  now({})
  await scan()
  assert.equal(calls('update-branch').length, 0, 'not pushed')
  g(ws.path, 'push', '-q', 'origin', 'HEAD')
  await scan()
  await until(() => calls('update-branch').length === 1, 'updated on GitHub')
  assert.equal(calls('update-branch')[0], 'gh pr update-branch -R github.com/o/r -- https://github.com/o/r/pull/9')
  await scan()
  assert.equal(calls('update-branch').length, 1, 'once a head')
  for (const [i, h] of ['bbb', 'ccc'].entries()) {
    now({ headRefOid: h })
    await scan()
    await until(() => calls('update-branch').length === i + 2, `again at ${h}`)
  }
  now({ headRefOid: 'ddd' })
  await scan()
  await until(async () => (await rig.tab(ws.id))?.status === 'waiting', 'over to you')
  assert.equal(calls('update-branch').length, 3, 'three at most')
  assert.equal(calls('merge').length, 0)
  // off and on: from the start; a refusal is told, once
  await rig.rpc('tabSet', { id: tab.id, seen: true }).catch(() => {})
  writeFileSync(join(gh, 'update-refuse'), 'GraphQL: head repository was deleted')
  await rig.rpc('wsSet', { id: ws.id, autoLand: false })
  await rig.rpc('wsSet', { id: ws.id, autoLand: true })
  await until(() => calls('update-branch').length === 4, 'asked again')
  await scan()
  assert.equal(calls('update-branch').length, 4, 'refused: not again for this head')
  rmSync(join(gh, 'update-refuse'))
  // the project's switch off: never
  await rig.rpc('projectSet', { id: p.id, config: { pr: { land: true, update: false } } })
  assert.deepEqual((await rig.rpc('state')).projects[0].config.pr, { land: true, update: false })
  now({ headRefOid: 'eee' })
  await scan()
  assert.equal(calls('update-branch').length, 4)
  assert.ok(existsSync(ws.path))
})
