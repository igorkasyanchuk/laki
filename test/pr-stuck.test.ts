// #3: a PR that just sits (pr.ts stuckOf): a check running past prStuckChecks hours, a review asked for with no answer
// past prStuckReview (the request's time from GraphQL, only for a candidate); told once in the dev log; prAct nudge asks
// the reviewers again (gh pr edit --remove-reviewer, then --add-reviewer), never for an agent
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './helpers.ts'

test('stuck PRs: a slow check, a review waiting a day (its request time read once), nudge, the limits', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '3600000' } }) // scans when asked only
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  await rig.rpc('settingsSet', { devMode: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const url = 'https://github.com/o/r/pull/5'
  const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()
  const pr = (o: object = {}) => writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 5, state: 'OPEN', url, createdAt: ago(72), statusCheckRollup: [], ...o }))
  const prOf = async () => {
    await rig.rpc('prRefresh')
    return (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr
  }
  const asks = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.includes('ReviewRequestedEvent')).length

  // a check running 3 hours: stuck, the slowest named with its link
  const run = (name: string, h: number) => ({ __typename: 'CheckRun', name, status: 'IN_PROGRESS', conclusion: '', startedAt: ago(h), detailsUrl: `https://ci.invalid/${name}` })
  pr({ statusCheckRollup: [run('lint', 2.5), run('e2e', 3), run('unit', 0.5)] })
  const slow = (await prOf()).stuck
  assert.deepEqual({ ...slow, since: undefined }, { kind: 'checks', since: undefined, check: 'e2e', url: 'https://ci.invalid/e2e' })
  assert.ok(Math.abs(slow.since - (Date.now() - 3 * 3600_000)) < 60_000)
  const log = async () => (await rig.rpc('logs', { key: `ws:${ws.id}` })).filter((l: any) => /stuck/.test(l.text)).map((l: any) => l.text)
  await prOf()
  assert.deepEqual(await log(), ['PR #5 stuck: checks'], 'told once')
  await rig.rpc('settingsSet', { prStuckChecks: 4 })
  assert.equal((await prOf()).stuck, undefined, 'under 4 hours')

  // a review asked for: the PR opened 3 days ago, no review: a candidate, its request's time read (once per who's asked)
  writeFileSync(join(gh, 'asked.txt'), `${ago(2)}\n`)
  pr({ reviewRequests: [{ __typename: 'User', login: 'ana' }] })
  assert.equal((await prOf()).stuck, undefined, 'asked 2 hours ago')
  assert.deepEqual((await prOf()).asked, ['ana'])
  assert.equal(asks(), 1, 'read once')
  writeFileSync(join(gh, 'asked.txt'), `${ago(30)}\n`)
  pr({ reviewRequests: [{ __typename: 'User', login: 'ana' }, { __typename: 'User', login: 'bo' }] })
  const st = (await prOf()).stuck
  assert.equal(st.kind, 'review')
  assert.ok(Math.abs(st.since - (Date.now() - 30 * 3600_000)) < 60_000)
  // a review since: not stuck, and no read (the review is newer than a day)
  pr({ reviewRequests: [{ __typename: 'User', login: 'bo' }], reviews: [{ author: { login: 'ana' }, state: 'COMMENTED', submittedAt: ago(1) }] })
  const n = asks()
  assert.equal((await prOf()).stuck, undefined)
  assert.equal(asks(), n)
  // a draft never is
  pr({ isDraft: true, reviewRequests: [{ __typename: 'User', login: 'ana' }, { __typename: 'User', login: 'bo' }] })
  assert.equal((await prOf()).stuck, undefined)

  // Nudge reviewers: taken off and added again (gh pr edit), as you; not for an agent, not with no one asked
  pr({ reviewRequests: [{ __typename: 'User', login: 'ana' }, { __typename: 'User', login: 'bo' }] })
  await prOf()
  assert.deepEqual(await rig.rpc('prAct', { ws: ws.id, act: 'nudge' }), { asked: ['ana', 'bo'] })
  assert.ok(readFileSync(rig.env.FAKE_LOG, 'utf8').includes(`gh pr edit ${url} --remove-reviewer ana,bo\ngh pr edit ${url} --add-reviewer ana,bo`), 'taken off, then asked again')
  // its request's time read again after a nudge: asked 1 hour ago now, not stuck
  writeFileSync(join(gh, 'asked.txt'), `${ago(1)}\n`)
  assert.equal((await prOf()).stuck, undefined, 'the new request counts')
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'agent' })
  await assert.rejects(rig.rpc('prAct', { ws: ws.id, act: 'nudge', from: { ws: other.id, tab: (await rig.tab(other.id)).id } }), /ask reviewers again as you/)
  pr({})
  await prOf()
  await assert.rejects(rig.rpc('prAct', { ws: ws.id, act: 'nudge' }), /no one asked to review it/)
  // 0: never
  await rig.rpc('settingsSet', { prStuckReview: 0 })
  pr({ reviewRequests: [{ __typename: 'User', login: 'ana' }] })
  assert.equal((await prOf()).stuck, undefined)
})
