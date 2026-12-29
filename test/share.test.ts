// Shared tabs (remote.ts' shareStart, daemon/share.ts): a tab as a read-only page at a quick tunnel's /s/<uuid>, an agent's
// chat from its transcript (claude's, codex's) or the terminal's text; kept up to date; its own server, never the API.
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { chatOf, meterCost, meterNew, meterOf, redact, shareBody, shareMd } from '../src/daemon/share.ts'
import { costOf, partsTokens } from '../src/shared/prices.ts'
import { until, shared, SLOW } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const line = (o: object) => `${JSON.stringify(o)}\n`
const claudeSays = (type: 'user' | 'assistant', content: unknown, more = {}) => line({ type, message: { role: type, content }, ...more })

test("#10: a search step's results on its tool line (found): WebSearch's pages, Grep's files with their first line and count, Glob's; a failed one none; read a chunk at a time", () => {
  const use = (id: string, name: string, input: object) => claudeSays('assistant', [{ type: 'tool_use', id, name, input }])
  const res = (id: string, r: object, err = false) => claudeSays('user', [{ type: 'tool_result', tool_use_id: id, content: 'x', ...(err && { is_error: true }) }], { toolUseResult: r })
  const out: any[] = []
  chatOf('claude', claudeSays('user', 'find it') + use('t1', 'Bash', { command: 'ls' }) + use('t2', 'WebSearch', { query: 'electron mute' }), out)
  chatOf('claude', res('t2', { query: 'electron mute', results: [{ tool_use_id: 's', content: [{ title: 'webContents', url: 'https://www.electronjs.org/docs/api/web-contents' }, { title: 'bad', url: 'javascript:alert(1)' }] }, 'a summary'] }) +
    use('t3', 'Grep', { pattern: 'mute' }) + use('t4', 'Glob', { pattern: '**/*.tsx' }) + use('t5', 'Grep', { pattern: 'x' }) +
    res('t3', { mode: 'content', filenames: [], content: 'src/a.ts:12:mute()\nsrc/a.ts:40:muted\nsrc/b/c.ts:3-  mute' }) + res('t4', { filenames: ['src/App.tsx', 'src/ui.tsx'], numFiles: 2 }) + res('t5', { mode: 'files_with_matches', filenames: ['x.ts'] }, true), out)
  const tool = out.find(x => x.who === 'tool')
  assert.equal(tool.text.split('\n').length, 5)
  assert.deepEqual(tool.found, [
    { step: 1, kind: 'web', query: 'electron mute', items: [{ title: 'webContents', url: 'https://www.electronjs.org/docs/api/web-contents' }] },
    { step: 2, kind: 'files', items: [{ path: 'src/a.ts', line: 12, n: 2 }, { path: 'src/b/c.ts', line: 3, n: 1 }] },
    { step: 3, kind: 'files', items: [{ path: 'src/App.tsx' }, { path: 'src/ui.tsx' }] },
  ])
})

test('share: transcripts as what was said, Markdown, the page escaped', () => {
  const claude =
    claudeSays('user', 'add <b>CSV</b> export') +
    claudeSays('user', '<command-name>/clear</command-name>') +
    claudeSays('user', 'meta', { isMeta: true }) +
    claudeSays('assistant', [{ type: 'thinking', thinking: 'hm' }, { type: 'text', text: 'On it: [docs](javascript:alert(1)) and [site](https://x.dev)' }]) +
    claudeSays('assistant', [{ type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }]) +
    claudeSays('assistant', [{ type: 'tool_use', name: 'Read', input: { file_path: '/r/a.ts' } }]) +
    claudeSays('user', [{ type: 'tool_result', content: 'ok' }]) +
    claudeSays('assistant', [{ type: 'text', text: 'side' }], { isSidechain: true }) +
    claudeSays('assistant', [{ type: 'text', text: 'Done.' }]) +
    'not json\n'
  const said = chatOf('claude', claude)
  assert.deepEqual(said, [
    { who: 'you', text: 'add <b>CSV</b> export' },
    { who: 'agent', text: 'On it: [docs](javascript:alert(1)) and [site](https://x.dev)' },
    { who: 'tool', text: 'Bash: npm test\nRead: /r/a.ts' },
    { who: 'agent', text: 'Done.' },
  ])
  const codex =
    line({ type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>…' }] } }) +
    line({ type: 'event_msg', payload: { type: 'user_message', message: 'fix it' } }) +
    line({ type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: '{"command":["bash","-lc","npm test"]}' } }) +
    line({ type: 'response_item', payload: { type: 'custom_tool_call', name: 'apply_patch', input: '*** Begin Patch\n*** Update File: a.ts\n@@\n*** Add File: b.ts\n*** End Patch' } }) +
    line({ type: 'event_msg', payload: { type: 'agent_message', message: 'Fixed.' } })
  assert.deepEqual(chatOf('codex', codex), [
    { who: 'you', text: 'fix it' },
    { who: 'tool', text: 'shell: bash -lc npm test\napply_patch: a.ts, b.ts' },
    { who: 'agent', text: 'Fixed.' },
  ])
  // read in parts: a chat goes on where the last part left it
  const parts = chatOf('claude', claudeSays('assistant', [{ type: 'text', text: 'a' }]))
  chatOf('claude', claudeSays('assistant', [{ type: 'text', text: 'b' }]), parts)
  assert.deepEqual(parts, [{ who: 'agent', text: 'a\n\nb' }])

  assert.equal(shareMd('T', 'Claude Code', said), '# T\n\n**You**\n\nadd <b>CSV</b> export\n\n**Claude Code**\n\nOn it: [docs](javascript:alert(1)) and [site](https://x.dev)\n\n> ⚙ Bash: npm test  \n> ⚙ Read: /r/a.ts\n\n**Claude Code**\n\nDone.\n')
  assert.equal(shareMd('T', 'x', [{ who: 'screen', text: 'a ``` b' }]), '# T\n\n````\na ``` b\n````\n', 'a fence longer than any in it')
  const body = shareBody('Claude Code', said)
  assert.ok(!body.includes('<b>') && body.includes('add &#60;b&#62;CSV&#60;/b&#62; export'), 'what was said is text, never HTML')
  assert.ok(!body.includes('javascript:') && body.includes('<a href="https://x.dev" target="_blank" rel="noopener noreferrer nofollow">site</a>'), 'links: http(s) only')
  assert.match(body, /<details class="tools" open><summary>2 tool calls<\/summary><div>Bash: npm test<\/div><div>Read: \/r\/a.ts<\/div><\/details>/)
  assert.equal(shareBody('x', []), '<p class="empty">Nothing here yet.</p>')
})

test('share: token-shaped strings masked; a picture shown as its link (L9)', () => {
  const said = [
    'export OPENAI_API_KEY=sk-proj-abcdefghijklmnop1234',
    'gh auth token: ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123',
    'curl -H "Authorization: Bearer abcdefghijklmnopqrstuvwx" https://x.dev/api?token=s3cr3t&page=2',
    'AKIAIOSFODNN7EXAMPLE and xoxb-1234567890-abcdef and eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.abcdefghijkl',
  ].join('\n')
  const out = redact(said)
  for (const s of ['sk-proj-abcdefghijklmnop1234', 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123', 'abcdefghijklmnopqrstuvwx', 's3cr3t', 'AKIAIOSFODNN7EXAMPLE', 'xoxb-1234567890-abcdef', 'eyJhbGciOiJIUzI1NiJ9']) assert.ok(!out.includes(s), s)
  assert.match(out, /Bearer ••••/)
  assert.match(out, /\?token=••••&page=2/)
  assert.equal(redact('git push origin main; npm test'), 'git push origin main; npm test') // plain words stay
  // more shapes: Stripe, Google, npm, Hugging Face, a PEM private key, a URL's password, a NAME=value that says secret
  const more = [
    'STRIPE=sk_live_abcdefghijklmnop12',
    'maps key AIzaSyA1234567890abcdefghijklmnopqrstu',
    '//registry.npmjs.org/:_authToken=npm_abcdefghijklmnopqrstuvwxyz0123456789',
    'HF hf_abcdefghijklmnopqrstuvwxyz0123456789',
    '-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----',
    'psql postgres://me:hunter22@db.example.com:5432/app',
    'export DB_PASSWORD="correct horse"',
    'MY_API_KEY: abcd1234efgh',
  ].join('\n')
  const masked = redact(more)
  for (const s of ['sk_live_abcdefghijklmnop12', 'AIzaSyA1234567890abcdefghijklmnopqrstu', 'npm_abcdefghijklmnopqrstuvwxyz0123456789', 'hf_abcdefghijklmnopqrstuvwxyz0123456789', 'b3BlbnNzaC1rZXktdjEAAAAA', 'hunter22', 'correct horse', 'abcd1234efgh']) assert.ok(!masked.includes(s), s)
  assert.match(masked, /postgres:\/\/me:••••@db\.example\.com/)
  assert.equal(redact('MAX_TOKENS=4096 TOKEN_TTL: 3600'), 'MAX_TOKENS=4096 TOKEN_TTL: 3600') // numbers aren't secrets
  assert.equal(redact('the token: see the docs; a password field; https://example.com/a:b@c'), 'the token: see the docs; a password field; https://example.com/a:b@c') // words about secrets, a path with a colon
  // long text stays quick (an unbounded scheme or NAME backtracked: 100 KB took seconds, inside the daemon)
  for (const long of ['sk-'.repeat(34_000), 'TOKEN'.repeat(20_000), 'eyJaaaaaaaaa.'.repeat(8_000), 'eyJ-'.repeat(25_000), 'x://a'.repeat(20_000)]) {
    const at = performance.now()
    redact(long)
    assert.ok(performance.now() - at < 200 * SLOW, `${long.slice(0, 6)}…: ${Math.round(performance.now() - at)} ms`)
  }
  const body = shareBody('Claude', [{ who: 'agent', text: 'Look: ![the chart](https://evil.example/pixel.png)' }])
  assert.doesNotMatch(body, /<img/)
  assert.match(body, /<a href="https:\/\/evil\.example\/pixel\.png"[^>]*>the chart<\/a>/)
})

test('share: a tab read-only at its link, kept up to date; the API out of its reach; stopped with the tab', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  await assert.rejects(rig.rpc('shareStart', { tab: tab.id }), /cloudflared isn't installed: brew install cloudflared/)
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(rig.home, 'bin/cloudflared'))
  // its transcript, where claude keeps it ($HOME/.claude: the rig's)
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${tab.resumeId}.jsonl`)
  writeFileSync(file, claudeSays('user', 'add CSV export') + claudeSays('assistant', [{ type: 'text', text: 'Added **CSV**.' }]))

  const { url } = await rig.rpc('shareStart', { tab: tab.id })
  const [, port, id] = /^https:\/\/fake-(\d+)\.trycloudflare\.com\/s\/([0-9a-f-]{36})$/.exec(url)!
  assert.equal((await rig.rpc('shareStart', { tab: tab.id })).url, url, 'shared once')
  assert.deepEqual((await rig.tab(ws.id)).share, { url }, 'the view has its link (no hours: until stopped)')
  const at = `http://127.0.0.1:${port}/s/${id}`
  const page = await fetch(at)
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-security-policy')!, /default-src 'none'; style-src 'nonce-[^']+'; script-src 'nonce-/)
  const html = await page.text()
  assert.match(html, /<section class="m you"><div class="who">You<\/div><div class="md"><p>add CSV export<\/p><\/div><\/section><section class="m agent"><div class="who">Claude Code<\/div><div class="md"><p>Added <strong>CSV<\/strong>.<\/p>/)
  assert.equal(await (await fetch(`${at}.md`)).text(), `# ${tab.name}\n\n**You**\n\nadd CSV export\n\n**Claude Code**\n\nAdded **CSV**.\n`)
  assert.match((await fetch(`${at}.md?download=1`)).headers.get('content-disposition')!, /^attachment; filename="[\w.-]+\.md"$/)
  const j = await (await fetch(`${at}.json?v=1`)).json()
  assert.deepEqual([j.v, j.body], [1, undefined], 'the same version: no body')
  // the chat goes on: the page's next ask has it (a half-written line waits for its end)
  appendFileSync(file, claudeSays('user', 'and tests') + '{"type":"assistant","mess')
  const next = await until(async () => (x => x.v > 1 && x)(await (await fetch(`${at}.json?v=1`)).json()), 'the new version', 5000)
  assert.match(next.body, /and tests/)
  assert.match(next.sub, /^Live/)
  // only the pages: not the daemon's API, nor another id
  assert.equal((await fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', body: '{"method":"state"}' })).status, 404)
  assert.equal((await fetch(`http://127.0.0.1:${port}/s/00000000-0000-0000-0000-000000000000`)).status, 404)
  assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 404)

  // a shell: its terminal's text
  const sh = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell' })
  await until(async () => (await rig.screen(sh.id)).includes('$'), 'the shell prompt')
  await rig.rpc('input', { tab: sh.id, data: 'echo shared-$((40+2))\r' })
  const shUrl = (await rig.rpc('shareStart', { tab: sh.id })).url
  assert.equal(new URL(shUrl).host, new URL(url).host, 'one tunnel for all')
  const shAt = `http://127.0.0.1:${port}${new URL(shUrl).pathname}`
  await until(async () => (await (await fetch(`${shAt}.md`)).text()).includes('shared-42'), 'the shell’s text', 5000)

  // closing the tab stops its share; the last one stops the server and the tunnel
  await rig.rpc('tabClose', { id: sh.id })
  assert.equal((await fetch(`${shAt}.json`)).status, 404)
  await rig.rpc('shareStop', { tab: tab.id })
  assert.equal((await rig.tab(ws.id)).share, undefined)
  await assert.rejects(fetch(at), 'its server is gone')

  // for some hours: the view says until when; past it, the link is dead (the tick, or a reader's next ask)
  await assert.rejects(rig.rpc('shareStart', { tab: tab.id, hours: 5 }), /for how long: 1, 8, 24 hours, or 0/)
  const t0 = Date.now()
  const timed = await rig.rpc('shareStart', { tab: tab.id, hours: 1 })
  assert.ok(timed.until >= t0 + 3600e3 && timed.until <= Date.now() + 3600e3)
  assert.equal((await rig.tab(ws.id)).share.until, timed.until)
  await rig.rpc('shareTick', { now: Date.now() + 30 * 60e3 })
  assert.ok((await rig.tab(ws.id)).share, 'not yet')
  await rig.rpc('shareTick', { now: timed.until + 1 })
  assert.equal((await rig.tab(ws.id)).share, undefined, 'its hours are up')
  await until(() => /cloudflared \d+ stopped/.test(readFileSync(rig.env.FAKE_LOG, 'utf8')), 'the tunnel stopped')
})

test("pi: its session file as what was said (chatOf): your words, its answers, its tools by name (a failed one counted); the Reader reads a pi tab's as it grows", async t => {
  const pi = (message: object) => line({ type: 'message', id: 'm', parentId: null, timestamp: '2026-11-29T10:00:00.000Z', message })
  const ids = new Map<string, number>()
  const said = chatOf('pi', line({ type: 'session', version: 3, id: 's', cwd: '/r' }) + pi({ role: 'user', content: 'add CSV export' }) + pi({ role: 'assistant', content: [{ type: 'thinking', thinking: 'hm' }, { type: 'text', text: 'On it.' }, { type: 'toolCall', id: 'c1', name: 'read', arguments: { path: '/r/a.ts' } }] }) + pi({ role: 'assistant', content: [{ type: 'toolCall', id: 'c2', name: 'bash', arguments: { command: 'npm test' } }] }) + pi({ role: 'toolResult', toolCallId: 'c2', toolName: 'bash', content: [{ type: 'text', text: 'no' }], isError: true }) + line({ type: 'model_change', provider: 'x', modelId: 'y' }) + pi({ role: 'assistant', content: [{ type: 'text', text: 'Done.' }] }), [], undefined, ids)
  assert.deepEqual(said.map(s => [s.who, s.text, s.fail]), [['you', 'add CSV export', undefined], ['agent', 'On it.', undefined], ['tool', 'Read: /r/a.ts\nBash: npm test', 1], ['agent', 'Done.', undefined]])
  assert.equal(said[0].at, Date.parse('2026-11-29T10:00:00.000Z'))
  // a pi tab: chatRead reads its session file, then only what's new
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'pi', prompt: 'hello pi' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its session')
  const r = await until(async () => (x => x.said?.some((s: any) => s.who === 'agent') && x)(await rig.rpc('chatRead', { tab: tab.id })), 'its answer')
  assert.deepEqual(r.said.map((s: any) => [s.who, s.text]), [['you', 'hello pi'], ['agent', 'answer: hello pi']])
  assert.deepEqual(await rig.rpc('chatRead', { tab: tab.id, v: r.v }), { v: r.v, live: true }, 'nothing new (its file watched: A5)')
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle')
  await rig.rpc('input', { tab: tab.id, data: 'use a tool\r' })
  const r2 = await until(async () => (x => x.said?.length === 5 && x)(await rig.rpc('chatRead', { tab: tab.id, v: r.v })), 'the next turn')
  assert.deepEqual(r2.said.slice(2).map((s: any) => [s.who, s.text, s.fail]), [['you', 'use a tool', undefined], ['tool', 'Bash: npm test', 1], ['agent', 'answer: use a tool', undefined]])
})

test("pi's own cost: usage.cost (a number or its total) as it is; none, 0 or a wild one: Laki's prices; tokens without it", () => {
  const ans = (id: string, model: string, cost?: unknown) => JSON.stringify({ type: 'message', id, timestamp: '2026-11-29T10:00:00.000Z', message: { role: 'assistant', model, usage: { input: 1000, output: 100, cacheRead: 0, cacheWrite: 0, ...(cost !== undefined && { cost }) } } }) + '\n'
  const m = meterOf('pi', ans('a', 'claude-sonnet-4-5', { input: 0.003, output: 0.0015, total: 0.0045 }) + ans('b', 'claude-sonnet-4-5', 0.01) + ans('c', 'kimi-k9', { total: 0.002 }) + ans('d', 'claude-haiku-4-5') + ans('e', 'local-q', { total: 0 }) + ans('f', 'claude-haiku-4-5', 5000), meterNew())
  assert.ok(Math.abs(m.by['claude-sonnet-4-5'].usd - 0.0145) < 1e-12, 'its own, added up')
  assert.equal(partsTokens(m.by['claude-sonnet-4-5']), 2200, 'usd is no tokens')
  assert.equal(m.tokens, 6600)
  assert.equal(costOf('kimi-k9', m.by['kimi-k9']), 0.002, 'a model no table has: priced by what pi said')
  assert.equal(m.by['claude-haiku-4-5'].usd, undefined, "none, or past $1,000: Laki's table")
  assert.equal(costOf('claude-haiku-4-5', m.by['claude-haiku-4-5']), costOf('claude-haiku-4-5', { in: 2000, out: 200 }))
  const c = meterCost(m.by)
  assert.deepEqual(c.none, { 'local-q': 1100 }, '0: pi had no price for it, not free')
  assert.ok(Math.abs(c.cost - (0.0145 + 0.002 + costOf('claude-haiku-4-5', { in: 2000, out: 200 })!)) < 1e-12)
})
