// #3: a PR that just sits (pr.ts stuckOf): a check running past prStuckChecks hours, a review asked for with no answer
// past prStuckReview (the request's time from GraphQL, only for a candidate); told once in the dev log; prAct nudge asks
// the reviewers again (gh pr edit --remove-reviewer, then --add-reviewer), never for an agent
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

// F101: what a reviewer asked for is pushed and no thread of theirs is open: ask them again, as you; the project's own
// switch does it once per commit, its checks passed
test('F101: a reviewer whose changes are pushed: Ask again (added, never taken off), not while a thread of theirs is open; the project can ask by itself, once a commit', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '3600000' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const url = 'https://github.com/o/r/pull/7'
  const rev = (login: string, state: string, oid: string) => ({ author: { login }, state, commit: { oid }, submittedAt: '2026-12-20T10:00:00Z' })
  const pr = (head: string, o: object = {}) => writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 7, state: 'OPEN', url, headRefOid: head, author: { login: 'me' }, reviewDecision: 'CHANGES_REQUESTED', statusCheckRollup: [], reviews: [rev('ana', 'CHANGES_REQUESTED', 'aaa'), rev('bo', 'APPROVED', 'aaa')], ...o }))
  const threads = (...open: string[]) => writeFileSync(join(gh, 'graphql.json'), JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequest: { reviewThreads: { nodes: [['ana', !open.includes('ana')], ['bo', !open.includes('bo')]].map(([login, isResolved], i) => ({ id: `t${i}`, isResolved, path: 'a', line: 1, comments: { totalCount: 1, nodes: [{ id: `c${i}`, body: 'x', author: { login, __typename: 'User' }, authorAssociation: 'MEMBER', createdAt: '2026-12-20T10:00:00Z' }] } })), pageInfo: {} } } } } }))
  const prOf = async () => (await rig.rpc('prRefresh'), (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr)
  const edits = () => (existsSync(rig.env.FAKE_LOG) ? readFileSync(rig.env.FAKE_LOG, 'utf8') : '').split('\n').filter(l => l.startsWith('gh pr edit'))
  threads()
  pr('aaa')
  assert.equal((await prOf()).again, undefined, 'the review is on the commit it has now')
  threads('ana')
  pr('bbb')
  assert.equal((await prOf()).again, undefined, 'a thread of theirs is open')
  await assert.rejects(rig.rpc('prAct', { ws: ws.id, act: 'nudge', who: 'again' }), /no reviewer to ask again/)
  threads('bo')
  pr('ccc')
  assert.deepEqual((await prOf()).again, ['ana'])
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'agent' })
  await assert.rejects(rig.rpc('prAct', { ws: ws.id, act: 'nudge', who: 'again', from: { ws: other.id, tab: (await rig.tab(other.id)).id } }), /ask reviewers again as you/)
  // no PR on its branch: the fake gh's PR is every branch's, and its workspace would ask too (4 edits for 3 below)
  writeFileSync(join(gh, `pr-${other.branch.replaceAll('/', '_')}.json`), 'no pull requests found')
  assert.deepEqual(await rig.rpc('prAct', { ws: ws.id, act: 'nudge', who: 'again' }), { asked: ['ana'] })
  assert.deepEqual(edits(), [`gh pr edit ${url} --add-reviewer ana`])
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr.again, undefined)
  // asked and not answered yet: not again
  pr('ddd', { reviewRequests: [{ __typename: 'User', login: 'ana' }] })
  assert.equal((await prOf()).again, undefined)
  // by itself: only once the checks pass, once a commit
  await rig.rpc('projectSet', { id: p.id, config: { pr: { askAgain: true } } })
  const check = (conclusion: string) => ({ statusCheckRollup: [{ __typename: 'CheckRun', name: 'unit', status: 'COMPLETED', conclusion }] })
  pr('eee', check('FAILURE'))
  assert.deepEqual((await prOf()).again, ['ana'])
  assert.equal(edits().length, 1, 'a check fails')
  pr('eee')
  await prOf()
  assert.equal(edits().length, 1, 'none reported yet: they may only not have started')
  pr('eee', check('SUCCESS'))
  await prOf()
  await prOf()
  assert.equal(edits().length, 2)
  // gh failed: asked again with the next scan, not given up for that commit
  pr('fff', check('SUCCESS'))
  writeFileSync(join(gh, 'refuse'), 'error connecting to api.github.com')
  await prOf()
  assert.equal(edits().length, 3)
  rmSync(join(gh, 'refuse'))
  await prOf()
  await prOf()
  assert.equal(edits().length, 4, 'once it works')
})

// X49: a plan limit in a workspace you opened yourself (no lead): still told (its stuck, the phone's push), and its
// Continue on the paired agent opens a tab of that agent in the same workspace, asking first: no workspace made
test('X49: a tab with no lead at its plan limit is told; Continue on codex opens a codex tab here in Ask, no new workspace', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await (async () => {
    for (let i = 0; i < 200; i++) {
      const x = (await rig.rpc('state')).tabs.find((y: any) => y.workspace === ws.id && y.kind === 'agent')
      if (x?.status === 'idle') return x
      await new Promise(r => setTimeout(r, 100))
    }
    throw new Error('claude up')
  })()
  writeFileSync(join(ws.path, 'half.txt'), 'half done\n') // its dirty tree: the new tab's draft says so
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: { error: 'rate_limit', last_assistant_message: "You've hit your limit · resets in 2 hours" } })
  const view = async () => rig.rpc('state')
  const at = (await view()).tabs.find((x: any) => x.id === tab.id)
  assert.equal(at.stuck?.kind, 'limit', JSON.stringify(at.stuck))
  const wsCount = (await view()).workspaces.length
  const r = await rig.rpc('limitGoOn', { tab: tab.id })
  const after = await view()
  assert.equal(after.workspaces.length, wsCount, 'no workspace made')
  const nt = after.tabs.find((x: any) => x.id === r.tab)
  assert.deepEqual([nt.workspace, nt.preset, nt.perm], [ws.id, 'codex', ''])
  await assert.rejects(rig.rpc('limitGoOn', { tab: nt.id }), /isn't at its plan limit/)
  await assert.rejects(rig.rpc('limitGoOn', { tab: tab.id }), /goes on in .* already/, 'a second click: no second tab')
})
