// Send later (later.ts): kept by the daemon, sent with no window connected, a closed tab's kept as failed, a pending one
// kept through a restart; an agent can't add one
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test('send later: sent by the daemon with no window, a closed tab kept as failed, a pending one through a restart', async t => {
  const rig = await fresh(t, { env: { LAKI_LATER_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => rig.tab(ws.id), 'its agent')
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
  const laters = async () => (await rig.rpc('state')).laters ?? []

  // due in a moment: sent through the follow-up path, no window connected
  const a = await rig.rpc('laterAdd', { tab: tab.id, text: 'hello later', at: Date.now() + 300, ms: 300 })
  assert.deepEqual([a.tab, a.ws, a.text, a.ms], [tab.id, ws.id, 'hello later', 300])
  assert.equal((await laters()).length, 1)
  await until(async () => (await rig.tab(ws.id)).last === 'answer: hello later', 'sent')
  assert.deepEqual(await laters(), [])
  await assert.rejects(rig.rpc('laterAdd', { tab: tab.id, text: ' ', at: Date.now() }), /nothing to send/)
  await assert.rejects(rig.rpc('laterAdd', { tab: 'nope', text: 'x', at: Date.now() }), /no agent tab nope/)
  // an agent's: refused (the user's)
  await assert.rejects(rig.rpc('laterAdd', { tab: tab.id, text: 'x', at: Date.now(), from: { tab: tab.id } }), /user/)

  // an hour off: kept through a restart; then sent at once (laterSet at now)
  const b = await rig.rpc('laterAdd', { tab: tab.id, text: 'after the restart', at: Date.now() + 3600e3 })
  await rig.stop()
  await rig.start()
  assert.deepEqual((await laters()).map((l: { id: string; failed?: string }) => [l.id, l.failed]), [[b.id, undefined]])
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude back')
  await rig.rpc('laterSet', { id: b.id, at: Date.now() })
  await until(async () => (await rig.tab(ws.id)).last === 'answer: after the restart', 'sent after the restart')

  // its tab closed before it's due: kept, failed with why, until removed
  const c = await rig.rpc('laterAdd', { tab: tab.id, text: 'too late', at: Date.now() + 400 })
  await rig.rpc('tabClose', { id: tab.id })
  const failed = await until(async () => (await laters()).find((l: { id: string; failed?: string }) => l.id === c.id && l.failed), 'kept as failed')
  assert.equal(failed.failed, 'its agent tab is gone')
  await rig.rpc('laterRm', { id: c.id })
  assert.deepEqual(await laters(), [])
})

// R118: later.ts has dropped its own copy by the time it's typed
test('send later: its agent killed as it is typed: first in the queue, sent once as the tab is up again', async t => {
  const rig = await fresh(t, { env: { LAKI_LATER_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'its agent')
  const pid = (await rig.rpc('resources')).tabs.find((x: any) => x.tab === tab.id).procs.find((x: any) => /claude/.test(x.cmd)).pid
  await rig.rpc('laterAdd', { tab: tab.id, text: 'hello later', at: Date.now() })
  process.kill(pid, 'SIGKILL')
  await until(async () => (await rig.tab(ws.id)).queue, 'kept')
  assert.deepEqual([(await rig.tab(ws.id)).queue, (await rig.rpc('state')).laters ?? []], [['hello later'], []])
  await rig.rpc('input', { tab: tab.id, data: '\r' }) // started again
  await until(async () => (await rig.tab(ws.id)).last === 'answer: hello later', 'sent')
  assert.equal((await rig.tab(ws.id)).queue, undefined)
  assert.equal((await rig.screen(tab.id)).split('answer: hello later').length, 2, 'once')
})

// F106: an event instead of a time
test('send later --when: checks pass: sent, over a restart; they fail: kept with why; a workspace done: sent; a day passed: it asks', async t => {
  const rig = await fresh(t, { env: { LAKI_LATER_MS: '200', LAKI_WAKE_TTL_MS: '4000' } })
  mkdirSync(rig.env.FAKE_GH)
  const pr = (o: object = {}) => writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 17, title: 'x', state: 'OPEN', url: 'https://github.com/o/r/pull/17', headRefOid: 'h1', mergeable: 'MERGEABLE', statusCheckRollup: [], ...o }))
  const check = (c: string) => ({ statusCheckRollup: [{ __typename: 'CheckRun', name: 'job', ...(c === 'PENDING' ? { status: 'IN_PROGRESS', conclusion: '' } : { status: 'COMPLETED', conclusion: c }) }] })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const agent = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    return { ws, tab: await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), `${name} up`) }
  }
  const { ws, tab } = await agent('mine')
  const laters = async () => (await rig.rpc('state')).laters ?? []
  const last = async () => (await rig.tab(ws.id)).last
  await assert.rejects(rig.rpc('laterAdd', { tab: tab.id, text: 'x', when: 'checks' }), /no PR yet/)
  await assert.rejects(rig.rpc('laterAdd', { tab: tab.id, text: 'x', when: 'lunch' }), /when: checks, merged, review or ws:/)
  await assert.rejects(rig.rpc('laterAdd', { tab: tab.id, text: 'x', when: `ws:${ws.id}` }), /another workspace's/)
  // pending, then green while the daemon is away
  pr(check('PENDING'))
  await rig.rpc('prRefresh', { ws: ws.id })
  const a = await rig.rpc('laterAdd', { tab: tab.id, text: 'CI is green', when: 'checks' })
  assert.deepEqual([a.when.until, a.when.pr, a.sent], ['checks', 17, undefined])
  await sleep(500)
  assert.deepEqual((await laters()).map((l: any) => [l.id, l.now]), [[a.id, 'checks running']])
  await rig.stop()
  pr(check('SUCCESS'))
  await rig.start()
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'claude back')
  await rig.rpc('prRefresh', { ws: ws.id })
  await until(async () => (await last()) === 'answer: CI is green', 'sent')
  assert.deepEqual(await laters(), [])
  assert.equal((await rig.rpc('laterAdd', { tab: tab.id, text: 'green already', when: 'checks' })).sent, true)
  // red as it's set: no news; the next push's: why it stays; Go on waiting, then green
  const seen = async (o: object, f: (pr: any) => boolean) => (pr(o), await until(async () => (await rig.rpc('prRefresh', { ws: ws.id }), f((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr)), 'its PR read'))
  await seen(check('FAILURE'), x => x.checks === 'fail')
  const b = await rig.rpc('laterAdd', { tab: tab.id, text: 'after a fix', when: 'checks' })
  assert.deepEqual([b.failed, b.sent], [undefined, undefined])
  await seen({ ...check('FAILURE'), headRefOid: 'h2' }, x => x.head === 'h2')
  const bad = async () => (await laters()).find((l: any) => l.id === b.id)?.failed
  await until(bad, 'kept')
  assert.equal(await bad(), "PR #17's checks failed")
  await rig.rpc('laterSet', { id: b.id, when: 'checks' })
  await seen({ ...check('SUCCESS'), headRefOid: 'h2' }, x => x.checks === 'pass')
  await until(async () => (await last()) === 'answer: after a fix', 'sent once green')
  // another workspace: at work, then done; from the CLI
  const { ws: other, tab: theirs } = await agent('api')
  await rig.rpc('hook', { tab: theirs.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  assert.match((await rig.cli('send', ws.id, '--when', `ws:${other.id}`, 'connect the endpoint')).out, new RegExp(`waits: sent once ${other.id} is done`))
  await sleep(500)
  assert.equal((await laters())[0].now, 'at work')
  await rig.rpc('hook', { tab: theirs.id, state: 'done', payload: { last_assistant_message: 'done' } })
  await until(async () => (await last()) === 'answer: connect the endpoint', 'sent once done')
  // nothing in its day: it asks, Send now goes
  const c = await rig.rpc('laterAdd', { tab: tab.id, text: 'rebase', when: 'merged' })
  const asks = await until(async () => (await laters()).find((l: any) => l.id === c.id && l.over), 'asks')
  assert.match(asks.failed, /^nothing in 0 hours: PR #17 to merge$/)
  await rig.rpc('laterSet', { id: c.id, at: Date.now() })
  await until(async () => (await last()) === 'answer: rebase', 'sent now')
  // closed without merging: never sent
  const d = await rig.rpc('laterAdd', { tab: tab.id, text: 'never', when: 'merged' })
  await seen({ state: 'CLOSED' }, x => x.state === 'CLOSED')
  await until(async () => (await laters()).find((l: any) => l.id === d.id)?.failed === 'PR #17 was closed without merging', 'why')
})

test('F92: laki send --at keeps a message for a time, --later lists it, --cancel takes it back; a past time, --steer beside it and an agent are refused', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'api-cache' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const cli = (args: string[]) => rig.cli(...args)
  const t0 = Date.now()
  const said = await cli(['send', ws.id, '--at', 'in 2h', 'Rebase on main'])
  const kept = (await rig.rpc('state')).laters
  assert.deepEqual(kept.map((l: any) => [l.tab, l.text]), [[tab.id, 'Rebase on main']])
  assert.ok(Math.abs(kept[0].at - t0 - 2 * 3600e3) < 60_000)
  assert.match(said.out, new RegExp(`^sends \\w{3}, \\w{3} \\d+, \\d\\d:\\d\\d to api-cache/.+ \\(${kept[0].id}\\)$`, 'm'))
  assert.match((await cli(['send', '--later'])).out, new RegExp(`^${kept[0].id}  .* api-cache/.+  Rebase on main$`, 'm'))
  assert.equal(JSON.parse((await cli(['send', '--later', '--json'])).out)[0].id, kept[0].id)
  for (const [args, why] of [[['--at', 'in 1h', '--steer', 'x'], /--at goes without/], [['--at', '2020-01-01 10:00', 'x'], /has passed/], [['--at', 'blue', 'x'], /At what time\?/], [['--at', 'in 1h', ' '], /nothing to send/]] as const) {
    const r = await cli(['send', ws.id, ...args])
    assert.equal(r.code, 1, args.join(' ')), assert.match(r.err, why)
  }
  assert.equal((await rig.rpc('state')).laters.length, 1)
  assert.match((await cli(['send', '--to', `${ws.id},nope`, '--at', 'in 1h', 'both'])).out, /^sends .*\nnope: not kept: /m)
  assert.equal((await cli(['send', '--cancel', kept[0].id])).out.trim(), 'cancelled')
  assert.deepEqual((await rig.rpc('state')).laters.map((l: any) => l.text), ['both'])
  await assert.rejects(rig.rpc('laterAdd', { target: ws.id, text: 'x', at: Date.now() + 1e6, from: { ws: ws.id, tab: tab.id } }), /agent/)
})

test('R369: a message for a time long gone (Laki was off) is kept and asks, not typed; Send now sends it once; a little late goes as ever', async t => {
  const rig = await fresh(t, { env: { LAKI_LATER_MS: '100', LAKI_LATER_LATE_MS: '3000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => rig.tab(ws.id), 'its agent')
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
  const laters = async () => ((await rig.rpc('state')).laters ?? []) as { id: string; failed?: string; over?: true }[]
  const l = await rig.rpc('laterAdd', { tab: tab.id, text: 'run the migration', at: Date.now() + 1500 })
  const soon = await rig.rpc('laterAdd', { tab: tab.id, text: 'a little late', at: Date.now() + 60_000 })
  await rig.stop()
  await sleep(5000) // past its time by more than LAKI_LATER_LATE_MS, with nobody to send it
  await rig.start()
  const kept = await until(async () => (await laters()).find(x => x.id === l.id && x.failed), 'kept')
  assert.match(kept!.failed!, /^0 min late: the Mac was asleep or Laki was off$/)
  assert.equal(kept!.over, true)
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude back')
  await sleep(500) // a few ticks: still not typed
  assert.doesNotMatch(await rig.screen(tab.id), /run the migration/)
  // Send now: once
  await rig.rpc('laterSet', { id: l.id, at: Date.now() })
  await until(async () => (await rig.tab(ws.id)).last === 'answer: run the migration', 'sent')
  assert.deepEqual((await laters()).map(x => x.id), [soon.id])
  // late by less than the limit: sent
  await rig.rpc('laterSet', { id: soon.id, at: Date.now() + 200 })
  await until(async () => (await rig.tab(ws.id)).last === 'answer: a little late', 'sent too')
  assert.deepEqual(await laters(), [])
})
