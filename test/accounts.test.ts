// Accounts (daemon/accounts.ts): claude's and codex's other sign-ins, each a folder with the agent's own settings and
// chats linked in; a tab keeps its account; Restart on another account; a profile's account, model and effort; limits
// per account; sign in; remove.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { movedLine } from '../src/renderer/src/accountMove.ts'
import { accountStays } from '../src/shared/accountMove.ts'
import { until, shared, sleep, fresh } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const service = (d: string) => `Claude Code-credentials-${createHash('sha256').update(d).digest('hex').slice(0, 8)}`

test('accounts: shared folder, a tab keeps its account, restart on another, profiles, who signs in, sign in, remove', async t => {
  const rig = await world(t)
  mkdirSync(join(rig.home, '.claude'))
  writeFileSync(join(rig.home, '.claude', 'settings.json'), '{}')
  const a = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  await assert.rejects(rig.rpc('accountAdd', { agent: 'gemini' }), /claude or codex/)
  // its folder in the data dir: the agent's own chats (made there) and settings linked, what isn't there not
  assert.equal(a.dir, join(rig.data, 'accounts', `claude-${a.id}`))
  assert.equal(readlinkSync(join(a.dir, 'projects')), join(rig.home, '.claude', 'projects'))
  assert.ok(existsSync(join(rig.home, '.claude', 'projects')))
  assert.equal(readlinkSync(join(a.dir, 'settings.json')), join(rig.home, '.claude', 'settings.json'))
  assert.ok(!existsSync(join(a.dir, 'CLAUDE.md')))
  assert.deepEqual(JSON.parse(readFileSync(join(a.dir, '.claude.json'), 'utf8')), { hasCompletedOnboarding: true }) // no intro at its first start
  // settingsSet never takes accounts (an import's folders): Laki's own methods do
  await rig.rpc('settingsSet', { accounts: [{ id: 'x', agent: 'claude', name: 'X', dir: '/tmp' }] })
  assert.deepEqual((await rig.rpc('state')).settings.accounts.map((x: any) => x.id), [a.id])

  // a profile on it, with a model and an effort: its tabs start in its folder with those flags
  await rig.rpc('settingsSet', { presets: [{ name: 'claude', agent: 'claude' }, { name: 'work', agent: 'claude', account: a.id, model: 'opus', effort: 'high' }] })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'work', prompt: 'hi' })
  const tab = await rig.tab(ws.id)
  const runs = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id)
  await until(async () => (await rig.tab(ws.id)).resumeId, 'started')
  assert.equal(runs()[0].env.CLAUDE_CONFIG_DIR, a.dir)
  assert.match(runs()[0].args.join(' '), /--model opus --effort high/)
  assert.equal((await rig.tab(ws.id)).account, a.id)
  // the plain profile: the agent's default, its own (no env); then Work as the default
  const plain = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await rig.rpc('settingsSet', { accountUse: { claude: a.id } })
  const later = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await until(() => [plain.id, later.id].every(id => rig.fakeLog().some(l => l.tab === id)), 'both started') // under load either may come first
  assert.equal(rig.fakeLog().find(l => l.tab === plain.id).env.CLAUDE_CONFIG_DIR, undefined)
  assert.equal(rig.fakeLog().find(l => l.tab === later.id).env.CLAUDE_CONFIG_DIR, a.dir)
  await rig.rpc('settingsSet', { accountUse: {} })

  // Restart on another account: the same chat, now on the agent's own sign-in; one it doesn't have is refused
  const chat = (await rig.tab(ws.id)).resumeId
  await assert.rejects(rig.rpc('tabAccount', { tab: tab.id, account: 'nope' }), /no claude account nope/)
  await assert.rejects(rig.rpc('tabAccount', { tab: plain.id.replace(/./g, 'z'), account: 'home' }))
  // an agent moves no tab to another account and picks none for new tabs or Auto fallback: the user's
  await assert.rejects(rig.rpc('tabAccount', { tab: tab.id, account: 'home', from: { tab: tab.id } }), /move a tab to another/)
  await assert.rejects(rig.rpc('accountRm', { id: a.id, from: { tab: tab.id } }), /remove one of the user's accounts/)
  for (const k of ['accountUse', 'limitFallback']) await assert.rejects(rig.rpc('settingsSet', { [k]: { claude: [a.id] }, from: { tab: tab.id } }), /change that setting/)
  await assert.rejects(rig.rpc('settingsSet', { mcpApps: false, from: { tab: tab.id } }), /change that setting/)
  await rig.rpc('tabAccount', { tab: tab.id, account: 'home' })
  await until(() => runs().length === 2, 'restarted')
  assert.equal(runs()[1].env.CLAUDE_CONFIG_DIR, undefined)
  assert.match(runs()[1].args.join(' '), new RegExp(`--resume ${chat}`))

  // who each signs in as: Work's Keychain item (its folder's name) and its .claude.json; the default marked
  let views = await rig.rpc('accounts')
  assert.deepEqual(views.map((v: any) => [v.agent, v.id, v.name, v.signedIn, v.default]), [
    ['claude', 'home', 'Default', false, true],
    ['claude', a.id, 'Work', false, false],
    ['codex', 'home', 'Default', false, true],
  ])
  // the limits: one row per account, the default marked (asked before Work has a token: no server is asked)
  const u = await rig.rpc('usage')
  assert.deepEqual(u.filter((x: any) => x.agent === 'claude').map((x: any) => [x.account, x.name, x.default]), [['home', 'Default', true], [a.id, 'Work', false]])

  writeFileSync(join(rig.home, `keychain-${service(a.dir)}`), JSON.stringify({ claudeAiOauth: { accessToken: 'w', subscriptionType: 'max' } }))
  writeFileSync(join(a.dir, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: 'work@example.com' } }))
  await rig.rpc('accountSet', { id: a.id, name: 'Day job' })
  views = await rig.rpc('accounts')
  assert.deepEqual(views[1], { id: a.id, agent: 'claude', name: 'Day job', dir: a.dir, color: 'red', email: 'work@example.com', plan: 'max', signedIn: true, default: false, ...(process.platform === 'darwin' && { boxToken: false, boxSign: 'needed' }) }) // #9: its color picked as it was added, kept
  // #9: its badge on tabs: letters and a color, yours (checked), '' back to picked
  await rig.rpc('accountSet', { id: a.id, letters: 'dj', color: 'teal' })
  assert.deepEqual((x => [x.letters, x.color])((await rig.rpc('accounts'))[1]), ['DJ', 'teal'])
  await assert.rejects(rig.rpc('accountSet', { id: a.id, letters: 'abc' }), /one or two letters/)
  await assert.rejects(rig.rpc('accountSet', { id: a.id, color: 'mauve' }), /color: one of red/)
  await rig.rpc('accountSet', { id: a.id, letters: '', color: '' })
  assert.deepEqual((await rig.rpc('accounts'))[1], (({ color, ...v }) => v)(views[1]), 'picked again (accountMark), none kept')
  // sign in: a new terminal with the agent's login typed and run in the account's folder
  const sw = await rig.rpc('accountLogin', { id: a.id, agent: 'claude' })
  assert.equal(sw.name, 'sign in: Day job')
  await until(() => rig.fakeLog().some(l => l.bin === 'claude' && l.args.join(' ') === 'auth login' && l.env.CLAUDE_CONFIG_DIR === a.dir), 'claude auth login run')

  // remove: refused while a session runs on it; then gone from the list, the profile and its folder (the links only),
  // and its Keychain item
  await assert.rejects(rig.rpc('accountRm', { id: a.id }), /runs on Day job/)
  await rig.rpc('tabClose', { id: later.id })
  await rig.rpc('accountRm', { id: a.id })
  assert.ok(!existsSync(a.dir))
  assert.ok(existsSync(join(rig.home, '.claude', 'settings.json')))
  await until(() => !existsSync(join(rig.home, `keychain-${service(a.dir)}`)), 'its Keychain item deleted')
  const s = (await rig.rpc('state')).settings
  assert.deepEqual(s.accounts, [])
  assert.equal(s.presets[1].account, undefined)
})

test("accounts: codex's in CODEX_HOME with its config and chats linked, who from auth.json", async t => {
  const rig = await world(t)
  mkdirSync(join(rig.home, '.codex'))
  writeFileSync(join(rig.home, '.codex', 'config.toml'), 'model = "x"\n')
  mkdirSync(join(rig.home, '.codex', 'sessions'))
  const a = await rig.rpc('accountAdd', { agent: 'codex', name: 'Team' })
  assert.equal(readlinkSync(join(a.dir, 'sessions')), join(rig.home, '.codex', 'sessions'))
  assert.equal(readlinkSync(join(a.dir, 'config.toml')), join(rig.home, '.codex', 'config.toml'))
  assert.ok(!existsSync(join(rig.home, '.codex', 'prompts'))) // ~/.codex is never written: only what's there is linked
  // signed in: its id_token says who and which plan
  const jwt = `x.${Buffer.from(JSON.stringify({ email: 'team@example.com', 'https://api.openai.com/auth': { chatgpt_plan_type: 'team' } })).toString('base64url')}.y`
  writeFileSync(join(a.dir, 'auth.json'), JSON.stringify({ tokens: { access_token: 't', id_token: jwt } }))
  const v = (await rig.rpc('accounts')).find((x: any) => x.id === a.id)
  assert.deepEqual([v.email, v.plan, v.signedIn], ['team@example.com', 'team', true])
  // the default for new sessions: a codex tab starts there
  await rig.rpc('settingsSet', { accountUse: { codex: a.id } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex' })
  await until(() => rig.fakeLog().some(l => l.bin === 'codex'), 'codex started')
  assert.equal(rig.fakeLog().find(l => l.bin === 'codex').env.CODEX_HOME, a.dir)
  assert.equal((await rig.tab(ws.id)).account, a.id)
})

// S50: signed in for tabs isn't signed in for the sandbox a consult and a bot run in: the view says needed, set or env,
// never the token
test("a claude account's sandbox sign-in: needed, set with a setup-token, its key in the env; Test asks claude once; the token nowhere in a view", { skip: process.platform !== 'darwin' && "a Mac's Keychain" }, async t => {
  const rig = await fresh(t, { env: { ANTHROPIC_API_KEY: '' } })
  const home = async () => (await rig.rpc('accounts')).find((a: any) => a.agent === 'claude' && a.id === 'home')
  assert.deepEqual([(await home()).boxSign, (await home()).boxToken], ['needed', false])
  await assert.rejects(rig.rpc('accountTokenTest', { account: 'home' }), /Add a setup-token/)
  const token = 'sk-ant-fake-token-for-tests-only'
  await rig.rpc('accountToken', { account: 'home', token })
  assert.deepEqual([(await home()).boxSign, (await home()).boxToken], ['set', true])
  for (const x of [await rig.rpc('accounts'), await rig.rpc('state')]) assert.ok(!JSON.stringify(x).includes(token))
  assert.equal((await rig.rpc('accountTokenTest', { account: 'home' })).ok, true)
  await assert.rejects(rig.rpc('accountTokenTest', { account: 'nobody' }), /no claude account nobody/)
  await rig.rpc('accountToken', { account: 'home', token: '' })
  assert.equal((await home()).boxSign, 'needed')
  await rig.rpc('settingsSet', { env: { ANTHROPIC_API_KEY: 'fake-secret' } })
  assert.equal((await home()).boxSign, 'env')
})

// F88: the year a setup-token lasts, from its saving: a health row in the last 30 days, a line in the window in the last 7
test("F88: a setup-token's date: kept as it's saved, gone with it; near its end a row and a line, none when it isn't known", { skip: process.platform !== 'darwin' && "a Mac's Keychain" }, async t => {
  const rig = await fresh(t, { env: { ANTHROPIC_API_KEY: '', LAKI_HEALTH_MS: '1' } })
  const home = async () => (await rig.rpc('accounts')).find((a: any) => a.agent === 'claude' && a.id === 'home')
  const file = join(rig.data, 'state.json')
  const kept = () => JSON.parse(readFileSync(file, 'utf8')).claudeTokenAt
  const row = async () => (await sleep(5), (await rig.rpc('health')).find((r: any) => r.id.startsWith('claudeToken:')))
  const token = 'sk-ant-fake-token-for-tests-only'
  await rig.rpc('accountToken', { account: 'home', token })
  await until(() => kept()?.home, 'its date kept')
  assert.ok(Math.abs((await home()).boxTokenAt - Date.now()) < 60_000)
  assert.equal(await row(), undefined)
  for (const x of [await rig.rpc('accounts'), await rig.rpc('state'), await rig.rpc('health'), JSON.parse(readFileSync(file, 'utf8'))]) assert.ok(!JSON.stringify(x).includes(token))
  // that long ago
  const ago = async (days?: number) => {
    await rig.stop()
    const s = JSON.parse(readFileSync(file, 'utf8'))
    s.claudeTokenAt = days === undefined ? undefined : { home: Date.now() - days * 86400_000 }
    writeFileSync(file, JSON.stringify(s))
    await rig.start()
  }
  await ago(342)
  assert.match((await row()).what, /^Claude's setup-token ends in 23 days: laki consult signs in with it\. In a terminal: claude setup-token$/)
  const lines = (w: { events: any[] }) => w.events.filter(e => e.ev === 'clientQuiet').map(e => e.text)
  const far = await rig.connect()
  await sleep(300)
  assert.deepEqual(lines(far), [])
  await ago(360)
  const near = await rig.connect()
  await until(() => lines(near).length === 1, 'said as a window connects')
  assert.equal(lines(near)[0], "Claude's setup-token ends in 5 days: claude setup-token in a terminal")
  const again = await rig.connect()
  await sleep(300)
  assert.deepEqual(lines(again), [], 'once a day')
  await ago()
  assert.deepEqual([await row(), (await home()).boxToken, (await home()).boxTokenAt], [undefined, true, undefined], 'saved before: not guessed')
  await rig.rpc('accountToken', { account: 'home', token })
  await rig.rpc('accountToken', { account: 'home', token: '' })
  await until(() => !kept()?.home, 'gone with it')
})

// C29: the open chats a new default leaves behind (pure), and Restart them: idle ones now, one at work as its turn
// ends, one asking you left
test('C29: accountStays: the agent\'s tabs on the account before; not a host\'s, a picked one, a profile\'s, another agent\'s', () => {
  const t = (id: string, o: object = {}) => ({ id, workspace: 'w', preset: 'claude', profile: 'claude', account: 'home', ...o })
  const tabs = [t('a'), t('b', { account: undefined }), t('own', { accountOwn: true }), t('moved', { account: 'x1' }), t('host', { workspace: 'h' }), t('prof', { profile: 'work' }), t('cx', { preset: 'codex' }), t('old', { workspace: 'arch' })]
  const o = { tabs, workspaces: [{ id: 'w' }, { id: 'h', host: 'box' }, { id: 'arch', archived: true }] as any, presets: [{ name: 'claude' }, { name: 'work', account: 'home' }] }
  assert.deepEqual(accountStays(o, 'claude', 'home').map(x => x.id), ['a', 'b'])
  assert.deepEqual(accountStays(o, 'claude', 'x1').map(x => x.id), ['moved'])
  assert.equal(movedLine({ now: 2, later: 1, left: ['api'] }, 'Work'), '2 open chats on Work now; 1 open chat there once its turn ends; left as it is, asking you: api')
  assert.equal(movedLine({ now: 0, later: 0, left: [] }, 'Work'), 'Already on Work')
  assert.equal(movedLine({ now: 1, later: 0, left: [], busy: [{ name: 'api', what: 'a background command runs' }] }, 'Work'), '1 open chat on Work now; left as it is: api (a background command runs)')
})

test('C29: accountMove: idle chats resume on the new default now, one at work after its turn, one asking is left and named; a picked one stays', async t => {
  const rig = await fresh(t)
  const a = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'one' })
  const tabs = async () => (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === ws.id)
  const first = await until(() => rig.tab(ws.id), 'its agent')
  const mk = async (prompt: string) => (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt })).id as string
  const ids = { one: first.id, two: await mk('two'), work: await mk('three'), ask: await mk('four'), own: await mk('five') }
  await until(async () => (l => l.length === 5 && l.every((x: any) => x.status === 'idle' && x.resumeId))(await tabs()), 'all idle', 20000)
  await rig.rpc('tabAccount', { tab: ids.own, account: 'home' }) // picked, though it's the default now
  await until(async () => (await tabs()).find((x: any) => x.id === ids.own).status === 'idle', 'picked')
  await rig.rpc('hook', { tab: ids.work, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: ids.ask, state: 'waiting', payload: { hook_event_name: 'Notification', message: 'Claude needs your permission' } })
  const chats = Object.fromEntries((await tabs()).map((x: any) => [x.id, x.resumeId]))
  await rig.rpc('settingsSet', { accountUse: { claude: a.id } })
  await assert.rejects(rig.rpc('accountMove', { agent: 'claude', was: 'home', from: { tab: ids.one } }), /move tabs to another/)
  const r = await rig.rpc('accountMove', { agent: 'claude', was: 'home' })
  assert.deepEqual([r.now, r.later, r.left.length], [2, 1, 1])
  const runs = (id: string) => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === id)
  for (const id of [ids.one, ids.two]) {
    const run = await until(() => runs(id)[1], 'started again')
    assert.equal(run.env.CLAUDE_CONFIG_DIR, a.dir)
    assert.ok(run.args.includes(chats[id]), 'the same chat')
  }
  await sleep(300)
  assert.equal(runs(ids.work).length, 1, 'at work: not yet')
  assert.equal((await tabs()).find((x: any) => x.id === ids.own).accountOwn, true)
  await rig.rpc('hook', { tab: ids.work, state: 'done', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  assert.equal((await until(() => runs(ids.work)[1], 'after its turn')).env.CLAUDE_CONFIG_DIR, a.dir)
  const now = Object.fromEntries((await tabs()).map((x: any) => [x.id, x.account]))
  assert.deepEqual([now[ids.ask], now[ids.own]], ['home', 'home'])
  assert.deepEqual([runs(ids.ask).length, runs(ids.own).length], [1, 2], 'left as they are (the picked one: its own restart)')
  assert.deepEqual(await rig.rpc('accountMove', { agent: 'claude', was: a.id }), { now: 0, later: 0, left: [] }, 'the default itself: nothing to move')
})

test('U131: accountMove leaves a chat with a background command as it is, and names it; once that ends it moves', async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '300' } })
  const a = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'one' })
  const tabs = async (): Promise<{ id: string; workspace: string; status: string; resumeId?: string; account?: string; background?: { now: unknown[] } }[]> => (await rig.rpc('state')).tabs.filter((x: { workspace: string }) => x.workspace === ws.id)
  const ids = [(await until(() => rig.tab(ws.id), 'its agent')).id as string]
  for (const n of ['two', 'api']) ids.push((await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: n, prompt: n })).id)
  await until(async () => (l => l.length === 3 && l.every(x => x.status === 'idle' && x.resumeId))(await tabs()), 'all idle')
  const api = ids[2]
  const chat = (await tabs()).find(x => x.id === api)!.resumeId!
  const file = join(rig.home, '.claude/projects/-tmp-repo', `${chat}.jsonl`)
  mkdirSync(join(rig.home, '.claude/projects/-tmp-repo'), { recursive: true })
  writeFileSync(file, [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_b', name: 'Bash', input: { command: 'npm run dev', description: 'dev server', run_in_background: true } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_b', content: 'Command running in background with ID: bx1.' }] }, toolUseResult: { backgroundTaskId: 'bx1' } },
  ].map(x => `${JSON.stringify(x)}\n`).join(''))
  await until(async () => (await tabs()).find(x => x.id === api)?.background?.now.length, 'its background command seen')
  await rig.rpc('settingsSet', { accountUse: { claude: a.id } })
  const runs = (id: string) => rig.fakeLog().filter((l: { bin: string; tab: string }) => l.bin === 'claude' && l.tab === id).length
  assert.deepEqual(await rig.rpc('accountMove', { agent: 'claude', was: 'home' }), { now: 2, later: 0, left: [], busy: [{ name: 'api', what: 'a background command runs' }] })
  await until(() => runs(ids[0]) === 2 && runs(ids[1]) === 2, 'the other two restarted')
  assert.deepEqual([runs(api), (await tabs()).find(x => x.id === api)!.account], [1, 'home'])
  appendFileSync(file, `${JSON.stringify({ type: 'user', message: { content: '<task-notification>\n<task-id>bx1</task-id>\n<status>completed</status>\n</task-notification>' }, origin: { kind: 'task-notification' } })}\n`)
  await until(async () => !(await tabs()).find(x => x.id === api)?.background?.now.length, 'it ended')
  assert.deepEqual(await rig.rpc('accountMove', { agent: 'claude', was: 'home' }), { now: 1, later: 0, left: [] })
  await until(() => runs(api) === 2, 'it moved')
})
