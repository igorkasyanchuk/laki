// A2: an agent signed out mid-turn: the band, Sign in (its own login in a terminal tab), the message sent once it's in;
// a sign-in done elsewhere noticed. C6: Cursor, a ready-made ACP profile: its models and effort before the first
// message, set over ACP; signed out until cursor-agent login; its chat loaded after a restart (test/fakes/cursor-agent)
import assert from 'node:assert/strict'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { signedOutIn } from '../src/daemon/signin.ts'
import { BOT_KEY, connect, fresh, openrouter, reply, seen, until, sleep } from './helpers.ts'

test('A2: the words that mean signed out (claude, codex), and ones that don\'t', () => {
  for (const s of ['Not logged in · Please run /login', 'Invalid API key · Please run /login', 'OAuth token has expired. Please obtain a new token or refresh your existing token.', 'API Error: 401 {"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}', 'ChatGPT account ID not available, please re-run codex login', 'OAuth refresh token was rejected: sign in again'])
    assert.ok(signedOutIn(s), s)
  for (const s of ['API Error: 529 Overloaded', "You've hit your usage limit. Try again in 2 hours.", 'Added a login page with a form', 'Done: tests pass'])
    assert.ok(!signedOutIn(s), s)
  // a turn that didn't fail: only claude's own lines
  assert.ok(signedOutIn('Not logged in · Please run /login', true))
  assert.ok(!signedOutIn('You will need to sign in again after the token rotates', true))
})

test('A2: signed out: the band keeps the message; Sign in runs claude auth login in a terminal tab, then the message goes; a sign-in elsewhere is noticed too', async t => {
  const rig = await fresh(t, { env: { LAKI_SIGNIN_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await connect(rig)
  t.after(() => app.close())
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'auth' })
  const tab = (await until(() => rig.tab(ws.id))).id
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'its prompt')
  await rig.rpc('send', { target: tab, text: 'needlogin fix the header' })
  const out = await until(async () => (await rig.tab(ws.id)).signedOut, 'signed out')
  assert.deepEqual([out.agent, out.step, out.waiting], ['Claude Code', 'out', true])
  assert.equal((await rig.tab(ws.id)).failed, undefined, 'not an API error: no Continue')
  const told = await seen(app, (e: any) => e.ev === 'turn' && e.tab === tab && e.kind === 'signedout', 'told as signed out')
  assert.match(told.text, /^Signed out: sign in to Claude Code/)

  // Sign in: its own login in the "sign in" Terminals workspace; it ends well: restarted, its message sent again
  const r = await rig.rpc('signIn', { tab, act: 'open' })
  assert.equal(r.cmd, 'claude auth login')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === r.ws).name, 'sign in')
  await until(async () => (await rig.tab(ws.id)).signedOut?.step === 'in', 'signed in')
  await until(async () => /needlogin fix the header/.test(await rig.rpc('screen', { target: tab })) && (await rig.tab(ws.id)).status === 'idle' && !(await rig.tab(ws.id)).failed, 'its message, sent again, answered')
  await assert.rejects(rig.rpc('signIn', { tab, act: 'open', from: { ws: ws.id, tab } }), /signing an agent in is yours/)

  // signed out again; a login in another terminal (its Keychain item written): every waiting tab goes on
  rmSync(join(rig.home, 'keychain'))
  await until(async () => !(await rig.tab(ws.id)).signedOut, 'the band gone')
  await rig.rpc('send', { target: tab, text: 'needlogin once more' })
  await until(async () => (await rig.tab(ws.id)).signedOut?.step === 'out', 'signed out again')
  await sleep(400) // its credentials (none) read first
  writeFileSync(join(rig.home, 'keychain'), JSON.stringify({ claudeAiOauth: { accessToken: 'fake-elsewhere' } }))
  await until(async () => (await rig.tab(ws.id)).signedOut?.step === 'in', 'noticed')
  await until(async () => !(await rig.tab(ws.id)).signedOut && (await rig.tab(ws.id)).status === 'idle', 'sent, answered')
  // Dismiss drops the band
  rmSync(join(rig.home, 'keychain'))
  await until(async () => !(await rig.tab(ws.id)).signedOut, 'gone')
  await rig.rpc('send', { target: tab, text: 'needlogin and again' })
  await until(async () => (await rig.tab(ws.id)).signedOut?.step === 'out', 'out')
  await rig.rpc('signIn', { tab, act: 'dismiss' })
  assert.equal((await rig.tab(ws.id)).signedOut, undefined)
  // R379: Never switch: with Auto fallback on it stays where it is, with the band and why; without the mark it goes on
  const other = await rig.rpc('accountAdd', { agent: 'claude', name: 'Other' })
  await rig.rpc('settingsSet', { limitFallback: { claude: ['home', other.id] }, neverSwitch: ['claude:home'] })
  await rig.rpc('send', { target: tab, text: 'needlogin stay here' })
  await until(async () => (await rig.tab(ws.id)).signedOut?.step === 'out', 'the band')
  assert.match((await rig.tab(ws.id)).last, /^Signed out on Default, and it doesn't switch: it is set to Never switch/)
  assert.equal((await rig.tab(ws.id)).account, 'home')
  await rig.rpc('signIn', { tab, act: 'dismiss' })
  await rig.rpc('settingsSet', { neverSwitch: [] })
  await rig.rpc('send', { target: tab, text: 'needlogin go on' })
  await until(async () => (await rig.tab(ws.id)).account === other.id, 'on the other account')
})

test('C6: Cursor over ACP: a profile of its own (cursor-agent acp; the cursor agent is the ready-made one now), its models and effort before the first message, Sign in, its chat loaded after a restart', async t => {
  const rig = await fresh(t, { env: { LAKI_SIGNIN_MS: '300', LAKI_MODELS_RETRY_MS: '200' } })
  const log = join(rig.data, 'acp.log')
  const got = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [])
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // on PATH: the cursor agent (cursor-agent in its terminal) from the start; its ACP profile, one you add
  const cur = (await rig.rpc('state')).presets.find((x: any) => x.name === 'cursor')
  assert.deepEqual(cur, { name: 'cursor', agent: 'cursor' })
  await rig.rpc('settingsSet', { presets: [...(await rig.rpc('state')).presets, { name: 'cursor-acp', agent: 'command', cmd: 'cursor-agent acp', acp: true, env: { FAKE_ACP_LOG: log } }] })

  // its models before the first message: its configOptions' model select, thought_level's efforts each
  const models = await rig.rpc('agentModels', { agent: 'acp', preset: 'cursor-acp' })
  assert.deepEqual(models, [], 'signed out: none said (asked again later)')

  // signed out: the band, the prompt kept; Sign in runs cursor-agent login, then the tab starts again and sends it
  const ws2 = await rig.rpc('wsNew', { project: p.id, preset: 'cursor-acp', prompt: 'add a footer', model: 'composer-2' })
  const tab = (await until(() => rig.tab(ws2.id))).id
  assert.equal((await rig.tab(ws2.id)).preset, 'acp')
  const out = await until(async () => (await rig.tab(ws2.id)).signedOut, 'signed out')
  assert.deepEqual([out.agent, out.step, out.waiting], ['Cursor', 'out', true])
  const r = await rig.rpc('signIn', { tab, act: 'open' })
  assert.equal(r.cmd, 'cursor-agent login')
  await until(async () => (await rig.rpc('chatRead', { tab })).said?.some((s: any) => s.who === 'agent' && s.text === 'cursor composer-2/medium: add a footer'), 'its message answered on its model')
  assert.ok(got().some(m => m.method === 'session/set_config_option' && m.params.configId === 'model' && m.params.value === 'composer-2'), 'the model set over ACP')

  // now signed in: the models and efforts it says
  const said = await until(async () => (l => (l.length ? l : undefined))(await rig.rpc('agentModels', { agent: 'acp', preset: 'cursor-acp' }).catch(() => [])), 'its models', 15000)
  assert.deepEqual(said.map((m: any) => [m.id, m.name, m.efforts, !!m.def]), [['auto', 'Auto', ['low', 'medium', 'high'], true], ['composer-2', 'Composer 2', ['low', 'medium', 'high'], false], ['gpt-5', 'GPT-5', ['low', 'medium', 'high'], false]])
  // an effort it said: taken, set over ACP at the start
  const ws3 = await rig.rpc('wsNew', { project: p.id, preset: 'cursor-acp', prompt: 'hello', model: 'gpt-5', effort: 'high' })
  const tab3 = (await until(() => rig.tab(ws3.id))).id
  await until(async () => (await rig.rpc('chatRead', { tab: tab3 })).said?.some((s: any) => s.text === 'cursor gpt-5/high: hello'), 'on gpt-5, high')

  // a restart (Enter on the ended tab after a stop; the daemon's is the same start): its chat loads, not a new one
  const sid = (await rig.rpc('state')).tabs.find((x: any) => x.id === tab3).resumeId
  assert.match(sid, /^cur-/)
  await rig.rpc('tabSleep', { tab: tab3 })
  await rig.rpc('tabWake', { tab: tab3 })
  await until(() => got().some(m => m.method === 'session/load' && m.params.sessionId === sid), 'session/load')
  const chat = await until(async () => (c => (c.said?.length >= 2 ? c : undefined))(await rig.rpc('chatRead', { tab: tab3 })), 'the chat replayed')
  assert.deepEqual(chat.said.slice(0, 2).map((s: any) => [s.who, s.text]), [['you', 'hello'], ['agent', 'cursor gpt-5/high: hello']])
  await rig.rpc('send', { target: tab3, text: 'more' })
  await until(async () => (await rig.rpc('chatRead', { tab: tab3 })).said?.some((s: any) => s.text === 'cursor gpt-5/high: more'), 'the same chat goes on')
  // a message of two lines: one prompt (pasted), not two
  await rig.rpc('send', { target: tab3, text: 'two\nlines' })
  await until(async () => (await rig.rpc('chatRead', { tab: tab3 })).said?.some((s: any) => s.text === 'cursor gpt-5/high: two\nlines'), 'one prompt')
})

test('C50: a signed-out helper: its bot and its lead hear that once, with who can fix it, over a restart; signed in: it goes on; a plain failure reads as before', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Seen.' }))
  const rig = await fresh(t, { env: { LAKI_SIGNIN_MS: '300', LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Boss', projects: [p.id] })
  const as = { bot: bot.id, botKey: BOT_KEY }
  const lakis = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.filter((m: any) => m.laki).map((m: any) => m.text as string).join('\n')
  const up = async (name: string, more: object) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, ...more })
    const tab = (await until(() => rig.tab(ws.id), name)).id as string
    await until(async () => (await rig.tab(ws.id)).status === 'idle', `${name} up`)
    return { ws: ws.id as string, tab }
  }
  const words = /is signed out[^]*only the user can sign in: wait, its message goes by itself after that; don't start another worker on its task/
  const lead = await up('lead', {})
  const worker = await up('worker', { caller: { ws: lead.ws, tab: lead.tab } })
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === worker.ws).fromTab, lead.tab)
  await rig.rpc('send', { target: worker.tab, text: 'needlogin fix the header', mode: 'queue', ...as })
  await until(async () => words.test(await lakis()), 'its bot told')
  const said = await lakis()
  assert.doesNotMatch(said, /stopped on an error/)
  const screen = async () => (await rig.screen(lead.tab)).replace(/\s+/g, ' ')
  await until(async () => /your worker worker \([^)]*\) stopped: Claude is signed out\. Next: only the user can sign in/.test(await screen()), 'its lead told')
  assert.equal((await rig.tab(worker.ws)).stuck.kind, 'signedout')
  const its = (await rig.rpc('botWorkspaces', as)).find((w: any) => w.id === worker.ws)
  assert.equal(its.tabs[0].signedOut, true)
  // signed in: it goes on, said once
  await rig.rpc('signIn', { tab: worker.tab, act: 'open' })
  await until(async () => /is signed in again: it goes on with its message/.test(await lakis()), 'told that it goes on')
  await until(async () => /claude ended its turn/.test(await lakis()), 'its answer')
  assert.equal((await lakis()).split('is signed out').length, 2, 'once')
  // an ordinary failure
  await rig.rpc('send', { target: worker.tab, text: 'hush: x', mode: 'queue', ...as })
  await rig.rpc('hook', { tab: worker.tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: worker.tab, state: 'failed', payload: { hook_event_name: 'StopFailure', error: 'invalid_request', last_assistant_message: 'API Error: 400' } })
  await until(async () => /stopped on an error/.test(await lakis()), 'as before')
  // out again, then a restart: nobody hears it twice
  rmSync(join(rig.home, 'keychain'))
  await rig.rpc('send', { target: worker.tab, text: 'needlogin again', mode: 'queue', ...as })
  const outs = async () => (await lakis()).split('is signed out:').length - 1
  await until(async () => (await outs()) === 2, 'told of the next one')
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped') // its lock goes with it
  await rig.start()
  await sleep(1200)
  assert.equal(await outs(), 2, 'once, over a restart')
})
