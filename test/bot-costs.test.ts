// Bots, Part 4: what each bot costs (Usage's Bots, its Settings › Limits: its own asks and its workspaces' agents, a
// deleted workspace's too; a plan's asks "on your plan") and its Spend a day over both (80% told once, 100%: it answers
// no more and its workspaces are held, Raise from the window lifts it); its vault (no value to any AI, laki_bot_http
// fills one in for its sites only and scrubs it out of the answer, the window alone writes it, deleting the bot drops it)
import assert from 'node:assert/strict'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { spentIn } from '../src/daemon/claudeSpent.ts'
import { GATES } from '../src/daemon/gates.ts'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const said = (m: any) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((x: any) => x.text).join(''))
const line = (o: object) => `${JSON.stringify(o)}\n`
// opus 4.6: $25 a million output tokens
const answer = (id: string, output: number) => line({ type: 'assistant', timestamp: new Date().toISOString(), message: { id, model: 'claude-opus-4-6', usage: { input_tokens: 0, output_tokens: output } } })

test("a bot's costs: its asks and its workspaces' agents (a deleted one's too), Usage's rows; Spend a day over both: told at 80%, held at 100%, Raise lifts it; a plan's asks", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_METER_MS: '200', LAKI_SCAN_AGAIN_MS: '100' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Spender' })
  await rig.rpc('botSet', { id: bot.id, cap: 1.5 })
  const app = await rig.connect()
  const notices = () => app.events.filter(e => e.ev === 'notice' && e.title === 'Spender')
  const cost = () => rig.rpc('botCost', { id: bot.id })
  const idle = () => until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')

  // its own ask: $0.50, a row of its own in Usage
  or.answers.push(reply({ content: 'Done.' }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.5 }))
  await rig.rpc('botAsk', { id: bot.id, text: 'look around' })
  await idle()
  const ai = (await rig.rpc('usageDays')).ai as any[]
  assert.deepEqual(ai.filter(r => r.bot === bot.id).map(r => [r.from, r.cost]), [['bots', 0.5]])

  // a workspace it started: its agent's $0.85 counts toward it
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'w', bot: bot.id, botKey: BOT_KEY })
  await rig.rpc('botFollow', { id: bot.id, ws: ws.id, on: false })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'chat-1.jsonl')
  writeFileSync(file, answer('a', 34000))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-1' } })
  await until(async () => (await cost()).today.ws.usd === 0.85, 'its workspace counted')
  const c = await cost()
  assert.deepEqual([c.today.own.usd, c.month.own.usd, c.month.ws.usd, c.spent, c.at], [0.5, 0.5, 0.85, 1.35, 1.5])
  assert.ok(((await rig.rpc('usageDays')).rows as any[]).some(r => r.ws === ws.id && r.bot === bot.id), "Usage's row names its bot")
  // 80%: told once
  await until(() => notices().length === 1, 'the 80% notice')
  assert.match(notices()[0].text, /Spender has spent \$1\.35 of its \$1\.5 a day/)

  // past it: it answers no more, its workspace is held (a send waits), one ask with Raise for today
  appendFileSync(file, answer('b', 8000))
  const ask = await until(() => notices().find(e => e.choices?.length), 'the ask')
  assert.deepEqual(ask.choices, ['Add $1.5 today', 'Leave it stopped'])
  assert.match(ask.text, /Spender spent \$1\.55 of its \$1\.5 a day/)
  const w = async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id)
  await until(async () => (x => x.capOver && x.capBot === bot.id)(await w()), 'its workspace held')
  assert.equal((await rig.rpc('state')).bots.find((b: any) => b.id === bot.id).over, true)
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'more' }), /Spender spent \$1\.55 of its \$1\.5 a day \(its asks and its workspaces' agents\)/)
  assert.deepEqual((r => [r.queued, r.over])(await rig.rpc('send', { target: tab.id, text: 'wait' })), [1, true])
  assert.equal(notices().length, 2, 'one 80% notice, one ask')
  assert.equal(typeof GATES.wsCapRaise.agent === 'object', true, "Raise: the user's")
  // Needs you's Raise on its workspace: the bot's today raised, its workspace goes on
  await rig.rpc('wsCapRaise', { ws: ws.id, usd: 1, go: true })
  await until(async () => !(await w()).capOver, 'lifted')
  await until(async () => !(await rig.tab(ws.id)).queue?.length, 'its queue sent')
  assert.equal((await cost()).at, 2.5)
  // LIMITS (R367): a turn it stops says so in its tab: whose limit, how much; Continue adds the day's again past what's spent
  await until(async () => (x => x.status === 'idle' && x.last === 'answer: wait')(await rig.tab(ws.id)), "the held one's turn over") // else its own "esc to interrupt" is what's seen below
  await rig.rpc('send', { target: tab.id, text: 'slow work' })
  await until(async () => /slow work\s+\S+ Working… \(esc to interrupt\)/.test(await rig.screen(tab.id)), 'its turn')
  await sleep(300) // the fake listens for Esc a moment after it says so
  appendFileSync(file, answer('c', 160000))
  const stop = await until(async () => (x => x.status === 'idle' && x.stopped)(await rig.tab(ws.id)), 'stopped, and why')
  assert.deepEqual([stop.why, stop.cap.of, stop.cap.id, stop.cap.spent, stop.cap.max, stop.cap.link], ["Spender's spend a day", 'bot', bot.id, '$5.55', '$2.50', `laki://bots/${bot.id}?tab=settings`])
  await rig.rpc('stopGo', { tab: tab.id, go: true })
  assert.equal((await cost()).at, 7)
  await until(async () => (x => !x.stopped && x.last === 'answer: Continue')(await rig.tab(ws.id)), 'it went on')

  // its workspace deleted: still counted toward it
  await rig.rpc('wsRm', { id: ws.id })
  assert.equal((await cost()).today.ws.usd, 5.05)

  // on a plan (claude -p): tokens, no dollars, "on your plan"
  await rig.rpc('botSet', { id: bot.id, backend: 'claude' })
  await rig.rpc('botAsk', { id: bot.id, text: 'hello' })
  await idle()
  const plan = ((await rig.rpc('usageDays')).ai as any[]).filter(r => r.bot === bot.id && r.plan)
  assert.equal(plan.length, 1)
  assert.equal(plan[0].cost, 0)
  assert.equal((await cost()).plan, true)
  assert.equal((await cost()).today.own.usd, 0.5, 'its plan asks cost no dollars')
})

// A4: a codex bot (codex exec says no dollars): its tokens priced toward its Spend a day, gpt-5.5's with no model named,
// so a routine on it stops as one on OpenRouter does; Usage still shows the ask on your plan
test("a codex bot's asks count toward its Spend a day, priced from its tokens; over it: it answers no more", async t => {
  const rig = await fresh(t, { env: { FAKE_CODEX_USAGE: JSON.stringify({ input_tokens: 200000, cached_input_tokens: 100000, output_tokens: 20000 }) } })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Coder' })
  await rig.rpc('botSet', { id: bot.id, backend: 'codex', cap: 1 })
  await rig.rpc('botAsk', { id: bot.id, text: 'look around' })
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  const c = await rig.rpc('botCost', { id: bot.id })
  assert.equal(c.spent, 1.15, '100k at $5, 100k cached at $0.50, 20k out at $30 a million')
  assert.equal(c.today.own.usd, 0, 'Usage: on your plan')
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'more' }), /Coder spent \$1\.15 of its \$1 a day/)
})

// A331: claude says a turn's price with its last line: one stopped, silent or at its limit has none, and still spent
test('A331: a stopped or limited claude turn counts what its answers took, once, marked a guess; over the cap: no next turn; a result with its price is taken as it is', async t => {
  const rig = await fresh(t, { env: { FAKE_CODEX_USAGE: JSON.stringify({ input_tokens: 200000, cached_input_tokens: 100000, output_tokens: 20000 }) } })
  await rig.rpc('settingsSet', { bots: true })
  const calls = () => readFileSync(join(rig.data, 'ai-calls.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l))
  const make = async (name: string, more: object) => (b => (rig.rpc('botSet', { id: b.id, backend: 'claude', ...more }).then(() => b)))(await rig.rpc('botAdd', { name }))
  const of = (id: string) => calls().filter(c => c.bot === id).map(c => [c.backend, c.cost, !!c.est, c.out, c.ok])
  const emitted = () => rig.fakeLog().filter((l: { bin: string }) => l.bin === 'claude-spent').length
  const stop = async (id: string, text: string) => {
    const before = emitted()
    const turn = rig.rpc('botAsk', { id, text }).catch((e: Error) => e.message)
    await until(async () => (await rig.rpc('aiState', { chat: `bot:${id}` })).busy, 'at work')
    await until(() => emitted() > before, 'both usage records emitted')
    await rig.rpc('botStop', { id })
    assert.match(String(await turn), /stopped/)
  }
  // two answers of 20k out at $25 a million, the first in two lines: once
  const a = await make('Stopped', { cap: 0.9 })
  await stop(a.id, 'spend it')
  assert.deepEqual(of(a.id), [['claude', 1, true, 40000, false]])
  assert.equal((await rig.rpc('botCost', { id: a.id })).spent, 1)
  assert.equal((await rig.rpc('usageDays')).ai.find((r: any) => r.bot === a.id).tokens, 40000)
  await assert.rejects(rig.rpc('botAsk', { id: a.id, text: 'more' }), /Stopped spent \$1\.00 of its \$0\.9 a day/)
  assert.equal(calls().filter(c => c.bot === a.id).length, 1)
  // its last line came: its own price, nothing added
  const b = await make('Finished', {})
  await rig.rpc('botAsk', { id: b.id, text: 'spend done' })
  assert.deepEqual(of(b.id), [['claude', 0.7, false, 40000, true]])
  // a model with no price: a careful guess, never free
  const c = await make('Unpriced', {})
  await stop(c.id, 'spend new')
  assert.ok((await rig.rpc('botCost', { id: c.id })).spent > 0.1)
  // at its limit, on with codex: a line each, both in the bot's day
  const d = await make('Both', { fallbacks: [{ backend: 'codex' }] })
  await rig.rpc('botAsk', { id: d.id, text: 'spend limit' })
  assert.deepEqual(of(d.id).map(x => [x[0], x[1], x[4]]), [['claude', 1, false], ['codex', 1.15, true]])
  assert.equal((await rig.rpc('botCost', { id: d.id })).spent, 2.15)
  // a consult stopped halfway (aiOnce): its stream's numbers, the line it was cut in left out
  const line = (id: string, out: number) => JSON.stringify({ type: 'assistant', message: { id, model: 'claude-opus-4-6', usage: { input_tokens: 0, output_tokens: out } } })
  assert.deepEqual(spentIn(`${line('m1', 10000)}\n${line('m1', 20000)}\n${line('m2', 20000)}\n${line('m3', 5).slice(0, 40)}`), { cost: 1, est: true, in: 0, out: 40000 })
  assert.equal(spentIn('{"type":"system"}'), undefined)
})

test("R251: a codex bot's resumed turns count each its own tokens, not the thread's running total again: over a restart and a failed turn too", async t => {
  const rig = await fresh(t, { env: { FAKE_CODEX_USAGE: JSON.stringify({ input_tokens: 1000, cached_input_tokens: 400, output_tokens: 100 }) } })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Coder' })
  await rig.rpc('botSet', { id: bot.id, backend: 'codex' })
  const ask = async (text: string) => (await rig.rpc('botAsk', { id: bot.id, text }), until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, `${text}: ended`))
  const calls = () => readFileSync(join(rig.data, 'ai-calls.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(c => c.bot === bot.id)
  for (const x of ['one', 'two', 'three']) await ask(x)
  assert.deepEqual(calls().map(c => [c.in, c.cachedIn, c.out, c.turn]), [1, 2, 3].map(() => [1000, 400, 100, true]))
  await rig.stop()
  await rig.start()
  await ask('four')
  await assert.rejects(ask('fail spent'), /it broke/) // its requests before it failed: spent
  assert.deepEqual(calls().slice(3).map(c => [c.in, c.out, c.ok]), [[1000, 100, true], [1000, 100, false]])
  const ai = (await rig.rpc('usageDays')).ai.filter((r: any) => r.bot === bot.id)
  assert.equal(ai.reduce((n: number, r: any) => n + r.tokens, 0), 5500)
  assert.ok(!ai.some((r: any) => r.high))
  // $5, $0.50 cached and $30 a million: 5 turns of 600, 400 and 100
  assert.ok(Math.abs((await rig.rpc('botCost', { id: bot.id })).spent - (5 * (600 * 5 + 400 * 0.5 + 100 * 30)) / 1e6) < 0.006)
  // days from before are marked
  appendFileSync(join(rig.data, 'ai-calls.jsonl'), `${JSON.stringify({ at: Date.now(), backend: 'codex', model: 'codex', in: 9e6, out: 1, ms: 1, tools: 0, ok: true, ask: 'old', from: 'bots', bot: bot.id, plan: true })}\n`)
  assert.ok((await rig.rpc('usageDays')).ai.some((r: any) => r.bot === bot.id && r.high))
})

test("a bot's vault: the value to no AI, chat, log or file of Laki's; laki_bot_http fills it in for its sites only and scrubs the answer; the window alone writes it; deleting the bot drops it", async t => {
  const SECRET = 'ghp_fakeVaultValue1234567890abcdefABCDEF'
  const or = await openrouter(t, [])
  const seen: { path?: string; auth?: string; body?: string }[] = []
  let release = () => {}
  const srv = createServer(async (q, r) => {
    let body = ''
    for await (const c of q) body += c
    seen.push({ path: q.url, auth: q.headers.authorization, body })
    if (q.url === '/ctype') return r.writeHead(200, { 'content-type': `text/plain; t=${(q.headers.authorization ?? '').replace('Bearer ', '')}` }).end('ok')
    if (q.url === '/slow') return void (await new Promise<void>(ok => (release = ok)), r.end(JSON.stringify({ got: q.headers.authorization })))
    if (q.url === '/off') return r.writeHead(302, { location: `http://localhost:${port}/echo` }).end()
    if (q.url === '/on') return r.writeHead(302, { location: '/echo' }).end()
    if (q.url === '/leak') return r.writeHead(303, { location: `/echo?t=${SECRET}` }).end()
    r.end(JSON.stringify({ got: q.headers.authorization, body, b64: Buffer.from(SECRET).toString('base64') }))
  })
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => srv.close())
  const port = (srv.address() as { port: number }).port
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_KEYCHAIN: '1', LAKI_TEST_DNS: JSON.stringify({ 'evil.example': '127.0.0.1', 'meta.example': '169.254.169.254' }) } })
  writeFileSync(join(rig.home, 'bin', 'security'), readFileSync(new URL('./fakes/keychain-security', import.meta.url), 'utf8'), { mode: 0o755 })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Keeper' })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const idle = () => until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  const toolSaid = () => said(or.hits.at(-1)!.body.messages.findLast((m: any) => m.role === 'tool'))

  // laki_bot_vault_ask: a card; Save without the value typed in the window is refused; the window's botVaultSet, then Save
  or.answers.push(call('laki_bot_vault_ask', { name: 'GH_TOKEN', note: 'GitHub', sites: [`127.0.0.1:${port}`] }))
  await rig.rpc('botAsk', { id: bot.id, text: 'you need a token' })
  await idle()
  const card = (await chat()).findLast((m: any) => m.ask?.act?.kind === 'vault')
  assert.match(card.text, new RegExp(`Keeper asks for a secret, GH_TOKEN \\(GitHub\\), for 127\\.0\\.0\\.1:${port}`))
  await assert.rejects(rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 }), /type it on the card in Laki's window/)
  await assert.rejects(rig.rpc('botVaultSet', { id: bot.id, name: 'gh token', sites: ['x.com'], value: SECRET }), /a name like GITHUB_TOKEN/)
  await assert.rejects(rig.rpc('botVaultSet', { id: bot.id, name: 'GH_TOKEN', sites: [], value: SECRET }), /at least one/)
  const set = await rig.rpc('botVaultSet', { id: bot.id, name: 'GH_TOKEN', note: 'GitHub', sites: [`127.0.0.1:${port}`], value: SECRET })
  assert.match(set.where, /Keychain/)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  assert.equal((await chat()).at(-1).text, 'Saved GH_TOKEN to the vault.')
  assert.deepEqual((await rig.rpc('botVault', { id: bot.id })).secrets.map((s: any) => [s.name, s.sites]), [['GH_TOKEN', [`127.0.0.1:${port}`]]])
  const items = () => readdirSync(join(rig.home, 'keychain')).filter(f => f.includes(`bot:${bot.id}:`))
  assert.equal(items().length, 1, 'a Keychain item')

  // laki_bot_http: filled in for its site, the answer scrubbed (as it is and in base64); a tool line without the value
  or.answers.push(call('laki_bot_http', { url: `http://127.0.0.1:${port}/echo?q=keep-out#h`, headers: { Authorization: 'Bearer {{vault:GH_TOKEN}}' } }), reply({ content: 'Got it.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'who am I on GitHub?' })
  await idle()
  assert.equal(seen.at(-1)!.auth, `Bearer ${SECRET}`, 'the site got it')
  assert.match(toolSaid(), /\\"got\\":\\"Bearer \[vault:GH_TOKEN\]\\"/)
  assert.match(toolSaid(), /\\"b64\\":\\"\[vault:GH_TOKEN\]\\"/)
  // S14: one line in its Activity (the user's own turn too): method, host, path without its query, the name, the status
  const vaultActs = async () => (await rig.rpc('botActs', { id: bot.id })).acts.filter((a: any) => a.kind === 'vault-http')
  let va = await vaultActs()
  assert.deepEqual(va.map((a: any) => [a.http.method, a.http.host, a.http.path, a.http.names, a.http.status, a.http.redirects]), [['GET', `127.0.0.1:${port}`, '/echo', ['GH_TOKEN'], 200, 0]])
  assert.ok(!JSON.stringify(va).includes('keep-out'), 'no query')
  const used = (await rig.rpc('botVault', { id: bot.id })).secrets.find((s: any) => s.name === 'GH_TOKEN').last
  assert.deepEqual([used.host, used.at], [`127.0.0.1:${port}`, va[0].at], "Settings › Vault's last use")
  // one with no secret: none
  or.answers.push(call('laki_bot_http', { url: `http://127.0.0.1:${port}/echo` }), reply({ content: 'ok' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'plain' })
  await idle()
  assert.equal((await vaultActs()).length, 1, 'no secret: not logged')
  // A94: from a side thread, the main chat idle: sent once, its answer told, one line; a refused one says why
  const th = await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Side' })
  const before = seen.length
  const post = { url: `http://127.0.0.1:${port}/echo`, method: 'POST', headers: { Authorization: 'Bearer {{vault:GH_TOKEN}}' }, body: 'x' }
  or.answers.push(call('laki_bot_http', post), reply({ content: 'Posted.' }))
  assert.deepEqual(await rig.rpc('botAsk', { id: bot.id, thread: th.id, text: 'post it' }), { text: 'Posted.' })
  assert.match(toolSaid(), /"status":200/)
  assert.equal(seen.length, before + 1, 'once')
  assert.deepEqual((await vaultActs()).filter((a: any) => a.http.method === 'POST').map((a: any) => [a.http.status, a.origin]), [[200, 'your message']])
  or.answers.push(call('laki_bot_http', { ...post, url: `http://localhost:${port}/echo` }), reply({ content: 'No.' }))
  await rig.rpc('botAsk', { id: bot.id, thread: th.id, text: 'and there' })
  assert.match(toolSaid(), /localhost is none of its vault's sites/)
  assert.deepEqual([seen.length, (await vaultActs()).filter((a: any) => a.http.method === 'POST' && a.http.status === 'refused').length], [before + 1, 1])
  // a redirect on its site is followed; off it, not; another host, plain http to one not local, the address: refused
  const refused = async (args: object, why: RegExp) => {
    or.answers.push(call('laki_bot_http', args), reply({ content: 'ok' }))
    await rig.rpc('botAsk', { id: bot.id, text: 'try' })
    await idle()
    assert.match(toolSaid(), why)
  }
  const hdr = { Authorization: 'Bearer {{vault:GH_TOKEN}}' }
  await refused({ url: `http://127.0.0.1:${port}/on`, headers: hdr }, /\\"got\\":\\"Bearer \[vault:GH_TOKEN\]\\"/)
  // a redirect that echoes a value in its address: scrubbed there too; a 303 after a POST goes on as a GET, no body
  await refused({ url: `http://127.0.0.1:${port}/leak`, method: 'POST', headers: hdr, body: 'x=1' }, /echo\?t=\[vault:GH_TOKEN\]/)
  assert.deepEqual([seen.at(-1)!.path?.startsWith('/echo?t='), seen.at(-1)!.body], [true, ''])
  // S76: its value in the answer's Content-Type: masked; a key replaced while the request waits: the old value still masked
  await refused({ url: `http://127.0.0.1:${port}/ctype`, headers: hdr }, /text\/plain; t=\[vault:GH_TOKEN\]/)
  assert.ok(!toolSaid().includes(SECRET))
  or.answers.push(call('laki_bot_http', { url: `http://127.0.0.1:${port}/slow`, headers: hdr }), reply({ content: 'ok' }))
  const slow = rig.rpc('botAsk', { id: bot.id, text: 'slow' })
  await until(() => seen.some(x => x.path === '/slow'), 'the slow request out')
  const keyAgain = (value: string) => rig.rpc('botVaultSet', { id: bot.id, name: 'GH_TOKEN', note: 'GitHub', sites: [`127.0.0.1:${port}`], value })
  await keyAgain('ghp_anotherFakeValue0987654321')
  release()
  await slow
  await idle()
  assert.match(toolSaid(), /Bearer \[vault:GH_TOKEN\]/)
  assert.ok(!toolSaid().includes(SECRET), 'the value it sent, masked though replaced')
  await assert.rejects(keyAgain('abc'), /4 characters at least/)
  await keyAgain(SECRET)
  const n = seen.length
  await refused({ url: `http://127.0.0.1:${port}/off`, headers: hdr }, /a redirect off its site, not followed: localhost is none of its vault's sites/)
  assert.equal(seen.length, n + 1, 'localhost never reached')
  await refused({ url: `http://localhost:${port}/echo`, headers: hdr }, /localhost is none of its vault's sites/)
  await refused({ url: 'http://example.com/', headers: hdr }, /https only/)
  await refused({ url: `http://127.0.0.1:${port}/{{vault:GH_TOKEN}}` }, /never the address/)
  va = await vaultActs()
  assert.ok(va.some((a: any) => a.http.status === 'refused' && /localhost is none of its vault's sites/.test(a.http.why)), 'a refused one: refused, why')
  assert.ok(va.some((a: any) => a.http.status === 200 && a.http.redirects === 1), "a redirect on its site: counted")
  // never this Mac, a LAN or a cloud's metadata by a name or an address (the name's every address checked, that one
  // connected to); this Mac's only by the port listed, never Laki's own; a bare localhost isn't a site
  await assert.rejects(rig.rpc('botVaultSet', { id: bot.id, name: 'LOCAL', sites: ['localhost'], value: SECRET }), /localhost with its port \(localhost:3000\)/)
  await rig.rpc('botVaultSet', { id: bot.id, name: 'META', sites: ['evil.example', 'meta.example', '169.254.169.254', `localhost:${rig.info().port}`], value: 'fake-meta-value' })
  const meta = { Authorization: 'Bearer {{vault:META}}' }
  const reached = seen.length
  await refused({ url: 'https://evil.example/echo', headers: meta }, /evil\.example isn't on the internet/)
  await refused({ url: 'https://meta.example/latest/meta-data/', headers: meta }, /meta\.example isn't on the internet/)
  await refused({ url: 'https://169.254.169.254/latest/meta-data/', headers: meta }, /169\.254\.169\.254 isn't on the internet/)
  await refused({ url: `http://localhost:${rig.info().port}/rpc`, method: 'POST', headers: meta, body: '{}' }, new RegExp(`localhost:${rig.info().port} is Laki's own`))
  assert.equal(seen.length, reached, 'none of them reached')
  // never anywhere else: a message, another tool; a secret typed in its chat is refused
  await refused({ url: `http://127.0.0.1:${port}/echo`, headers: { Authorization: 'Bearer {{vault:NOPE}}' } }, /no secret NOPE in its vault/)
  or.answers.push(call('laki_bot_artifact', { name: 'x.txt', text: 'token {{vault:GH_TOKEN}}' }), reply({ content: 'ok' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'save it' })
  await idle()
  assert.match(toolSaid(), /a vault secret goes only into laki_bot_http's request/)
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: `use ${SECRET}` }), /a secret in it \(GitHub token\): it never goes to Keeper/)

  // the body: a secret goes there only once the user ticks May go in the body (the window's, kept); never the bot's word
  const inBody = { url: `http://127.0.0.1:${port}/echo`, method: 'POST', headers: hdr, body: 'secret={{vault:GH_TOKEN}}' }
  const sent = seen.length
  await refused(inBody, /GH_TOKEN goes in a header only, not the body[^]*Settings › Vault › May go in the body/)
  assert.equal(seen.length, sent, 'nothing sent')
  or.answers.push(call('laki_bot_vault_ask', { name: 'GH_TOKEN', sites: [`127.0.0.1:${port}`], body: true }))
  await rig.rpc('botAsk', { id: bot.id, text: 'let it go in the body' })
  await idle()
  const asked = (await chat()).findLast((m: any) => m.ask?.act?.kind === 'vault')
  assert.deepEqual(JSON.parse(asked.ask.act.text), { name: 'GH_TOKEN', sites: [`127.0.0.1:${port}`] }, "its ask: no body, whatever it said")
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: asked.ask.id, n: 1 })
  await rig.rpc('botVaultSet', { id: bot.id, name: 'GH_TOKEN', note: 'GitHub', sites: [`127.0.0.1:${port}`], value: SECRET, body: true })
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('botVault', { id: bot.id })).secrets.find((s: any) => s.name === 'GH_TOKEN').body, true, 'kept across a restart')
  await refused(inBody, /\\"body\\":\\"secret=\[vault:GH_TOKEN\]\\"/)
  assert.equal(seen.at(-1)!.body, `secret=${SECRET}`, 'the site got it')
  // the window's alone
  for (const m of ['botVaultSet', 'botVaultRm'] as const) assert.deepEqual([GATES[m].remote, typeof GATES[m].agent], ['no', 'object'])
  // the value: in no chat, AI call, log, the model's requests or Laki's files
  const all = [JSON.stringify(await chat()), JSON.stringify(or.hits), rig.out, readFileSync(join(rig.data, 'state.json'), 'utf8'), readFileSync(join(rig.data, 'bots', bot.id, 'acts.jsonl'), 'utf8')]
  for (const form of [encodeURIComponent(SECRET), Buffer.from(SECRET).toString('base64')]) assert.ok(!all.at(-1)!.includes(form), 'its Activity: no encoded form either')
  const calls = join(rig.data, 'ai-calls.jsonl')
  if (existsSync(calls)) all.push(readFileSync(calls, 'utf8'))
  for (const s of all) assert.ok(!s.includes(SECRET), 'never written or sent')
  // the CLI: its names and sites, never a value; ask from a terminal answers
  let r = await rig.cli('bot', 'vault', 'keeper')
  assert.match(r.out, new RegExp(`^GH_TOKEN {2}127\\.0\\.0\\.1:${port} {2}GitHub$`, 'm'))
  assert.ok(!r.out.includes(SECRET))
  r = await rig.cli('bot', 'ls')
  assert.match(r.out, /Keeper {2}OpenRouter/)
  r = await rig.cli('bot', 'artifacts', 'Keeper')
  assert.deepEqual([r.code, r.out.trim()], [0, 'no files yet'], r.err)
  or.answers.push(reply({ content: 'Hello from Keeper.' }))
  r = await rig.cli('bot', 'ask', 'Keeper', 'say', 'hello')
  assert.equal(r.out.trim(), 'Hello from Keeper.')
  // deleting the bot: its items gone
  r = await rig.cli('bot', 'rm', 'Keeper')
  assert.equal(r.code, 0, r.err)
  assert.equal(items().length, 0)
})

test("an agent's ask queued behind a bot's work stays its workspace's request, never the user's word", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const a = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const ws = await rig.rpc('wsNew', { project: a.id, preset: 'claude', name: 'mine' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const delta = (d: object) => ({ model: 'fake', choices: [{ delta: d }] })
  or.answers.push({ sse: [delta({ content: 'Slow' }), delta({ content: ' one.' }), delta({})], gap: 500 }, reply({ content: 'Queued one.' }))
  const first = rig.rpc('botAsk', { id: bot.id, text: 'slow one' })
  await until(async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn')
  assert.deepEqual(await rig.rpc('botAsk', { id: bot.id, text: 'queued hi', queue: true, from: { ws: ws.id, tab: tab.id } }), { queued: 1 })
  await first
  await until(() => or.hits.length === 2, 'the queued one')
  assert.match(said(or.hits[1].body.messages.findLast((m: any) => m.role === 'user')), /^\[This is not the user's message: it is from the agent of workspace mine\.\]\nqueued hi/)
})

// A332: a bot's Spend a day holds inside a turn too: claude gets what is left as its budget, OpenRouter's loop stops after
// the round that passed it; an end at the cap is no failure
test('A332: claude gets what is left of the day as its budget, none without a cap or with an older claude; at its end words and two buttons, no error; Add goes on in the same session', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Spender', backend: 'claude' })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat as any[]
  const runs = () => rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args.includes('stream-json') && l.args.includes('--mcp-config')).map((l: any) => l.args as string[])
  const budget = (a: string[]) => (a.includes('--max-budget-usd') ? a[a.indexOf('--max-budget-usd') + 1] : undefined)
  // an older claude: its help has no such flag
  await rig.rpc('botSet', { id: bot.id, cap: 5 })
  await rig.rpc('botAsk', { id: bot.id, text: 'budget one' })
  assert.equal(budget(runs().at(-1)!), undefined, 'an older claude')
  writeFileSync(join(rig.home, 'claude-help'), 'Usage: claude [options]\n  --max-budget-usd <amount>  Maximum dollar amount to spend\n')
  await rig.stop()
  await rig.start()
  await rig.rpc('botSet', { id: bot.id, cap: null })
  await rig.rpc('botAsk', { id: bot.id, text: 'budget two' })
  assert.equal(budget(runs().at(-1)!), undefined, 'no cap')
  // $4.90 of $5 spent: 0.10
  await rig.rpc('botSet', { id: bot.id, cap: 5, backend: 'openrouter' })
  or.answers.push(reply({ content: 'Looked.' }, { prompt_tokens: 1, completion_tokens: 1, cost: 4.86 }))
  await rig.rpc('botAsk', { id: bot.id, text: 'look' })
  await rig.rpc('botSet', { id: bot.id, backend: 'claude' })
  const r = await rig.rpc('botAsk', { id: bot.id, text: 'budget three' })
  assert.equal(r.text, 'Half of it is done.')
  assert.equal(budget(runs().at(-1)!), '0.10')
  const said = await chat()
  assert.ok(!said.some(m => m.role === 'error'), 'no failure')
  const card = said.at(-1)
  assert.match(card.text, /^I stopped here: my \$5 a day is spent\.$/)
  assert.deepEqual(card.ask.options, ['Add $5 today and go on', 'Leave it'])
  assert.equal(runs().length, 3, 'no retry')
  const calls = (await rig.rpc('aiCalls', {}).catch(() => [])) as any
  assert.ok(!JSON.stringify(calls).includes('is spent'), 'no failed call')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await until(async () => (await chat()).at(-1).text === 'All done.', 'it goes on')
  const on = runs().at(-1)!
  assert.deepEqual([on.includes('--resume'), budget(on)], [true, '5.00'], 'the same session, with what the raise left')
})

test("A332: OpenRouter's rounds are counted against the cap as they come: past it one round with no tool sums it up; a routine and a wake-up that reach it wait and go on once there's room", async t => {
  const state = (n: number) => reply({ content: '', tool_calls: [{ id: `s${n}`, type: 'function', function: { name: 'laki_state', arguments: '{}' } }] }, { prompt_tokens: 1, completion_tokens: 1, cost: 1 })
  let room = false // enough for a turn to end
  let n = 0
  const or = await openrouter(t, [], (body: any) => (body.tool_choice === 'none' ? reply({ content: 'Did two looks; the rest is left.' }) : room ? reply({ content: 'Finished it.' }) : state(n++)))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Spender' })
  await rig.rpc('botSet', { id: bot.id, cap: 2 })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat as any[]
  await rig.rpc('botAsk', { id: bot.id, text: 'look at everything' })
  assert.equal(or.hits.length, 3, 'two rounds at $1, then the summary')
  assert.match(or.hits.at(-1)!.body.messages.at(-1).content, /^Your \$2 a day \(your Spend limit\) is reached\. Don't call a tool/)
  assert.deepEqual((await chat()).slice(-2).map(m => [m.role, m.text]), [['ai', 'Did two looks; the rest is left.'], ['ai', 'I stopped here: my $2 a day is spent.']])
  // a routine: it reaches the cap, waits, and goes on after a raise
  await rig.rpc('botSet', { id: bot.id, capAdd: 1 })
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'the daily look', when: 'every day at 9am', name: 'Daily' })
  await rig.rpc('scheduleRun', { id: s.id })
  const run = async () => (await rig.rpc('state')).runs.find((r: any) => r.schedule === s.id)
  await until(async () => /waits: its \$3 a day is spent/.test((await run()).what), 'it waits')
  assert.equal((await run()).state, 'running', 'not failed')
  assert.match((await chat()).at(-1).text, /I go on with this tomorrow, or once you raise it\.$/)
  const hits = or.hits.length
  await rig.stop()
  await rig.start()
  await rig.rpc('scheduleTick', { now: Date.now() + 2 * 3600e3 })
  await sleep(300)
  assert.deepEqual([or.hits.length, (await run()).state], [hits, 'running'], 'over a restart and two hours: still waits')
  room = true
  await rig.stop()
  Object.assign(rig.env, { LAKI_NOW: new Date(Date.now() + 86400e3).toISOString(), LAKI_NOW_AT: String(Date.now()) })
  await rig.start()
  await until(async () => (await run()).state === 'done', 'done the next day')
  assert.match(said(or.hits.at(-1)!.body.messages.at(-1)), /You began this and stopped as your spend limit was reached[^]*the daily look/)
  assert.ok(!(await chat()).some(m => m.role === 'error'))
  // a wake-up: its event isn't lost
  room = false
  const p = (await rig.rpc('state')).projects[0].id
  const ws = await rig.rpc('wsNew', { project: p, preset: 'claude', name: 'w', bot: bot.id, botKey: BOT_KEY })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'The cart is fixed.' } })
  await until(async () => /I go on with this tomorrow/.test((await chat()).at(-1).text), 'reached on its wake-up')
  room = true
  await rig.rpc('botSet', { id: bot.id, capAdd: 5 })
  await until(async () => (await chat()).filter(m => m.laki && /The cart is fixed/.test(m.text)).length === 2 && (await chat()).at(-1).text === 'Finished it.', 'heard again, and answered')
})

// A333: the daily cap counts Laki's own calls beside the agents', and what Laki starts by itself waits for it too
test("A333: today's cap over a bot's $0.60 and an agent's $0.50: reached, with its parts; a wake-up waits and isn't lost, over a restart too; your own message is refused with why and Add; the next day it goes", async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Looked.' }, { prompt_tokens: 1, completion_tokens: 1, cost: 0.6 }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_METER_MS: '100', LAKI_SCAN_AGAIN_MS: '100' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, dayCap: 1 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Spender' })
  let app = await rig.connect()
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat as any[]
  const day = async () => (await rig.rpc('state')).day
  await rig.rpc('botAsk', { id: bot.id, text: 'look around' })
  assert.deepEqual((await until(async () => (d => d?.usd === 0.6 && d)(await day()), 'its call counted')).parts, { agents: 0, bots: 0.6, ai: 0, workflows: 0, checks: 0 })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'w', bot: bot.id, botKey: BOT_KEY })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'chat-1.jsonl'), answer('a', 20000))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-1' } })
  const notice = await until(() => app.events.find(e => e.ev === 'notice' && /your daily cap of \$1/.test(e.text)), 'the cap reached')
  assert.match(notice.text, /^Laki spent \$1\.10 today \(agents \$0\.50, bots \$0\.60\), your daily cap of \$1/)
  // a wake-up: it waits, said once
  const asked = or.hits.length
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'The cart is fixed.' } })
  await until(async () => /^Today's spend cap of \$1 is reached \(\$1\.10: agents \$0\.50, bots \$0\.60\): I stop following/.test((await chat()).at(-1).text), 'said in its chat')
  // yours: refused, with what to add
  const why = /Today's spend cap of \$1 is reached \(.*\)\. More tomorrow, from 00:00, or add \$1 to today's\./
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'and now?' }), why)
  await assert.rejects(rig.rpc('aiAsk', { text: 'hello' }), why)
  await assert.rejects(rig.rpc('dayMore', { usd: 1, from: { ws: ws.id, tab: tab.id } }), /an agent can't raise today's spend cap/)
  await assert.rejects(rig.rpc('dayMore', { usd: 0 }), /dollars, 1 to 10000/)
  // a restart: the same sum, still held
  await rig.stop()
  await rig.start()
  assert.deepEqual((await until(async () => (d => d?.over && d)(await day()), 'read back')).parts, { agents: 0.5, bots: 0.6, ai: 0, workflows: 0, checks: 0 })
  await sleep(500)
  assert.equal(or.hits.length, asked, 'nothing asked meanwhile')
  // the next day
  await rig.stop()
  Object.assign(rig.env, { LAKI_NOW: new Date(Date.now() + 86400e3).toISOString(), LAKI_NOW_AT: String(Date.now()) })
  await rig.start()
  await until(async () => (await chat()).some(m => m.laki && /The cart is fixed/.test(m.text)) && (await chat()).at(-1).text === 'Looked.', 'its wake-up went')
  assert.equal((await day())?.over, undefined)
})

test("A333: a raise lets a routine's ask go the same day; a bot's calls are in its own cap for 10 minutes", async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Looked.' }, { prompt_tokens: 1, completion_tokens: 1, cost: 1.2 }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_METER_MS: '100' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, dayCap: 1 })
  await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Spender' })
  await rig.rpc('botSet', { id: bot.id, burnCap: 1 })
  const app = await rig.connect()
  await rig.rpc('botAsk', { id: bot.id, text: 'look around' })
  await until(() => app.events.find(e => e.ev === 'notice' && /^Spender's own cap: its agents and AI calls spent \$1\.20 in 10 minutes, its cap is \$1\..*Most of it: Spender \$1\.20/.test(e.text)), 'its own burn cap')
  await until(async () => (await rig.rpc('state')).day?.over, 'the day over')
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'the daily look', when: 'every day at 9am', name: 'Daily' })
  await rig.rpc('scheduleRun', { id: s.id })
  const run = async () => (await rig.rpc('state')).runs.find((r: any) => r.schedule === s.id)
  await sleep(500)
  assert.deepEqual([(await run()).state, or.hits.length], ['running', 1], 'it waits, not failed')
  assert.deepEqual(await rig.rpc('dayMore', { usd: 5 }), { over: false })
  await until(async () => (await run()).state === 'done', 'it went')
  await assert.rejects(rig.rpc('dayMore', { usd: 5 }), /isn't reached/)
})

test("A357: a card Laki put up itself (its cap's Add and go on) isn't the bot's to take back or to replace: it stays, its buttons live", async t => {
  const or = await openrouter(t, [], (b: any) => {
    const q = said(b.messages.findLast((m: any) => m.role === 'user'))
    if (b.tool_choice === 'none') return reply({ content: 'Half done.' })
    if (/TAKE BACK/.test(q)) return b.messages.at(-1).role === 'tool' ? reply({ content: 'Tried.' }) : call('laki_ask', { withdraw: true })
    if (/PUT ANOTHER/.test(q)) return b.messages.at(-1).role === 'tool' ? reply({ content: 'Tried.' }) : call('laki_ask', { question: 'Which?', options: ['a', 'b'], replace: true })
    return reply({ content: '', tool_calls: [{ id: `s${Math.random()}`, type: 'function', function: { name: 'laki_state', arguments: '{}' } }] }, { prompt_tokens: 1, completion_tokens: 1, cost: 1 })
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Spender' })
  await rig.rpc('botSet', { id: bot.id, cap: 1 })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat as any[]
  await rig.rpc('botAsk', { id: bot.id, text: 'look at everything' })
  const card = async () => (await chat()).find(m => m.ask?.act?.kind === 'follow')
  assert.deepEqual((await card()).ask.options, ['Add $1 today and go on', 'Leave it'])
  await rig.rpc('botSet', { id: bot.id, capAdd: 5 }) // room for its wake-ups
  let now = Date.now()
  for (const note of ['TAKE BACK', 'PUT ANOTHER']) {
    const tried = (await chat()).filter(m => m.text === 'Tried.').length
    await rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, in: '10m', note })
    await rig.rpc('scheduleTick', { now: (now += 11 * 60e3) })
    await until(async () => (await chat()).filter(m => m.text === 'Tried.').length > tried, note)
    assert.equal((await card()).ask.picked, undefined, note)
  }
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: (await card()).ask.id, n: 1 })
  assert.equal((await card()).ask.picked, 'Leave it')
})

test("A348: codex past its bot's cap mid-turn is ended there, its words and card as claude's, the spend counted once; under it, untouched; Your endpoint's rounds count by the model's price", async t => {
  const or = await openrouter(t, [], (body: any) => (body.tool_choice === 'none' ? reply({ content: 'One look done.' }, { prompt_tokens: 10, completion_tokens: 1 } as any) : { ...reply({ content: '', tool_calls: [{ id: `s${Math.random()}`, type: 'function', function: { name: 'laki_state', arguments: '{}' } }] }, { prompt_tokens: 20_000, completion_tokens: 1000 } as any), model: 'claude-sonnet-5-5' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_BOT_CAP_MS: '100', FAKE_CODEX_USAGE: JSON.stringify({ input_tokens: 200_000, cached_input_tokens: 0, output_tokens: 20_000 }) } })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Coder', backend: 'codex' })
  await rig.rpc('botSet', { id: bot.id, backend: 'codex', cap: 0.05 })
  const chat = async (id = bot.id) => (await rig.rpc('aiState', { chat: `bot:${id}` })).chat as any[]
  const spent = async (id = bot.id) => (await rig.rpc('state')).bots.find((b: any) => b.id === id).spent.usd as number
  const t0 = Date.now()
  await rig.rpc('botAsk', { id: bot.id, text: 'spend and wait' })
  assert.ok(Date.now() - t0 < 10_000, 'ended by the timer')
  const said = (await chat()).slice(-2)
  assert.deepEqual(said.map(m => [m.role, m.text]), [['ai', 'Half of it is done.'], ['ai', 'I stopped here: my $0.05 a day is spent.']])
  assert.deepEqual(said[1].ask.options, ['Add $0.05 today and go on', 'Leave it'])
  assert.ok(!(await chat()).some(m => m.role === 'error'))
  const usd = await spent()
  assert.ok(usd > 0.05)
  const calls = (await rig.rpc('aiState')).calls.filter((c: any) => c.bot === bot.id)
  assert.equal(calls.length, 1, 'no retry, no fallback')
  assert.ok(Math.abs(calls[0].cost - usd) < 0.01, 'counted once')
  // under its cap: as ever
  const rich = await rig.rpc('botAdd', { name: 'Rich' })
  await rig.rpc('botSet', { id: rich.id, backend: 'codex', cap: 500 })
  await rig.rpc('botAsk', { id: rich.id, text: 'count' })
  assert.match((await chat(rich.id)).at(-1).text, /projects, asked: /)
  // Your endpoint, a model whose price Laki knows: a round at a time ($0.06 or more each)
  await rig.rpc('settingsSet', { aiEndpoint: { url: `${or.url}/v1`, model: 'claude-sonnet-5-5' } })
  const mine = await rig.rpc('botAdd', { name: 'Mine' })
  await rig.rpc('botSet', { id: mine.id, backend: 'endpoint', cap: 0.1 })
  await rig.rpc('botAsk', { id: mine.id, text: 'look at everything' })
  assert.match((await chat(mine.id)).at(-1).text, /^I stopped here: my \$0\.1 a day is spent/)
  assert.ok(or.hits.length <= 5, `${or.hits.length} rounds`)
  assert.ok((await spent(mine.id)) >= 0.1)
})

test('A341: a secret its site refuses: one row in Needs attention however often, the bot told; a new value, a 200 or the bot off clears it; one 403 alone is nothing; one that ends in 10 days: a row, in 40 none; its day the window’s alone', async t => {
  const or = await openrouter(t, [])
  let code = 401
  let head = {}
  const srv = createServer((_, r) => void r.writeHead(code, head).end('{}'))
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => srv.close())
  const site = `127.0.0.1:${(srv.address() as { port: number }).port}`
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_HEALTH_MS: '1' } })
  await rig.rpc('aiKey', { key: ['fake', 'key'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Keeper' })
  const value = ['a', 'made', 'up', 'value'].join('-')
  const set = (o: object = {}) => rig.rpc('botVaultSet', { id: bot.id, name: 'SITE_KEY', sites: [site], value, ...o })
  const rows = async () => (await rig.rpc('health')).filter((r: { id: string }) => r.id.startsWith('vault:'))
  const go = async (status: number) => {
    code = status
    or.answers.push(call('laki_bot_http', { url: `http://${site}/x`, headers: { Authorization: 'Bearer {{vault:SITE_KEY}}' } }), reply({ content: 'ok' }))
    await rig.rpc('botAsk', { id: bot.id, text: `try ${status}` })
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
    return said(or.hits.at(-1)!.body.messages.findLast((m: any) => m.role === 'tool'))
  }
  await set()
  assert.deepEqual(await rows(), [])
  assert.match(await go(401), /refused SITE_KEY\. It's on the user's Needs attention list/)
  const [row, ...none] = await rows()
  assert.equal(none.length, 0)
  assert.equal(row.what, `${site} refused Keeper's SITE_KEY (401): it ended, or was taken back. Put a new one in its vault`)
  assert.equal(row.link, `laki://bots/${bot.id}?tab=vault`)
  await go(401)
  assert.deepEqual((await rows()).map((r: { id: string }) => r.id), [row.id], 'again: the same row')
  await rig.rpc('botSet', { id: bot.id, off: true })
  assert.deepEqual(await rows(), [], 'off')
  await rig.rpc('botSet', { id: bot.id, off: false })
  await sleep(5) // a value saved after the request, by the clock
  await set()
  assert.deepEqual(await rows(), [], 'a new value')
  await sleep(5)
  assert.doesNotMatch(await go(403), /refused/)
  await go(404)
  await go(403)
  assert.deepEqual(await rows(), [], 'two 403s, not in a row')
  head = { 'x-ratelimit-remaining': '0' }
  for (let i = 0; i < 2; i++) assert.doesNotMatch(await go(403), /refused/)
  assert.deepEqual(await rows(), [], 'its rate limit: not refused')
  head = {}
  await go(403)
  assert.match(await go(403), /refused SITE_KEY/)
  assert.match((await rows())[0].what, /\(403\)/)
  assert.doesNotMatch(await go(200), /refused/)
  assert.deepEqual(await rows(), [], 'it answered')
  // the day it ends, alone (no value) or with one
  const day = (n: number) => (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date(Date.now() + n * 86400_000))
  await set({ value: '', ends: day(10) })
  assert.match((await rows())[0].what, /^Keeper's SITE_KEY ends in 10 days: put a new one in its vault$/)
  await set({ ends: day(40) })
  assert.deepEqual(await rows(), [])
  const ends = async () => (await rig.rpc('botVault', { id: bot.id })).secrets[0].ends
  assert.ok(await ends())
  await set({ value: '', ends: '' })
  assert.equal(await ends(), undefined)
  await set({ value: '', ends: day(5) })
  await set()
  assert.equal(await ends(), undefined, 'a new value with no day: the old one’s day goes')
  await assert.rejects(set({ ends: 'soon' }), /a day, 2027-01-31/)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'an agent')
  await assert.rejects(set({ value: '', ends: day(400), from: { ws: ws.id, tab: tab.id } }), /an agent can't write a bot's vault/)
})

test('A194: its own spend of 7 days by why each turn ran: kept as a fact, an older record by its origin, a torn one a turn without a cost; wake-ups for nothing counted; no agent reads it', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Spender' })
  const by = async () => (r => ({ ...r, by: Object.fromEntries(r.by.map((x: any) => [x.why, [x.turns, x.usd]])) }))(await rig.rpc('botSpendBy', { id: bot.id }))
  assert.deepEqual(await by(), { days: 7, by: {}, quiet: 0, wakes: 0 })
  // a turn of yours, through the daemon: its words say nothing of why
  or.answers.push(reply({ content: 'Done.' }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.5 }))
  await rig.rpc('botAsk', { id: bot.id, text: '- Your check-in: look around' })
  await until(async () => (await by()).by.you, 'yours')
  assert.deepEqual((await by()).by.you, [1, 0.5])
  // records of the other kinds, as the recorder writes them
  const dir = join(rig.data, 'bots', bot.id, 'turns')
  const now = Date.now()
  let n = 0
  const rec = (trigger: object, end?: object | string, at = now - 60_000 - n++ * 1000) => writeFileSync(join(dir, `${at}.jsonl`), line({ kind: 'trigger', at, ...trigger, text: 'x "why":"you" '.repeat(300) }) + line({ kind: 'call', at, name: 'laki_state', args: '{}', result: '' }) + (end === undefined ? '' : typeof end === 'string' ? end : line({ kind: 'end', at, ms: 5, ...end })))
  rec({ why: 'routine', origin: 'routine: Morning' }, { text: 'Kept', cost: 0.1 })
  rec({ why: 'wake', origin: 'wake-up' }, { quiet: true, text: 'Nothing new', cost: 0.02 })
  rec({ why: 'checkin', origin: 'check-in' }, { quiet: true, text: 'Nothing new' })
  rec({ why: 'wake', origin: 'wake-up' }, { text: 'Sent', cost: 0.03 })
  rec({ origin: 'another bot: Lead' }, { text: 'Ok', cost: 0.2 }) // from before why was kept
  rec({ origin: 'event: \\"x' }, { text: 'Ok' })
  rec({ origin: 'somebody' }, { text: 'Ok' })
  rec({}, '{"kind":"end","at":1,"ms":5,"te') // torn
  rec({ why: 'you' }, { cost: 9 }, now - 8 * 86_400_000) // past 7 days
  assert.deepEqual(await by(), { days: 7, by: { you: [1, 0.5], bot: [1, 0.2], routine: [1, 0.1], wake: [2, 0.05], other: [2, 0], checkin: [1, 0], event: [1, 0] }, quiet: 2, wakes: 3 })
  const said = (await rig.cli('bot', 'cost', 'Spender', '--by')).out
  assert.match(said, /the last 7 days/)
  assert.match(said, /Wake-ups\s+2\s+\$0\.05/)
  assert.match(said, /2 of its 3 wake-ups found nothing new/)
  assert.equal(typeof GATES.botSpendBy.agent, 'object', 'never an agent\'s')
})
