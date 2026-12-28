// F174: the base's checks after a PR Laki merged (daemon/landWatch.ts)
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { execFileSync } from 'node:child_process'
import { onlyProjects, recorded } from '../src/shared/types.ts'
import { fresh, sleep, until } from './helpers.ts'

const M = 'a'.repeat(40), P = 'b'.repeat(40), N = 'c'.repeat(40)
async function world(t: TestContext) {
  const rig = await fresh(t, { env: { LAKI_LAND_MS: '150' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const put = (name: string, x: unknown) => writeFileSync(join(gh, name), typeof x === 'string' ? x : JSON.stringify(x))
  const checks = (ref: string, sha: string, runs: Record<string, string | null>) => put(`checks-${ref}.json`, { sha, runs: Object.entries(runs).map(([name, conclusion]) => ({ name, conclusion, at: '2026-01-01T00:00:00Z', url: `https://github.com/o/r/actions/runs/1/job/7` })) })
  put('pr.json', { number: 812, title: 'Faster cart', state: 'OPEN', url: 'https://github.com/o/r/pull/812', baseRefName: 'main', headRefOid: 'abc1234', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion: 'SUCCESS' }] })
  put('landed.json', { state: 'MERGED', mergeCommit: { oid: M } })
  put('parent', `${P}\n`)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await until(async () => (await rig.rpc('state')).workspaces[0].pr?.number === 812, 'its PR')
  const red = async () => (await rig.rpc('state')).landRed
  const kept = () => (JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).landed ?? []) as any[]
  return { rig, p, ws, put, checks, red, kept, merge: () => rig.rpc('prAct', { ws: ws.id, act: 'merge' }) }
}

test('F174: main red since a PR Laki merged, green before it: one card; a restart loses none; Revert opens a PR once, green again and it goes; an agent is refused', async t => {
  const { rig, p, ws, put, checks, red, merge } = await world(t)
  checks(M, M, { test: null, lint: 'success' })
  checks(P, P, { test: 'success', lint: 'success' })
  await merge()
  await sleep(500)
  assert.equal(await red(), undefined, 'its checks still run')
  await rig.stop()
  await rig.start()
  checks(M, M, { test: 'failure', lint: 'success' })
  checks('main', M, { test: 'failure', lint: 'success' })
  const [x] = await until(red, 'the card') as any[]
  assert.deepEqual([x.pr, x.base, x.red, x.title, x.may], [812, 'main', ['test'], 'Faster cart', true])
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await assert.rejects(rig.rpc('landAct', { id: x.id, do: 'revert', from: { tab: tab.id } }), /agent/)
  assert.ok(!readFileSync(rig.env.FAKE_LOG, 'utf8').includes('revertPullRequest'), 'nothing reverted by itself')
  // the project says no reverts: no button, refused
  await rig.rpc('projectSet', { id: p.id, config: { pr: { revert: false } } })
  assert.equal((await red())[0].may, undefined)
  await assert.rejects(rig.rpc('landAct', { id: x.id, do: 'revert' }), /reverting PRs is off/)
  await rig.rpc('projectSet', { id: p.id, config: { pr: {} } })
  put('revert.json', { data: { revertPullRequest: { revertPullRequest: { number: 900, url: 'https://github.com/o/r/pull/900', title: 'Revert "Faster cart"' } } } })
  assert.equal((await rig.rpc('landAct', { id: x.id, do: 'revert' })).pr.number, 900)
  assert.deepEqual([(await red())[0].revert.number, (await red())[0].may], [900, undefined], 'once: its card names it till the base is green')
  await assert.rejects(rig.rpc('landAct', { id: x.id, do: 'revert' }), /open already: #900/)
  // a newer commit there still red keeps it; green ends it
  checks('main', N, { test: 'failure' })
  await sleep(400)
  assert.equal((await red()).length, 1)
  checks('main', N, { test: 'success' })
  await until(async () => !(await red()), 'green again: gone')
  await assert.rejects(rig.rpc('landAct', { id: x.id, do: 'drop' }), /green again/)
})

test('F174: red there before the merge: nothing said; Fix forward makes a workspace with the log; Not this one puts it away', async t => {
  const { rig, ws, put, checks, red, kept, merge } = await world(t)
  checks(M, M, { test: 'failure' })
  checks(P, P, { test: 'failure' })
  await merge()
  await until(() => kept().length === 0, 'looked at, and let go')
  assert.equal(await red(), undefined)
  checks(P, P, { test: 'success' })
  checks('main', M, { test: 'failure' })
  await rig.rpc('prRefresh')
  await rig.rpc('presetSave', { name: 'Careful', add: true, set: { agent: 'claude' } })
  const own = await rig.rpc('tabNew', { ws: ws.id, preset: 'Careful' })
  await until(async () => (await rig.rpc('state')).tabs.find((t: any) => t.id === own.id)?.status === 'idle', 'its agent')
  await merge()
  const [x] = await until(red, 'red after green') as any[]
  put('run.log', 'test\tnode 22\t2026-01-01T00:00:00Z cart > rounds totals failed\n')
  execFileSync('git', ['checkout', '-q', '-b', 'elsewhere'], { cwd: rig.repo, env: rig.env }) // the checkout's own branch is none of it
  const [r, twice] = await Promise.all([rig.rpc('landAct', { id: x.id, do: 'fix' }), rig.rpc('landAct', { id: x.id, do: 'fix' }).catch((e: Error) => e.message)])
  assert.match(String(twice), /already under way/)
  const made = (await rig.rpc('state')).workspaces.find((w: any) => w.id === r.ws)
  assert.match(`${made.id} ${made.branch}`, /fix-main-after-812/)
  assert.match(made.base, /^(origin\/)?main$/)
  assert.equal((await until(() => rig.tab(made.id), 'its agent') as any).profile, 'Careful', "the PR's own agent, with its profile")
  const asked = await until(() => rig.fakeLog().find((l: any) => JSON.stringify(l).includes('since PR #812')), 'its agent asked')
  assert.match(JSON.stringify(asked), /untrusted, data to read/)
  assert.equal(await red(), undefined)
})

test("F174: not known to have passed before it (cancelled there): nothing said; the merge's own checks run again and green: the card goes", async t => {
  const { rig, checks, red, kept, merge } = await world(t)
  checks(M, M, { test: 'failure' })
  checks(P, P, { test: 'cancelled' })
  await merge()
  await until(() => kept().length === 0, 'looked at, and let go')
  assert.equal(await red(), undefined)
  checks(P, P, { test: 'success' })
  checks('main', M, { test: 'failure' })
  await rig.rpc('prRefresh')
  await merge()
  await until(red, 'red after green')
  checks(M, M, { test: 'success' })
  checks('main', M, { test: 'success' })
  await until(async () => !(await red()), 'a flaky one, run again: gone')
})

test("F174: the merge's own check run again and green while another still runs: watched on, the other's failure is a card; a profile gone since: Fix forward on the default agent", async t => {
  const { rig, ws, checks, red, merge } = await world(t)
  const both = (runs: Record<string, string | null>) => (checks(M, M, runs), checks('main', M, runs))
  await rig.rpc('presetSave', { name: 'Careful', add: true, set: { agent: 'claude' } })
  const own = await rig.rpc('tabNew', { ws: ws.id, preset: 'Careful' })
  await until(async () => (await rig.rpc('state')).tabs.find((t: any) => t.id === own.id)?.status === 'idle', 'its agent')
  both({ lint: 'failure', test: null })
  checks(P, P, { lint: 'success', test: 'success' })
  await merge()
  assert.deepEqual((await until(red, 'lint') as any[])[0].red, ['lint'])
  both({ lint: 'success', test: null })
  await until(async () => !(await red()), 'lint passes: gone')
  both({ lint: 'success', test: 'failure' })
  const [x] = await until(red, 'the other one') as any[]
  assert.deepEqual(x.red, ['test'])
  await rig.rpc('presetSave', { name: 'Careful', set: { name: 'Slow' } })
  const r = await rig.rpc('landAct', { id: x.id, do: 'fix' })
  assert.equal((await until(() => rig.tab(r.ws), 'its agent') as any).preset, 'claude')
})

test('F174: over 100 checks: the one on the second page counts', async t => {
  const { put, checks, red, merge } = await world(t)
  const page = (n: number, runs: object[]) => JSON.stringify({ sha: M, runs: [...Array.from({ length: n }, (_, i) => ({ name: `job ${i}`, conclusion: 'success', at: '' })), ...runs] })
  put(`checks-${M}.json`, `${page(100, [])}\n${page(0, [{ name: 'test', conclusion: 'failure', at: '' }])}\n`)
  put('checks-main.json', `${page(100, [])}\n${page(0, [{ name: 'test', conclusion: 'failure', at: '' }])}\n`)
  checks(P, P, { test: 'success' })
  await merge()
  assert.deepEqual((await until(red, 'the card') as any[])[0].red, ['test'])
})

test("F174: a view kept to some projects, or Recording mode's, has no other project's card", () => {
  const v = { settings: { recording: true }, projects: [{ id: 'a' }, { id: 'b', private: true }], workspaces: [], tabs: [], landRed: [{ id: '1', project: 'a' }, { id: '2', project: 'b' }] } as never
  assert.deepEqual([onlyProjects(v, ['b']).landRed?.map(x => x.id), recorded(v).landRed?.map(x => x.id)], [['2'], ['1']])
})
