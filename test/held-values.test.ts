// S116: with Hide secrets on, a secret-looking variable of the daemon's own environment: not in an agent's tab nor in a
// shell an agent opened, there once the user lets it through for the project, always in the user's own shell; what Laki
// hands an agent (laki screen) has •••• for its value, and nothing of Laki's writes it down
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test("S116: a held variable: agents' tabs, the shells they open, a project's Let through, the value masked in an agent's screen", async t => {
  const value = ['fake', 'secret', 'of', 'tests'].join('-')
  const rig = await fresh(t, { env: { FAKE_DEPLOY_TOKEN: value } })
  await rig.rpc('settingsSet', { hideSecrets: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' })
  const agent = await until(() => rig.tab(ws.id), 'its agent')
  const from = { ws: ws.id, tab: agent.id }
  const screen = (id: string, o: object = {}) => rig.rpc('screen', { target: id, lines: 60, ...o }) as Promise<string>
  // a shell's own word of it: set or not, and the value
  const asks = async (tab: string) => {
    await rig.rpc('input', { tab, data: 'echo "is=[$FAKE_DEPLOY_TOKEN]"\r' })
    const said = async () => /is=\[([^$\]]*)\]/.exec(await screen(tab))
    await until(async () => !!(await said()), 'its answer')
    return (await said())![1]
  }
  const its = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell', name: 'its', caller: from })
  assert.equal((await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === its.id).openedBy, 'claude')
  assert.equal(await asks(its.id), '', "a shell the agent opened: it isn't there")
  const mine = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell', name: 'mine' })
  assert.equal(await asks(mine.id), value, 'yours: as before')
  assert.match(await screen(mine.id), new RegExp(value), 'you see it')
  const seen = await screen(mine.id, { from })
  assert.match(seen, /is=\[••••\]/, 'an agent reads that screen masked')
  assert.ok(!seen.includes(value))
  await until(async () => (await screen(agent.id)).includes('> '), "the agent's prompt")
  await rig.rpc('send', { target: agent.id, text: 'run echo "got=[$FAKE_DEPLOY_TOKEN]"' })
  await until(async () => (await screen(agent.id)).includes('got=[]'), "not in the agent's tab either")
  // let through by the user alone
  await assert.rejects(rig.rpc('projectSet', { id: p.id, envAllow: ['FAKE_DEPLOY_TOKEN'], from }), /let secret-looking variables through to a project/)
  assert.deepEqual((await rig.rpc('projectSet', { id: p.id, envAllow: ['FAKE_DEPLOY_TOKEN', 'not a name'] })).envAllow, ['FAKE_DEPLOY_TOKEN'])
  assert.ok(!(await rig.rpc('agentContext', { agent: 'claude', project: p.id })).held.includes('FAKE_DEPLOY_TOKEN'), 'What it sees says so')
  const after = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell', name: 'after', caller: from })
  assert.equal(await asks(after.id), value)
  assert.match(await screen(after.id, { from }), /is=\[••••\]/, 'still masked in what Laki hands it')
  assert.ok(!readFileSync(join(rig.data, 'state.json'), 'utf8').includes(value), 'state.json has no value')
  assert.ok(!String(rig.out).includes(value), 'nor the daemon’s log')
})
