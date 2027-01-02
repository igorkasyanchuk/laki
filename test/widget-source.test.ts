// An extension's data from somewhere other than its fetch: a text typed in, a file of this Mac or a URL, picked on its
// card (widgetSet source) or given by widget.json; JSON is its data, anything else { text }
import { capOk, capSays, spentMore } from '../src/daemon/widgetSpend.ts'
import { strict as assert } from 'node:assert'
import { createServer } from 'node:http'
import { rmSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const find = async (rig: any, id: string) => ((await rig.rpc('state')).widgets ?? []).find((w: any) => w.id === id)

test('sources: static, file and URL, each JSON or { text }; its fetch again; widget.json says the first', async t => {
  const rig = await world(t)
  const make = (id: string, m: object) => {
    mkdirSync(join(rig.data, 'widgets', id), { recursive: true })
    writeFileSync(join(rig.data, 'widgets', id, 'widget.json'), JSON.stringify(m))
  }
  make('n', { name: 'N', fetch: 'echo \'{"n": 1}\'', ui: { type: 'text', value: 'n={{n}} {{text}}' }, sample: { n: 0 } })
  make('note', { name: 'Note', source: { kind: 'static', text: '# Hi\n\nthere' }, ui: { type: 'markdown', value: '{{text}}' } })
  make('bare', { name: 'Bare', ui: { type: 'text', value: '{{n}}' } })
  await rig.rpc('widgetReload')
  // a typed-in text shows off, before anything is fetched or kept
  assert.match(await rig.rpc('widgetRender', { id: 'note' }), /<h1>Hi<\/h1>/)
  assert.match(await rig.rpc('widgetRender', { id: 'note', sample: true }), /<h1>Hi<\/h1>/)
  // a source picked while it's on is read at once (a fetch of its own)
  const shows = (id: string, re: RegExp) => until(async () => re.test(await rig.rpc('widgetRender', { id })), `${id} shows ${re}`)
  const idle = (id: string) => until(async () => !(await find(rig, id)).running, `${id} done fetching`)
  let w = await find(rig, 'n')
  assert.deepEqual([w.source, w.ownFetch], [{ kind: 'fetch' }, true])

  // widget.json's static text: shown with no fetch at all, on or off
  assert.deepEqual((await find(rig, 'note')).source, { kind: 'static', text: '# Hi\n\nthere' })
  await rig.rpc('widgetSet', { id: 'note', on: true })
  assert.match(await rig.rpc('widgetRender', { id: 'note' }), /<h1>Hi<\/h1>/)
  assert.equal((await find(rig, 'note')).every, undefined, 'nothing to fetch on a schedule')

  // typed in on its card: JSON is the data at once, even while off
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'static', text: '{"n": 7}' } })
  assert.match(await rig.rpc('widgetRender', { id: 'n' }), /n=7/)
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'static', text: '{bad' } })
  w = await find(rig, 'n')
  assert.match(w.error, /not JSON/)
  assert.match(await rig.rpc('widgetRender', { id: 'n' }), /n=7/, 'the last good data stays')
  // a note that starts with a link is words, not broken JSON
  await rig.rpc('widgetSet', { id: 'note', source: { kind: 'static', text: '[Runbook](https://x.dev) first' } })
  assert.equal((await find(rig, 'note')).error, undefined)
  assert.match(await rig.rpc('widgetRender', { id: 'note' }), /href="https:\/\/x.dev"/)
  await rig.rpc('widgetSet', { id: 'note', source: null })

  // a file, read as it fetches: relative to its folder, ~ is home; words are { text }
  await rig.rpc('widgetSet', { id: 'n', on: true })
  writeFileSync(join(rig.env.HOME, 'note.md'), 'plain words')
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'file', path: '~/note.md' } })
  await shows('n', /n= plain words/)
  writeFileSync(join(rig.data, 'widgets', 'n', 'd.json'), '{"n": 9}')
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'file', path: 'd.json' } })
  await shows('n', /n=9/)
  await idle('n')
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'file', path: '~/gone.json' } })
  await until(async () => /no file ~\/gone.json/.test((await find(rig, 'n')).error ?? ''), 'no such file: said')

  // a URL: its JSON; an HTTP error says its status, not its query
  const srv = createServer((q, r) => (q.url?.startsWith('/ok') ? r.end('{"n": 42}') : ((r.statusCode = 503), r.end('down'))))
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => srv.close())
  const base = `http://127.0.0.1:${(srv.address() as any).port}`
  await idle('n')
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'url', url: `${base}/ok` } })
  await shows('n', /n=42/)
  assert.equal((await find(rig, 'n')).every, 5, 'read again every few minutes')
  await idle('n')
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'url', url: `${base}/x?key=SECRET` } })
  const err = await until(async () => (e => /HTTP/.test(e ?? '') && e)((await find(rig, 'n')).error), 'its error')
  assert.match(err, /HTTP 503/)
  assert.doesNotMatch(err, /SECRET/)
  await assert.rejects(rig.rpc('widgetSet', { id: 'n', source: { kind: 'url', url: 'file:///etc/passwd' } }), /http or https/)
  await assert.rejects(rig.rpc('widgetSet', { id: 'n', source: { kind: 'nope' } }), /a source/)
  await assert.rejects(rig.rpc('widgetSet', { id: 'n', source: { kind: 'static', text: 'x'.repeat(70_000) } }), /64 KB/, 'too long: refused, not emptied')
  await assert.rejects(rig.rpc('widgetSet', { id: 'bare', source: { kind: 'fetch' } }), /no fetch of its own/)

  // its own fetch again; null: widget.json's
  await idle('n')
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'fetch' } })
  await shows('n', /n=1/)
  await rig.rpc('widgetSet', { id: 'note', source: { kind: 'static', text: 'mine' } })
  await rig.rpc('widgetSet', { id: 'note', source: null })
  assert.equal((await find(rig, 'note')).source.text, '# Hi\n\nthere')

  // the check reads a source too
  await idle('n')
  await rig.rpc('widgetSet', { id: 'n', source: { kind: 'file', path: 'd.json' } })
  await idle('n')
  const check = await rig.cli('widget', 'check', 'n')
  assert.match(check.out, /✓ fetch: read 8 B from its file/)
})

test('an AI source: the agent of Settings › Extensions (or its own profile) answers its prompt, its last json block the data', async t => {
  const rig = await world(t)
  const dir = join(rig.data, 'widgets', 'slack')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({ name: 'Slack', config: { channel: 'eng' }, source: { kind: 'ai', prompt: 'Sum up #{{config.channel}}', tools: 'mcp__slack, WebFetch' }, sample: { text: 'two decisions' }, ui: { type: 'text', value: '{{text}}|{{tools}}|{{account}}' } }))
  await rig.rpc('settingsSet', { presets: [{ name: 'claude', agent: 'claude' }, { name: 'work', agent: 'claude', env: { TEST_ACCOUNT: 'work' } }, { name: 'cx', agent: 'codex' }] })
  await rig.rpc('widgetReload')
  let w = await find(rig, 'slack')
  assert.equal(w.every, 60, 'an hour unless set: each run costs')
  assert.match(await rig.rpc('widgetRender', { id: 'slack', sample: true }), /two decisions/, 'its sample')
  const shows = (re: RegExp) => until(async () => re.test(await rig.rpc('widgetRender', { id: 'slack' })), `shows ${re}`)
  const idle = () => until(async () => !(await find(rig, 'slack')).running, 'done')

  await rig.rpc('widgetSet', { id: 'slack', on: true }) // turned on: run now, with the prompt filled
  await shows(/Sum up #eng\|mcp__slack, WebFetch\|</)
  const call = rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args.includes('--output-format')).pop()
  assert.ok(call.args.includes('--allowedTools') && !call.args.includes('--tools'), 'the user’s own tools and MCP servers, the named ones unasked')
  assert.match(call.args[call.args.indexOf('--append-system-prompt') + 1], /Change nothing anywhere[\s\S]*two decisions/, 'told the shape: its sample')

  // Settings › Extensions' agent: its env; the source's own profile wins
  await idle()
  await rig.rpc('settingsSet', { widgetAgent: 'work' })
  await rig.rpc('widgetRun', { id: 'slack' })
  await shows(/\|work</)
  await idle()
  await rig.rpc('widgetSet', { id: 'slack', source: { kind: 'ai', prompt: 'words only', profile: 'claude' } })
  await shows(/Just words: words only\|\|</)
  await idle()
  await rig.rpc('widgetSet', { id: 'slack', source: { kind: 'ai', prompt: 'x', profile: 'gone' } })
  await until(async () => /no claude or codex profile gone/.test((await find(rig, 'slack')).error ?? ''), 'a profile gone: said')
  await idle()
  await rig.rpc('widgetSet', { id: 'slack', source: { kind: 'ai', prompt: 'fail now' } })
  await until(async () => /it broke/.test((await find(rig, 'slack')).error ?? ''), "claude's own error")

  // every 15 minutes at most; tools never an option; the check doesn't spend a run
  await rig.rpc('widgetSet', { id: 'slack', every: 5 })
  w = await find(rig, 'slack')
  assert.equal(w.every, 15)
  await assert.rejects(rig.rpc('widgetSet', { id: 'slack', source: { kind: 'ai', prompt: 'x', tools: '--dangerously-skip-permissions' } }), /a source/, 'one argument: never an option of claude’s')
  await rig.rpc('widgetSet', { id: 'slack', source: { kind: 'ai', prompt: 'x', tools: 'Bash(git log --oneline:*)' } })
  const check = await rig.cli('widget', 'check', 'slack')
  assert.match(check.out, /not run: an agent makes its data/)
})

test("F281: an AI source's schema: an answer that fits is its data; prose, half a JSON or another shape leaves the last data, says where, and runs once", async t => {
  const rig = await world(t)
  const dir = join(rig.data, 'widgets', 'shaped')
  mkdirSync(dir, { recursive: true })
  const schema = { type: 'object', required: ['data'], properties: { data: { type: 'object', required: ['n'], properties: { n: { type: 'integer' } } } } }
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({ name: 'Shaped', source: { kind: 'ai', prompt: 'data 1', schema }, sample: { data: { n: 5 } }, ui: { type: 'text', value: 'n is {{data.data.n}} {{text}}' } }))
  await rig.rpc('widgetReload')
  const calls = () => (existsSync(rig.env.FAKE_LOG) ? rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args.includes('--output-format')) : [])
  // one run of a prompt: how many calls it took, and what the extension holds after
  const run = async (prompt: string, with_: object | null = schema) => {
    const n = calls().length
    await rig.rpc('widgetSet', { id: 'shaped', on: true, source: { kind: 'ai', prompt, ...(with_ && { schema: with_ }) } })
    await until(async () => calls().length > n && !(await find(rig, 'shaped')).running, `${prompt} ran`)
    await sleep(600) // a second ask would come now
    return { calls: calls().length - n, error: (await find(rig, 'shaped')).error as string | undefined, html: (await rig.rpc('widgetRender', { id: 'shaped' })) as string }
  }
  const good = await run('data 2')
  assert.deepEqual([good.calls, good.error], [1, undefined])
  assert.match(good.html, /n is 9/)
  const said = calls().pop().args
  assert.match(said[said.indexOf('--append-system-prompt') + 1], /matches this JSON Schema:[\s\S]*"required":\["data"\][\s\S]*A sample/)
  for (const [prompt, why] of [['words only', /\$: no JSON in it/], ['half', /\$: no JSON in it/], ['json other', /\$\.data: missing/]] as const) {
    const r = await run(prompt)
    assert.equal(r.calls, 1, `${prompt}: not asked again`)
    assert.match(r.error ?? '', why, prompt)
    assert.doesNotMatch(r.error ?? '', /Just words|nine/, 'never what it answered')
    assert.match(r.html, /n is 9/, 'its last data')
  }
  const free = await run('words only', null)
  assert.equal(free.error, undefined, 'none given: any answer, as before')
  assert.match(free.html, /Just words/)
  await assert.rejects(rig.rpc('widgetSet', { id: 'shaped', source: { kind: 'ai', prompt: 'x', schema: { type: 'string' } } }), /"object" or "array"/)
  await assert.rejects(rig.rpc('widgetSet', { id: 'shaped', source: { kind: 'ai', prompt: 'x', schema: { type: 'object', $ref: '#/x' } } }), /\$ref/)
})

test("an AI source's agent asks for a tool it may not use: the app's dialog; Always keeps it, Revoke asks again", async t => {
  const rig = await fresh(t, { env: { LAKI_TOOL_WAIT: '3000' } })
  const dir = join(rig.data, 'widgets', 'slack')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({ name: 'Slack', source: { kind: 'ai', prompt: 'slackread #eng', tools: 'mcp__slack' }, sample: { text: 'x' }, ui: { type: 'text', value: '{{text}}|{{tools}}' } }))
  await rig.rpc('widgetReload')
  const shows = (re: RegExp) => until(async () => re.test(await rig.rpc('widgetRender', { id: 'slack' })), `shows ${re}`)
  const idle = () => until(async () => !(await find(rig, 'slack')).running, 'done')
  const app = await rig.connect()
  const ask = (n: number) => until(() => app.events.filter((e: any) => e.ev === 'toolAsk')[n], `ask ${n}`)

  await rig.rpc('widgetSet', { id: 'slack', on: true })
  let q = await ask(0)
  assert.equal(q.perm, 'mcp__claude_ai_Slack__slack_read_channel')
  assert.deepEqual([q.widget, q.name, q.input], ['slack', 'Slack', { channel: 'eng' }])
  const call = rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args.includes('--output-format')).pop()
  assert.equal(call.mcp.cfg.mcpServers.laki_ask.env.LAKI_PERM_EXT, 'slack', 'beside the user’s own servers, not instead')
  assert.ok(!call.args.includes('--strict-mcp-config'))
  await rig.rpc('widgetToolAnswer', { req: q.req, allow: 'deny' })
  await shows(/^[\s\S]*deny\|mcp__slack</)
  await until(() => app.events.some((e: any) => e.ev === 'toolDone' && e.req === q.req), 'the dialogs close')

  await idle()
  let run = rig.rpc('widgetRun', { id: 'slack' }) // a run waits on the answer
  q = await ask(1)
  const late = await rig.connect() // a window opened (or reloaded) while it waits: shown there too
  await until(() => late.events.some((e: any) => e.ev === 'toolAsk' && e.req === q.req), 'the waiting ask, sent to a new window')
  await rig.rpc('widgetToolAnswer', { req: q.req, allow: 'always' })
  await run
  await shows(/allow\|mcp__slack</)
  assert.deepEqual((await find(rig, 'slack')).allowed, ['mcp__claude_ai_Slack__slack_read_channel'])
  await rig.rpc('widgetRun', { id: 'slack' })
  await shows(/allowed\|mcp__slack,mcp__claude_ai_Slack__slack_read_channel</) // unasked now: in --allowedTools
  assert.equal(app.events.filter((e: any) => e.ev === 'toolAsk').length, 2)

  // Revoke (the page): asked again; an agent can't widen it
  await assert.rejects(rig.rpc('widgetSet', { id: 'slack', allow: ['Bash'], agent: true }), /only you can change the tools/)
  await rig.rpc('widgetSet', { id: 'slack', allow: [] })
  assert.equal((await find(rig, 'slack')).allowed, undefined)
  run = rig.rpc('widgetRun', { id: 'slack' })
  await ask(2)
  await run // no answer: a no
  await shows(/>deny\|mcp__slack</)
})

test("an extension's name: written in its widget.json from the page", async t => {
  const rig = await world(t)
  const dir = join(rig.data, 'widgets', 'notes')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({ name: 'Notes', source: { kind: 'static', text: '{"a":1}' }, ui: { type: 'text', value: '{{a}}' } }))
  await rig.rpc('widgetReload')
  assert.equal((await rig.rpc('widgetSet', { id: 'notes', name: '  My notes ' })).name, 'My notes')
  assert.equal(JSON.parse(readFileSync(join(dir, 'widget.json'), 'utf8')).name, 'My notes')
  assert.equal((await rig.rpc('widgetSet', { id: 'notes', name: '' })).name, 'notes', 'empty: its id')
  assert.equal(JSON.parse(readFileSync(join(dir, 'widget.json'), 'utf8')).name, undefined)
  await assert.rejects(rig.rpc('widgetSet', { id: 'notes', name: 'x'.repeat(61) }), /up to 60/)
})

test("an agent's run stops: Resources' Stop, turned off, deleted; a stopped fetch keeps its last data", async t => {
  const rig = await world(t)
  const dir = join(rig.data, 'widgets', 'slow')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({ name: 'Slow', source: { kind: 'ai', prompt: 'quick' }, sample: { text: 'x' }, ui: { type: 'text', value: '{{text}}' }, actions: { wait: { ai: 'slow action' } } }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'slow', on: true })
  await until(async () => /quick/.test(await rig.rpc('widgetRender', { id: 'slow' })), 'its first data')
  await until(async () => !(await find(rig, 'slow')).running, 'done')
  const working = (on: boolean) => until(async () => !!(await find(rig, 'slow')).agent === on, on ? 'its agent at work' : 'its agent stopped')
  const row = async () => (await rig.rpc('resources')).others?.find((o: any) => o.stop === 'agent:slow')

  // Resources' Stop (the inspector's too): the agent ends, the fetch fails as stopped, its data stays
  await rig.rpc('widgetSet', { id: 'slow', source: { kind: 'ai', prompt: 'slow fetch' } })
  await working(true)
  assert.equal((await row())?.name, 'Extension · Slow (AI)', 'a row in Resources with a Stop')
  await rig.rpc('resourceStop', { key: 'agent:slow' })
  await working(false)
  await until(async () => /claude: stopped/.test((await find(rig, 'slow')).error ?? ''), 'failed as stopped')
  assert.match(await rig.rpc('widgetRender', { id: 'slow' }), /quick/, 'its last data kept')
  await until(async () => !(await row()), 'its process gone')

  // an AI action: a new source leaves it be (only the source's own run stops); Stop ends it
  const act = rig.rpc('widgetAction', { id: 'slow', action: 'wait' })
  await working(true)
  await rig.rpc('widgetSet', { id: 'slow', source: { kind: 'static', text: '{"text": "typed"}' } })
  await sleep(300)
  assert.ok((await find(rig, 'slow')).agent, 'the action runs on')
  await rig.rpc('widgetSet', { id: 'slow', source: { kind: 'ai', prompt: 'quick' } })
  await rig.rpc('resourceStop', { key: 'agent:slow' })
  assert.match((await act).error, /stopped/)
  await working(false)

  // turned off: stopped; deleted while one runs: stopped first, then gone
  void rig.rpc('widgetRun', { id: 'slow' })
  await working(true)
  await rig.rpc('widgetSet', { id: 'slow', on: false })
  await working(false)
  await rig.rpc('widgetSet', { id: 'slow', on: true }) // ran a moment ago: waits out its every, so Run now
  void rig.rpc('widgetRun', { id: 'slow' })
  await working(true)
  const t0 = Date.now()
  assert.equal((await rig.rpc('widgetRm', { id: 'slow' })).deleted, 'slow')
  assert.ok(Date.now() - t0 < 5000, 'not the agent’s ten minutes')
  assert.equal(await find(rig, 'slow'), undefined)
  await until(async () => !(await row()), 'its process gone')
})

test('AI actions answer in a dialog, a toast or new data; notify posts what its data says, once each time it reads anew', async t => {
  const rig = await world(t)
  const app = await rig.connect()
  t.after(() => app.ws.close())
  const dir = join(rig.data, 'widgets', 'acts')
  mkdirSync(dir, { recursive: true })
  const m = { name: 'Acts', fetch: `cat ${join(dir, 'n.json')}`, notify: '{{#if n}}{{n}} new{{/if}}', ui: { type: 'stat', value: '{{n}}' }, sample: { n: 1 }, actions: { draft: { ai: 'words: draft for {{arg}} at {{n}}' }, upd: { ai: 'data now' }, ping: { ai: 'toast it', tools: 'mcp__slack__post_message' } } }
  writeFileSync(join(dir, 'widget.json'), JSON.stringify(m))
  writeFileSync(join(dir, 'n.json'), '{"n": 3}')
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'acts', on: true })
  const said = (text: string) => until(() => app.events.find(e => e.ev === 'widget-say' && e.widget === 'acts' && e.notify === text), `notified: ${text}`)
  await said('3 new')
  await until(async () => !(await find(rig, 'acts')).running, 'fetched')

  // a dialog with its words, {{arg}} and the data filled in; no fetch after it (another agent's run would cost)
  const runs = async () => (await rig.rpc('widgetRuns', { id: 'acts' })).runs.length
  const before = await runs()
  const r = await rig.rpc('widgetAction', { id: 'acts', action: 'draft', arg: 'PR 412' })
  assert.equal(r.modal.title, 'Acts · draft')
  assert.equal(r.modal.text, 'Just words: words: draft for PR 412 at 3')
  assert.equal(await runs(), before + 1, 'the action alone, no fetch')
  const ping = await rig.rpc('widgetAction', { id: 'acts', action: 'ping' })
  assert.equal(ping.toast, 'sent')
  const call = rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args.at(-1) === 'toast it').pop()
  assert.equal(call.args[call.args.indexOf('--allowedTools') + 1], 'mcp__slack__post_message')
  // its json's data is the extension's: kept, said by notify
  await rig.rpc('widgetAction', { id: 'acts', action: 'upd' })
  await said('9 new')
  assert.match(await rig.rpc('widgetRender', { id: 'acts' }), />9</)

  // the same words again: nothing; empty, then words again: said again
  const n = () => app.events.filter(e => e.ev === 'widget-say' && e.notify).length
  const was = n()
  writeFileSync(join(dir, 'n.json'), '{"n": 9}')
  await rig.rpc('widgetRun', { id: 'acts' })
  writeFileSync(join(dir, 'n.json'), '{"n": 0}')
  await rig.rpc('widgetRun', { id: 'acts' })
  assert.equal(n(), was)
  writeFileSync(join(dir, 'n.json'), '{"n": 9}')
  await rig.rpc('widgetRun', { id: 'acts' })
  await until(() => n() === was + 1, 'said again')
  const check = await rig.cli('widget', 'check', 'acts', '--no-run')
  assert.doesNotMatch(check.out, /✗|actions\./)
})

// #6: an ask in an extension's name came from anyone (LAKI_PERM_EXT=<id> laki mcp): refused unless one of its agent runs
// is going, no dialog; and an Always was for good, whatever its prompt says since: its tools go when the prompt changes
test("#6: an ask for an extension with no run is refused, no dialog; after its source's prompt changes, its allowed tools are empty", async t => {
  const rig = await fresh(t, { env: { LAKI_TOOL_WAIT: '3000' } })
  const dir = join(rig.data, 'widgets', 'slack')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({ name: 'Slack', source: { kind: 'ai', prompt: 'slackread #eng', tools: 'mcp__slack' }, sample: { text: 'x' }, ui: { type: 'text', value: '{{text}}|{{tools}}' } }))
  await rig.rpc('widgetReload')
  const app = await rig.connect()
  await assert.rejects(rig.rpc('aiPermission', { ext: 'slack', tool: 'Bash', input: { command: 'id' } }), /Slack has no agent running now: only its own run asks for a tool/)
  await sleep(300)
  assert.equal(app.events.filter((e: any) => e.ev === 'toolAsk').length, 0, 'nobody asked')

  // its own run asks; Always keeps it
  await rig.rpc('widgetSet', { id: 'slack', on: true })
  const q = await until(() => app.events.find((e: any) => e.ev === 'toolAsk'), 'its run asks')
  await rig.rpc('widgetToolAnswer', { req: q.req, allow: 'always' })
  await until(async () => !(await find(rig, 'slack')).running, 'done')
  assert.deepEqual((await find(rig, 'slack')).allowed, ['mcp__claude_ai_Slack__slack_read_channel'])
  // the same prompt again (a rescan): kept; another prompt: gone, asked again
  await rig.rpc('widgetReload')
  assert.deepEqual((await find(rig, 'slack')).allowed, ['mcp__claude_ai_Slack__slack_read_channel'])
  await rig.rpc('widgetSet', { id: 'slack', on: false })
  await rig.rpc('widgetSet', { id: 'slack', source: { kind: 'ai', prompt: 'slackread #secrets', tools: 'mcp__slack' } })
  assert.equal((await find(rig, 'slack')).allowed, undefined)
  // and widget.json's prompt edited, read at a scan
  await rig.rpc('widgetSet', { id: 'slack', source: null, allow: ['mcp__claude_ai_Slack__slack_read_channel'] })
  assert.deepEqual((await find(rig, 'slack')).allowed, ['mcp__claude_ai_Slack__slack_read_channel'])
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({ name: 'Slack', source: { kind: 'ai', prompt: 'slackread #hr', tools: 'mcp__slack' }, sample: { text: 'x' }, ui: { type: 'text', value: '{{text}}' } }))
  await rig.rpc('widgetReload')
  assert.equal((await find(rig, 'slack')).allowed, undefined)
})

// #8: an agent could steer an AI source's prompt (run with your allowed tools), a file's path, a URL or an AI action's
// prompt through the settings they read ({{config.x}}): those are yours; a setting nothing reads still changes
test("#8: an agent's change to a setting a source or an AI action's prompt reads is refused; one nothing reads goes", async t => {
  const rig = await world(t)
  const dir = join(rig.data, 'widgets', 'sum')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({
    name: 'Sum',
    config: { channel: { type: 'text', default: 'eng' }, path: 'notes.md', topic: 'x', label: 'Summary' },
    source: { kind: 'ai', prompt: 'Summarize #{{config.channel}}', tools: 'mcp__slack' },
    actions: { ask: { ai: 'What about {{#if config.topic}}{{config.topic}}{{/if}}?' } },
    sample: { text: 'x' },
    ui: { type: 'text', value: '{{config.label}}: {{text}}' },
  }))
  await rig.rpc('widgetReload')
  for (const k of ['channel', 'topic'])
    await assert.rejects(rig.rpc('widgetSet', { id: 'sum', config: { [k]: 'secrets' }, agent: true }), new RegExp(`${k} fills in its source or an AI action's prompt: only you change it`))
  await rig.rpc('widgetSet', { id: 'sum', config: { label: 'Today' }, agent: true })
  assert.equal((await find(rig, 'sum')).config.label, 'Today')
  // a file source's path, a URL's address
  await rig.rpc('widgetSet', { id: 'sum', source: { kind: 'file', path: '{{config.path}}' } })
  await assert.rejects(rig.rpc('widgetSet', { id: 'sum', config: { path: '/etc/passwd' }, agent: true }), /path fills in its source/)
  await rig.rpc('widgetSet', { id: 'sum', source: { kind: 'url', url: 'https://example.com/{{config.path}}' } })
  await assert.rejects(rig.rpc('widgetSet', { id: 'sum', config: { path: 'x' }, agent: true }), /path fills in its source/)
  // yours: any
  await rig.rpc('widgetSet', { id: 'sum', config: { channel: 'general', path: 'b.md' } })
  assert.deepEqual([(await find(rig, 'sum')).config.channel, (await find(rig, 'sum')).config.path], ['general', 'b.md'])
})

test("a URL source reaches this Mac only as written, never by a redirect; elsewhere https at an address on the internet", async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_DNS: JSON.stringify({ 'lan.example': '10.0.0.1', 'home.example': '127.0.0.1' }) } })
  mkdirSync(join(rig.data, 'widgets', 'u'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'u', 'widget.json'), JSON.stringify({ name: 'U', fetch: 'echo \'{"n": 1}\'', ui: { type: 'text', value: 'n={{n}}' }, sample: { n: 0 } }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'u', on: true })
  const srv = createServer((q, r) => (q.url === '/ok' ? r.end('{"n": 42}') : r.writeHead(302, { location: '/ok' }).end()))
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok)) // not 'localhost': a container with no IPv6 network binds ::1 there, and its clients' localhost is 127.0.0.1 only (ADDRCONFIG)
  t.after(() => srv.close())
  const port = (srv.address() as any).port
  const idle = () => until(async () => !(await find(rig, 'u')).running, 'u done fetching')
  const said = async (re: RegExp) => until(async () => (e => re.test(e ?? '') && e)((await find(rig, 'u')).error), `u says ${re}`)
  // this Mac by name: the user's own service, as before
  await idle()
  await rig.rpc('widgetSet', { id: 'u', source: { kind: 'url', url: `http://localhost:${port}/ok` } })
  await until(async () => /n=42/.test(await rig.rpc('widgetRender', { id: 'u' })), 'localhost read')
  // its redirect isn't followed, even to itself
  await idle()
  await rig.rpc('widgetSet', { id: 'u', source: { kind: 'url', url: `http://localhost:${port}/hop` } })
  await said(/redirect/)
  // a name on a private network, or one that resolves to this Mac: refused before any connection
  await idle()
  await rig.rpc('widgetSet', { id: 'u', source: { kind: 'url', url: 'https://lan.example/x.json' } })
  await said(/lan.example isn't on the internet/)
  await idle()
  await rig.rpc('widgetSet', { id: 'u', source: { kind: 'url', url: `https://home.example:${port}/ok` } })
  await said(/home.example isn't on the internet/)
  // plain http to anywhere but this Mac
  await idle()
  await rig.rpc('widgetSet', { id: 'u', source: { kind: 'url', url: 'http://lan.example/x.json?key=SECRET' } })
  const e = await said(/https only/)
  assert.doesNotMatch(e, /SECRET/)  // S16: Laki's own port on this Mac: refused before a request
  await idle()
  await rig.rpc('widgetSet', { id: 'u', source: { kind: 'url', url: `http://127.0.0.1:${rig.info().port}/rpc` } })
  await said(/can't call Laki's own port/)
})

test("F135: what an extension's agent costs a day: counted with its log off, no limit till you set one; past it nothing runs till tomorrow, but yours after a yes; an agent can't set it", async t => {
  const day = Date.parse('2026-03-04T12:00:00')
  const first = { capUsd: 1, spent: spentMore({}, 0.8, day) }
  const s = { ...first, spent: spentMore(first, 0.4, day) }
  assert.deepEqual([s.spent.usd.toFixed(1), s.spent.runs], ['1.2', 2])
  assert.equal(capSays(s, day), 'paused: $1.20 of $1.00 a day: runs again tomorrow')
  assert.equal(capSays(s, day + 86400e3), undefined, 'the next day')
  assert.deepEqual([capOk(''), capOk(null), capOk('0.5')], [undefined, undefined, 0.5])
  assert.throws(() => capOk(0.01), /\$0.05 to \$100/)

  const rig = await world(t)
  const dir = join(rig.data, 'widgets', 'costs')
  mkdirSync(dir, { recursive: true })
  const m = { name: 'Costs', source: { kind: 'ai', prompt: 'words at $0.4' }, sample: { text: 'x' }, ui: { type: 'text', text: '{{text}}' }, actions: { say: { ai: 'words at $0.4 for {{arg}}' }, free: { ai: 'words no price' } } }
  writeFileSync(join(dir, 'widget.json'), JSON.stringify(m))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'costs', on: true })
  const runs = (n: number) => until(async () => (x => x.spent?.runs === n && !x.running && x)(await find(rig, 'costs')), `${n} runs`)
  let v = await runs(1)
  assert.deepEqual([v.spent.usd, v.capUsd, v.paused], [0.4, undefined, undefined], 'no limit unless set')
  await rig.rpc('widgetSet', { id: 'costs', capUsd: 1 })
  assert.equal((await rig.rpc('widgetRun', { id: 'costs' })).ok, true)
  assert.equal((await rig.rpc('widgetAction', { id: 'costs', action: 'say', arg: 'x' })).ok, true, 'an action counts too')
  v = await runs(3)
  assert.match(v.paused, /^paused: \$1\.20 of \$1\.00 a day: runs again tomorrow$/)
  assert.match((await rig.rpc('widgetRun', { id: 'costs' })).error, /paused: \$1\.20 of/, 'the fourth')
  assert.match((await rig.rpc('widgetAction', { id: 'costs', action: 'say', arg: 'x' })).error, /Costs's agent is paused/)
  await rig.rpc('widgetMock', { id: 'costs', data: { text: 'made up' } })
  await assert.rejects(rig.rpc('widgetMock', { id: 'costs', off: true }), /Costs's agent is paused: .*sample data stays/)
  assert.equal((await find(rig, 'costs')).mock, 'edited', 'made-up data still says so')
  assert.equal((await rig.rpc('widgetRun', { id: 'costs', over: true })).ok, true, 'yours, after a yes')
  await runs(4)
  // an agent's: neither the limit nor a run past it
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'costs-agent', noSetup: true })
  const from = { ws: ws.id, tab: (await until(() => rig.tab(ws.id), 'an agent'))!.id }
  await assert.rejects(rig.rpc('widgetSet', { id: 'costs', capUsd: 50, from }), /only you can change its spend a day/)
  assert.equal((await rig.rpc('widgetRun', { id: 'costs', over: true, from })).ok, false)
  // one that names no price: counted
  await rig.rpc('widgetSet', { id: 'costs', capUsd: null })
  assert.equal((await rig.rpc('widgetAction', { id: 'costs', action: 'free' })).ok, true)
  assert.equal((await runs(5)).spent.noCost, 1)
})

test('F135: a Codex agent names no dollars: its tokens at their API price count, so its spend a day holds it too', async t => {
  const rig = await world(t)
  const dir = join(rig.data, 'widgets', 'cxcosts')
  mkdirSync(dir, { recursive: true })
  await rig.rpc('settingsSet', { presets: [{ name: 'claude', agent: 'claude' }, { name: 'cx', agent: 'codex' }] })
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({ name: 'Cx', actions: { say: { ai: `words ${'x '.repeat(20000)}`, profile: 'cx' } } }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'cxcosts', on: true, capUsd: 0.05 })
  assert.equal((await rig.rpc('widgetAction', { id: 'cxcosts', action: 'say' })).ok, true)
  const { spent } = await find(rig, 'cxcosts')
  assert.ok(spent.usd > 0 && spent.runs === 1 && !spent.noCost, JSON.stringify(spent))
})

test('S114: a page’s network: off, the exact https origins you list, or all; checked first, an empty list opens nothing; the user’s alone; a changed list is another hash', async t => {
  const rig = await fresh(t)
  const d = join(rig.home, 'exts', 'dash')
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Dash' }))
  writeFileSync(join(d, 'widget.html'), '<p id="x"></p><script>fetch("https://api.example.com/x")</script>')
  await rig.rpc('settingsSet', { widgetDirs: [join(rig.home, 'exts')] })
  await rig.rpc('widgetReload')
  const view = async () => (await rig.rpc('state')).widgets.find((w: { id: string }) => w.id === 'dash')
  const csp = async () => (await fetch(`http://127.0.0.1:${rig.info().port}/widget/dash?key=${(await view()).key}`)).headers.get('content-security-policy')!
  const hash = async () => (await rig.rpc('widgetWhat', { id: 'dash' })).hash
  const off = /; img-src data:; font-src data:$/
  assert.match(await csp(), off)
  const none = await hash()
  await rig.rpc('widgetSet', { id: 'dash', net: true })
  assert.match(await csp(), /; connect-src https:; img-src data: https:; font-src data: https:$/)
  const all = await hash()
  await rig.rpc('widgetSet', { id: 'dash', net: ['https://cdn.example.com:8443', ' HTTPS://API.example.com/ ', 'https://api.example.com'] })
  assert.deepEqual((await view()).net, ['https://api.example.com', 'https://cdn.example.com:8443'])
  assert.match(await csp(), /; connect-src https:\/\/api\.example\.com https:\/\/cdn\.example\.com:8443; img-src data: https:\/\/api\.example\.com https:\/\/cdn\.example\.com:8443; font-src data: https:\/\/api/)
  const two = await hash()
  await rig.rpc('widgetSet', { id: 'dash', net: ['https://api.example.com'] })
  assert.equal(new Set([none, all, two, await hash()]).size, 4, 'each another hash: asked again')
  for (const bad of ['http://api.example.com', 'https://api.example.com/v1', 'https://me:pw@api.example.com', 'https://*.example.com', '*', 'https:', '', "https://a.example.com;script-src 'unsafe-eval'", 'https://a.example.com?x', 'data:', 7])
    await assert.rejects(rig.rpc('widgetSet', { id: 'dash', net: ['https://ok.example.com', bad] }), /an https site by its origin alone/, String(bad))
  assert.deepEqual((await view()).net, ['https://api.example.com'], 'nothing changed by a refused one')
  await rig.rpc('widgetSet', { id: 'dash', net: [] })
  assert.match(await csp(), off, 'an empty list: nothing')
  assert.equal(await hash(), none)
  for (const net of [true, ['https://api.example.com'], []]) await assert.rejects(rig.rpc('widgetSet', { id: 'dash', net, agent: true }), /only you can change its network access/)
  await rig.rpc('widgetSet', { id: 'dash', net: true })
  await rig.rpc('widgetSet', { id: 'dash', net: false, agent: true }) // off is anyone's
  assert.match(await csp(), off)
})

test('F263: a folder, a project and a branch as a fetch gets them: a full path, the project’s folder and id, the name; a private one in Recording mode empty; only yours to set; Check says one that is gone', async t => {
  const rig = await fresh(t)
  const dir = join(rig.data, 'widgets', 'picks')
  mkdirSync(dir, { recursive: true })
  mkdirSync(join(rig.home, 'notes'))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  writeFileSync(join(dir, 'widget.json'), JSON.stringify({
    name: 'Picks',
    config: { notes: { type: 'folder' }, repo: { type: 'project' }, branch: { type: 'branch' } },
    fetch: `printf '{"notes":"%s","repo":"%s","id":"%s","branch":"%s","config":%s}' "$WIDGET_NOTES" "$WIDGET_REPO" "$WIDGET_REPO_ID" "$WIDGET_BRANCH" "$LAKI_WIDGET_CONFIG"`,
  }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'picks', on: true })
  const got = async () => {
    await until(async () => (await rig.rpc('widgetRun', { id: 'picks' }).catch(() => ({}))).ok, 'a run')
    return JSON.parse((await rig.rpc('widgetRuns', { id: 'picks', data: true })).data)
  }
  const none = await got()
  assert.deepEqual([none.notes, none.repo, none.id, none.branch], ['', '', '', ''])
  await rig.rpc('widgetSet', { id: 'picks', config: { notes: '~/notes', repo: p.id, branch: 'main' } })
  const d = await got()
  assert.deepEqual([d.notes, d.repo, d.id, d.branch], [join(rig.home, 'notes'), p.path, p.id, 'main'])
  assert.deepEqual(d.config, { notes: join(rig.home, 'notes'), repo: p.path, branch: 'main' })
  assert.equal((await rig.rpc('state')).widgets.find((w: { id: string }) => w.id === 'picks').config.repo, p.id, 'kept by its id')
  await rig.rpc('widgetSet', { id: 'picks', config: { repo: p.name } }) // laki widget set, by its name
  await assert.rejects(rig.rpc('widgetSet', { id: 'picks', config: { repo: 'nope' } }), /no project nope/)
  for (const k of ['notes', 'repo', 'branch']) await assert.rejects(rig.rpc('widgetSet', { id: 'picks', config: { [k]: 'x' }, agent: true }), new RegExp(`${k} says what its commands read .*only you change it`))
  // a private project in Recording mode
  await rig.rpc('projectSet', { id: p.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  const rec = await got()
  assert.deepEqual([rec.repo, rec.id], ['', ''])
  await rig.rpc('settingsSet', { recording: false })
  // gone: Check says so
  const warns = async () => (await rig.rpc('widgetCheck', { id: 'picks', run: false })).problems.filter((x: { where: string }) => /config\./.test(x.where)).map((x: { where: string; text: string }) => `${x.where}: ${x.text}`)
  assert.deepEqual(await warns(), [])
  rmSync(join(rig.home, 'notes'), { recursive: true })
  await rig.rpc('projectRm', { id: p.id })
  assert.deepEqual(await warns(), ['widget.json config.notes: no folder ~/notes: pick another in its settings', `widget.json config.repo: its project isn't in Laki any more (${p.id}): pick another in its settings`])
})

test('F301: a URL source with a secret header, a POST body and pick: sent as written, the part kept; no secret in the URL, the body, the view, an error or the log', async t => {
  const rig = await world(t)
  const hits: { method?: string; url?: string; h: Record<string, unknown>; body: string }[] = []
  let answer: { status?: number; body: string } = { body: '' }
  const srv = createServer((q, r) => {
    let body = ''
    q.on('data', d => (body += d)).on('end', () => (hits.push({ method: q.method, url: q.url, h: q.headers, body }), (r.statusCode = answer.status ?? 200), r.end(answer.body)))
  })
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => srv.close())
  const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}/graphql`
  const source = { kind: 'url', method: 'POST', url, headers: { Authorization: 'Bearer {{config.api_key}}', 'X-Team': '{{config.team}}' }, body: '{"query":"{ viewer { issues(team: \\"{{config.team}}\\") { title } } }"}', pick: 'data.viewer.issues' }
  const config = { api_key: { type: 'secret', label: 'API key' }, team: 'core' }
  mkdirSync(join(rig.data, 'widgets', 'lin'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'lin', 'widget.json'), JSON.stringify({ name: 'Lin', config, source, ui: { type: 'list', items: 'this', title: '{{title}}' }, sample: [{ title: 'made up' }] }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'lin', log: true, config: { api_key: 'fake-key-0042' } })
  const what = (await rig.rpc('widgetWhat', { id: 'lin' })).text
  assert.match(what, /POST http:\/\/127\.0\.0\.1:\d+\/graphql\n\n\{"query"/)
  assert.match(what, /It sends these headers with it: Authorization, X-Team, with your secret API key\./)
  assert.doesNotMatch(what, /Bearer|fake-key/)
  answer = { body: '{"data":{"viewer":{"issues":[{"title":"one"},{"title":"two"}]}}}' }
  await rig.rpc('widgetSet', { id: 'lin', on: true })
  const at = async () => JSON.parse((await rig.rpc('widgetRuns', { id: 'lin', data: true })).data)
  const fetched = async (o: typeof answer) => ((answer = o), await until(async () => !(await find(rig, 'lin')).running, 'at rest'), await rig.rpc('widgetRun', { id: 'lin' }))
  await until(async () => hits.length === 1 && !(await find(rig, 'lin')).running, 'asked')
  assert.deepEqual([hits[0].method, hits[0].h.authorization, hits[0].h['x-team'], hits[0].h['content-type'], hits[0].h['user-agent']], ['POST', 'Bearer fake-key-0042', 'core', 'application/json', 'Laki'])
  assert.deepEqual(JSON.parse(hits[0].body), { query: '{ viewer { issues(team: "core") { title } } }' })
  assert.deepEqual(await at(), [{ title: 'one' }, { title: 'two' }])
  // a setting with a quote in it: its body is JSON still
  await rig.rpc('widgetSet', { id: 'lin', config: { team: 'a "b"\\' } })
  await fetched({ body: answer.body })
  assert.deepEqual(JSON.parse(hits.at(-1)!.body), { query: '{ viewer { issues(team: "a "b"\\") { title } } }' })
  // and its spaces stay as written
  const spaced = { ...source, body: '{"text": "  to {{config.team}}\\n"}' }
  await rig.rpc('widgetSet', { id: 'lin', config: { team: 'core' } })
  await rig.rpc('widgetSet', { id: 'lin', source: spaced })
  await until(async () => hits.at(-1)!.body === '{"text": "  to core\\n"}', 'sent with its spaces')
  await rig.rpc('widgetSet', { id: 'lin', source })
  // not there: GraphQL's own words, the key masked; the last data stays. One word: { value }
  assert.match((await fetched({ body: '{"data":null,"errors":[{"message":"bad key fake-key-0042"}]}' })).error, /^no data\.viewer\.issues in its answer: bad key ••••$/)
  assert.deepEqual(await at(), [{ title: 'one' }, { title: 'two' }])
  assert.match((await fetched({ status: 401, body: 'no' })).error, /\/graphql: HTTP 401$/)
  await fetched({ body: '{"data":{"viewer":{"issues":7}}}' })
  assert.deepEqual(await at(), { value: 7 })
  for (const x of [await find(rig, 'lin'), await rig.rpc('widgetLogs', { id: 'lin' })]) assert.doesNotMatch(JSON.stringify(x), /fake-key/)
  // what can't be: said by the card's save and by the check
  const no = (o: object, re: RegExp) => assert.rejects(rig.rpc('widgetSet', { id: 'lin', source: { kind: 'url', url, ...o } }), re)
  await no({ url: `${url}?k={{config.api_key}}` }, /api_key is a secret: in headers only/)
  await no({ method: 'POST', body: '{{ config.api_key }}' }, /api_key is a secret: in headers only/)
  await no({ body: 'x' }, /"method": "POST" only/)
  await no({ method: 'DELETE' }, /GET or POST/)
  await no({ headers: { Authorization: 'Bearer fake-written-out' } }, /its token goes in a setting of "type": "secret"/)
  for (const h of ['X-Auth-Key', 'DD-APPLICATION-KEY', 'X-Password']) await no({ headers: { [h]: 'fake-written-out' } }, /its token goes in a setting of "type": "secret"/)
  await no({ headers: { Host: 'x' } }, /Host can't be set/)
  await no({ headers: { 'X-A': 'a\r\nX-B: b' } }, /a line of text/)
  await no({ pick: 'a..b' }, /pick: a path/)
  writeFileSync(join(rig.data, 'widgets', 'lin', 'widget.json'), JSON.stringify({ name: 'Lin', config, source: { ...source, url: `${url}?k={{config.api_key}}` }, sample: [] }))
  assert.match((await rig.cli('widget', 'check', 'lin', '--no-run')).out, /api_key is a secret: in headers only/)
  // an agent can't change what a header says
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ag' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  writeFileSync(join(rig.data, 'widgets', 'lin', 'widget.json'), JSON.stringify({ name: 'Lin', config, source, sample: [] }))
  await rig.rpc('widgetReload')
  await assert.rejects(rig.rpc('widgetSet', { id: 'lin', config: { team: 'x' }, from: { ws: ws.id, tab: tab.id } }), /team fills in its source/)
})
