// F123: a workspace you come back to after a day says where it stands (daemon/recap.ts)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { prSince } from '../src/daemon/recap.ts'
import type { PR } from '../src/shared/types.ts'
import { connect, fresh, sleep, until } from './helpers.ts'

const DAY = 86400e3
test('F123: none within a day; after it the last ask, what it did and what came since; none on a second look, while it asks, archived or off', async t => {
  const rig = await fresh(t, { env: { LAKI_LOOK_MS: '100' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh, { recursive: true })
  const pr = (o: object) => writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 9, state: 'OPEN', title: 'x', url: 'https://github.com/o/r/pull/9', statusCheckRollup: [], ...o }))
  writeFileSync(join(gh, 'pr.json'), 'no pull requests found')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [ws, other] = [await rig.rpc('wsNew', { project: p.id, preset: 'claude' }), await rig.rpc('wsNew', { project: p.id, preset: 'none' })]
  const tab = await until(async () => (x => (x?.resumeId && x.status === 'idle' ? x : undefined))(await rig.tab(ws.id)), 'claude up')
  const turn = async (prompt: string, f: string) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt } })
    await sleep(300) // its snapshot first, as claude's first tool call comes after the hook
    writeFileSync(join(ws.path, f), 'one\ntwo\n')
    await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
    await until(async () => (await rig.rpc('turnList', { ws: ws.id })).at(-1)?.prompt === prompt, `turn kept: ${prompt}`)
  }
  const recap = () => rig.rpc('wsRecap', { ws: ws.id })
  const seen = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id).seen
  // looked at in a window, long enough, then another workspace
  const look = async (after: { ws: string; focused: boolean }, at: string | null = ws.id) => {
    const app = await connect(rig)
    await app.call('view', { tab: tab.id, ws: at, focused: true })
    await sleep(200)
    await app.call('view', { tab: null, ...after })
    app.close()
  }
  await turn('add <b>a</b>', 'a.txt')
  assert.equal(await recap(), null, 'never left yet')
  await look({ ws: other.id, focused: true }, null) // null: an SSH host's, as App says it: its tab has it
  assert.ok((await until(seen, 'left')).at > 0)
  assert.equal(await recap(), null, 'within a day')
  await turn('and b', 'b.txt')
  await rig.rpc('turnRewind', { ws: ws.id, n: 2 }) // kept as a turn of its own: not what you asked, nor one that ended
  assert.equal((await rig.rpc('turnList', { ws: ws.id })).at(-1).rewind, 2)
  // a day later: a PR opened since, a commit on its base
  await rig.stop()
  Object.assign(rig.env, { LAKI_NOW: new Date(Date.now() + 1.2 * DAY).toISOString(), LAKI_NOW_AT: String(Date.now()) })
  await rig.start()
  pr({ statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion: 'FAILURE' }] })
  await rig.rpc('prRefresh', { ws: ws.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id).pr?.checks === 'fail', 'its PR')
  const base = (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id).base
  const git = (...a: string[]) => execFileSync('git', ['-C', rig.repo, ...a], { encoding: 'utf8', env: { ...process.env, GIT_COMMITTER_DATE: new Date(Date.now() + 5000).toISOString() } }).trim()
  if (!base.includes('/')) git('commit', '-q', '--allow-empty', '-m', 'on the base')
  const r = await recap()
  assert.deepEqual([r.asked, r.did.files, r.did.add, r.did.del, r.did.tab], ['and b', 1, 2, 0, tab.id])
  assert.deepEqual(r.since, ['PR #9 opened', 'Its checks failed', '1 turn ended', ...(base.includes('/') ? [] : [`${base} gained 1 commit`])])
  assert.match((await rig.cli('recap', ws.id)).out, /you asked {3}and b\nit did {6}1 file \+2 -0\nsince then {2}PR #9 opened · Its checks failed/)
  // only another app in front: still due; it asks: the ask first; hidden in Recording mode; off; archived
  await look({ ws: ws.id, focused: false })
  assert.ok(await recap())
  await rig.rpc('hook', { tab: tab.id, state: 'waiting', payload: { hook_event_name: 'Notification', message: 'May I?' } })
  assert.equal(await recap(), null, 'it asks')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop' } })
  await rig.rpc('projectSet', { id: p.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(recap(), /no workspace/)
  await rig.rpc('settingsSet', { recording: false, recap: false })
  assert.equal(await recap(), null, 'off')
  await rig.rpc('settingsSet', { recap: true })
  await rig.rpc('wsArchive', { id: ws.id, force: true })
  assert.equal(await recap(), null, 'archived')
  await rig.rpc('wsRestore', { id: ws.id })
  assert.ok(await recap(), 'restored')
  await assert.rejects(rig.rpc('wsRecap', { ws: ws.id, from: { ws: ws.id, tab: tab.id } }), /the user/)
  // read
  await rig.rpc('wsRecap', { ws: ws.id, seen: true })
  assert.equal(await recap(), null)
  assert.deepEqual((await seen()).pr, { n: 9, state: 'OPEN', checks: 'fail' })
})

test('F123: the card goes with your next message: by its turn’s start, as the view sends no usedAt', () => {
  const src = readFileSync(new URL('../src/renderer/src/RecapStrip.tsx', import.meta.url), 'utf8')
  assert.match(src, /tab\.runAt !== began\.current/)
  assert.doesNotMatch(src, /usedAt/)
})

test('F123: what a PR did since, against how it was', () => {
  const pr = (o: Partial<PR>) => ({ number: 9, state: 'OPEN', url: '', checks: '', ...o }) as PR
  const then = { n: 9, state: 'OPEN', checks: 'fail' }
  assert.deepEqual(prSince(then, pr({ checks: 'fail' })), [])
  assert.deepEqual(prSince(then, pr({ checks: 'pass', review: 'APPROVED', approved: ['ann', 'bob', 'cy'] })), ['Approved by ann, bob', 'Its checks passed'])
  assert.deepEqual(prSince(then, pr({ checks: 'pending', review: 'CHANGES_REQUESTED' })), ['Changes asked for'])
  assert.deepEqual(prSince(then, pr({ state: 'MERGED', checks: 'pass' })), ['PR #9 merged'])
  assert.deepEqual(prSince(then, pr({ number: 12, forge: 'gitlab' })), ['MR !12 opened'])
  assert.deepEqual(prSince(then, undefined), [])
})
