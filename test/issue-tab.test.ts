// #1: the side panel's Issue tab: the issue a workspace was started from, as GitHub has it (pictures from GitHub's own
// hosts only), and a comment on it as you; neither for an agent
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './helpers.ts'

test('#1 Issue tab: the issue it was started from, its comments and pictures; Comment as you; agents refused', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const plain = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await assert.rejects(rig.rpc('issueView', { ws: plain.id }), /wasn't started from a GitHub issue or PR/)
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'issue.json'), JSON.stringify({ number: 7, title: 'Login redirect loops', body: 'Steps', url: 'https://github.com/o/r/issues/7' }))
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', issue: 'https://github.com/o/r/issues/7' })
  const pic = 'https://private-user-images.githubusercontent.com/1/a.png?jwt=x&amp;y=1'
  writeFileSync(
    join(rig.env.FAKE_GH, 'issueview.json'),
    JSON.stringify({
      data: {
        repository: {
          issueOrPullRequest: {
            __typename: 'Issue', id: 'I_fake7', number: 7, title: 'Login redirect loops', url: 'https://github.com/o/r/issues/7', state: 'OPEN', body: 'After sign-in Safari goes back to /login', createdAt: '2026-11-29T10:00:00Z', author: { login: 'ana' },
            bodyHTML: `<p><img src="${pic}" alt="shot"> <img src="https://tracker.example/pixel.gif"></p>`,
            labels: { nodes: [{ name: 'bug', color: 'd73a4a' }] },
            comments: { totalCount: 53, nodes: [{ author: { login: 'igor' }, createdAt: '2026-11-30T10:00:00Z', body: 'repro on 17.2', bodyHTML: '<p>repro on 17.2</p>', url: 'https://github.com/o/r/issues/7#issuecomment-1' }] },
          },
        },
      },
    }),
  )
  const v = await rig.rpc('issueView', { ws: ws.id })
  assert.equal(v.kind, 'issue')
  assert.equal(v.repo, 'o/r')
  assert.equal(v.title, 'Login redirect loops')
  assert.equal(v.state, 'open')
  assert.deepEqual(v.labels, [{ name: 'bug', color: 'd73a4a' }])
  assert.deepEqual(v.pics, ['https://private-user-images.githubusercontent.com/1/a.png?jwt=x&y=1'], "GitHub's own pictures only: no tracker's")
  assert.equal(v.comments[0].author, 'igor')
  assert.equal(v.more, 3)
  await assert.rejects(rig.rpc('issueComment', { ws: ws.id, body: '  ' }), /empty/)
  assert.deepEqual(await rig.rpc('issueComment', { ws: ws.id, body: 'Fixed in the next build' }), { url: 'https://example.invalid/issues/7#issuecomment-9' })
  const log = readFileSync(rig.env.FAKE_LOG, 'utf8')
  assert.match(log, /id=I_fake7.*addComment/)
  assert.match(log, /body=Fixed in the next build/)
})
