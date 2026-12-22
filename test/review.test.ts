// The full review's daemon calls: blame (the base's and the worktree's), a file's page on origin's site, and everyone's
// comments on the PR (prThreads all, prTalk), against the fake gh.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, gitAtOnce, type Rig, until, shared } from './helpers.ts'
import { draftKeep, draftOf, draftSend, sendingOf } from '../src/renderer/src/paneDraft.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const gitIn = (rig: Rig, cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' })
const commitAs = (rig: Rig, cwd: string, name: string, ...a: string[]) => execFileSync('git', ['commit', '-q', ...a], { cwd, env: { ...rig.env, GIT_AUTHOR_NAME: name }, encoding: 'utf8' })

test("blame: the base's commits for the old side, the worktree's (not committed: the zero commit) for the new; refusals", async t => {
  const rig = await world(t)
  writeFileSync(join(rig.repo, 'a.txt'), 'one\ntwo\nthree\n')
  gitIn(rig, rig.repo, 'add', '-A')
  commitAs(rig, rig.repo, 'Bea Base', '-m', 'the base')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  writeFileSync(join(ws.path, 'a.txt'), 'one\nTWO\nthree\n')
  commitAs(rig, ws.path, 'Ann Branch', '-am', 'two loud')
  writeFileSync(join(ws.path, 'a.txt'), 'one\nTWO\nthree\nfour\n')

  const old = await rig.rpc('blame', { ws: ws.id, path: 'a.txt', side: 'old' })
  assert.deepEqual(old.lines, [0, 0, 0])
  assert.deepEqual([old.commits[0].author, old.commits[0].summary], ['Bea Base', 'the base'])
  assert.ok(old.commits[0].at > 1e9)
  const now = await rig.rpc('blame', { ws: ws.id, path: 'a.txt', side: 'new' })
  const who = now.lines.map((i: number) => now.commits[i])
  assert.deepEqual(
    who.map((c: any) => (/^0+$/.test(c.sha) ? 'uncommitted' : c.author)),
    ['Bea Base', 'Ann Branch', 'Bea Base', 'uncommitted'],
  )

  writeFileSync(join(ws.path, 'new.txt'), 'brand new\n')
  await assert.rejects(rig.rpc('blame', { ws: ws.id, path: 'new.txt', side: 'new' }), /not committed yet/)
  gitIn(rig, ws.path, 'add', 'new.txt')
  gitIn(rig, ws.path, 'commit', '-qm', 'new')
  await assert.rejects(rig.rpc('blame', { ws: ws.id, path: 'new.txt', side: 'old' }), /not in main/)
  await assert.rejects(rig.rpc('blame', { ws: ws.id, path: '../outside.txt' }), /not a path inside the workspace/)
})

test("a file's page on origin's site: GitHub's, GitLab's and Bitbucket's shapes, at the base or the pushed branch, a line's anchor", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const web = (o: object) => rig.rpc('fileWeb', { ws: ws.id, path: 'docs/a b.md', ...o })
  await assert.rejects(web({}), /no origin remote with a web address/)

  gitIn(rig, rig.repo, 'remote', 'add', 'origin', 'git@github.com:o/r.git')
  assert.deepEqual(await web({ at: 'base', line: 3 }), { url: 'https://github.com/o/r/blob/main/docs/a%20b.md#L3' })
  await assert.rejects(web({ at: 'branch' }), new RegExp(`${ws.branch} isn't on origin: push it first`))
  gitIn(rig, ws.path, 'update-ref', `refs/remotes/origin/${ws.branch}`, 'HEAD')
  assert.deepEqual(await web({ at: 'branch' }), { url: `https://github.com/o/r/blob/${ws.branch.split('/').map(encodeURIComponent).join('/')}/docs/a%20b.md` })

  gitIn(rig, rig.repo, 'remote', 'set-url', 'origin', 'https://bot:secret@gitlab.example.com/g/sub/r.git')
  assert.deepEqual(await web({ line: 2 }), { url: 'https://gitlab.example.com/g/sub/r/-/blob/main/docs/a%20b.md#L2' }) // the user and token never in it
  gitIn(rig, rig.repo, 'remote', 'set-url', 'origin', 'https://gitlab.example.com:8443/g/r.git')
  assert.deepEqual(await web({}), { url: 'https://gitlab.example.com:8443/g/r/-/blob/main/docs/a%20b.md' }) // an https remote's port is its site's
  gitIn(rig, rig.repo, 'remote', 'set-url', 'origin', 'ssh://git@bitbucket.org:22/o/r.git') // an ssh one's isn't
  assert.deepEqual(await web({ line: 2 }), { url: 'https://bitbucket.org/o/r/src/main/docs/a%20b.md#lines-2' })
  await assert.rejects(web({ path: '../x' }), /not a path inside the workspace/)
})

test("everyone's comments for the full review: prThreads all keeps them, the agent's list doesn't; prTalk's conversation and reviews", async t => {
  const rig = await world(t)
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 7, state: 'OPEN', url: 'https://example.invalid/pr/7', headRefOid: 'abc', statusCheckRollup: [] }))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await until(async () => (await rig.rpc('state')).workspaces[0].pr, 'PR scanned')

  const said = (login: string, body: string, authorAssociation: string) => ({ author: { login, __typename: 'User' }, authorAssociation, body, createdAt: '2026-10-06T10:00:00Z' })
  const gone = { ...said('hid', 'hidden on GitHub', 'MEMBER'), isMinimized: true }
  const threads = [{ id: 't1', isResolved: false, isOutdated: false, path: 'a.ts', line: 2, comments: { nodes: [said('ann', 'from a member', 'MEMBER'), gone, said('passerby', 'from anyone', 'NONE')] } }, { id: 't2', isResolved: false, isOutdated: false, path: 'b.ts', line: 1, comments: { nodes: [gone] } }]
  writeFileSync(join(gh, 'graphql.json'), JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequest: { reviewThreads: { nodes: threads } } } } }))
  const mineOnly = await rig.rpc('prThreads', { ws: ws.id })
  assert.deepEqual(mineOnly.map((x: any) => x.comments.map((c: any) => c.author)), [['ann']], 'hidden ones out, t2 with them')
  const everyone = await rig.rpc('prThreads', { ws: ws.id, all: true })
  assert.deepEqual(everyone.map((x: any) => x.comments.map((c: any) => c.author)), [['ann', 'passerby']], "everyone's too")

  await assert.rejects(rig.rpc('prTalk', { ws: ws.id }), /no comments for PR #7/)
  const talk = {
    comments: { nodes: [{ author: { login: 'passerby' }, body: 'nice one', createdAt: '2026-10-06T12:00:00Z', url: 'https://example.invalid/c1' }, { author: null, body: 'gone user', createdAt: '2026-10-06T09:00:00Z' }, { author: { login: 'spam' }, body: 'hidden', createdAt: '2026-10-06T09:30:00Z', isMinimized: true }] },
    reviews: {
      nodes: [
        { author: { login: 'spam' }, body: 'hidden review', state: 'COMMENTED', submittedAt: '2026-10-06T09:40:00Z', isMinimized: true },
        { author: { login: 'ann' }, body: '', state: 'APPROVED', submittedAt: '2026-10-06T11:00:00Z', url: 'https://example.invalid/r1' },
        { author: { login: 'bo' }, body: '', state: 'COMMENTED', submittedAt: '2026-10-06T11:30:00Z' }, // only its threads: none here
        { author: { login: 'me' }, body: 'draft', state: 'PENDING', submittedAt: null }, // not sent yet
        { author: { login: 'cy' }, body: 'see inline', state: 'COMMENTED', submittedAt: '2026-10-06T10:30:00Z' },
      ],
    },
  }
  writeFileSync(join(gh, 'graphql.json'), JSON.stringify({ data: { repository: { pullRequest: talk } } }))
  assert.deepEqual(await rig.rpc('prTalk', { ws: ws.id }), [
    { author: 'ghost', body: 'gone user', at: '2026-10-06T09:00:00Z' },
    { author: 'cy', body: 'see inline', at: '2026-10-06T10:30:00Z', state: 'COMMENTED' },
    { author: 'ann', body: '', at: '2026-10-06T11:00:00Z', url: 'https://example.invalid/r1', state: 'APPROVED' },
    { author: 'passerby', body: 'nice one', at: '2026-10-06T12:00:00Z', url: 'https://example.invalid/c1' },
  ])
  // a reply on the conversation (the GitHub tab's box), as you: gh pr comment by the PR's URL; never an agent's
  assert.deepEqual(await rig.rpc('prSay', { ws: ws.id, body: '-- thanks, fixed' }), { url: 'https://example.invalid/pr/7#issuecomment-1' })
  await assert.rejects(rig.rpc('prSay', { ws: ws.id, body: '  ' }), /the comment is empty/)
  const agent = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'two' })
  const from = { tab: (await until(() => rig.tab(agent.id))).id, ws: agent.id }
  await assert.rejects(rig.rpc('prSay', { ws: ws.id, body: 'hi', from }), /an agent can't comment on a PR as you/)
  writeFileSync(join(gh, 'refuse'), 'GraphQL: Resource not accessible by integration')
  await assert.rejects(rig.rpc('prSay', { ws: ws.id, body: 'hi' }), /gh couldn't comment: GraphQL: Resource not accessible/)
})

// U1: past 100 new files every one is still in files (Ship commits them all), the rest's diffs left out and said so
// (omitted.untracked), and one read alone by its path (Review's Load diff); a file the 4 MB cap cuts: omitted.truncated
test('diff: past 100 new files all listed, the rest omitted and loaded one by one; one the size cap cuts says so', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  mkdirSync(join(ws.path, 'many'))
  for (let i = 0; i < 105; i++) writeFileSync(join(ws.path, 'many', `f${String(i).padStart(3, '0')}.txt`), `line ${i}\n`)
  const d = await rig.rpc('diff', { ws: ws.id })
  assert.equal(d.files.filter((f: any) => f.path.startsWith('many/')).length, 105, 'every one listed')
  assert.equal(d.omitted.untracked.length, 5)
  assert.deepEqual(d.omitted.truncated, [])
  const last = d.omitted.untracked.at(-1)
  assert.ok(!d.diff.includes(`b/${last}`), 'its diff left out')
  const one = await rig.rpc('diff', { ws: ws.id, path: last })
  assert.deepEqual(one.files, [{ path: last, add: 1, del: 0, status: 'A' }])
  assert.match(one.diff, new RegExp(`\\+line 104`))
  assert.equal(one.omitted, undefined)
  await assert.rejects(rig.rpc('diff', { ws: ws.id, path: '../x' }), /a file of the workspace/)
  // the size cap: the file it cuts into, and every one after it
  writeFileSync(join(ws.path, 'big.txt'), ('y'.repeat(99) + '\n').repeat(45000))
  gitIn(rig, ws.path, 'add', 'big.txt')
  const cut = await rig.rpc('diff', { ws: ws.id })
  assert.ok(cut.diff.endsWith('\n… (cut)'))
  assert.ok(cut.omitted.truncated.includes('big.txt'))
})

// R137: a diff started one git a new file, all at once
test('diff: many new files: 8 gits at a time at most, in order, each with its count; past 4 MB none is started, its lines still counted', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  mkdirSync(join(ws.path, 'many'))
  for (let i = 0; i < 95; i++) writeFileSync(join(ws.path, 'many', `f${String(i).padStart(3, '0')}.txt`), `line ${i}\n`.repeat(i % 3 + 1))
  const was = await rig.rpc('diff', { ws: ws.id })
  const most = gitAtOnce(rig, '--no-index')
  assert.deepEqual(await rig.rpc('diff', { ws: ws.id }), was)
  assert.ok(most() > 1 && most() <= 8, `${most()} at once`)
  assert.deepEqual(was.files.map((f: any) => [f.path, f.add]).slice(0, 4), [['many/f000.txt', 1], ['many/f001.txt', 2], ['many/f002.txt', 3], ['many/f003.txt', 1]])
  // five big ones first: the ones after them have no git of their own
  for (let i = 0; i < 5; i++) writeFileSync(join(ws.path, `big${i}.txt`), ('y'.repeat(99) + '\n').repeat(12000))
  const cut = await rig.rpc('diff', { ws: ws.id })
  assert.ok(cut.diff.endsWith('\n… (cut)'))
  assert.deepEqual(cut.files.filter((f: any) => f.path.startsWith('many/')).map((f: any) => f.add), was.files.map((f: any) => f.add))
  assert.deepEqual([cut.omitted.truncated.includes('many/f094.txt'), new Set(cut.omitted.truncated).size === cut.omitted.truncated.length, cut.omitted.truncated.includes('big0.txt')], [true, true, false])
})

// A55: the done / not done lines of the what-was-asked call (verify.ts askedItems); its prompt: test/check.test.ts
test('A55: askedItems reads done and not done lines, markdown or not', async () => {
  const { askedItems } = await import('../src/daemon/verify.ts')
  assert.deepEqual(askedItems('done: the button\n- not done: its test\n**Done:** the docs\nsomething else'), [
    { done: true, text: 'the button' },
    { done: false, text: 'its test' },
    { done: true, text: 'the docs' },
  ])
})

test("U105: the agent pane's message: kept by workspace, sent once however often it's pressed, again after a failure; what's typed meanwhile stays", async () => {
  draftKeep('a', ' fix it ')
  draftKeep('b', 'other')
  const sent: string[] = []
  let end = (_: Error | null) => {}
  const send = (t: string) => (sent.push(t), new Promise<void>((ok, no) => (end = e => (e ? no(e) : ok()))))
  const one = draftSend('a', send)
  assert.equal(draftSend('a', send), undefined)
  assert.ok(sendingOf('a'))
  end(new Error('no agent'))
  await assert.rejects(one!, /no agent/)
  assert.deepEqual([sent, draftOf('a'), sendingOf('a')], [['fix it'], ' fix it ', undefined])
  const two = draftSend('a', send)
  end(null)
  await two
  assert.deepEqual([sent, draftOf('a'), draftOf('b')], [['fix it', 'fix it'], '', 'other'])
  const three = draftSend('b', send)
  draftKeep('b', 'other, and the docs')
  end(null)
  await three
  assert.equal(draftOf('b'), 'other, and the docs')
  assert.equal(draftSend('none', send), undefined, 'nothing to send')
})
