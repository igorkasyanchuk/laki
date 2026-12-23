// How Laki's switches reach the agents' command lines: the most subagents at once (Settings', a profile's, a tab's),
// Codex's background compaction (only for a codex that lists it), Claude Code's thinking summaries; a tab's session ID
// and the command that goes on with it (`laki tab <tab> --session`)
import assert from 'node:assert/strict'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { tools } from '../src/shared/tools.ts'
import { fresh, sleep, until } from './helpers.ts'

const codexCfg = (args: string[], key: string) => args.filter((a, i) => args[i - 1] === '-c' && a.startsWith(`${key}=`)).map(a => a.slice(key.length + 1))

test("Max subagents at once: Settings', a profile's, then a tab's own; claude's in its env, codex's a key; a wrong number refused", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const started = async (agent: string, n: number) => ((await until(() => existsSync(rig.env.FAKE_LOG) && (l => l.length >= n && l)(rig.fakeLog().filter((l: any) => l.bin === agent)), `${agent} ${n}`)) as any[]).at(-1)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'plain' })
  assert.equal((await started('claude', 1)).env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS, undefined, "unset: the CLI's own")
  await rig.rpc('settingsSet', { subagents: { claude: 3, codex: 2 } })
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  assert.equal((await started('claude', 2)).env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS, '3')
  await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  assert.deepEqual(codexCfg((await started('codex', 1)).args, 'agents.max_threads'), ['2'])
  // a profile's over Settings', a tab's over the profile's (laki tab --subagents), kept for its restart
  await rig.cli('preset', 'set', 'claude', '--subagents', '5')
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  assert.equal((await started('claude', 3)).env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS, '5')
  await rig.cli('tab', ws.id, '--preset', 'claude', '--subagents', '1', '--name', 'one')
  assert.equal((await started('claude', 4)).env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS, '1')
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.name === 'one').subagents, 1)
  assert.ok(tab.id)
  // a profile whose flags or env set it: its own words win over Settings'
  await rig.rpc('presetSave', { name: 'codex', set: { args: '-c agents.max_threads=9' } })
  await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  assert.deepEqual(codexCfg((await started('codex', 2)).args, 'agents.max_threads'), ['9'])
  // A48: an orchestrator's own, over MCP (its tools, the daemon's answer): a tab's, a workspace's
  const tool = (name: string, args: object) => tools((m, o) => rig.rpc(m, o)).find(x => x.name === name)!.run(args)
  await tool('laki_new_tab', { ws: ws.id, prompt: 'look', preset: 'claude', subagents: 4 })
  assert.equal((await started('claude', 5)).env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS, '4')
  await tool('laki_new_workspace', { project: p.id, prompt: 'build', preset: 'claude', subagents: 6 })
  assert.equal((await started('claude', 6)).env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS, '6')
  for (const n of [0, 51, 1.5]) await assert.rejects(rig.rpc('tabNew', { ws: ws.id, preset: 'claude', subagents: n }), /Max subagents at once/)
  await assert.rejects(rig.rpc('tabNew', { ws: ws.id, preset: 'gemini', subagents: 2 }), /no limit on its subagents/)
  await assert.rejects(rig.rpc('settingsSet', { subagents: { claude: 0 } }), /Max subagents at once/)
})

test("Compact in the background: features.async_compaction for a codex that lists it, never for one that doesn't; the switch and a profile's own word", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const last = async (n: number) => ((await until(() => existsSync(rig.env.FAKE_LOG) && (l => l.length >= n && l)(rig.fakeLog().filter((l: any) => l.bin === 'codex')), `codex ${n}`)) as any[]).at(-1).args as string[]
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex' })
  assert.deepEqual(codexCfg(await last(1), 'features.async_compaction'), [], "an older codex stops on a key it doesn't know")
  await rig.stop()
  writeFileSync(join(rig.home, 'codex-features'), 'apps                     stable             true\nasync_compaction         under development  false\n')
  await rig.start()
  await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  const args = await until(() => rig.fakeLog().filter((l: any) => l.bin === 'codex').map((l: any) => l.args).find((a: string[]) => codexCfg(a, 'features.async_compaction').length), 'a codex with it') as string[]
  assert.deepEqual([codexCfg(args, 'features.async_compaction'), codexCfg(args, 'suppress_unstable_features_warning')], [['true'], ['true']])
  await rig.rpc('settingsSet', { codexCompact: false })
  const off = await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  assert.deepEqual(codexCfg((await until(() => rig.fakeLog().find((l: any) => l.bin === 'codex' && l.tab === off.id), 'off')).args, 'features.async_compaction'), [], 'off')
})

test('R67: a codex too slow or failing at first is asked again after a while, on the side: the switch works without a restart', async t => {
  const rig = await fresh(t, { env: { LAKI_PROBE_AGAIN_MS: '400' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const real = join(import.meta.dirname, 'fakes/codex') // the rig's fake, behind one whose first answer is an error
  writeFileSync(join(rig.home, 'bin', 'codex'), `#!/bin/sh\nif [ "$1" = features ]; then echo x >> "$HOME/asked"; [ "$(wc -l < "$HOME/asked")" -gt 1 ] || exit 1; echo 'async_compaction         under development  false'; exit 0; fi\nexec '${real}' "$@"\n`, { mode: 0o755 })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex' })
  const argsOf = async (tab: string) => (await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().find((l: any) => l.bin === 'codex' && l.tab === tab), tab) as any).args
  assert.deepEqual(codexCfg(await argsOf((await rig.tab(ws.id)).id), 'features.async_compaction'), [], 'not known yet')
  await sleep(450)
  assert.deepEqual(codexCfg(await argsOf((await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })).id), 'features.async_compaction'), ['true'])
  await sleep(450)
  await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  assert.equal(readFileSync(join(rig.home, 'asked'), 'utf8'), 'x\nx\n', 'an answer is kept')
})

test("Show thinking: claude's settings file asks for summaries; the Reader's read has them folded in, any other read goes without", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'fix the cart test' })
  const started = await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().find((l: any) => l.bin === 'claude'), 'claude started')
  const file = started.args[started.args.indexOf('--settings') + 1]
  const asks = () => JSON.parse(readFileSync(file, 'utf8')).showThinkingSummaries
  assert.equal(asks(), true)
  await rig.rpc('settingsSet', { thinking: false })
  assert.equal(asks(), undefined, "off: left to the user's own settings")
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === ws.id && x.resumeId), 'its session')
  const dir = join(rig.home, '.claude', 'projects', 'x')
  mkdirSync(dir, { recursive: true })
  const at = Date.parse('2026-12-17T10:00:00Z')
  const l = (s: number, type: string, content: unknown) => `${JSON.stringify({ type, timestamp: new Date(at + s * 1000).toISOString(), message: { content } })}\n`
  appendFileSync(join(dir, `${tab.resumeId}.jsonl`), l(0, 'user', 'fix it') + l(41, 'assistant', [{ type: 'thinking', thinking: 'The test mocks Date.now.' }]) + l(42, 'assistant', [{ type: 'tool_use', id: 'a', name: 'Read', input: { file_path: 'cart.ts' } }]) + l(43, 'user', [{ type: 'tool_result', tool_use_id: 'a', content: 'x' }]) + l(45, 'assistant', [{ type: 'thinking', thinking: 'So the key never changes.' }]) + l(46, 'assistant', [{ type: 'tool_use', id: 'b', name: 'Edit', input: { file_path: 'cart.ts' } }]) + l(47, 'assistant', [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Fixed.' }]))
  const read = (o = {}) => rig.rpc('chatRead', { tab: tab.id, ...o })
  const whos = (r: any) => r.said.map((x: any) => x.who)
  const think = await until(async () => (r => r.said?.length && r)(await read({ think: true })), 'the chat')
  assert.deepEqual(whos(think), ['you', 'think', 'tool', 'think', 'tool', 'agent'], 'one left empty by the API is none')
  assert.deepEqual([think.said[1].text, think.said[1].took, think.said[3].took], ['The test mocks Date.now.', 41000, 2000])
  const plain = await read()
  assert.deepEqual(whos(plain), ['you', 'tool', 'agent'])
  assert.equal(plain.said[1].text, 'Read: cart.ts\nEdit: cart.ts', 'one run of steps, as without the thoughts')
  // stopped as it thought: the mark is the prompt's, for every reader (its Edit and resend)
  appendFileSync(join(dir, `${tab.resumeId}.jsonl`), l(60, 'user', 'and now?') + l(63, 'assistant', [{ type: 'thinking', thinking: 'Hm.' }]) + l(64, 'user', [{ type: 'text', text: '[Request interrupted by user]' }]))
  const after = await until(async () => (r => r.said.length > 6 && r)(await read({ think: true })), 'the stop')
  assert.deepEqual(after.said.slice(-2).map((x: any) => [x.who, !!x.stopped]), [['you', true], ['think', false]])
  assert.equal((await read()).said.at(-1).stopped, true)
})

test('laki tab --session: the chat’s ID and the command that goes on with it; none before the agent says one', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'work' })
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === ws.id && x.resumeId), 'its session')
  const want = [tab.resumeId, `claude --resume ${tab.resumeId}`]
  assert.deepEqual((await rig.cli('tab', tab.id, '--session')).out.trim().split('\n'), want)
  assert.deepEqual((await rig.cli('tab', ws.id, '--session')).out.trim().split('\n'), want, "a workspace: its agent's")
  assert.equal(JSON.parse((await rig.cli('tab', tab.id, '--session', '--json')).out).resume, want[1])
  const n = (await rig.rpc('state')).tabs.length
  const shell = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })
  const none = await rig.cli('tab', shell.id, '--session')
  assert.equal(none.code, 1)
  assert.match(none.err, /no session ID/)
  assert.equal((await rig.rpc('state')).tabs.length, n + 1, 'nothing opened')
})

// C27: an effort for one send on a live claude: its own /effort typed first, the one its status line said typed back as
// the turn ends; kept: on the tab, typed once; a claude with no such command, a busy one, codex: from a restart only
test('C27: an effort for one send: /effort once, then the message, then back; Keep stays; no /effort, a turn under way or codex: not sent', async t => {
  const rig = await fresh(t, { env: { LAKI_MODEL_WAIT_MS: '3000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'effort' })
  const tab = await rig.tab(ws.id)
  const screen = () => rig.screen(tab.id)
  const idle = () => until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle')
  const typed = async () => (await screen()).split('\n').filter((l: string) => l.includes('Set effort level to')).map((l: string) => /level to (\w+)/.exec(l)![1])
  await until(async () => /> $/m.test(await screen()), 'claude up')
  await rig.rpc('send', { target: tab.id, text: 'hello' }) // its status line says medium from here
  await until(async () => /answer: hello/.test(await screen()), 'a first turn')
  await idle()
  const r = await rig.rpc('send', { target: tab.id, text: 'think hard', effort: 'high' })
  assert.equal(r.effort, 'now')
  await until(async () => /answer: think hard/.test(await screen()), 'the message')
  assert.ok((await screen()).indexOf('level to high') < (await screen()).indexOf('answer: think hard'))
  await until(async () => (await typed()).length === 2, 'put back')
  assert.deepEqual(await typed(), ['high', 'medium'])
  assert.equal((await rig.tab(ws.id)).effort, undefined, 'this turn only')
  await idle()
  // both, this turn only: each back, in turn
  assert.deepEqual((({ model, effort }) => [model, effort])(await rig.rpc('send', { target: tab.id, text: 'both now', model: 'haiku', effort: 'low' })), ['now', 'now'])
  await until(async () => (await typed()).length === 4 && /Set model to default/.test(await screen()), 'both back')
  assert.deepEqual(await typed(), ['high', 'medium', 'low', 'medium'])
  await idle()
  await rig.rpc('send', { target: tab.id, text: 'keep it', effort: 'xhigh', keep: true })
  await until(async () => /answer: keep it/.test(await screen()), 'kept')
  await idle()
  await sleep(600)
  assert.deepEqual([(await typed()).at(-1), (await rig.tab(ws.id)).effort], ['xhigh', 'xhigh'], 'nothing put back')
  await rig.rpc('send', { target: tab.id, text: 'slow work' })
  await until(async () => (await rig.tab(ws.id)).status === 'running', 'a turn under way')
  await assert.rejects(rig.rpc('send', { target: tab.id, text: 'x', effort: 'low' }), /working: change its effort when it's idle/)
  const cx = await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  await assert.rejects(rig.rpc('send', { target: cx.id, text: 'x', effort: 'low' }), /takes an effort from its next restart only: keep it/)
})

test("C27: a claude with no /effort: this turn only isn't sent, Keep waits for its restart", async t => {
  const rig = await fresh(t, { env: { LAKI_MODEL_WAIT_MS: '600', FAKE_NO_EFFORT: '1' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'older' })
  const tab = await rig.tab(ws.id)
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  await rig.rpc('send', { target: tab.id, text: 'hello' })
  await until(async () => /answer: hello/.test(await rig.screen(tab.id)) && (await rig.tab(ws.id)).status === 'idle', 'a first turn')
  await assert.rejects(rig.rpc('send', { target: tab.id, text: 'not this', effort: 'high' }), /takes an effort from its next restart only: keep it/)
  assert.doesNotMatch(await rig.screen(tab.id), /answer: not this/)
  assert.equal((await rig.rpc('send', { target: tab.id, text: 'but this', effort: 'high', keep: true })).effort, 'next restart')
  await until(async () => /answer: but this/.test(await rig.screen(tab.id)), 'sent')
})

// R144: what to put back is on the tab, so a restart keeps it; a tab with a model of its own never leaves it as Claude
// Code's default; one closed in the middle says what to type
test('R144: this turn only over a daemon restart, for a tab with its own model (flags, nothing typed), and for one closed before its turn ends', async t => {
  const rig = await fresh(t, { env: { LAKI_MODEL_WAIT_MS: '3000', FAKE_SAVES_DEFAULT: '1' } })
  const saved = join(rig.home, '.claude', 'settings.json')
  mkdirSync(join(rig.home, '.claude'), { recursive: true })
  writeFileSync(saved, JSON.stringify({ model: 'opus', effortLevel: 'medium' }))
  const cfg = () => JSON.parse(readFileSync(saved, 'utf8'))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'kept' })
  const tab = await rig.tab(ws.id)
  const at = async (id = tab.id) => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === id)
  const said = async (words: string, id = tab.id) => (await rig.screen(id)).split(words).length - 1
  const idle = (id = tab.id) => until(async () => (await at(id)).status === 'idle', 'idle')
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  await rig.rpc('send', { target: tab.id, text: 'hello' })
  await until(async () => (await said('answer: hello')) === 1, 'a first turn')
  await idle()
  // the daemon goes in the middle of the turn, its terminal goes on (the pty host)
  await rig.rpc('send', { target: tab.id, text: 'slow work', effort: 'xhigh' })
  assert.deepEqual([(await at()).turnOnly.effort, cfg().effortLevel], ['medium', 'xhigh'])
  await until(async () => (await said('Working…')) === 1, 'at work')
  await until(() => JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))[tab.id]?.status === 'running', 'its turn kept')
  const daemon = rig.info().pid
  process.kill(daemon, 'SIGKILL')
  await until(() => { try { process.kill(daemon, 0); return false } catch { return true } }, 'the daemon gone')
  await rig.start()
  assert.equal((await at()).status, 'running', 'still its turn')
  await rig.rpc('input', { tab: tab.id, data: '\x1b' }) // it ends
  await until(async () => (await said('level to medium')) === 1 && !(await at()).turnOnly, 'typed back once')
  await sleep(2500) // past the next tick
  assert.deepEqual([await said('level to medium'), cfg()], [1, { model: 'opus', effortLevel: 'medium' }])

  // a model of its own: this turn's as a flag, then its own again; no /model typed, the default as it was
  const own = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', model: 'sonnet' })
  await until(async () => (await at(own.id)).resumeId && /> $/m.test(await rig.screen(own.id)), 'its session')
  const starts = () => rig.fakeLog().filter((l: { bin: string; tab: string }) => l.bin === 'claude' && l.tab === own.id).map((l: { args: string[] }) => l.args[l.args.indexOf('--model') + 1])
  await rig.rpc('send', { target: own.id, text: 'look closer', model: 'haiku' })
  await until(async () => (await said('answer: look closer', own.id)) === 1, 'the message, on it')
  await until(() => starts().length === 3, 'its own again')
  assert.deepEqual(starts(), ['sonnet', 'haiku', 'sonnet'])
  await until(async () => !(await at(own.id)).turnOnly, 'nothing left to put back')
  assert.deepEqual([await said('Set model to', own.id), cfg().model], [0, 'opus'])

  // closed before the turn ends: what it left as the default is said, with what to type
  const app = await rig.connect()
  t.after(() => app.close())
  await idle()
  await rig.rpc('send', { target: tab.id, text: 'slow work', model: 'haiku' })
  await rig.rpc('tabClose', { id: tab.id })
  const n = await until(() => app.events.find(e => e.ev === 'notice' && /default changed/.test(e.title)), 'said')
  assert.match(n.text, /type in a Claude Code chat: \/model opus$/)
  assert.equal(cfg().model, 'haiku', 'never written by Laki')
})

// the restart with this turn's flags: what it must not lose or leave on
test('R144: flags go with a send that fails, wait for a half-typed line and a usage limit, and keep a model typed before still to put back', async t => {
  const rig = await fresh(t, { env: { LAKI_MODEL_WAIT_MS: '3000', FAKE_SAVES_DEFAULT: '1' } })
  const saved = join(rig.home, '.claude', 'settings.json')
  mkdirSync(join(rig.home, '.claude'), { recursive: true })
  writeFileSync(saved, JSON.stringify({ model: 'opus', effortLevel: 'medium' }))
  const cfg = () => JSON.parse(readFileSync(saved, 'utf8'))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', model: 'sonnet', name: 'own' })
  const own = await rig.tab(ws.id)
  const two = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', effort: 'high' })
  const at = async (id: string) => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === id)
  const idle = (id: string) => until(async () => (await at(id)).status === 'idle', 'idle')
  const said = (words: string, id: string) => until(async () => (await rig.screen(id)).includes(words), words)
  const models = (id: string) => rig.fakeLog().filter((l: { bin: string; tab: string }) => l.bin === 'claude' && l.tab === id).map((l: { args: string[] }) => l.args[l.args.indexOf('--model') + 1])
  for (const id of [own.id, two.id]) await until(async () => (await at(id)).resumeId && /> $/m.test(await rig.screen(id)), 'its session')

  await assert.rejects(rig.rpc('send', { target: own.id, text: 'x', enter: false, model: 'haiku' }), /is asleep/)
  assert.equal((await at(own.id)).turnOnly, undefined, 'nothing went: nothing left on')
  await rig.rpc('send', { target: own.id, text: 'plain one' })
  await said('answer: plain one', own.id)
  await idle(own.id)
  assert.deepEqual(models(own.id), ['sonnet', 'sonnet'])

  await rig.rpc('send', { target: own.id, text: 'slow work', model: 'haiku' })
  await said('Working…', own.id)
  await rig.rpc('input', { tab: own.id, data: 'my next' })
  await rig.rpc('input', { tab: own.id, data: '\x1b' }) // it ends
  await idle(own.id)
  await sleep(2600) // past a tick
  assert.equal(models(own.id).at(-1), 'haiku', 'a half-typed line: no restart over it')
  await rig.rpc('input', { tab: own.id, data: '\x15' })
  await until(() => models(own.id).at(-1) === 'sonnet', 'its own again')
  await idle(own.id)

  await rig.rpc('send', { target: own.id, text: 'limit here', model: 'haiku' })
  await until(async () => (await at(own.id)).limit, 'its usage limit')
  await sleep(2600)
  assert.deepEqual([(await at(own.id)).turnOnly?.flags, models(own.id).at(-1)], [{ model: 'haiku' }, 'haiku'], 'still to put back')
  await rig.rpc('send', { target: own.id, text: 'go on' })
  await until(async () => models(own.id).at(-1) === 'sonnet' && !(await at(own.id)).turnOnly, 'back after the turn that went on')

  await rig.rpc('send', { target: two.id, text: 'slow work', model: 'haiku' }) // typed: it has no model of its own
  await said('Working…', two.id)
  await rig.rpc('input', { tab: two.id, data: 'x' }) // holds it back
  await rig.rpc('input', { tab: two.id, data: '\x1b' })
  await idle(two.id)
  assert.equal(cfg().model, 'haiku')
  await rig.rpc('send', { target: two.id, text: 'less of it', effort: 'low' }) // flags: its effort isn't the default
  await until(async () => !(await at(two.id)).turnOnly, 'both put back')
  assert.deepEqual(cfg(), { model: 'opus', effortLevel: 'medium' })
})
