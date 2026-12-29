// Reader view: a claude tab's chat from its transcript (meters.ts chatRead), read on as it grows; the same v: nothing new;
// no transcript: none; an agent's call refused.
import assert from 'node:assert/strict'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { skipSays } from '../src/shared/omniSays.ts'
import { connect, fresh, sleep, until } from './helpers.ts'
import { chatOf, turnCostOf } from '../src/daemon/share.ts'
import { matchesIn, stepTo } from '../src/renderer/src/findText.ts'
import { OUT_LINES, outLines, RUN_STEPS, runSteps } from '../src/renderer/src/stepLines.ts'
import { typedOf } from '../src/shared/promptHistory.ts'
import { runsLabel } from '../src/shared/modelLabel.ts'
import { landed, peekSay, readingAt, wayWords, workOf, workWords } from '../src/renderer/src/readerTurns.ts'
import { keepsEnd, latestSays, leftAt, picsIn, promptsOf, readerShown, readerTimes, replySource, replyTo, reusePrompt, sendsToEnd, unsentInto, userParts } from '../src/renderer/src/text.ts'

const line = (o: object) => JSON.stringify(o) + '\n'

test("chatRead: a tab's chat as what was said, read on as it grows", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  assert.deepEqual(await rig.rpc('chatRead', { tab: tab.id }), { none: true }) // nothing written yet
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'chat-r.jsonl')
  writeFileSync(file, line({ type: 'user', message: { content: 'Fix the total' } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Looking.' }, { type: 'tool_use', name: 'Read', input: { file_path: 'cart.ts' } }] } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-r' } })
  const a = await until(async () => (r => r.said && r)(await rig.rpc('chatRead', { tab: tab.id })), 'its chat')
  assert.deepEqual(a.said, [{ who: 'you', text: 'Fix the total' }, { who: 'agent', text: 'Looking.' }, { who: 'tool', text: 'Read: cart.ts' }])
  assert.deepEqual(await rig.rpc('chatRead', { tab: tab.id, v: a.v }), { v: a.v, live: true }) // nothing new; live: its file watched (A5)
  appendFileSync(file, line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Fixed: **rounding**.' }] } }))
  const b = await rig.rpc('chatRead', { tab: tab.id, v: a.v })
  assert.equal(b.said.at(-1).text, 'Fixed: **rounding**.')
  // U123: with tail, what changed since that read alone: the lines from the window's [tail] on
  const t0 = await rig.rpc('chatRead', { tab: tab.id, tail: true })
  assert.deepEqual([t0.said.length, t0.tail], [4, undefined])
  appendFileSync(file, line({ type: 'user', message: { content: 'Thanks' } }))
  const t1 = await rig.rpc('chatRead', { tab: tab.id, v: t0.v, tail: true })
  assert.deepEqual([t1.tail, t1.said.map((x: any) => x.text)], [4, ['Thanks']])
  const full = (await rig.rpc('chatRead', { tab: tab.id })).said
  assert.deepEqual([...t0.said, ...t1.said], full)
  assert.deepEqual(await rig.rpc('chatRead', { tab: tab.id, v: t0.v, tail: true, think: true }).then((x: any) => [x.tail, x.said.length]), [undefined, full.length], 'another shape of read: whole')
  // from an agent's tab: refused
  await assert.rejects(rig.rpc('chatRead', { tab: tab.id, from: { tab: tab.id } }), /read a tab's chat/)
  // a long chat: the newest 400 and how many came before; Load earlier's limit, 200 more: the rest, nothing before
  appendFileSync(file, Array.from({ length: 497 }, (_, i) => line({ type: 'user', message: { content: `ask ${i}` } })).join(''))
  const all = await until(async () => (r => r.said?.at(-1)?.text === 'ask 496' && r)(await rig.rpc('chatRead', { tab: tab.id })), 'the long chat')
  assert.equal(all.said.length, 400)
  assert.equal(all.earlier, 102, '502 in all')
  assert.equal(all.said[0].text, 'ask 97') // 5 before the asks
  const more = await rig.rpc('chatRead', { tab: tab.id, limit: 600 })
  assert.equal(more.said.length, 502)
  assert.equal(more.earlier, undefined)
  assert.deepEqual(more.said.slice(102), all.said, 'the same newest, more above them')
  assert.equal((await rig.rpc('chatRead', { tab: tab.id, limit: 450 })).earlier, 52)
})

test('R138: a chat dropped from memory reads back the same, its v past the one before', async t => {
  const rig = await fresh(t, { env: { LAKI_READER_IDLE_MS: '50' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const one = await until(() => rig.tab(ws.id), 'its tab')
  const two = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await until(async () => (await rig.rpc('state')).tabs.filter((x: any) => x.resumeId && x.status === 'idle').length >= 2, 'both up')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  for (const [tab, chat] of [[one, 'chat-1'], [two, 'chat-2']]) {
    writeFileSync(join(dir, `${chat}.jsonl`), line({ type: 'user', message: { content: `hello ${chat}` } }))
    await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: chat } })
  }
  const read = (id: string, o = {}) => until(async () => (r => r.said && r)(await rig.rpc('chatRead', { tab: id, ...o })), 'its chat')
  const a = await read(one.id)
  await sleep(120)
  await read(two.id) // the first one's goes
  const b = await read(one.id, { v: a.v }) // the same v would say nothing new
  assert.deepEqual(b.said, a.said)
  assert.ok(b.v > a.v)
})

test('tabHandover: a codex tab beside the claude one, told to read a handover of the chat and the changes', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'chat-h.jsonl'), line({ type: 'user', message: { content: 'Fix the total' } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Rounded it in cart.ts.' }] } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-h' } })
  await until(async () => (await rig.rpc('chatRead', { tab: tab.id })).said, 'its chat')
  writeFileSync(join(ws.path, 'cart.ts'), 'export const total = 1\n')
  await assert.rejects(rig.rpc('tabHandover', { tab: tab.id, to: 'claude' }), /the other one/)
  await assert.rejects(rig.rpc('tabHandover', { tab: tab.id, from: { tab: tab.id } }), /hand its chat to another agent/) // an agent's: the user's to do
  const r = await rig.rpc('tabHandover', { tab: tab.id })
  assert.equal(r.name, 'codex: continued')
  const md = readFileSync(r.file, 'utf8')
  assert.match(md, /^# Handover from Claude Code/)
  assert.match(md, /### The user\n\nFix the total/)
  assert.match(md, /### Claude Code\n\nRounded it in cart\.ts\./)
  assert.match(md, /- cart\.ts \(\+1 −0\)/)
  const tabs = (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === ws.id)
  assert.deepEqual(tabs.map((x: any) => x.preset), ['claude', 'codex']) // the old one stays
  const prompt = await until(() => (f => existsSync(f) && (l => l.includes('"bin":"codex"') && l)(readFileSync(f, 'utf8')))(join(rig.home, 'fake.log')), 'codex started')
  assert.ok(String(prompt).includes(r.file), 'its prompt names the handover')
  // fresh (C4's New session): a new chat of the same agent, its own handover
  const f = await rig.rpc('tabHandover', { tab: tab.id, fresh: true })
  assert.equal(f.name, `${tab.name}: new session`)
  assert.match(readFileSync(f.file, 'utf8'), /^# Handover from an earlier session of Claude Code/)
  assert.deepEqual((await rig.rpc('state')).tabs.filter((x: any) => x.workspace === ws.id).map((x: any) => x.preset), ['claude', 'codex', 'claude'])
})

// the handover carries the chat's pictures and files: pasted ones (base64 blocks), paths into Laki's images or the temp
// folder; not a secret's name nor a worktree file; 20 at most
test('tabHandover: pictures and files from the chat copied beside it, their paths rewritten; .env and worktree files left', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
  mkdirSync(join(rig.data, 'images'), { recursive: true })
  const shot = join(rig.data, 'images', 'shot.png')
  writeFileSync(shot, png)
  const env = join(rig.home, 'secrets', '.env')
  mkdirSync(join(rig.home, 'secrets'))
  writeFileSync(env, 'TOKEN=x')
  writeFileSync(join(ws.path, 'cart.ts'), 'x')
  const pic = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png.toString('base64') } }
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'chat-p.jsonl'), line({ type: 'user', message: { content: [{ type: 'text', text: `The mock-up: ${shot}, the keys in ${env}, see ${join(ws.path, 'cart.ts')}.` }, pic] } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'On it.' }] } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-p' } })
  await until(async () => (await rig.rpc('chatRead', { tab: tab.id })).said, 'its chat')
  const r = await rig.rpc('tabHandover', { tab: tab.id })
  const md = readFileSync(r.file, 'utf8')
  assert.match(md, /## Pictures and files\n\nFrom the chat, copied here: open each first \(Claude Code: Read; Codex: view_image\)/)
  const copies = [...md.matchAll(/^- (\S+) \((?:a picture pasted in the chat|was (\S+))\)$/gm)]
  assert.deepEqual(copies.map(m => m[2]).sort(), [shot, undefined].sort(), 'the pasted picture and the image path, nothing else')
  for (const [, copy] of copies) assert.deepEqual([readFileSync(copy).equals(png), statOf(copy) & 0o777], [true, 0o600])
  assert.ok(!md.includes(`The mock-up: ${shot}`) && md.includes(`The mock-up: ${copies.find(m => m[2])![1]}`), 'its path rewritten to the copy')
  assert.ok(md.includes(env) && md.includes(join(ws.path, 'cart.ts')), 'a .env and a worktree file: named as they were, not copied')
  // 20 at most, the newest; the same picture twice (Codex's transcript has each twice) copied once
  const nth = (i: number) => ({ ...pic, source: { ...pic.source, data: Buffer.concat([png, Buffer.from([i])]).toString('base64') } })
  writeFileSync(join(dir, 'chat-p.jsonl'), Array.from({ length: 25 }, (_, i) => line({ type: 'user', message: { content: [nth(i), nth(i)] } })).join(''))
  const r2 = await rig.rpc('tabHandover', { tab: tab.id })
  assert.equal([...readFileSync(r2.file, 'utf8').matchAll(/^- \S+ \((a picture pasted in the chat|was \S+)\)$/gm)].length, 20)
})
const statOf = (f: string) => statSync(f).mode

// a claude chat's lines: its transcript, read as the Reader does (its first turn over, so its end doesn't race)
async function chatTab(rig: any, session: string) {
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${session}.jsonl`)
  writeFileSync(file, '')
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: session } })
  return { tab, ws, add: (...o: object[]) => appendFileSync(file, o.map(line).join('')) }
}
const said = (rig: any, tab: string) => until(async () => (r => r.said?.length && r)(await rig.rpc('chatRead', { tab })), 'its chat')

test('Reader chips: subagents and background shells a claude chat started, until they end; a shell\'s output; its notices not yours; the status bar\'s Background', async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '300' } })
  const bgView = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id).background
  const { tab, add } = await chatTab(rig, 'chat-bg')
  const out = join(rig.home, 'bx1.output')
  writeFileSync(out, 'listening on :3000\n')
  add(
    { type: 'user', message: { content: 'Review and run it' } },
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_a', name: 'Agent', input: { description: 'Review the diff', subagent_type: 'reviewer' } }, { type: 'tool_use', id: 'toolu_b', name: 'Bash', input: { command: 'npm run dev', description: 'dev server', run_in_background: true } }, { type: 'tool_use', id: 'toolu_c', name: 'Agent', input: { description: 'Scan deps', run_in_background: true } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_b', content: `Command running in background with ID: bx1. Output is being written to: ${out}. You will be notified.` }] }, toolUseResult: { backgroundTaskId: 'bx1' } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_c', content: 'Async agent launched' }] }, toolUseResult: { isAsync: true, agentId: 'ag9', outputFile: join(rig.home, 'ag9.output') } },
  )
  let r = await said(rig, tab.id)
  assert.deepEqual(r.bg, [
    { id: 'toolu_a', kind: 'agent', name: 'Review the diff' },
    { id: 'bx1', kind: 'shell', name: 'dev server', cmd: 'npm run dev', out },
    { id: 'ag9', kind: 'agent', name: 'Scan deps', out: join(rig.home, 'ag9.output') },
  ])
  assert.deepEqual(await rig.rpc('bgOutput', { tab: tab.id, id: 'bx1' }), { text: 'listening on :3000\n', size: 19, cut: false })
  await assert.rejects(rig.rpc('bgOutput', { tab: tab.id, id: 'toolu_a' }), /no output/) // none said
  await assert.rejects(rig.rpc('bgOutput', { tab: tab.id, id: 'bx1', from: { tab: tab.id } }), /read a background task's output/)
  // the status bar's Background: read with the meters, Reader or not
  assert.deepEqual((await until(async () => (b => b?.now.length === 3 && b)(await bgView()), 'running in the view')).now.map((x: any) => x.id), ['toolu_a', 'bx1', 'ag9'])
  // the reviewer answered; the shell stopped; the background agent's notice says it's done: none left
  add(
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_a', content: 'Looks fine' }] } },
    { type: 'user', message: { content: '<task-notification>\n<task-id>bx1</task-id>\n<status>killed</status>\n</task-notification>' }, origin: { kind: 'task-notification' } },
    { type: 'queue-operation', content: '<task-notification>\n<task-id>ag9</task-id>\n<tool-use-id>toolu_c</tool-use-id>\n<status>completed</status>\n</task-notification>' },
  )
  r = await until(async () => (x => x.said && !x.bg && x)(await rig.rpc('chatRead', { tab: tab.id, v: r.v })), 'none left')
  const b = await until(async () => (x => x?.now.length === 0 && x)(await bgView()), 'ended in the view')
  assert.deepEqual([b.done, b.last.map((x: any) => x.name)], [3, ['Scan deps', 'dev server', 'Review the diff']])
  assert.ok(!r.said.some((x: any) => x.who === 'you' && x.text.includes('task-notification')), 'claude\'s notice isn\'t yours')
})

// bgHold.ts: Wait for background work (settings.bgHold): a turn that ends with a background shell running isn't told
// done until the transcript says it ended (or LAKI_STUCK_BG_MS on); off, or a failed turn: told at once
test('Wait for background work: a done held while a background shell runs, told as it ends or past the wait; off or failed: at once', async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '300', LAKI_STUCK_BG_MS: '4000' } })
  const { tab, add } = await chatTab(rig, 'chat-hold')
  const watcher = await connect(rig)
  const dones = () => watcher.events.filter(e => e.ev === 'turn' && e.kind === 'done' && e.tab === tab.id).map(e => e.text)
  const view = () => rig.tab(tab.workspace)
  const out = join(rig.home, 'bx7.output')
  const turn = async (say: string, o: { bg?: boolean; failed?: boolean } = {}) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: say } })
    await rig.rpc('hook', { tab: tab.id, state: o.failed ? 'failed' : 'idle', payload: { hook_event_name: o.failed ? 'StopFailure' : 'Stop', last_assistant_message: say, ...(o.bg && { background_tasks: [{ type: 'shell', status: 'running' }] }) } })
  }
  // off (as it is unless set): told at once, the shell running or not
  add({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_s', name: 'Bash', input: { command: 'npm test', description: 'tests', run_in_background: true } }] } }, { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_s', content: `Command running in background with ID: bx7. Output is being written to: ${out}.` }] }, toolUseResult: { backgroundTaskId: 'bx7' } })
  await turn('started the tests', { bg: true })
  await until(() => dones().includes('started the tests'), 'told at once while off')
  await rig.rpc('settingsSet', { bgHold: true })
  await watcher.call('view', { tab: tab.id, focused: true }) // its ● seen
  await until(async () => !(await view()).done, 'seen')
  await watcher.call('view', { tab: null, focused: true })
  // on: held, its row working in the background, nothing told; the shell's end tells it, once
  await turn('tests still running', { bg: true })
  const held = await until(async () => (x => x.bgHold && x)(await view()), 'held')
  assert.deepEqual([held.status, held.done], ['idle', false])
  await sleep(1500)
  assert.ok(!dones().includes('tests still running'), 'not told while it runs')
  add({ type: 'user', message: { content: '<task-notification>\n<task-id>bx7</task-id>\n<status>completed</status>\n</task-notification>' }, origin: { kind: 'task-notification' } })
  await until(() => dones().includes('tests still running'), 'told as the shell ended')
  assert.equal((await view()).bgHold, undefined)
  assert.equal(dones().filter(x => x === 'tests still running').length, 1)
  // a failed turn: at once
  await turn('it broke', { bg: true, failed: true })
  await until(() => watcher.events.some(e => e.ev === 'turn' && e.tab === tab.id && e.text?.includes('it broke')), 'a failed turn told at once')
  assert.equal((await view()).bgHold, undefined)
  // a shell that never ends (the transcript says nothing more): told past LAKI_STUCK_BG_MS all the same
  add({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_d', name: 'Bash', input: { command: 'npm run dev', description: 'dev server', run_in_background: true } }] } }, { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_d', content: 'Command running in background with ID: bx8.' }] }, toolUseResult: { backgroundTaskId: 'bx8' } })
  await turn('server up', { bg: true })
  await until(async () => (await view()).bgHold, 'held again')
  await until(() => dones().includes('server up'), 'told past the wait', 15000)
  watcher.close()
})

test("laki-ui: the skill's example is UI kit JSON the Reader draws (no errors)", async () => {
  const { uiCheck } = await import('../src/shared/widgetUi.ts')
  const src = readFileSync(new URL('../src/daemon/skill.ts', import.meta.url), 'utf8')
  const json = /\\`\\`\\`laki-ui\n([\s\S]*?)\n\\`\\`\\`/.exec(src)?.[1]
  assert.ok(json, 'the skill has an example')
  assert.deepEqual(uiCheck(JSON.parse(json!)).filter(x => x.level === 'error'), [])
})

test('MCP Apps: a call whose tool has an app shows it, its page with the CSP it declares, its own tool calls; off: none', async t => {
  const rig = await fresh(t)
  // a stdio MCP server in your Claude config: a tool with an app, one without
  const srv = join(rig.home, 'mcp-ui.cjs')
  writeFileSync(
    srv,
    `const out = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\\n')
require('readline').createInterface({ input: process.stdin }).on('line', l => {
  const m = JSON.parse(l)
  if (m.id === undefined || !m.method) return // a notice, or Laki's answer to its ask
  if (m.method === 'initialize') out({ id: m.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {}, resources: {} }, serverInfo: { name: 'ui', version: '1' } } })
  else if (m.method === 'tools/list') out({ id: m.id, method: 'roots/list' }), out({ id: m.id, result: { tools: [{ name: 'chart', inputSchema: { type: 'object' }, _meta: { ui: { resourceUri: 'ui://ui/chart.html' } } }, { name: 'plain', inputSchema: { type: 'object' } }] } })
  else if (m.method === 'resources/read') out({ id: m.id, result: { contents: [{ uri: m.params.uri, mimeType: 'text/html;profile=mcp-app', text: '<p id=app>chart</p>', _meta: { ui: { csp: { connectDomains: ['https://api.example.com'], resourceDomains: ['https://cdn.example.com', 'javascript:alert(1)'] } } } }] } })
  else if (m.method === 'tools/call') out({ id: m.id, result: { content: [{ type: 'text', text: 'called ' + m.params.name + ' ' + JSON.stringify(m.params.arguments) }] } })
  else out({ id: m.id, error: { code: -32601, message: 'no' } })
})
`,
  )
  writeFileSync(join(rig.home, '.claude.json'), JSON.stringify({ mcpServers: { 'ui srv': { command: process.execPath, args: [srv] } } }))
  const { tab, ws, add } = await chatTab(rig, 'chat-mcp')
  add(
    { type: 'user', message: { content: 'Chart it' } },
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_1', name: 'mcp__ui_srv__chart', input: { n: 3 } }, { type: 'tool_use', id: 'toolu_2', name: 'mcp__ui_srv__plain', input: {} }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: [{ type: 'text', text: '3 bars' }] }, { type: 'tool_result', tool_use_id: 'toolu_2', content: 'plain' }] } },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'Here it is.' }] } },
  )
  const r = await until(async () => (x => x.apps && x)(await rig.rpc('chatRead', { tab: tab.id })), 'its app')
  assert.equal(r.apps.length, 1)
  const a = r.apps[0]
  assert.deepEqual([a.id, a.at, a.server, a.tool, a.input, a.result], ['toolu_1', 1, 'ui_srv', 'chart', { n: 3 }, { content: [{ type: 'text', text: '3 bars' }] }])
  assert.equal(r.said[a.at].who, 'tool') // under its call's line
  const { port } = rig.info()
  const page = await fetch(`http://127.0.0.1:${port}${a.src}`)
  assert.equal(page.status, 200)
  assert.equal(await page.text(), '<p id=app>chart</p>')
  const csp = page.headers.get('content-security-policy')!
  assert.match(csp, /^sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' https:\/\/cdn\.example\.com;/)
  assert.match(csp, /connect-src https:\/\/api\.example\.com$/)
  assert.ok(!csp.includes('javascript'), 'only https origins')
  assert.equal((await fetch(`http://127.0.0.1:${port}${a.src.replace(/key=\w+/, 'key=x')}`)).status, 401)
  // its tool call (the Reader asks you first): to its server
  assert.deepEqual(await rig.rpc('mcpAppCall', { tab: tab.id, id: 'toolu_1', name: 'chart', arguments: { n: 4 } }), { content: [{ type: 'text', text: 'called chart {"n":4}' }] })
  await assert.rejects(rig.rpc('mcpAppCall', { tab: tab.id, id: 'toolu_1', name: 'chart', from: { tab: tab.id } }), /run an MCP App's tool/)
  await assert.rejects(rig.rpc('mcpAppCall', { tab: tab.id, id: 'nope', name: 'chart' }), /no such app/)
  // a server you turned off in Claude for this folder (its /mcp: disabledMcpServers): no app, no page
  writeFileSync(join(rig.home, '.claude.json'), JSON.stringify({ mcpServers: { 'ui srv': { command: process.execPath, args: [srv] } }, projects: { [ws.path]: { disabledMcpServers: ['ui srv'] } } }))
  assert.equal((await rig.rpc('chatRead', { tab: tab.id })).apps, undefined)
  assert.equal((await fetch(`http://127.0.0.1:${port}${a.src}`)).status, 404)
  writeFileSync(join(rig.home, '.claude.json'), JSON.stringify({ mcpServers: { 'ui srv': { command: process.execPath, args: [srv] } } }))
  // off: none
  await rig.rpc('settingsSet', { mcpApps: false })
  assert.equal((await rig.rpc('chatRead', { tab: tab.id })).apps, undefined)
  assert.equal((await fetch(`http://127.0.0.1:${port}${a.src}`)).status, 404) // an address it had: no page either
  await assert.rejects(rig.rpc('mcpAppCall', { tab: tab.id, id: 'toolu_1', name: 'chart' }), /no such app/)
})

test("chatRead: a failed call counts on its run, a stop marks what it stopped, a /clear's chat comes under a New session line", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const use = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input })
  writeFileSync(
    join(dir, 'chat-f.jsonl'),
    line({ type: 'user', message: { content: 'Run the tests' } }) +
      line({ type: 'assistant', message: { content: [use('t1', 'Bash', { command: 'npm test' }), use('t2', 'Read', { file_path: 'a.ts' })] } }) +
      line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'exit 1' }, { type: 'tool_result', tool_use_id: 't2', content: 'ok' }] } }) +
      line({ type: 'assistant', message: { content: [{ type: 'text', text: 'One fails.' }] } }) +
      line({ type: 'user', message: { content: 'Now deploy it' } }) +
      line({ type: 'user', message: { content: [{ type: 'text', text: '[Request interrupted by user]' }] } }),
  )
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-f' } })
  const a = await until(async () => (r => r.said && r)(await rig.rpc('chatRead', { tab: tab.id })), 'its chat')
  assert.deepEqual(a.said, [
    { who: 'you', text: 'Run the tests' },
    { who: 'tool', text: 'Bash: npm test\nRead: a.ts', fail: 1 },
    { who: 'agent', text: 'One fails.' },
    { who: 'you', text: 'Now deploy it', stopped: true }, // no answer: the Reader's Edit and resend
  ])
  // C31: the Reader's own read has each step's id; one's output by it, an id the chat hasn't refused, an agent refused
  assert.deepEqual((({ ids, bad }) => [ids, bad])((await rig.rpc('chatRead', { tab: tab.id, think: true })).said[1]), [['t1', 't2'], [0]])
  assert.deepEqual(await rig.rpc('chatStep', { tab: tab.id, id: 't1' }), { text: 'exit 1', failed: true })
  await assert.rejects(rig.rpc('chatStep', { tab: tab.id, id: 'message' }), /no such step in its chat/)
  await assert.rejects(rig.rpc('chatStep', { tab: tab.id, id: 't1', from: { tab: tab.id } }), /read a tab's chat/)
  writeFileSync(join(dir, 'chat-f.jsonl'), readFileSync(join(dir, 'chat-f.jsonl'), 'utf8').split('\n').map(l => (l.includes('tool_result') ? ' '.repeat(l.length) : l)).join('\n')) // compacted: its results gone, the chat as long
  assert.deepEqual(await rig.rpc('chatStep', { tab: tab.id, id: 't1' }), { text: '', gone: true })
  // /clear: the next chat's file, the earlier one kept above a New session line (none written yet: the line alone)
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-g' } })
  const b = await until(async () => (r => r.said?.at(-1)?.who === 'new' && r)(await rig.rpc('chatRead', { tab: tab.id })), 'the line')
  assert.equal(b.said.length, 5)
  writeFileSync(join(dir, 'chat-g.jsonl'), line({ type: 'user', message: { content: 'Start over' } }))
  const c = await until(async () => (r => r.said?.at(-1)?.text === 'Start over' && r)(await rig.rpc('chatRead', { tab: tab.id })), 'the new chat')
  assert.deepEqual(c.said.slice(3).map((x: any) => x.who), ['you', 'new', 'you'])
  // a handover (and a side chat) take the chat the agent has now, not the one before the /clear
  const md = readFileSync((await rig.rpc('tabHandover', { tab: tab.id })).file, 'utf8')
  assert.match(md, /### The user\n\nStart over/)
  assert.doesNotMatch(md, /Run the tests|Now deploy it/)
  await assert.rejects(rig.rpc('imageRead', { path: join(dir, 'a.png'), from: { tab: tab.id } }), /read a picture anywhere/) // the user's hover card's
})

test('a draft: kept per tab through a restart and a closed tab (⇧⌘T), out of the view, gone with its workspace', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const draftOf = (id: string) => rig.rpc('tabDraft', { tab: id })
  const inView = async () => JSON.stringify(await rig.rpc('state'))
  assert.deepEqual(await draftOf(tab.id), { text: '' })
  await rig.rpc('tabDraft', { tab: tab.id, text: 'half a thought' })
  assert.deepEqual(await draftOf(tab.id), { text: 'half a thought' })
  assert.equal((await rig.tab(ws.id)).drafted, true)
  assert.ok(!(await inView()).includes('half a thought'), 'the view says there is one, never what it says')

  await rig.stop()
  await rig.start()
  assert.deepEqual(await draftOf(tab.id), { text: 'half a thought' }, 'through a restart')

  // ⇧⌘T: closed, its draft stays out of the view's list; brought back, a new tab with the draft
  await rig.rpc('tabClose', { id: tab.id })
  assert.ok(!(await inView()).includes('half a thought'))
  assert.ok(!JSON.stringify(await rig.rpc('wsSet', { id: ws.id, color: 'red' })).includes('half a thought'), 'nor what wsSet answers')
  const back = await rig.rpc('tabReopen', { ws: ws.id })
  assert.deepEqual(await draftOf(back.id), { text: 'half a thought' })
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === back.id).drafted, true)

  assert.equal(back.draft, undefined, 'not in what tabReopen answers')
  assert.equal((await rig.rpc('tabSet', { id: back.id, color: 'red' })).draft, undefined, 'nor tabSet')

  await rig.rpc('tabDraft', { tab: back.id, text: '' })
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === back.id).drafted, undefined, 'sent: gone')
  await rig.rpc('tabDraft', { tab: back.id, text: 'y'.repeat(200_000) })
  assert.equal((await draftOf(back.id)).text.length, 100_000, 'capped')
  await rig.rpc('tabDraft', { tab: back.id, text: 'through an archive' })
  await rig.rpc('wsArchive', { id: ws.id, force: true })
  assert.deepEqual(await draftOf(back.id), { text: 'through an archive' })
  await rig.rpc('wsRm', { id: ws.id, force: true })
  await assert.rejects(draftOf(back.id), /no tab|not found/i)
})

// Search chats (meters.ts chatSearch): every chat Laki knows, line by line, what you and the agent said; the tools'
// output only when asked; newest first up to limit; the user's only; Recording mode leaves a private workspace's out
test('chatSearch: a phrase in what the agent said, newest first; tool output only when asked; the limit; refused to an agent; Recording mode', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const at = (s: number) => new Date(Date.UTC(2026, 10, 1, 9, 0, s)).toISOString()
  writeFileSync(
    join(dir, 'chat-s.jsonl'),
    line({ type: 'user', uuid: 'u1', timestamp: at(0), message: { content: 'Fix the cart total' } }) +
      line({ type: 'assistant', uuid: 'a1', timestamp: at(1), message: { content: [{ type: 'text', text: 'The Rounding in\ncart.ts is off by one cent.' }, { type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'cart.ts' } }] } }) +
      line({ type: 'user', uuid: 'r1', timestamp: at(2), message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'export const rounding in cart = 1' }] } }) +
      Array.from({ length: 12 }, (_, i) => line({ type: 'assistant', uuid: `n${i}`, timestamp: at(10 + i), message: { content: [{ type: 'text', text: `needle number ${i}` }] } })).join(''),
  )
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-s' } })
  await until(async () => (await rig.tab(ws.id))?.resumeId === 'chat-s', 'its chat')
  const r = await rig.rpc('chatSearch', { q: '  ROUNDING   in cart ' })
  assert.deepEqual(r.hits, [{ ws: ws.id, tab: tab.id, name: tab.name, agent: 'claude', at: Date.parse(at(1)), who: 'agent', text: 'The Rounding in cart.ts is off by one cent.', id: 'a1' }]) // a line break as a space; the tool's output not
  const all = await rig.rpc('chatSearch', { q: 'rounding in cart', tools: true })
  assert.deepEqual(all.hits.map((h: any) => [h.who, h.id]), [['tool', 'r1'], ['agent', 'a1']]) // newest first
  const some = await rig.rpc('chatSearch', { q: 'needle', limit: 5 })
  assert.deepEqual(some.hits.map((h: any) => h.text), ['needle number 11', 'needle number 10', 'needle number 9', 'needle number 8', 'needle number 7'])
  assert.equal(some.more, true)
  assert.equal((await rig.rpc('chatSearch', { q: 'nowhere said' })).hits.length, 0)
  await assert.rejects(rig.rpc('chatSearch', { q: '' }), /search for what/)
  await assert.rejects(rig.rpc('chatSearch', { q: 'needle', from: { ws: ws.id, tab: tab.id } }), /search the user's chats/) // an agent's call
  // Recording mode: a private workspace's chats left out; off again: back
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.equal((await rig.rpc('chatSearch', { q: 'needle' })).hits.length, 0)
  await rig.rpc('settingsSet', { recording: false })
  assert.equal((await rig.rpc('chatSearch', { q: 'needle' })).hits.length, 12)
})

test("an archived workspace's chats are kept: the agent's file deleted, chatRead and chatSearch read Laki's copy; a restore starts anew below it; a link out of the agent's folder isn't copied; the copy goes with the archive", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'chat-k.jsonl')
  writeFileSync(file, line({ type: 'user', message: { content: 'Fix the pelican total' } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Fixed the pelican rounding.' }] } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-k' } })
  await until(async () => (await rig.rpc('chatRead', { tab: tab.id })).said?.length === 2, 'its chat read')
  // a second tab whose transcript is a link to a file outside claude's folder
  const other = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === other.id)?.resumeId, 'its chat')
  const outside = join(rig.home, 'outside.jsonl')
  writeFileSync(outside, line({ type: 'user', message: { content: 'not to be copied' } }))
  symlinkSync(outside, join(dir, 'chat-l.jsonl'))
  await rig.rpc('hook', { tab: other.id, state: 'start', payload: { session_id: 'chat-l' } })
  // a tab on another account: its folder's projects/ is a link to claude's own, its chat kept all the same
  const a = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  await rig.rpc('settingsSet', { presets: [...(await rig.rpc('state')).presets, { name: 'work', agent: 'claude', account: a.id }] })
  const acct = await rig.rpc('tabNew', { ws: ws.id, preset: 'work' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === acct.id)?.resumeId, 'its chat')
  writeFileSync(join(dir, 'chat-m.jsonl'), line({ type: 'user', message: { content: 'on the Work account' } }))
  await rig.rpc('hook', { tab: acct.id, state: 'start', payload: { session_id: 'chat-m' } })
  await rig.rpc('wsArchive', { id: ws.id })
  const storage = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).storage
  const kept = join(storage, 'chats', `${tab.id}.jsonl`)
  assert.equal(readFileSync(kept, 'utf8'), readFileSync(file, 'utf8'))
  assert.equal(existsSync(join(storage, 'chats', `${other.id}.jsonl`)), false, 'a link out of the agent folder: not copied')
  assert.match(readFileSync(join(storage, 'chats', `${acct.id}.jsonl`), 'utf8'), /on the Work account/)
  // the agent deletes its old chat: Laki's copy is read
  rmSync(file)
  const r = await until(async () => (r => r.said?.length && r)(await rig.rpc('chatRead', { tab: tab.id })), 'the kept chat read')
  assert.deepEqual(r.said.map((s: any) => s.text), ['Fix the pelican total', 'Fixed the pelican rounding.'])
  assert.equal(r.kept, true)
  const hits = (await rig.rpc('chatSearch', { q: 'pelican rounding' })).hits
  assert.deepEqual(hits.map((h: any) => [h.ws, h.tab, h.who]), [[ws.id, tab.id, 'agent']])
  // restored: a new session, the old chat above its New session line
  await rig.rpc('wsRestore', { id: ws.id })
  const back = (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  assert.notEqual(back.resumeId, 'chat-k')
  const after = await until(async () => (r => r.said?.length && r)(await rig.rpc('chatRead', { tab: tab.id })), 'the restored tab read')
  assert.deepEqual(after.said.map((s: any) => s.who), ['you', 'agent', 'new'])
  assert.equal(after.kept, true)
  // the archive deleted: its copy with it
  await rig.rpc('wsArchive', { id: ws.id })
  await rig.rpc('wsRm', { id: ws.id })
  await until(() => !existsSync(kept), 'the copy removed')
})

test("an archived workspace's chats folder that is a link (an agent's, out of its storage folder): nothing deleted or written there", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'chat-n.jsonl'), line({ type: 'user', message: { content: 'the transcript' } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-n' } })
  await until(async () => (await rig.rpc('chatRead', { tab: tab.id })).said?.length === 1, 'its chat read')
  const storage = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).storage
  const elsewhere = join(rig.home, 'elsewhere')
  mkdirSync(elsewhere)
  writeFileSync(join(elsewhere, `${tab.id}.jsonl`), 'mine')
  mkdirSync(storage, { recursive: true })
  symlinkSync(elsewhere, join(storage, 'chats'))
  await rig.rpc('wsArchive', { id: ws.id })
  assert.equal(readFileSync(join(elsewhere, `${tab.id}.jsonl`), 'utf8'), 'mine', 'not deleted, not replaced by the transcript')
})

test('contextExcise (Context Surgery): its heavy tool outputs listed; picked ones cut from a fork resumed in a new tab, its chat as it was; an agent refused', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'chat-x.jsonl')
  const big = 'x'.repeat(20000)
  writeFileSync(file, line({ type: 'user', uuid: 'u1', parentUuid: null, sessionId: 'chat-x', message: { content: 'Read the log' } }) + line({ type: 'assistant', uuid: 'a1', parentUuid: 'u1', sessionId: 'chat-x', message: { content: [{ type: 'tool_use', id: 'toolu_log', name: 'Read', input: { file_path: '/tmp/repo/big.log' } }] } }) + line({ type: 'user', uuid: 'u2', parentUuid: 'a1', sessionId: 'chat-x', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_log', content: big }] }, toolUseResult: { file: { content: big } } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-x' } })
  await until(async () => (await rig.tab(ws.id))?.resumeId === 'chat-x', 'its session')
  const before = readFileSync(file, 'utf8')
  const { heavy } = await rig.rpc('contextExcise', { tab: tab.id })
  assert.deepEqual(heavy.map((h: any) => [h.id, h.tool, h.what]), [['toolu_log', 'Read', '/tmp/repo/big.log']])
  await assert.rejects(rig.rpc('contextExcise', { tab: tab.id, ids: ['toolu_log'], from: { tab: tab.id } }), /fork a chat/) // an agent's: refused
  await assert.rejects(rig.rpc('contextExcise', { tab: tab.id, ids: ['toolu_none'] }), /none of those tool outputs/)
  const r = await rig.rpc('contextExcise', { tab: tab.id, ids: ['toolu_log'] })
  assert.equal(r.trimmed, 1)
  const forked = (await rig.rpc('state')).tabs.find((x: any) => x.id === r.tab)
  assert.equal(forked.workspace, ws.id)
  assert.match(forked.name, /\(trimmed\)$/)
  assert.ok(forked.resumeId && forked.resumeId !== 'chat-x')
  const out = readFileSync(join(dir, `${forked.resumeId}.jsonl`), 'utf8')
  assert.ok(out.length < 2000 && out.includes('[Trimmed by Laki Context Surgery'), 'the fork, without the output')
  assert.equal(readFileSync(file, 'utf8'), before, 'its chat as it was')
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id).resumeId, 'chat-x', 'the tab you were in, on its own chat')
})

// R22: a codex chat whose subagent works while the chat itself is quiet: its rollout watched too, so the Reader is told
// (the chat event) and reads its new step at once (not KID_AGAIN later); live as soon as each spawn line has its rollout
test("R22: the Reader is told as a codex subagent's rollout grows, the chat's own file idle", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex' })
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.screen(tab.id)).includes('fake codex'), 'codex up')
  const PARENT = '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a50'
  const KID = '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5d'
  const day = join(rig.home, '.codex', 'sessions', '2026', '12', '02')
  mkdirSync(day, { recursive: true })
  const line = (o: object) => `${JSON.stringify(o)}\n`
  const call = (name: string, a: object, id: string) => line({ type: 'response_item', payload: { type: 'function_call', name, arguments: JSON.stringify(a), call_id: id } })
  writeFileSync(join(day, `rollout-2026-12-02T10-00-00-${PARENT}.jsonl`), line({ type: 'session_meta', payload: { id: PARENT } }) + line({ type: 'event_msg', payload: { type: 'user_message', message: 'audit it' } }) + call('spawn_agent', { message: 'Check the tests' }, 'c1') + line({ type: 'response_item', payload: { type: 'function_call_output', call_id: 'c1', output: JSON.stringify({ agent_id: KID }) } }))
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { 'thread-id': PARENT } })
  await until(async () => (await rig.tab(ws.id)).resumeId === PARENT, 'its chat named')
  // its spawn line before the subagent's rollout is there: not live, the Reader asks again
  let r = await until(async () => (x => x.said?.some((s: any) => s.kid) && x)(await rig.rpc('chatRead', { tab: tab.id })), 'the spawn line')
  assert.equal(r.live, undefined, 'a spawn line with no rollout yet: asked again')
  const kidFile = join(day, `rollout-2026-12-02T10-00-01-${KID}.jsonl`)
  writeFileSync(kidFile, line({ type: 'session_meta', payload: { id: KID, source: { subagent: { thread_spawn: { parent_thread_id: PARENT } } } } }) + line({ type: 'event_msg', payload: { type: 'task_started' } }) + line({ type: 'event_msg', payload: { type: 'user_message', message: 'Check the tests' } }))
  r = await until(async () => (x => x.live && x.bg?.length && x)(await rig.rpc('chatRead', { tab: tab.id })), 'matched: live, its chip at work')
  const c = await connect(rig)
  t.after(() => c.close())
  await sleep(300)
  const told = c.events.filter(e => e.ev === 'chat').length
  appendFileSync(kidFile, call('shell', { command: ['bash', '-lc', 'npm test'] }, 's1'))
  await until(() => c.events.filter(e => e.ev === 'chat' && e.tab === tab.id).length > told, "told by the subagent's rollout", 5000)
  const now = await rig.rpc('chatRead', { tab: tab.id, v: r.v })
  assert.deepEqual(now.said.find((s: any) => s.kid).kid.steps, ['shell: bash -lc npm test'], 'its new step read at once')
  // its tab closed: its watches go with it
  await rig.rpc('tabClose', { id: tab.id })
  await sleep(300)
  const after = c.events.filter(e => e.ev === 'chat').length
  appendFileSync(kidFile, call('shell', { command: ['bash', '-lc', 'ls'] }, 's2'))
  await sleep(800)
  assert.equal(c.events.filter(e => e.ev === 'chat').length, after, 'closed: not told')
})

// C10: ⌘F in the Reader: its rendered text's words (renderer/src/findText.ts, the diff's find bar's too)
test('find: a word in text nodes, any case, three matches across nodes; Enter steps to the second, Shift+Enter wraps back', () => {
  const texts = ['Run the tests', 'then RUN them', 'again: ', 'run, run!']
  const m = matchesIn(texts, 'run')
  assert.deepEqual(m, [[0, 0], [1, 5], [3, 0], [3, 5]], 'every match, its node and offset')
  const three = matchesIn(['Run the tests', 'then RUN them', 'run!'], 'run')
  assert.equal(three.length, 3)
  assert.deepEqual(three[stepTo(0 + 1, three.length)], [1, 5], 'Enter: the second')
  assert.equal(stepTo(0 - 1, three.length), 2, 'Shift+Enter from the first: the last')
  assert.equal(stepTo(3, three.length), 0, 'past the last: the first')
  assert.deepEqual(matchesIn(texts, ''), [], 'no word, nothing')
  assert.equal(matchesIn(['aaaa'], 'a', 2).length, 2, 'capped')
  assert.equal(stepTo(5, 0), 0)
})

// C11: a picture its agent read or took, under the Reader's tool line: this workspace's own (its worktree, its storage
// folder), by real path; never a link out of it, another workspace's, a secret-looking name, or what isn't a picture
test("toolPic: the workspace's own picture as a data URL; outside it, through a link out, another workspace's or a secret's name refused alike", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const me = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'pics' })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'others' })
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
  mkdirSync(join(me.path, 'shots'), { recursive: true })
  writeFileSync(join(me.path, 'shots', 'cart.png'), png)
  writeFileSync(join(me.path, 'shots', 'api-key.png'), png)
  writeFileSync(join(me.path, 'shots', 'notes.txt'), 'hi')
  writeFileSync(join(other.path, 'theirs.png'), png)
  const away = join(rig.home, 'away.png')
  writeFileSync(away, png)
  symlinkSync(away, join(me.path, 'shots', 'link.png'))
  assert.deepEqual(picsIn('Read: shots/cart.png\nBash: screencapture -x shots/a.webp && open shots/a.webp\nRead: src/x.ts'), ['shots/cart.png', 'shots/a.webp'], 'a tool line\'s pictures, each once')
  const got = await rig.rpc('toolPic', { ws: me.id, path: 'shots/cart.png' })
  assert.equal(got.rel, 'shots/cart.png')
  assert.equal(got.image, `data:image/png;base64,${png.toString('base64')}`)
  assert.equal((await rig.rpc('toolPic', { ws: me.id, path: join(me.path, 'shots', 'cart.png') })).rel, 'shots/cart.png', 'by its absolute path too')
  for (const path of [away, 'shots/link.png', join(other.path, 'theirs.png'), 'shots/api-key.png', 'shots/notes.txt', '../away.png', 'shots/none.png'])
    await assert.rejects(rig.rpc('toolPic', { ws: me.id, path }), /not a picture of this workspace/, path)
  // R88: a picture Laki keeps for it (<data>/images/<ws>: a pasted one, laki browser's screenshot); never another's, nor a link out
  const kept = await rig.rpc('imageSave', { data: png.toString('base64'), ws: me.id })
  assert.equal((await rig.rpc('toolPic', { ws: me.id, path: kept })).image, `data:image/png;base64,${png.toString('base64')}`)
  const theirs = await rig.rpc('imageSave', { data: png.toString('base64'), ws: other.id })
  const global = await rig.rpc('imageSave', { data: png.toString('base64') })
  symlinkSync(away, join(rig.data, 'images', me.id, 'out.png'))
  for (const path of [theirs, global, join(rig.data, 'images', me.id, 'out.png'), join(rig.data, 'images', me.id, 'none.png')])
    await assert.rejects(rig.rpc('toolPic', { ws: me.id, path }), /not a picture of this workspace/, path)
})

test("U102: the way back to the chat's end: none at it, Latest above it, New reply once the agent said more; Settings' off keeps your place", () => {
  const said = [{ who: 'you' as const, text: 'go' }, { who: 'agent' as const, text: 'done' }]
  const at = leftAt(said, 2)
  assert.equal(latestSays(null, said, 2), '')
  assert.equal(latestSays(at, said, 2), 'Latest')
  assert.equal(latestSays(at, [...said, { who: 'tool', text: 'Read: a.ts' }], 3), 'Latest', 'a step is no reply')
  assert.equal(latestSays(at, [...said, { who: 'tool', text: 'Read: a.ts' }, { who: 'agent', text: 'more' }], 4), 'New reply')
  assert.equal(latestSays(at, [said[0], { who: 'agent', text: 'done\n\nmore' }], 2), 'New reply', 'joined to its last message')
  assert.equal(latestSays(leftAt(said, 400), [...said, { who: 'agent', text: 'more' }], 401), 'New reply', 'the ones not loaded counted')
  assert.equal(latestSays(leftAt(said, 9), said, 2), 'Latest', 'a new, shorter chat')
  assert.deepEqual([{}, { scroll: true }, { scroll: false }].map(sendsToEnd), [true, true, false])
})

test('U104: a message that failed to send goes back before what was typed meanwhile', () => {
  assert.deepEqual([unsentInto('fix it', ''), unsentInto('fix it', ' \n'), unsentInto('fix it\n', 'and the docs'), unsentInto(' ', 'and the docs'), unsentInto('', '')], ['fix it', 'fix it', 'fix it\n\nand the docs', 'and the docs', ''])
})

// C30: a model button names the model: the message's pick, else the tab's, else its profile's, else the agent's own
test('C30: runsLabel: the pick, then the tab\'s, then the profile\'s (said in the tip), none; an unknown id as it is; the effort the same', () => {
  const said = [{ id: 'opus', name: 'Opus 5.6' }, { id: 'gpt-5.5-codex', name: 'GPT-5.5 Codex' }]
  const m = (o: object) => runsLabel('model', { said, ...o })
  assert.deepEqual(m({ pick: 'gpt-5.5-codex', tab: 'opus', profile: 'haiku' }), { text: 'GPT-5.5 Codex', tip: 'gpt-5.5-codex', set: true })
  assert.deepEqual(m({ pick: ' ', tab: 'opus', profile: 'haiku' }), { text: 'Opus 5.6', tip: 'opus', set: true })
  assert.deepEqual(m({ profile: 'haiku' }), { text: 'Haiku', tip: 'haiku, from its profile', set: true })
  assert.deepEqual(m({}), { text: 'Agent picks', tip: 'the one the agent picks', set: false })
  assert.equal(m({ tab: 'gpt-5.5' }).text, 'gpt-5.5', 'not one it lists: never another whose name has the words')
  const e = (o: object) => runsLabel('effort', o)
  assert.deepEqual([e({ pick: 'high', profile: 'low' }), e({ profile: 'low' }), e({})], [{ text: 'High', tip: 'high', set: true }, { text: 'Low', tip: 'low, from its profile', set: true }, { text: 'Default effort', tip: "the model's own", set: false }])
})

test("U109: Reply on a long answer quotes its last paragraph outside its code; the quote finds its message", () => {
  const intro = 'I looked at the cart. '.repeat(20)
  const asks = replyTo('agent', `${intro}\n\n- one\n- two\n\nShall I drop the old column?`)
  assert.equal(asks, 'Replying to your earlier message:\n> Shall I drop the old column?')
  const code = `${intro}\n\nRun this:\n\n\`\`\`sh\nnpm test\n\nnpm run lint\n\`\`\`\n`
  assert.equal(replyTo('agent', code), 'Replying to your earlier message:\n> Run this:')
  assert.equal(replyTo('agent', 'Short.\n\nDone?'), 'Replying to your earlier message:\n> Short.\n>\n> Done?')
  assert.match(replyTo('agent', `\`\`\`\n${'x y '.repeat(100)}\n\`\`\``), /^Replying to your earlier message:\n> /, 'nothing but code: its start')
  const said = [
    { who: 'agent', text: `${intro}\n\nShall I drop the old column?` },
    { who: 'you', text: `${asks}\n\nyes` },
    { who: 'agent', text: 'Dropped.' },
  ]
  assert.equal(replySource(said, asks), 0)
  assert.equal(replySource(said, replyTo('you', said[1].text)), 1)
  assert.equal(replySource(said, asks, 0), -1)
  assert.equal(replySource(said, replyTo('agent', 'Gone since.')), -1)
  assert.equal(replySource([{ who: 'agent', text: 'word '.repeat(200) }], replyTo('agent', 'word '.repeat(200))), 0, 'one cut short')
})

test('F57: a prompt from the list goes in the box whole, after what is there', () => {
  assert.equal(reusePrompt('', 'Fix it'), 'Fix it')
  assert.equal(reusePrompt(' \n', 'Fix it'), 'Fix it')
  assert.equal(reusePrompt('Look first.\n', 'Fix it\nthen test'), 'Look first.\n\nFix it\nthen test')
  const long = `Line one\n${'word '.repeat(400)}end`
  const said = [{ who: 'you' as const, text: replyTo('agent', 'Done.') + `\n\n${long}` }]
  assert.equal(promptsOf(said)[0].text.length, 300, 'the list shows its start')
  assert.equal(reusePrompt('', typedOf(said[promptsOf(said)[0].i].text)), long, 'the box gets all 2,000 characters, without the quote')
})

test('the Reader stays at its chat\'s end as the box under it grows, and leaves it for your scroll through what you opened', () => {
  const at = { left: 300, pinned: true, up: false, opened: false, resized: false }
  assert.equal(keepsEnd(at), true) // the chat grew by itself, before its observer ran
  assert.equal(keepsEnd({ ...at, opened: true }), false) // down through a long output you opened
  assert.equal(keepsEnd({ ...at, opened: true, resized: true }), true) // the box took its room
  assert.equal(keepsEnd({ ...at, up: true }), false)
  assert.equal(keepsEnd({ ...at, pinned: false }), false)
  assert.equal(keepsEnd({ ...at, pinned: false, up: true, left: 39 }), true)
})

// U132: a message sent shows at once, till the chat has it
test('U132: landed: a sent message goes once a later line of yours holds it, each line one of them, notes round it or not', () => {
  const you = (text: string) => ({ who: 'you' as const, text })
  const m = (text: string, after: number) => ({ text, after })
  const chat = [you('yes'), { who: 'agent' as const, text: 'Done.' }]
  assert.equal(landed([m('yes', 2)], chat).length, 1, 'an old one like it is not it')
  assert.deepEqual(landed([m('yes', 2)], [...chat, you('yes')]), [])
  const two = [m('go on', 2), m('go on', 2)]
  assert.equal(landed(two, [...chat, you('go on')]).length, 1, 'two alike: one line, one of them')
  assert.deepEqual(landed(two, [...chat, you('go on'), { who: 'tool', text: 'Read: a' }, you('go on')]), [])
  assert.deepEqual(landed([m('Fix  it\nnow ', 2)], [...chat, you('[Laki] b.ts changed since your last turn\n\nFix it\nnow\n\n@shop: its folder')]), [], 'text round it')
  assert.deepEqual(landed([m('late', 500)], [you('late')], 500), [], 'counted with the ones above the window')
  assert.equal(landed([m('late', 501)], [you('late')], 500).length, 1)
  // claude takes a picture's path out of the words and has the picture itself: a line of its own here
  const pic = { text: 'Fix this\n\n/x/shot.png', words: 'Fix this', after: 2 }
  assert.deepEqual(landed([pic], [...chat, you('[Image #1] Fix this'), you('[an image]')]), [], 'with a picture')
  assert.deepEqual(landed([{ text: '/x/shot.png', words: '', after: 2 }], [...chat, you('[an image]')]), [], 'a picture alone')
  assert.equal(landed([{ text: '/x/shot.png', words: '', after: 2 }], chat).length, 1, 'not there yet')
  assert.deepEqual([wayWords('sending', 'Claude Code'), wayWords('sent', 'Codex'), wayWords('steered', 'Claude Code')], ['Sending…', 'Sent', 'Delivered: Claude Code gets to it later'])
})

test('U132: a message typed into a running claude turn is a line of yours, a background task\'s end is not', () => {
  const q = (o: object) => line({ type: 'attachment', attachment: { type: 'queued_command', ...o } })
  const said = chatOf('claude', line({ type: 'user', message: { content: 'Fix it' } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'On it.' }] } }) + q({ prompt: 'and the tests', commandMode: 'prompt' }) + q({ prompt: '<task-notification>done</task-notification>', commandMode: 'task-notification' }) + q({ prompt: [{ type: 'text', text: 'like this' }, { type: 'image' }], commandMode: 'prompt' }))
  assert.deepEqual(said.map(x => [x.who, x.text]), [['you', 'Fix it'], ['agent', 'On it.'], ['you', 'and the tests'], ['you', 'like this'], ['you', '[an image]']])
})

test("U132: a turn's cost has what came after a message typed into it; the turn before stays out", () => {
  const ans = (id: string) => line({ type: 'assistant', message: { id, model: 'claude-opus-4-5', usage: { input_tokens: 100_000, output_tokens: 1000 }, content: [{ type: 'text', text: id }] } })
  const you = (text: string) => line({ type: 'user', message: { content: text } })
  const mid = line({ type: 'attachment', attachment: { type: 'queued_command', prompt: 'and the tests', commandMode: 'prompt' } })
  const cost = (jsonl: string) => turnCostOf(chatOf('claude', jsonl, [], undefined, new Map()))
  const one = cost(you('Fix it') + ans('a'))!
  assert.ok(one > 0)
  assert.equal(cost(you('Before') + ans('z') + you('Fix it') + ans('a') + mid + ans('b')), one * 2)
  assert.equal(cost(you('Fix it') + ans('a') + mid), one, 'nothing came after it yet')
  assert.equal(cost(you('Fix it')), undefined)
})

test('U132: a message typed into a running turn starts none: the turn at work stays whole, a finished one keeps its last answer, its end and cost once', () => {
  const said = [{ who: 'you' as const, text: 'Fix it', at: 1000, cost: 0.1 }, { who: 'agent' as const, text: 'Looking.', at: 2000 }, { who: 'tool' as const, text: 'Read: a', at: 3000 }, { who: 'you' as const, text: 'and the tests', mid: true as const, at: 4000, cost: 0.2 }, { who: 'tool' as const, text: 'Edit: a', at: 5000 }, { who: 'agent' as const, text: 'Fixed.', at: 61_000 }]
  assert.deepEqual(readerShown(said, 'fold', true), said.map(() => true), 'at work: whole')
  assert.deepEqual(readerShown(said, 'fold', false), [true, false, false, true, false, true])
  assert.deepEqual(readerShown(said, 'final', false), [true, false, false, true, false, true])
  const times = readerTimes(said, false)
  assert.deepEqual([times[1], times[2], times[4]], [undefined, undefined, undefined], 'no end before its end')
  assert.match(times[5]!, / · 1m 0s · \$0\.30$/)
})

test("U133: readingAt: at the end of a tall answer its start is offered; inside it, how far; one that fits, or whose start is in sight, nothing", () => {
  const at = (top: number, bottom: number, end = false, viewHeight = 600) => readingAt({ top, bottom, viewTop: 100, viewHeight, end })
  assert.equal(at(-100, 600, true), undefined, 'fits: under 1.3 heights')
  assert.deepEqual(at(-1100, 700, true), { is: 'start', screens: 3 })
  assert.equal(at(100, 1900), undefined, 'its first line in sight')
  assert.deepEqual(at(-200, 1600), { is: 'middle', at: 0.25 })
  assert.deepEqual(at(-1099, 701), { is: 'middle', at: 1 })
  assert.equal(at(-1200, 600), undefined, 'its end in sight, the chat goes on under it')
  assert.equal(at(-1900, 90, true), undefined, 'behind you')
  assert.equal(at(-200, 1600, false, 1500), undefined, 'the pane grew: it fits')
  assert.equal(at(-200, 1600, false, 0), undefined, 'hidden')
})

test("V90: fold: a finished turn is your message, its last answer, what you stopped and its subagents; the turn at work whole", () => {
  const you = (text: string, at?: number) => ({ who: 'you' as const, text, at })
  const agent = (text: string, at?: number, end?: number) => ({ who: 'agent' as const, text, at, end })
  const tool = (text: string, more: object = {}) => ({ who: 'tool' as const, text, ...more })
  const said = [you('Fix it', 1000), { who: 'think' as const, text: 'hm' }, agent('Looking.', 3000), tool('Read: a\nRead: b'), tool('Bash: npm test', { fail: 1 }), agent('Fixed.', 241_000, 250_000), you('More', 300_000), agent('On it.'), tool('Edit: a')]
  assert.deepEqual(readerShown(said, 'fold', true), [true, false, false, false, false, true, true, true, true], 'at work: whole')
  assert.deepEqual(readerShown(said, 'fold', false), [true, false, false, false, false, true, true, true, false], 'steps after the last answer fold too')
  assert.deepEqual(readerShown([you('Go'), tool('Bash: a', { stopped: true }), { who: 'new' as const, text: '' }, agent('Hi'), tool('Subagent: x', { kid: { id: '', task: 'x', steps: [] } }), tool('Bash: b')], 'fold', false), [true, true, true, true, true, false])
  assert.deepEqual(workOf(said, 1, 4), { ms: 240_000, steps: 3, failed: 1, fail: 4 })
  assert.equal(workWords(workOf(said, 1, 4)), 'Worked 4 min · 3 steps')
  assert.deepEqual(workOf([you('a'), tool('Read: a')], 1, 1), { steps: 1, failed: 0 }, 'no times: none said')
  assert.equal(workWords({ steps: 1, failed: 0 }), '1 step')
  assert.equal(workOf([you('a', 1000), tool('Read: a', { at: 4000 }), you('b', 90_000)], 1, 1).ms, 3000, 'no answer: to its last step, not your next message')
  assert.deepEqual([12_000, 3_900_000].map(ms => workWords({ ms, steps: 0, failed: 0 })), ['Worked 12 s', 'Worked 1 h 5 min'])
})

test('U136: what an open file of the turn card shows: words with no lines to show, else 40 of them and how many are left', () => {
  assert.deepEqual([peekSay('D', 12), peekSay('M'), peekSay('A', 0)].map(x => x.say), ['Deleted', 'No lines to show: binary, empty or too big', 'No lines to show: binary, empty or too big'])
  assert.deepEqual([peekSay('M', 12), peekSay('M', 40), peekSay('A', 41)], [{ lines: 12, more: 0 }, { lines: 40, more: 0 }, { lines: 40, more: 1 }])
})

test('V99: a step’s output: all of a short one, a long one’s first lines, a failed one’s last; what the daemon cut said; a long run’s first steps and every failed one', () => {
  const text = (n: number) => Array.from({ length: n }, (_, i) => `l${i + 1}`).join('\n')
  assert.deepEqual(outLines(text(OUT_LINES)), { text: text(OUT_LINES) })
  const long = outLines(text(340))
  assert.deepEqual([long.text, long.fade, long.more], [text(12), 'end', 'Show all 340 lines'])
  const bad = outLines(text(340), { failed: true })
  assert.deepEqual([bad.text.split('\n')[0], bad.text.split('\n').at(-1), bad.fade], ['l329', 'l340', 'top'])
  assert.deepEqual(outLines(text(340), { all: true }), { text: text(340) })
  assert.equal(outLines(text(201), { cut: 140 }).more, 'Show 200 of 340 lines', 'the line that says what was left out isn’t one of its own')
  assert.equal(outLines(text(201), { cut: 140, all: true }).left, '140 lines of its middle left out')
  assert.equal(runSteps(RUN_STEPS, [], false).length, 40)
  assert.deepEqual(runSteps(60, [3, 55], false).slice(-2), [39, 55])
  assert.equal(runSteps(60, [55], true).length, 60)
})

test("F116: chat search covers Pi's chats and the last answer of an agent whose chat Laki can't read, marked; what it left out is said, never a hidden one", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'pi', name: 'cart' })
  const pi = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'pi, its own chat begun')
  const d = join(rig.home, '.pi', 'agent', 'sessions', '--repo--')
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, '2026-12-27T10-00-00_pi-chat-1.jsonl'), line({ type: 'session', version: 3, id: 'pi-chat-1', cwd: '/tmp/repo' }) + line({ type: 'message', id: 'm1', timestamp: '2026-12-27T10:00:01.000Z', message: { role: 'user', content: 'Why is the pelican late?' } }) + line({ type: 'message', id: 'm2', timestamp: '2026-12-27T10:00:05.000Z', message: { role: 'assistant', content: [{ type: 'text', text: 'The pelican waits for its queue.' }] } }))
  await rig.rpc('hook', { tab: pi.id, state: 'start', payload: { session_id: 'pi-chat-1' } })
  await until(async () => (await rig.tab(ws.id))?.resumeId === 'pi-chat-1', 'its chat')
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'grok', name: 'birds' })
  const grok = await until(() => rig.tab(two.id), 'grok')
  await rig.rpc('hook', { tab: grok.id, state: 'running', payload: { prompt: 'x' } })
  await rig.rpc('hook', { tab: grok.id, state: 'done', payload: { last_assistant_message: 'One more Pelican\nnested in the docs.' } })
  const find = (q: string) => rig.rpc('chatSearch', { q })
  const hits = (r: any) => r.hits.map((h: any) => [h.agent, h.who, h.text, h.only]).sort()
  await until(async () => (await find('pelican nested')).hits.length, 'its last answer kept')
  assert.deepEqual(hits(await find('pelican')), [['grok', 'agent', 'One more Pelican nested in the docs.', 'last'], ['pi', 'agent', 'The pelican waits for its queue.', undefined], ['pi', 'you', 'Why is the pelican late?', undefined]])
  assert.equal((await find('pelican waits')).hits[0].tab, pi.id, 'its tab opens')
  assert.deepEqual((await find('pelican')).skipped, [{ agent: 'grok', n: 1 }])
  // a page more goes on where the one before it ended (Telegram's /find)
  const ids = (r: any) => r.hits.map((h: any) => h.id)
  const whole = ids(await find('pelican'))
  for (const limit of [1, 2]) assert.deepEqual(ids(await rig.rpc('chatSearch', { q: 'pelican', limit })), whole.slice(0, limit))
  const said = (await rig.cli('search', 'pelican', '--in', 'chats')).out
  assert.match(said, /One more Pelican nested in the docs\. \(its last answer\)/)
  assert.match(said, /Not searched: Grok's chats before their last answer\./)
  // a host's workspace: named, not searched
  const far = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  await rig.rpc('wsNew', { project: far.id, preset: 'none', name: 'there' })
  assert.deepEqual((await find('pelican')).skipped.find((x: any) => x.host), { host: 'devbox', n: 1 })
  // a hidden workspace isn't even counted
  await rig.rpc('wsSet', { id: two.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  const veiled = await find('pelican')
  assert.deepEqual([veiled.hits.length, veiled.skipped], [2, [{ host: 'devbox', n: 1 }]])
  // the last answer keeps its time past a restart
  await rig.rpc('settingsSet', { recording: false })
  const when = async () => (await find('nested')).hits[0]?.at
  const at = await when()
  await rig.stop()
  await rig.start()
  assert.ok(Math.abs((await when()) - at) < 5000, 'its time')
})

test('F116: what a search left out, in a line', () => {
  assert.equal(skipSays([{ host: 'build', n: 2 }, { agent: 'grok', n: 3 }, { agent: 'cursor', n: 1 }]), "Not searched: build (2 workspaces, over SSH); Grok and Cursor's chats before their last answer.")
  assert.equal(skipSays([{ host: 'build', n: 1 }]), 'Not searched: build (1 workspace, over SSH).')
})

test('V111: your message in the Reader: its fenced blocks and inline code apart, everything else as typed', () => {
  const back = (t: string) => userParts(t).map(p => ('text' in p ? p.text : 'lang' in p ? `<${p.lang}|${p.code}>` : `[${p.code}]`)).join('')
  assert.deepEqual(userParts('Fix this:\n```ts\nconst a = `x`\n\nlet b\n```\nthen test'), [{ text: 'Fix this:' }, { code: 'const a = `x`\n\nlet b', lang: 'ts' }, { text: 'then test' }])
  assert.deepEqual(userParts('see `src/a b.ts:12` and `n`'), [{ text: 'see ' }, { code: 'src/a b.ts:12', inline: true }, { text: ' and ' }, { code: 'n', inline: true }])
  // as typed: Markdown that isn't code, a fence never closed, one in a quote, one closed by a shorter one
  for (const t of ['# not a heading\n* a\n**b** _c_\n| a | b |\n|---|---|\n<b>x</b> ![p](u)', 'a\n```ts\nopen', '> ```\n> x\n> ```', '````\n```', 'a ` b', '', '\n\n']) assert.equal(back(t), t, JSON.stringify(t))
  assert.equal(back('````md\n```js\n1\n```\n````'), '<md|```js\n1\n```>', 'a block in a longer fence')
  assert.equal(back('~~~\na\n~~~\n\nb'), '<|a>\nb', 'the blank line after it stays')
  // a log with thousands of openers and no end: read once, not once for each
  const log = Array.from({ length: 20_000 }, (_, i) => `\`\`\`step${i}`).join('\n')
  const at = performance.now()
  assert.equal(back(log), log)
  assert.ok(performance.now() - at < 2000)
  const blocks = '```\nx\n```\n'.repeat(20_000)
  const from = performance.now()
  assert.equal(userParts(blocks).length, 20_000)
  assert.ok(performance.now() - from < 2000, `${Math.round(performance.now() - from)} ms`)
})
