import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { nextStep } from '../src/shared/nextStep.ts'
import { connect, fresh, until } from './helpers.ts'

// F103: PRs that ask for your review
const pr = (repo: string, n: number, head = 'h1', o: object = {}) => ({ number: n, title: `PR ${n}`, url: `https://github.com/${repo}/pull/${n}`, isDraft: false, additions: 12, deletions: 3, createdAt: '2026-12-20T10:00:00Z', headRefOid: head, author: { login: 'ann' }, repository: { nameWithOwner: repo }, ...o })

test("F103: Reviews for you: a project's repo only, no draft, none a workspace is on; hidden till a new commit; no gh, no rows", async t => {
  const rig = await fresh(t, { env: { LAKI_REVIEWS_MS: '150' } })
  const gh = join(rig.home, 'gh')
  mkdirSync(gh, { recursive: true })
  const asks = (...nodes: object[]) => writeFileSync(join(gh, 'reviews.json'), JSON.stringify({ data: { search: { nodes } } }))
  asks(pr('acme/shop', 5), pr('Acme/Shop', 6, 'h1', { isDraft: true }), pr('other/repo', 7), pr('Acme/Shop', 8))
  const bare = join(rig.home, 'origin.git')
  execFileSync('git', ['clone', '-q', '--bare', rig.repo, bare], { env: rig.env })
  execFileSync('git', ['branch', 'faster', 'main'], { cwd: bare, env: rig.env })
  execFileSync('git', ['remote', 'add', 'origin', bare], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['remote', 'add', 'upstream', 'https://github.com/Acme/Shop.git'], { cwd: rig.repo, env: rig.env })
  const gone = join(rig.home, 'gone') // a project first in the list, its folder moved since: the others' reviews show all the same
  execFileSync('git', ['clone', '-q', bare, gone], { env: rig.env })
  await rig.rpc('projectAdd', { path: gone })
  rmSync(gone, { recursive: true })
  await rig.rpc('projectAdd', { path: rig.repo })
  const ns = async () => ((await rig.rpc('state')).reviews ?? []).map((r: any) => r.number)
  await new Promise(r => setTimeout(r, 500)) // a few ticks with no window
  assert.deepEqual(await ns(), [], 'nobody looks: not asked')
  assert.doesNotMatch(existsSync(rig.env.FAKE_LOG) ? readFileSync(rig.env.FAKE_LOG, 'utf8') : '', /review-requested/)
  await connect(rig as any, undefined)
  // U358: off until you turn it on: a window open, and still GitHub isn't asked
  const asked = () => (existsSync(rig.env.FAKE_LOG) ? readFileSync(rig.env.FAKE_LOG, 'utf8').split('review-requested').length - 1 : 0)
  await new Promise(r => setTimeout(r, 600))
  assert.deepEqual([(await rig.rpc('state')).reviews, asked()], [undefined, 0], 'off: no section, not asked')
  await rig.rpc('settingsSet', { reviewsFor: true })
  await until(async () => (await ns()).join() === '5,8', 'the two of its repo')
  await rig.rpc('settingsSet', { reviewsFor: false })
  assert.equal((await rig.rpc('state')).reviews, undefined, 'off: gone at once')
  await new Promise(r => setTimeout(r, 300)) // one asked as it was turned off
  const n = asked()
  await new Promise(r => setTimeout(r, 600))
  assert.deepEqual([(await rig.rpc('state')).reviews, asked()], [undefined, n], 'and not asked any more')
  await rig.rpc('settingsSet', { reviewsFor: true })
  await until(async () => (await ns()).join() === '5,8', 'on again: back')
  const [r] = (await rig.rpc('state')).reviews
  assert.deepEqual([r.title, r.author, r.add, r.del, r.head], ['PR 5', 'ann', 12, 3, 'h1'])
  // hidden: its head kept, back on a new one
  await rig.rpc('reviewHide', { url: 'https://github.com/acme/shop/pull/5' })
  assert.deepEqual(await ns(), [8])
  asks(pr('acme/shop', 5, 'h2'), pr('Acme/Shop', 8))
  await until(async () => (await ns()).join() === '5,8', 'a new commit: back')
  // Review: a workspace on its branch, a shell and no agent; its row goes
  writeFileSync(join(gh, 'prhead.json'), JSON.stringify({ number: 8, title: 'Faster', url: 'https://github.com/Acme/Shop/pull/8', headRefName: 'faster', baseRefName: 'main', isCrossRepository: false }))
  writeFileSync(join(gh, 'checkout'), 'faster')
  writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 8, state: 'OPEN', url: 'https://github.com/Acme/Shop/pull/8', statusCheckRollup: [] })) // its scan's answer, whenever it comes
  const { id } = await rig.rpc('reviewStart', { url: 'https://github.com/Acme/Shop/pull/8' })
  const v = await rig.rpc('state')
  const w = v.workspaces.find((x: any) => x.id === id)
  assert.deepEqual([w.branch, w.reviewOf, v.tabs.filter((x: any) => x.workspace === id).map((x: any) => x.kind)], ['faster', true, ['shell']])
  assert.deepEqual(await ns(), [5])
  // gh fails: no rows, no notice
  writeFileSync(join(gh, 'refuse'), 'gh auth login')
  await until(async () => (await ns()).length === 0, 'none')
  rmSync(join(gh, 'refuse'))
  await assert.rejects(rig.rpc('reviewStart', { url: 'https://github.com/other/repo/pull/7' }), /isn't asked any more/)
})

test("C52: Reviews for you by account: each project's own rows, once; an account signed out leaves the others'", async t => {
  const rig = await fresh(t, { env: { LAKI_REVIEWS_MS: '150' } })
  const gh = join(rig.home, 'gh')
  mkdirSync(gh, { recursive: true })
  writeFileSync(join(gh, 'reviews.json'), JSON.stringify({ data: { search: { nodes: [pr('acme/shop', 5), pr('me/blog', 7)] } } })) // both accounts are asked for both
  for (const [name, repo, ghAccount] of [['shop', 'acme/shop', 'ann-work'], ['blog', 'me/blog', '']]) {
    const path = join(rig.home, name)
    execFileSync('git', ['clone', '-q', rig.repo, path], { env: rig.env })
    execFileSync('git', ['remote', 'set-url', 'origin', `https://github.com/${repo}.git`], { cwd: path, env: rig.env })
    await rig.rpc('projectSet', { id: (await rig.rpc('projectAdd', { path })).id, ghAccount })
  }
  const ns = async () => ((await rig.rpc('state')).reviews ?? []).map((r: any) => r.number).sort().join()
  await connect(rig as any, undefined)
  await rig.rpc('settingsSet', { reviewsFor: true })
  await until(async () => (await ns()) === '7', "gh isn't signed in as ann-work: the blog's alone")
  writeFileSync(join(gh, 'as-ann-work'), 'fake-of-ann-work')
  await until(async () => (await ns()) === '5,7', 'signed in: both, once each')
})

test('F103: once your review is sent, Archive is next; before it, the PR waits as any other', () => {
  const w = { id: 'w', kind: 'worktree', reviewOf: true, stat: { files: 2, dirty: 0 }, pr: { number: 8, state: 'OPEN', conflict: true, url: 'x' } } as any
  assert.equal(nextStep(w, [])?.id, 'conflict')
  assert.equal(nextStep({ ...w, pr: { ...w.pr, commentedByMe: true } }, [])?.id, 'archive')
  assert.equal(nextStep({ ...w, reviewOf: undefined, pr: { ...w.pr, commentedByMe: true } }, [])?.id, 'conflict')
  assert.equal(nextStep({ ...w, stat: { files: 2, dirty: 1 }, pr: { ...w.pr, approvedByMe: true } }, [])?.id, 'conflict')
})
