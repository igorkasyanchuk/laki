import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'
const M = 'a'.repeat(40), P = 'b'.repeat(40)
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
test('same commit: lint run again and green, test fails meanwhile', async t => {
  const { checks, red, kept, merge } = await world(t)
  checks(M, M, { lint: 'failure', test: null }); checks('main', M, { lint: 'failure', test: null })
  checks(P, P, { lint: 'success', test: 'success' })
  await merge()
  await until(red, 'red')
  checks(M, M, { lint: 'success', test: null }); checks('main', M, { lint: 'success', test: null })
  await sleep(1000)
  checks(M, M, { lint: 'success', test: 'failure' }); checks('main', M, { lint: 'success', test: 'failure' })
  await sleep(1000)
  assert.deepEqual([(await red())?.[0].red, kept().length], [['test'], 1])
})
test('a profile renamed since', async t => {
  const { rig, ws, checks, red, merge } = await world(t)
  await rig.rpc('presetSave', { name: 'Careful', add: true, set: { agent: 'claude' } })
  const own = await rig.rpc('tabNew', { ws: ws.id, preset: 'Careful' })
  await until(async () => (await rig.rpc('state')).tabs.find((t: any) => t.id === own.id)?.status === 'idle', 'its agent')
  checks(M, M, { test: 'failure' }); checks('main', M, { test: 'failure' }); checks(P, P, { test: 'success' })
  await merge()
  const [x] = await until(red, 'red') as any[]
  await rig.rpc('presetSave', { name: 'Careful', set: { name: 'Slow' } })
  assert.ok((await rig.rpc('landAct', { id: x.id, do: 'fix' })).ws)
})
