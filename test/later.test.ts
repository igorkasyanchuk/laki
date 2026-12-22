// Send later (later.ts): kept by the daemon, sent with no window connected, a closed tab's kept as failed, a pending one
// kept through a restart; an agent can't add one
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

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
