// E6: agents.test.ts' second half (it ran past 60 s): a project's memory reaching every agent at start; grok's quiet
// screen, opencode's plugin and model, pi's extension; F6, what an agent sees (agentContext)
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

// a project's memory reaches every agent at start: claude by --append-system-prompt, codex in a file its developer_instructions name,
// grok in a 0600 file its --rules names (as codex's), opencode by its config's instructions (a 0600 file of the tab's), agy in front of its new chat's
// first message (fenced, as background rules); once each, and a resumed agy chat isn't told again
test("a project's memory: every agent gets it once at start, by flag or in a new chat's first message; not again on a resume", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const LINE = 'Prices are in cents, never floats'
  await rig.rpc('memoryAdd', { project: p.id, text: LINE, auto: false })
  const count = (s: string) => s.split(LINE).length - 1
  const runs: Record<string, any> = {}
  for (const preset of ['grok', 'opencode', 'gemini', 'claude', 'codex']) {
    const ws = await rig.rpc('wsNew', { project: p.id, preset, name: `m-${preset}`, prompt: 'start here' })
    const bin = preset === 'gemini' ? 'agy' : preset
    runs[preset] = { ws, run: await until(() => rig.fakeLog().find(l => l.bin === bin && l.args.join(' ').length && (preset !== 'claude' || l.args.includes('--append-system-prompt'))), `${preset} up`) }
  }
  const all = (r: any) => [...r.args, r.config ?? ''].join('\n')
  // grok's --rules names the 0600 file that has it (agentCmd.ts codexMemory), never argv
  const g = runs.grok.run
  assert.match(g.args[g.args.indexOf('--rules') + 1], /are in \/.+\/grok\/notes\/.+\.md\. Read that file/, "grok's --rules names its file")
  assert.equal(count(all(g)), 0)
  assert.equal(count(g.noteFile.text), 1)
  assert.equal(g.noteFile.mode.toString(8), '600')
  // opencode: its config names a file that has it; its args don't
  const oc = runs.opencode.run
  const cfg = JSON.parse(oc.config)
  assert.equal(cfg.instructions.length, 1)
  assert.equal(count(readFileSync(cfg.instructions[0], 'utf8')), 1)
  assert.equal((statSync(cfg.instructions[0]).mode & 0o777).toString(8), '600')
  assert.equal(count(oc.args.join(' ')), 0)
  // agy: the first message (-i), fenced, then the prompt
  const ag = runs.gemini.run
  const first = ag.args[ag.args.indexOf('-i') + 1]
  assert.equal(count(first), 1)
  assert.match(first, /^Background rules from Laki for this project[^]*```text\n[^]*\n```\n\nstart here$/)
  // claude as before: once; codex: in the 0600 file its note names, not on argv (core's codexMemory)
  assert.equal(count(all(runs.claude.run)), 1)
  assert.equal(count(all(runs.codex.run)), 0)
  assert.equal(count(runs.codex.run.noteFile.text), 1)
  // resumed after a restart: agy's chat isn't told again; the flags are each start's (not in the chat), once
  const before = rig.fakeLog().length
  await rig.stop()
  await rig.start()
  const again = (bin: string) => until(() => rig.fakeLog().slice(before).find(l => l.bin === bin), `${bin} resumed`, 15000)
  const ag2 = await again('agy')
  assert.equal(count(all(ag2)), 0, "agy's resumed chat: not again")
  assert.equal((g2 => count(all(g2)) + count(g2.noteFile?.text ?? ''))(await again('grok')), 1, "grok's file again, each start")
  // an agy chat started with no prompt: the first message Laki types into it carries the note, the next doesn't
  const quiet = await rig.rpc('wsNew', { project: p.id, preset: 'gemini', name: 'm-quiet' })
  const qt = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(quiet.id)), 'agy idle', 15000)
  assert.equal(count(all(await until(() => rig.fakeLog().filter(l => l.bin === 'agy').at(-1), 'its run'))), 0, 'no prompt: nothing in its args')
  await rig.rpc('send', { target: qt.id, text: 'first words' })
  await until(async () => (await rig.rpc('screen', { target: qt.id, lines: 80 })).includes('first words'), 'typed')
  const scr = await rig.rpc('screen', { target: qt.id, lines: 200 })
  assert.equal(count(scr.replace(/\s+/g, ' ')), 1, 'the first message has it')
})

test('grok: Laki picks its chat id, a quiet screen ends its turn, a restart resumes the chat', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.ok((await rig.rpc('state')).presets.some((x: any) => x.name === 'grok'), 'an agent on PATH is a default preset')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'grok', prompt: 'hello grok' })
  const tab = await rig.tab(ws.id)
  assert.equal(tab.status, 'running')
  const run = await until(() => rig.fakeLog().find(l => l.bin === 'grok'), 'grok up')
  assert.equal(run.args[0], '--session-id')
  assert.equal(run.args[1], tab.resumeId)
  assert.match(tab.resumeId, /^[0-9a-f-]{36}$/)
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle once its screen is quiet', 10000)
  // its title says when it asks, and when it's answered
  await rig.rpc('input', { tab: tab.id, data: 'ask to edit\r' })
  await until(async () => (await rig.tab(ws.id)).status === 'waiting', 'waiting: Action Required in its title', 6000)
  await rig.rpc('input', { tab: tab.id, data: 'y\r' })
  await until(async () => (await rig.tab(ws.id)).status !== 'waiting', 'answered', 6000)
  await rig.stop()
  await rig.start()
  await until(() => rig.fakeLog().filter(l => l.bin === 'grok').length === 2, 'grok restarted')
  assert.deepEqual(rig.fakeLog().filter(l => l.bin === 'grok')[1].args.slice(0, 3), ['--resume', tab.resumeId, '--rules']) // Laki's note each start: memory test below
})

test('opencode: Laki\'s plugin reports its session and turns (not a subagent\'s), a restart resumes the session', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'opencode', prompt: 'hello opencode' })
  const run = await until(() => rig.fakeLog().find(l => l.bin === 'opencode'), 'opencode up')
  assert.deepEqual(run.args, ['--prompt', 'hello opencode'])
  const id = (await until(async () => (await rig.tab(ws.id)).resumeId, 'session id from the plugin')) as string
  assert.match(id, /^ses_/)
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle from the plugin')
  const tab = await rig.tab(ws.id)
  assert.equal(tab.last, 'answer: hello opencode') // read from its session by the plugin
  // an error, then the idle after it: one end of turn, so the limit it set stays
  await rig.rpc('input', { tab: tab.id, data: 'hit the limit\r' })
  const hit = await until(async () => (await rig.tab(ws.id)).limit && (await rig.tab(ws.id)), 'limit from the error')
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'the idle after it')
  assert.equal((await rig.tab(ws.id)).limit, hit.limit, 'the idle after the error keeps the limit')
  await rig.rpc('input', { tab: tab.id, data: 'ask first\r' })
  await until(async () => (await rig.tab(ws.id)).status === 'waiting', 'waiting on a permission')
  await rig.stop()
  await rig.start()
  await until(() => rig.fakeLog().filter(l => l.bin === 'opencode').length === 2, 'opencode restarted')
  assert.deepEqual(rig.fakeLog().filter(l => l.bin === 'opencode')[1].args, ['--session', id])
})

test("pi: Laki's extension (-e) says its session, turns and answer; note and skills by flags, model and thinking; its meters from its session file; Esc and an API error end a turn; a restart resumes the session", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'pi', prompt: '-v hello pi', model: 'anthropic/claude-sonnet-4-5', effort: 'high' })
  const run = await until(() => rig.fakeLog().find(l => l.bin === 'pi'), 'pi up')
  const val = (args: string[], f: string) => args[args.indexOf(f) + 1]
  assert.equal(run.args[0], '-e')
  assert.equal(run.args[1], join(rig.data, 'pi', 'laki.js'))
  assert.ok(!run.args.includes('--session'), 'a new chat')
  const note = val(run.args, '--append-system-prompt')
  assert.ok(note.startsWith(join(rig.data, 'pi', 'notes')), 'its note in a file of the tab\'s, not on argv')
  assert.equal(statSync(note).mode & 0o777, 0o600)
  assert.match(readFileSync(note, 'utf8'), /laki/i)
  const skills = run.args.flatMap((a: string, i: number) => (a === '--skill' ? [run.args[i + 1]] : []))
  assert.deepEqual(skills.map((s: string) => s.split('/').at(-1)), ['laki', 'laki-orchestrate', 'laki-specs', 'laki-widget'])
  assert.ok(skills.every((s: string) => s.startsWith(join(rig.data, 'pi', 'skills')) && existsSync(join(s, 'SKILL.md'))), 'in Laki\'s data folder')
  assert.equal(val(run.args, '--model'), 'anthropic/claude-sonnet-4-5')
  assert.equal(val(run.args, '--thinking'), 'high')
  assert.deepEqual(run.messages, [' -v hello pi'], 'a prompt that starts with - is never a flag to it')
  const id = (await until(async () => (await rig.tab(ws.id)).resumeId, 'session id from the extension')) as string
  assert.match(id, /^[0-9a-f-]{36}$/)
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle from the extension')
  assert.equal((await rig.tab(ws.id)).last, 'answer: -v hello pi')
  const m = await until(async () => (x => x.context?.max === 200000 && x.usage?.tokens > 0 && x)(await rig.tab(ws.id)), 'context and usage')
  assert.ok(m.context.used > 1000 && m.usage.cost > 0, JSON.stringify(m.usage))
  assert.ok(!existsSync(join(rig.home, '.pi', 'agent', 'settings.json')) && !existsSync(join(rig.home, '.pi', 'agent', 'extensions')), 'its own folder: only the sessions it wrote')
  const tab = await rig.tab(ws.id)
  await rig.rpc('input', { tab: tab.id, data: 'slow one\r' })
  await until(async () => (await rig.tab(ws.id)).status === 'running', 'running')
  await rig.rpc('input', { tab: tab.id, data: '\x1b' })
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'Esc: the turn over')
  await rig.rpc('input', { tab: tab.id, data: 'hit the limit\r' })
  await until(async () => (await rig.tab(ws.id)).limit, 'limit from the error')
  await rig.stop()
  await rig.start()
  await until(() => rig.fakeLog().filter(l => l.bin === 'pi').length === 2, 'pi restarted')
  const again = rig.fakeLog().filter(l => l.bin === 'pi')[1].args
  assert.equal(val(again, '--session'), id)
  assert.equal(again[0], '-e')
})

test("opencode's model: in its inline config, not -m (some TUIs refuse it), over a profile's own config", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, name: 'glm', preset: 'opencode', model: 'openrouter/z-ai/glm-5.3', prompt: 'hi' })
  const run = await until(() => rig.fakeLog().find(l => l.bin === 'opencode'), 'opencode up')
  assert.deepEqual([run.args, JSON.parse(run.config).model, JSON.parse(run.config).instructions.length], [['--prompt', 'hi'], 'openrouter/z-ai/glm-5.3', 1]) // and Laki's note as its instructions
  await rig.rpc('settingsSet', { presets: [{ name: 'kimi', agent: 'opencode', model: 'openrouter/moonshotai/kimi-k3', env: { OPENCODE_CONFIG_CONTENT: '{"theme":"x","model":"old"}' } }] })
  await rig.rpc('wsNew', { project: p.id, name: 'kimi', preset: 'kimi', prompt: 'hi' })
  const two = await until(() => rig.fakeLog().filter(l => l.bin === 'opencode')[1], 'the profile one')
  assert.deepEqual((({ instructions, ...o }) => [o, instructions.length])(JSON.parse(two.config)), [{ theme: 'x', model: 'openrouter/moonshotai/kimi-k3' }, 1])
  // one opencode doesn't know (it would start on its last used one, saying nothing): refused before anything is made, the close ones named
  const before = (await rig.rpc('state')).workspaces.length
  await assert.rejects(rig.rpc('wsNew', { project: p.id, name: 'guess', preset: 'opencode', model: 'openrouter/mistralai/mistral-large-4', prompt: 'hi' }), /opencode doesn't know the model openrouter\/mistralai\/mistral-large-4: [^]*close: openrouter\/mistralai\/mistral-large-4-0, openrouter\/mistralai\/mistral-large-2512/)
  assert.equal((await rig.rpc('state')).workspaces.length, before)
  await assert.rejects(rig.rpc('tabNew', { ws: ws.id, preset: 'opencode', model: 'openrouter/nope/x' }), /doesn't know the model/)
  assert.equal((await rig.rpc('tabNew', { ws: ws.id, preset: 'opencode', model: 'opencode/beam-free' })).model, 'opencode/beam-free')
  // its list is read as the tab would run it: a provider only Settings' env (a key) brings is known
  await rig.rpc('settingsSet', { env: { FAKE_OC_MORE: 'mine/own-model' } })
  assert.equal((await rig.rpc('tabNew', { ws: ws.id, preset: 'opencode', model: 'mine/own-model' })).model, 'mine/own-model')
})

// F6: what an agent sees, from fake config files under the test's HOME: claude's CLAUDE.md files and @imports in load
// order, its .claude.json's and .mcp.json's servers; codex's AGENTS.md files and config.toml's; env values, headers and
// tokens masked; refused for an agent
test("F6: agentContext lists an agent's rule files and MCP servers, masked; an agent can't read it", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = (f: string, text: string) => (mkdirSync(join(f, '..'), { recursive: true }), writeFileSync(f, text))
  w(join(rig.home, '.claude', 'CLAUDE.md'), 'Be brief.\n@~/.claude/style.md\n`@not/this.md`\n')
  w(join(rig.home, '.claude', 'style.md'), 'Short words.\n')
  w(join(rig.repo, 'CLAUDE.md'), '# Repo\n@docs/notes.md\n')
  w(join(rig.repo, 'docs', 'notes.md'), 'notes\n')
  w(join(rig.repo, '.mcp.json'), JSON.stringify({ mcpServers: { db: { command: 'npx', args: ['db-mcp', '--token', 'tok-xyz-123'], env: { DB_PASSWORD: 'sekret-1' } } } }))
  w(join(rig.home, '.claude.json'), JSON.stringify({ mcpServers: { remote: { type: 'http', url: 'https://me:pw-999@mcp.example/x?api_key=plain777&page=2&sig=sig-888', headers: { Authorization: 'Bearer zzz-555' } } }, projects: { [realpathSync(rig.repo)]: { mcpServers: { mine: { command: 'node', args: ['srv.js', '--api-key=key-444', '-e', 'GITHUB_TOKEN=plain333'] } } } } }))
  w(join(rig.home, '.codex', 'AGENTS.md'), 'codex rules\n')
  w(join(rig.repo, 'AGENTS.md'), 'repo rules\n')
  w(join(rig.home, '.codex', 'config.toml'), 'model = "gpt-5"\n\n[mcp_servers.docs]\ncommand = "npx" # the runner\nargs = [\n  "-y",\n  "docs-mcp",\n]\n\n[mcp_servers.docs.env]\nDOCS_KEY = "sekret-2"\n\n[mcp_servers."web search"]\nurl = "https://search.example/mcp"\nenabled = false\n')

  const c = await rig.rpc('agentContext', { agent: 'claude', project: p.id })
  const repo = (x?: string) => x?.replace(realpathSync(rig.repo), '<repo>').replace(`~${realpathSync(rig.repo).slice(realpathSync(rig.home).length)}`, '<repo>') // a Mac's tmp is /private/var (no ~ there); Linux's has none: ~/repo
  const size = (f: string) => readFileSync(f).length
  assert.deepEqual(c.rules.map((r: any) => [repo(r.at), r.scope, r.size, repo(r.from)]), [
    ['~/.claude/CLAUDE.md', 'user', size(join(rig.home, '.claude', 'CLAUDE.md')), undefined],
    ['~/.claude/style.md', 'user', size(join(rig.home, '.claude', 'style.md')), '~/.claude/CLAUDE.md'],
    ['<repo>/CLAUDE.md', 'project', size(join(rig.repo, 'CLAUDE.md')), undefined],
    ['<repo>/docs/notes.md', 'project', 6, '<repo>/CLAUDE.md'],
  ])
  assert.deepEqual(c.servers.map((s: any) => [s.name, s.scope, s.transport]), [['mine', 'local', 'stdio'], ['db', 'project', 'stdio'], ['remote', 'user', 'http']])
  const db = c.servers.find((s: any) => s.name === 'db')
  assert.deepEqual([db.command, db.args, db.env], ['npx', ['db-mcp', '--token', '••••'], ['DB_PASSWORD']])
  assert.deepEqual(c.servers.find((s: any) => s.name === 'mine').args, ['srv.js', '--api-key=••••', '-e', 'GITHUB_TOKEN=••••'])
  assert.equal(c.servers.find((s: any) => s.name === 'remote').url, 'https://••••@mcp.example/x?api_key=••••&page=2&sig=••••') // by name: values that look like nothing
  assert.deepEqual(c.servers.find((s: any) => s.name === 'remote').headers, ['Authorization'])
  assert.equal(c.memory.global, 0)
  for (const x of ['tok-xyz-123', 'sekret-1', 'pw-999', 'plain777', 'sig-888', 'zzz-555', 'key-444', 'plain333']) assert.ok(!JSON.stringify(c).includes(x), x)

  const x = await rig.rpc('agentContext', { agent: 'codex', project: p.id })
  assert.deepEqual(x.rules.map((r: any) => [repo(r.at), r.scope]), [['~/.codex/AGENTS.md', 'user'], ['<repo>/AGENTS.md', 'project']])
  assert.deepEqual(x.servers, [
    { name: 'docs', scope: 'user', file: '~/.codex/config.toml', transport: 'stdio', command: 'npx', args: ['-y', 'docs-mcp'], env: ['DOCS_KEY'] },
    { name: 'web search', scope: 'user', file: '~/.codex/config.toml', transport: 'http', url: 'https://search.example/mcp', off: true },
  ])
  assert.ok(!JSON.stringify(x).includes('sekret-2'))

  // pi: its agent folder's AGENTS.md, then each folder's AGENTS.md or CLAUDE.md down to the repo; no MCP servers
  mkdirSync(join(rig.home, '.pi', 'agent'), { recursive: true })
  writeFileSync(join(rig.home, '.pi', 'agent', 'AGENTS.md'), '# mine\n')
  const y = await rig.rpc('agentContext', { agent: 'pi', project: p.id })
  assert.deepEqual(y.rules.map((r: any) => [repo(r.at), r.scope]).filter(([at]: string[]) => at.startsWith('~') || at.startsWith('<repo>')), [['~/.pi/agent/AGENTS.md', 'user'], ['<repo>/AGENTS.md', 'project']])
  assert.deepEqual(y.servers, [])

  // an agent's call: refused (its user's files, not its own); a path not on the list isn't opened
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'peek' })
  const tab = (await until(() => rig.tab(ws.id))).id
  await assert.rejects(rig.rpc('agentContext', { agent: 'claude', project: p.id, from: { ws: ws.id, tab } }), /an agent can't read what an agent sees/)
  await assert.rejects(rig.rpc('agentContextOpen', { agent: 'claude', project: p.id, path: '/etc/hosts' }), /not one of its rule files/)
  await assert.rejects(rig.rpc('agentContext', { agent: 'gemini' }), /claude, codex or pi/)
})
