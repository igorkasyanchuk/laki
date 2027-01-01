// S116: with Hide secrets on, a secret-looking variable of the daemon's own environment: not in an agent's tab nor in a
// shell an agent opened, there once the user lets it through for the project, always in the user's own shell; what Laki
// hands an agent (laki screen) has •••• for its value, and nothing of Laki's writes it down
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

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
  const own = async (o: object) => (w => rig.tab(w.id, 'shell'))(await rig.rpc('quickNew', { kind: 'shells', ...o })) as Promise<{ id: string }>
  assert.equal(await asks((await own({ from })).id), '', 'nor in a Terminal it opened')
  assert.equal(await asks((await own({})).id), value, 'a Terminal of yours: as before')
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

test("S116: masked too in a failed setup script's last lines, as a bot and the agent that started the workspace hear them", async t => {
  const value = ['fake', 'secret', 'of', 'tests'].join('-')
  const or = await openrouter(t, [], () => reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { FAKE_DEPLOY_TOKEN: value, LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['fake', 'key'].join('-') })
  await rig.rpc('settingsSet', { hideSecrets: true, bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { setup: 'echo "setup has $FAKE_DEPLOY_TOKEN"; exit 3' } })
  const bot = await rig.rpc('botAdd', { name: 'Lead' })
  const lead = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lead', noSetup: true })
  const its = await until(() => rig.tab(lead.id), 'its agent')
  await until(async () => (await rig.screen(its.id)).includes('> '), 'its prompt')
  await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'worker', caller: { ws: lead.id, tab: its.id } })
  await until(async () => /setup has/.test(await rig.screen(its.id)), 'the agent told', 30000)
  assert.match(await rig.screen(its.id), /setup has ••••/)
  await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart', bot: bot.id, botKey: BOT_KEY })
  const heard = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.filter((m: any) => m.laki).map((m: any) => m.text).join('\n') as string
  await until(async () => /setup has/.test(await heard()), 'woken by the failed setup', 30000)
  assert.match(await heard(), /setup has ••••/)
  assert.ok(!JSON.stringify(or.hits.map(h => h.body)).includes(value), "never the bot's model's")
})

test("S116: masked too in what an agent reads of a workflow run: a call the daemon knows by its tab's token alone; yours as before", async t => {
  const value = ['fake', 'secret', 'of', 'tests'].join('-')
  const rig = await fresh(t, { env: { FAKE_DEPLOY_TOKEN: value } })
  await rig.rpc('settingsSet', { hideSecrets: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'say', text: '# say\nruns in: main\n\n## start\nnext: say\n\n## say\nrun: echo "flow has $FAKE_DEPLOY_TOKEN"\nok: e\nfail: e\n\n## e\nend: success\n' })
  const run = await rig.rpc('flowStart', { workflow: 'say', project: p.id, task: 'go' })
  const shown = async () => JSON.stringify(JSON.parse((await rig.cli('flow', 'show', run.id, '--json')).out).vars)
  await until(async () => (await shown()).includes('flow has'), 'its output')
  assert.match(await shown(), new RegExp(`flow has ${value}`), 'you see it')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await until(async () => (await rig.screen(tab.id)).includes('> '), 'its prompt')
  const said = join(rig.home, 'tab-token')
  await rig.rpc('send', { target: tab.id, text: `run cat "$LAKI_TAB_TOKEN_FILE" > ${said}` })
  const token = (await until(() => existsSync(said) && readFileSync(said, 'utf8').trim(), 'its token', 60000)) as string
  Object.assign(rig.env, { LAKI_WORKSPACE: ws.id, LAKI_TAB: tab.id, LAKI_TAB_TOKEN: token })
  assert.match(await shown(), /flow has ••••/, 'its agent does not')
})
