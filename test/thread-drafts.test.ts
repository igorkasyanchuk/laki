import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

// F102: an agent drafts its replies to review threads; the user alone posts them
test('F102: drafts of replies: an agent’s for its own PR only; nothing reaches gh until Send; Send all goes in order, resolves the fixed ones, skips a stale one, stops at a failure', async t => {
  const rig = await fresh(t)
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const comment = (at: number) => ({ author: { login: 'ann', __typename: 'User' }, authorAssociation: 'MEMBER', body: 'please', createdAt: new Date(at).toISOString() })
  const thread = (id: string, o: object = {}, at = Date.now() - 60_000) => ({ id, isResolved: false, isOutdated: false, path: 'a.ts', line: 2, comments: { nodes: [comment(at)] }, ...o })
  const threads = (...l: object[]) => writeFileSync(join(gh, 'graphql.json'), JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequest: { reviewThreads: { nodes: l } } } } }))
  threads(thread('T_1'), thread('T_2'), thread('T_3'), thread('T_4'), thread('T_done', { isResolved: true }))
  writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 7, state: 'OPEN', url: 'https://github.com/o/r/pull/7', headRefOid: 'abc', mergeable: 'MERGEABLE', statusCheckRollup: [] }))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'mine' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr, 'PR scanned')
  const from = { ws: ws.id, tab: tab.id }
  const draft = (thread: string, text: string, state: string, o: object = {}) => rig.rpc('threadDraft', { from, thread, text, state, ...o })
  const posts = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => /addPullRequestReviewThreadReply|resolveReviewThread/.test(l))
  // whose: an agent's, on a thread of its PR that is open
  await assert.rejects(rig.rpc('threadDraft', { thread: 'T_1', text: 'x', state: 'fixed' }), /only an agent drafts a reply/)
  await assert.rejects(draft('T_none', 'x', 'fixed'), /no thread T_none on PR #7/)
  await assert.rejects(draft('T_done', 'x', 'fixed'), /that thread is resolved/)
  await assert.rejects(draft('T_1', 'x'.repeat(2001), 'fixed'), /too long: 2,000/)
  await assert.rejects(draft('T_1', 'x', 'maybe'), /state: fixed, wont or question/)
  // it posts nothing itself, nor reads or sends drafts
  for (const [m, o] of [['prThreadReply', { ws: ws.id, thread: 'T_1', body: 'x' }], ['threadDraftsSend', { ws: ws.id }], ['threadDraftSet', { ws: ws.id, thread: 'T_1', drop: true }]] as const) await assert.rejects(rig.rpc(m, { ...o, from }))
  await draft('T_1', 'Done\u200b: it checks null first.', 'fixed', { commit: 'abc1234def' })
  await draft('T_2', 'Kept: the API needs it.', 'wont')
  await draft('T_3', 'Which one?', 'question')
  await draft('T_4', 'old', 'fixed')
  await draft('T_4', 'Renamed.', 'fixed') // one a thread
  const list = await rig.rpc('threadDrafts', { ws: ws.id })
  assert.deepEqual(list.map((d: any) => [d.thread, d.text, d.state, d.commit]), [['T_1', 'Done: it checks null first.', 'fixed', 'abc1234def'], ['T_2', 'Kept: the API needs it.', 'wont', undefined], ['T_3', 'Which one?', 'question', undefined], ['T_4', 'Renamed.', 'fixed', undefined]])
  assert.deepEqual(posts(), [], 'nothing on GitHub')
  // Recording mode: none shown
  await rig.rpc('settingsSet', { recording: true })
  assert.deepEqual(await rig.rpc('threadDrafts', { ws: ws.id }), [])
  await rig.rpc('settingsSet', { recording: false })
  // yours to change; a newer comment on T_2: left out of all
  await rig.rpc('threadDraftSet', { ws: ws.id, thread: 'T_3', text: 'Which of the two?' })
  threads(thread('T_1'), thread('T_2', {}, Date.now() + 60_000), thread('T_3'), thread('T_4'))
  // gh fails on the first: it stops, all of them still drafts
  writeFileSync(join(gh, 'refuse'), 'no')
  const no = await rig.rpc('threadDraftsSend', { ws: ws.id })
  assert.deepEqual([no.sent, no.failed.thread, no.stale], [[], 'T_1', 1])
  rmSync(join(gh, 'refuse'))
  // resolved, then its reply failed: open again, its draft kept for the next Send
  writeFileSync(join(gh, 'refusereply'), 'no')
  const half = posts().length
  assert.equal((await rig.rpc('threadDraftsSend', { ws: ws.id, thread: 'T_1' })).failed.thread, 'T_1')
  assert.deepEqual(posts().slice(half).map(l => /addPull|unresolve|resolve/.exec(l)?.[0]), ['resolve', 'addPull', 'unresolve'])
  rmSync(join(gh, 'refusereply'))
  // seen: only the words you read go: one changed since, or written since, stays a draft
  const said = { T_1: { text: 'Done: it checks null first.', state: 'fixed' } }
  const none = posts().length
  for (const seen of [{ T_1: { ...said.T_1, text: 'Other words.' } }, { T_1: { ...said.T_1, state: 'wont' } }, {}]) await assert.rejects(rig.rpc('threadDraftsSend', { ws: ws.id, seen }), /its agent changed that since you read it/)
  assert.equal(posts().length, none)
  assert.deepEqual((await rig.rpc('threadDraftsSend', { ws: ws.id, seen: said })).sent, ['T_1'])
  await draft('T_1', 'Done: it checks null first.', 'fixed', { commit: 'abc1234def' })
  rmSync(rig.env.FAKE_LOG)
  const r = await rig.rpc('threadDraftsSend', { ws: ws.id })
  assert.deepEqual(r, { sent: ['T_3', 'T_4', 'T_1'], stale: 1 })
  assert.deepEqual(posts().map(l => [/T_\d/.exec(l)?.[0], /addPull/.test(l) ? 'reply' : 'resolve']), [['T_3', 'reply'], ['T_4', 'resolve'], ['T_4', 'reply'], ['T_1', 'resolve'], ['T_1', 'reply']])
  assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), /Which of the two\?/)
  assert.deepEqual((await rig.rpc('threadDrafts', { ws: ws.id })).map((d: any) => d.thread), ['T_2'])
  await assert.rejects(rig.rpc('threadDraftsSend', { ws: ws.id }), /nothing to send/)
  assert.deepEqual((await rig.rpc('threadDraftsSend', { ws: ws.id, thread: 'T_2' })).sent, ['T_2'], 'its own Send: you read it')
  // gone with the workspace
  await draft('T_2', 'again', 'wont')
  await rig.rpc('wsRm', { id: ws.id, force: true })
  await until(() => !existsSync(join(rig.data, 'agent-notes', `${ws.id}.threads.json`)), 'gone')
})
