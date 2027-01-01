// Auto fallback (queue.ts fallback, settings.limitFallback): a tab at its plan limit goes on on the next account in your
// order; none left, it waits for the reset. A model the installed claude is too old for (accounts.ts modelRefused):
// kept from the API's error, said in words, out of the model list until an update.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { older, tooOld } from '../src/daemon/limits.ts'
import { fresh, until, sleep } from './helpers.ts'

const limit = (h: number) => ({ last_assistant_message: `You've hit your limit · resets in ${h} hours` })

test('auto fallback: at its plan limit a tab goes on on the next account in the order; with none left it waits', async t => {
  const rig = await fresh(t, { env: { LAKI_FALLBACK_MS: '200' } }) // the next account tried 0.2 s after the limit, not 1
  mkdirSync(join(rig.home, '.claude'))
  const work = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  const spare = await rig.rpc('accountAdd', { agent: 'claude', name: 'Spare' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.last === 'answer: hi' && x)(await rig.tab(ws.id)), 'its first turn') // over: its end would clear a limit
  const runs = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id)
  // off (no order): it waits for the reset, as before
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(2) })
  await sleep(600) // past that 0.2 s: it would have gone on
  assert.equal(runs().length, 1)
  assert.ok((await rig.tab(ws.id)).limit)
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: {} })

  await rig.rpc('settingsSet', { limitFallback: { claude: ['home', work.id, spare.id] } })
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(3) })
  await until(() => runs().length === 2, 'restarted on Work')
  assert.equal(runs()[1].env.CLAUDE_CONFIG_DIR, work.dir)
  assert.match(runs()[1].args.join(' '), new RegExp(`--resume ${tab.resumeId}`)) // the same chat
  const on = await until(async () => (x => x.last === 'answer: continue' && x)(await rig.tab(ws.id)), 'it went on')
  assert.deepEqual([on.limit, on.account, on.accountOwn], [undefined, work.id, undefined]) // Laki's move, not your pick (C29)
  // Work at its limit too (its reset at the default's time: another account's, so fresh): Spare; then Spare's: the
  // default and Work are still at theirs, so it waits
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(3) })
  await until(() => runs().length === 3, 'restarted on Spare')
  assert.equal(runs()[2].env.CLAUDE_CONFIG_DIR, spare.dir)
  await until(async () => (await rig.tab(ws.id)).last === 'answer: continue', 'it went on again')
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(5) })
  await sleep(600)
  assert.equal(runs().length, 3)
  assert.ok((await rig.tab(ws.id)).limit, 'it waits for the reset')
  // Reset the interface keeps the order (yours)
  await rig.rpc('uiReset', {})
  assert.deepEqual((await rig.rpc('state')).settings.limitFallback, { claude: ['home', work.id, spare.id] })
  // an account removed leaves the order
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: {} })
  await rig.rpc('accountRm', { id: work.id })
  assert.deepEqual((await rig.rpc('state')).settings.limitFallback, { claude: ['home', spare.id] })
})

test('auto fallback: with every account at its limit, it goes on on the first one to reset, not the last', async t => {
  const rig = await fresh(t, { env: { LAKI_FALLBACK_MS: '200' } }) // the next account tried 0.2 s after the limit, not 1
  mkdirSync(join(rig.home, '.claude'))
  const work = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.last === 'answer: hi' && x)(await rig.tab(ws.id)), 'its first turn')
  const runs = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id)
  await rig.rpc('settingsSet', { limitFallback: { claude: ['home', work.id] } })
  const t0 = Date.now()
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: { last_assistant_message: "You've hit your limit · resets in 5 seconds" } })
  await until(() => runs().length === 2, 'on Work')
  await until(async () => (await rig.tab(ws.id)).last === 'answer: continue', 'it went on')
  // Work's resets in 2 hours, the default's in seconds: it waits for the default's, then goes on there
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(2) })
  await sleep(600)
  if (Date.now() - t0 < 4500) assert.equal(runs().length, 2) // past 5 s, on a busy Mac, the default's has reset: nothing to wait for
  await until(() => runs().length === 3, 'back on the default as it reset')
  assert.equal(runs()[2].env.CLAUDE_CONFIG_DIR, runs()[0].env.CLAUDE_CONFIG_DIR)
  assert.equal((await rig.tab(ws.id)).account, 'home')
})

test('auto fallback: a paused account is skipped and keeps its place; a tab that cannot switch says why', async t => {
  const rig = await fresh(t, { env: { LAKI_FALLBACK_MS: '200' } })
  mkdirSync(join(rig.home, '.claude'))
  const work = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  const spare = await rig.rpc('accountAdd', { agent: 'claude', name: 'Spare' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.last === 'answer: hi' && x)(await rig.tab(ws.id)), 'its first turn')
  const runs = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id)
  // Work paused: Spare takes over, Work keeps its number
  await rig.rpc('settingsSet', { limitFallback: { claude: ['home', work.id, spare.id] }, limitFallbackPaused: [work.id] })
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(3) })
  await until(() => runs().length === 2, 'restarted on Spare')
  assert.equal(runs()[1].env.CLAUDE_CONFIG_DIR, spare.dir)
  await until(async () => (await rig.tab(ws.id)).last === 'answer: continue', 'it went on')
  // Spare at its limit, the default too, Work paused: it stays, and says so
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(4) })
  let v = await until(async () => (x => /doesn't switch/.test(x.last ?? '') && x)(await rig.tab(ws.id)), 'the reason')
  assert.match(v.last, /^At its plan limit on Spare until \d\d:\d\d, and it doesn't switch: Default is at its limit too \(it frees at \d\d:\d\d\)\.$/)
  // every other paused
  await rig.rpc('settingsSet', { limitFallbackPaused: [work.id, 'home'] })
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: {} })
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(5) })
  v = await until(async () => (x => /the others are paused/.test(x.last ?? '') && x)(await rig.tab(ws.id)), 'paused said')
  assert.equal(runs().length, 2)
  // only itself in the order
  await rig.rpc('settingsSet', { limitFallback: { claude: [spare.id] }, limitFallbackPaused: [] })
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: {} })
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(6) })
  await until(async () => /no other account in the fallback order/.test((await rig.tab(ws.id)).last ?? ''), 'none said')
  // a removed account leaves the paused list too
  await rig.rpc('settingsSet', { limitFallbackPaused: [work.id] })
  await rig.rpc('accountRm', { id: work.id })
  assert.deepEqual((await rig.rpc('state')).settings.limitFallbackPaused, [])
})

test('R379: an account set to Never switch: its chats stay at a limit and say why, none is moved there, the agents they start stay on it; without the mark as before', async t => {
  const rig = await fresh(t, { env: { LAKI_FALLBACK_MS: '200' } })
  mkdirSync(join(rig.home, '.claude'))
  const client = await rig.rpc('accountAdd', { agent: 'claude', name: 'Client' })
  const spare = await rig.rpc('accountAdd', { agent: 'claude', name: 'Spare' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { accountUse: { claude: client.id }, limitFallback: { claude: [client.id, 'home', spare.id] }, neverSwitch: [client.id, 'claude:home'] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.last === 'answer: hi' && x)(await rig.tab(ws.id)), 'its first turn')
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(3) })
  await until(async () => /^At its plan limit on Client.*doesn't switch: it is set to Never switch/.test((await rig.tab(ws.id)).last ?? ''), 'it stays')
  // the default account is another's now: the agents it starts stay on Client; yours don't
  await rig.rpc('settingsSet', { accountUse: { claude: spare.id } })
  const caller = { ws: ws.id, tab: tab.id }
  assert.equal((await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', caller })).account, client.id)
  const w2 = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'help', caller })
  assert.equal((await until(() => rig.tab(w2.id), "its worker's tab")).account, client.id)
  assert.equal((await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).account, spare.id)
  // Spare at its limit: the default sign-in and Client are both marked, so there's nowhere to go
  const w3 = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hey' })
  const t3 = await until(async () => (x => x?.last === 'answer: hey' && x)(await rig.tab(w3.id)), 'a turn on Spare')
  await rig.rpc('hook', { tab: t3.id, state: 'failed', payload: limit(4) })
  await until(async () => /the others are set to Never switch/.test((await rig.tab(w3.id)).last ?? ''), 'no target')
  // the mark off: it goes on, at once; Codex's default sign-in marked is not Claude's
  await rig.rpc('settingsSet', { neverSwitch: [client.id, 'codex:home'] })
  await until(async () => (await rig.tab(w3.id)).account === 'home', 'moved to the default sign-in')
  // by hand it moves as before
  await rig.rpc('tabAccount', { tab: tab.id, account: spare.id })
  assert.equal((await rig.tab(ws.id)).account, spare.id)
  await assert.rejects(rig.rpc('settingsSet', { neverSwitch: [], from: caller }), /an agent can't change that setting/)
})

test('auto fallback: Resume moves a tab already stuck because the others were paused', async t => {
  const rig = await fresh(t, { env: { LAKI_FALLBACK_MS: '200' } })
  mkdirSync(join(rig.home, '.claude'))
  const work = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.last === 'answer: hi' && x)(await rig.tab(ws.id)), 'its first turn')
  const runs = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id)
  await rig.rpc('settingsSet', { limitFallback: { claude: ['home', work.id] }, limitFallbackPaused: [work.id] })
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: limit(3) })
  await until(async () => /the other is paused/.test((await rig.tab(ws.id)).last ?? ''), 'paused said')
  // Resume: on now, not at the reset hours later
  await rig.rpc('settingsSet', { limitFallbackPaused: [] })
  await until(() => runs().length === 2, 'restarted on Work')
  assert.equal(runs()[1].env.CLAUDE_CONFIG_DIR, work.dir)
})

test("a model too new for the installed claude: the API's error kept and said, the model out of the list until an update", async t => {
  // the words: the version it needs (the higher), the one it has, the model it names
  assert.deepEqual(tooOld('API Error: 400 {"error":{"error_code":"claude_code_version_too_old","message":"claude-opus-9-1 needs Claude Code 2.1.280 or newer; this is 2.1.99"}}'), { need: '2.1.280', have: '2.1.99', model: 'claude-opus-9-1' })
  assert.equal(tooOld('API Error: 400 invalid model'), undefined)
  assert.deepEqual([older('2.1.99', '2.1.280'), older('2.1.280', '2.1.280'), older('2.2.0', '2.1.999')], [true, false, false])

  const rig = await fresh(t, { env: { LAKI_MODELS_RETRY_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', model: 'claude-opus-9-1' })
  const tab = await until(async () => (x => x?.last === 'answer: hi' && x)(await rig.tab(ws.id)), 'its first turn')
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: { last_assistant_message: 'API Error: 400', error: '{"error_code":"claude_code_version_too_old","message":"requires Claude Code 2.1.280 or newer"}' } })
  const tv = await rig.tab(ws.id)
  assert.equal(tv.last, "This Claude Code can't run claude-opus-9-1: it needs 2.1.280 or newer. Update it (claude update), or pick another model.")
  let v = await until(async () => (x => x.claudeHas && x)(await rig.rpc('state')), 'its version known')
  assert.deepEqual([v.modelNeeds, v.claudeHas], [{ 'claude-opus-9-1': '2.1.280' }, '2.1.200']) // the fake's
  // updated: it goes once the version is looked at again
  writeFileSync(join(rig.home, 'claude-version'), '2.1.300')
  await sleep(400) // past the 0.3 s before the version is looked at again
  await rig.rpc('agentModels', { agent: 'claude' })
  v = await until(async () => (x => !x.modelNeeds && x)(await rig.rpc('state')), 'dropped after the update')
  assert.equal(v.claudeHas, undefined) // the view says it only with a model to warn about
  // Update Claude Code (A9's agentUpdate): its own update in a script tab of "update agents"; not an agent's to do
  await assert.rejects(rig.rpc('agentUpdate', { agent: 'claude', from: { tab: tab.id } }), /update an agent's CLI/)
  const up = await rig.rpc('agentUpdate', { agent: 'claude' })
  assert.equal(up.cmd, 'claude update')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === up.ws).name, 'update agents')
})
