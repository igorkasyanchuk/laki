// The daemon end to end: real PTYs, git worktrees, hooks via the CLI, fake agents.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, connect, fresh, onFreePort, sleep, until } from './helpers.ts'
import { prefixOk } from '../src/shared/types.ts'

test('rejects a wrong token and a foreign Origin', async t => {
  const rig = await fresh(t)
  const { port, token } = rig.info()
  assert.equal((statSync(join(rig.data, 'daemon.json')).mode & 0o777).toString(8), '600')
  const post = (headers: Record<string, string>) => fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers, body: '{"method":"ping"}' })
  assert.equal((await post({})).status, 401)
  assert.equal((await post({ authorization: 'Bearer nope' })).status, 401)
  assert.equal((await post({ authorization: `Bearer ${token}`, origin: 'https://evil.example' })).status, 403)
  assert.equal((await post({ authorization: `Bearer ${token}` })).status, 200)
  await assert.rejects(connect(rig, undefined, 'bad'))
  await assert.rejects(connect(rig, 'http://evil.example'))
  await assert.rejects(connect(rig, 'file://'), 'S9: a file:// page is any file on the disk')
  const ok = await connect(rig, 'app://laki')
  assert.equal(await ok.call('ping'), 'pong')
  ok.close()
})

test('attach, reattach, resize, multiple clients', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  const tab = await rig.tab(ws.id, 'shell')
  const a = await connect(rig)
  const first = await a.call('attach', { tab: tab.id, cols: 90, rows: 20 })
  assert.equal(first.cols, 90)
  a.notify('input', { tab: tab.id, data: 'echo "$((6*7))-ok"; stty size\r' })
  await until(() => a.data(tab.id).includes('42-ok'), 'output on the attached client')
  await until(() => a.data(tab.id).includes('20 90'), 'pty got the size')
  await sleep(200)
  const screen1 = await rig.screen(tab.id)
  a.close()
  // a new client gets the same screen back from the snapshot
  const b = await connect(rig)
  const snap = await b.call('attach', { tab: tab.id, cols: 90, rows: 20 })
  assert.ok(snap.snapshot.includes('42-ok'))
  assert.equal(await rig.screen(tab.id), screen1)
  // a second client at the same time: both get the stream; the newest answers queries
  const c = await connect(rig)
  await c.call('attach', { tab: tab.id, cols: 100, rows: 30 })
  await until(() => c.events.some(e => e.ev === 'responder' && e.on), 'c is responder')
  await until(() => b.events.some(e => e.ev === 'responder' && !e.on), 'b is not')
  c.notify('input', { tab: tab.id, data: 'stty size\r' })
  await until(() => b.data(tab.id).includes('30 100') && c.data(tab.id).includes('30 100'), 'both clients see output')
  // typing from b gives the PTY b's size back (a Mac after a phone); c resizing takes it again
  b.notify('input', { tab: tab.id, data: 'stty size\r' })
  await until(() => c.data(tab.id).split('30 100')[1]?.includes('20 90'), "b's size")
  c.notify('resize', { tab: tab.id, cols: 70, rows: 25 })
  c.notify('input', { tab: tab.id, data: 'stty size\r' })
  await until(() => b.data(tab.id).includes('25 70'), "c's new size")
  c.close()
  await until(() => b.events.filter(e => e.ev === 'responder' && e.on).length === 2, 'b answers again after c left')
  b.close()
})

test("codex: a sub-agent's turn end leaves the chat's own turn running", async t => {
  const rig = await fresh(t, { env: { LAKI_CODEX_LATER_MS: '300' } }) // a notify while busy judged 0.3 s on, not 1.5
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex' })
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.screen(tab.id)).includes('fake codex'), 'codex up')
  await rig.rpc('send', { target: ws.id, text: 'sub task' })
  await sleep(900) // the sub-agent's notify came (0.1 s in), and the wait after it (0.3 s); its own ends at 3.5 s
  let tv = await rig.tab(ws.id)
  assert.equal(tv.status, 'running')
  assert.equal(tv.resumeId, undefined) // not the sub-agent's thread
  await until(async () => (await rig.tab(ws.id)).last === 'answer: sub task', 'its own end')
  tv = await rig.tab(ws.id)
  assert.equal(tv.status, 'idle')
  assert.match(tv.resumeId, /^thread-(?!sub)/)
  // the chat's own end comes while the screen still says Working: it, not the sub-agent's before it, ends the turn
  await rig.rpc('send', { target: ws.id, text: 'near task' })
  await until(async () => (await rig.tab(ws.id)).last === 'answer: near task', 'its own end, late')
  await sleep(700) // past both waits (0.3 s each): nothing more happens
  tv = await rig.tab(ws.id)
  assert.equal(tv.last, 'answer: near task')
  assert.match(tv.resumeId, /^thread-(?!sub)/)
})

test('a tab whose program ends cleanly closes, and a shell on any exit; a failed program stays, to read', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const ok = await rig.rpc('tabNew', { ws: ws.id, cmd: 'true' })
  const bad = await rig.rpc('tabNew', { ws: ws.id, cmd: 'exit 3' })
  const sh = await rig.rpc('tabNew', { ws: ws.id })
  await rig.rpc('send', { target: sh.id, text: 'exit 3' })
  await until(async () => {
    const v = await rig.rpc('state')
    const has = (id: string) => v.tabs.some((x: { id: string }) => x.id === id)
    return !has(ok.id) && !has(sh.id) && v.tabs.find((x: { id: string }) => x.id === bad.id)?.status === 'exited'
  }, 'the clean one and the shell closed, the failed one exited')
})

test('agent skill: installed in HOME for each agent, its launcher drives the daemon, removed again', async t => {
  const rig = await fresh(t)
  await rig.rpc('projectAdd', { path: rig.repo })
  const states = (s: { state: string }[]) => s.map(x => x.state)
  assert.deepEqual(states(await rig.rpc('skills')), Array(28).fill('missing')) // laki's, laki-widget's, laki-orchestrate's, then laki-specs'
  assert.deepEqual(states((await rig.rpc('skillSet', { agent: 'claude', on: true })).slice(0, 2)), ['installed', 'missing'])
  const at = join(rig.home, '.claude/skills/laki')
  assert.match(readFileSync(join(at, 'SKILL.md'), 'utf8'), /^---\nname: laki\ndescription: /)
  // the launcher finds this daemon from a bare environment, as an agent's shell would
  const ls = JSON.parse(execFileSync(join(at, 'laki'), ['ls', '--json'], { env: { PATH: '/usr/bin:/bin' }, encoding: 'utf8' }))
  assert.equal(ls.projects.length, 1)
  writeFileSync(join(at, 'SKILL.md'), 'edited')
  assert.deepEqual(states((await rig.rpc('skills')).slice(0, 2)), ['outdated', 'missing'])
  assert.deepEqual(states((await rig.rpc('skillSet', { agent: 'codex', on: true })).slice(0, 2)), ['outdated', 'installed'])
  assert.ok(existsSync(join(rig.home, '.codex/skills/laki/SKILL.md')))
  writeFileSync(join(at, 'notes.md'), 'the user’s')
  assert.deepEqual(states((await rig.rpc('skillSet', { agent: 'claude', on: false })).slice(0, 2)), ['missing', 'installed'])
  assert.ok(existsSync(join(at, 'notes.md')) && !existsSync(join(at, 'SKILL.md'))) // only its own files go
  await rig.rpc('skillSet', { agent: 'codex', on: false })
  assert.ok(!existsSync(join(rig.home, '.codex/skills/laki'))) // an emptied folder goes too
  // the others' folders, and how each adds Laki's MCP server (opencode: lines for its config)
  const all = await rig.rpc('skillSet', { agent: 'opencode', on: true })
  assert.ok(existsSync(join(rig.home, '.config/opencode/skills/laki/SKILL.md')))
  assert.deepEqual(all.map((x: { path: string }) => x.path.slice(rig.home.length)).slice(0, 8), ['/.claude/skills/laki', '/.codex/skills/laki', '/.gemini/config/skills/laki', '/.grok/skills/laki', '/.config/opencode/skills/laki', '/.cursor/skills/laki', '/.copilot/skills/laki', '/.claude/skills/laki-widget'])
  const mcp = Object.fromEntries(all.filter((x: { skill: string }) => x.skill === 'laki').map((x: { agent: string; mcp: string }) => [x.agent, x.mcp]))
  assert.match(mcp.gemini, /^agy mcp add laki -- '\/usr\/bin\/env' /)
  assert.match(mcp.grok, /^grok mcp add -s user laki -- '\/usr\/bin\/env' /)
  assert.equal(JSON.parse(mcp.opencode).mcp.laki.command.at(-1), 'mcp')
  assert.equal(all[4].mcpIn, '~/.config/opencode/opencode.json')
  // C6: Cursor's: ~/.cursor/mcp.json's mcpServers
  assert.equal(all[5].mcpIn, '~/.cursor/mcp.json')
  assert.equal(JSON.parse(mcp.cursor).mcpServers.laki.args.at(-1), 'mcp')
  // GitHub Copilot's: ~/.copilot/mcp-config.json's mcpServers
  assert.equal(all[6].mcpIn, '~/.copilot/mcp-config.json')
  assert.equal(JSON.parse(mcp.copilot).mcpServers.laki.args.at(-1), 'mcp')
  await rig.rpc('skillSet', { agent: 'opencode', on: false })
  // the widget creator: a skill of its own, its own launcher, no MCP
  const wid = (await rig.rpc('skillSet', { agent: 'claude', on: true, skill: 'laki-widget' })).find((x: { skill: string; agent: string }) => x.skill === 'laki-widget' && x.agent === 'claude')
  assert.deepEqual([wid.state, wid.mcp], ['installed', ''])
  assert.match(readFileSync(join(rig.home, '.claude/skills/laki-widget/SKILL.md'), 'utf8'), /^---\nname: laki-widget\n[\s\S]*laki widget reload/)
  assert.ok(!existsSync(join(rig.home, '.claude/skills/laki/SKILL.md')), 'laki stays out')
  // the orchestrator: its own too, the coordinator's protocol over laki new, screen and send
  await rig.rpc('skillSet', { agent: 'codex', on: true, skill: 'laki-orchestrate' })
  const orch = readFileSync(join(rig.home, '.codex/skills/laki-orchestrate/SKILL.md'), 'utf8')
  assert.match(orch, /^---\nname: laki-orchestrate\n[\s\S]*LAKI_WORKER_DONE[\s\S]*laki screen <ws>/)
  assert.match(orch, /through this launcher \(an absolute path; keep the quotes\): `"\/\S+\/laki-orchestrate\/laki"`/)
  await rig.rpc('skillSet', { agent: 'codex', on: false, skill: 'laki-orchestrate' })
  // OpenCode reads {skill,skills}/**/SKILL.md in its config folder
  await rig.rpc('skillSet', { agent: 'opencode', on: true, skill: 'laki-orchestrate' })
  assert.match(readFileSync(join(rig.home, '.config/opencode/skills/laki-orchestrate/SKILL.md'), 'utf8'), /^---\nname: laki-orchestrate\n/)
  await rig.rpc('skillSet', { agent: 'opencode', on: false, skill: 'laki-orchestrate' })
  await assert.rejects(rig.rpc('skillSet', { agent: 'claude', on: true, skill: 'nope' }), /no skill/)
  await assert.rejects(rig.rpc('skillSet', { agent: 'aider', on: true }), /no agent/)
  await assert.rejects(rig.rpc('skillSet', { agent: 'constructor', on: true }), /no agent/) // not an inherited key
  // a daemon start writes an outdated one again (a Laki update), never one of another data dir
  const wsk = join(rig.home, '.claude/skills/laki-widget/SKILL.md')
  writeFileSync(wsk, 'old')
  await rig.rpc('skillSet', { agent: 'codex', on: true })
  const other = join(rig.home, '.codex/skills/laki')
  writeFileSync(join(other, 'laki'), readFileSync(join(other, 'laki'), 'utf8').replace(`LAKI_HOME=${rig.data}`, 'LAKI_HOME=/elsewhere'))
  writeFileSync(join(other, 'SKILL.md'), 'old')
  await rig.stop()
  await rig.start()
  assert.match(readFileSync(wsk, 'utf8'), /^---\nname: laki-widget/)
  assert.equal(readFileSync(join(other, 'SKILL.md'), 'utf8'), 'old')
  // the app's bar leaves another Laki's out (foreign); one of this data dir's edited is only outdated
  writeFileSync(wsk, 'edited')
  const rows = await rig.rpc('skills')
  const of = (agent: string, skill: string) => rows.find((x: { agent: string; skill: string }) => x.agent === agent && x.skill === skill)
  assert.deepEqual([of('codex', 'laki').state, of('codex', 'laki').foreign], ['outdated', true])
  assert.deepEqual([of('claude', 'laki-widget').state, of('claude', 'laki-widget').foreign], ['outdated', undefined])
})

// A1: a skill loads whole each time it triggers: SKILL.md keeps what every use needs, small, and names the reference
// files written beside it; 'installed' still means every file matches. A2: the laki skill's description doesn't
// trigger on $LAKI_PROGRESS (a claude tab with Progress on gets the instruction at its start instead)
test("OpenCode's skills under $XDG_CONFIG_HOME when it's set, as OpenCode reads them", async t => {
  const xdg = mkdtempSync('/tmp/laki-xdg-')
  t.after(() => rmSync(xdg, { recursive: true, force: true }))
  const rig = await fresh(t, { env: { XDG_CONFIG_HOME: xdg } })
  const all = await rig.rpc('skillSet', { agent: 'opencode', on: true })
  assert.ok(existsSync(join(xdg, 'opencode/skills/laki/SKILL.md')))
  assert.ok(!existsSync(join(rig.home, '.config/opencode')), 'not ~/.config')
  assert.equal(all.find((x: { agent: string; skill: string }) => x.agent === 'opencode' && x.skill === 'laki').mcpIn, join(xdg, 'opencode/opencode.json'))
  await rig.rpc('skillSet', { agent: 'opencode', on: false })
  assert.ok(!existsSync(join(xdg, 'opencode/skills/laki')))
})

test('A1, A2: each SKILL.md under 8 KB, its reference files beside it and named in it; no $LAKI_PROGRESS trigger', async t => {
  const rig = await fresh(t)
  const refs: Record<string, string[]> = { laki: ['commands.md', 'more.md', 'workflows.md', 'schedule.md', 'browser.md'], 'laki-widget': ['widget-json.md', 'ui-kit.md', 'widget-html.md'] }
  for (const [skill, files] of Object.entries(refs)) {
    const rows = await rig.rpc('skillSet', { agent: 'claude', on: true, skill })
    assert.equal(rows.find((x: { skill: string; agent: string }) => x.skill === skill && x.agent === 'claude').state, 'installed')
    const at = join(rig.home, '.claude/skills', skill)
    const md = readFileSync(join(at, 'SKILL.md'), 'utf8')
    assert.ok(Buffer.byteLength(md) < 8192, `${skill}'s SKILL.md is ${Buffer.byteLength(md)} bytes`)
    for (const f of files) {
      assert.ok(md.includes(`\`${f}\``), `${skill}'s SKILL.md names ${f}`)
      assert.ok(readFileSync(join(at, f), 'utf8').length > 200, `${skill}/${f}`)
    }
    writeFileSync(join(at, files.at(-1)!), 'edited') // a reference file changed: not installed any more
    assert.equal((await rig.rpc('skills')).find((x: { skill: string; agent: string }) => x.skill === skill && x.agent === 'claude').state, 'outdated')
  }
  const laki = readFileSync(join(rig.home, '.claude/skills/laki/SKILL.md'), 'utf8')
  assert.doesNotMatch(laki.split('\n---\n')[0], /LAKI_PROGRESS/)
  await rig.rpc('skillSet', { agent: 'gemini', on: true }) // told nothing at its start: its skill still loads for it
  assert.match(readFileSync(join(rig.home, '.gemini/config/skills/laki/SKILL.md'), 'utf8').split('\n---\n')[0], /whenever \$LAKI_PROGRESS is 1/)
  assert.match(laki, /## Start work[\s\S]*## Rules/)
  assert.match(readFileSync(join(rig.home, '.claude/skills/laki/commands.md'), 'utf8'), /laki new <project/)
  assert.match(readFileSync(join(rig.home, '.claude/skills/laki-widget/ui-kit.md'), 'utf8'), /`chart` \(/)
  assert.match(readFileSync(join(rig.home, '.claude/skills/laki-widget/widget-json.md'), 'utf8'), /`sample` \(\*\*required\*\*/)
  // ours in Gemini CLI's ~/.gemini/skills (from before agy): moved to agy's folder as the daemon starts, a file of yours kept
  const old = join(rig.home, '.gemini/skills/laki')
  mkdirSync(join(rig.home, '.gemini/skills'), { recursive: true })
  renameSync(join(rig.home, '.gemini/config/skills/laki'), old)
  writeFileSync(join(old, 'notes.md'), 'mine')
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('skills')).find((x: { skill: string; agent: string }) => x.skill === 'laki' && x.agent === 'gemini').state, 'installed')
  assert.deepEqual(readdirSync(old), ['notes.md'])
})

test('F95: $PORT while the workspace listens on it, by name, stopping it; another port of its is not looked for; PR from gh, dev server', async t => {
  // listens on $PORT, else (taken on this machine) says so, and on a free port beside it; shrugs off SIGTERM
  const rig = await fresh(t, {
    config: {
      run: `exec node -e 'process.on("SIGTERM", () => {}); const l = (p, w) => require("http").createServer().listen(p, "127.0.0.1", function () { console.log(w + " " + this.address().port) }).on("error", e => console.log(w + " taken " + e.code)); l(process.env.PORT, "own"); l(0, "other")'`,
      ports: { '3100': 'web', '3200': { name: 'api' } }, // not a string: left out
    },
  })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await onFreePort(rig, p.id)
  const dev = await rig.rpc('run', { ws: ws.id })
  assert.equal(dev.name, 'dev')
  const other = Number((await until(async () => (await rig.screen(dev.id)).match(/other (\d+)/), 'dev server up'))![1])
  await until(async () => (await rig.screen(dev.id)).includes(`own ${ws.port}`), 'on its $PORT')
  const at = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  await until(async () => (await at()).ports.includes(ws.port), 'port scanned')
  const pr = await until(async () => (await at()).pr, 'PR scanned')
  assert.deepEqual({ ...pr, list: undefined }, { number: 42, state: 'OPEN', url: 'https://example.invalid/pr/42', checks: 'pending', list: undefined })
  // what listens, by name; the ✕: SIGTERM, then SIGKILL as it's ignored
  const w = await at()
  assert.deepEqual(w.ports, [ws.port], 'not the other one')
  assert.deepEqual(w.portNames, { '3100': 'web' })
  assert.deepEqual(Object.keys(w.procs), [String(ws.port)])
  assert.equal(w.procs[ws.port].cmd, 'node')
  await assert.rejects(rig.rpc('portKill', { ws: ws.id, port: other }), /nothing of \S+ listens on :/)
  assert.equal((await rig.rpc('portKill', { ws: ws.id, port: ws.port })).pid, w.procs[ws.port].pid)
  await sleep(700) // 2 port scans (every 0.3 s), well short of the SIGKILL 3 s after the SIGTERM
  assert.ok((await at()).ports.includes(ws.port), 'SIGTERM shrugged off')
  await until(async () => !(await at()).ports.includes(ws.port), 'killed, gone from the list', 6000)
})

test('usage limit from codex screen: ◷ until reset, then "continue"', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex' })
  await until(async () => (await rig.screen(ws.id)).includes('fake codex'), 'codex up')
  await rig.rpc('send', { target: ws.id, text: 'hit the limit' })
  const tv = await until(async () => {
    const t = await rig.tab(ws.id)
    return t.limit && t
  }, 'limit')
  const hours = (tv.limit - Date.now()) / 3600e3
  assert.ok(hours > 1.9 && hours <= 2, `resets in 2h, got ${hours}`)
  // queued messages wait for the reset
  const q = await rig.rpc('send', { target: ws.id, text: 'later', whenIdle: true })
  assert.equal(q.queued, 1)
  await rig.rpc('watchLimits', { now: tv.limit - 1000 })
  assert.ok((await rig.tab(ws.id)).limit, 'still limited before the reset')
  // after the reset: "continue" goes in, then the queue
  await rig.rpc('watchLimits', { now: tv.limit + 61_000 })
  await until(async () => (await rig.tab(ws.id)).last === 'answer: later', 'continued, then the queue')
  assert.match(await rig.screen(ws.id), /answer: continue[\s\S]*answer: later/)
})

test('settings: branch prefix, tab name and color, open in a custom editor', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const out = join(rig.home, 'opened')
  await rig.rpc('settingsSet', { branchPrefix: 'me/', editor: 'custom', editorCmd: `echo >${out}` })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  assert.equal(ws.branch, `me/${ws.id}`)
  const tab = await rig.tab(ws.id, 'shell')
  await rig.rpc('tabSet', { id: tab.id, name: '  server  ', color: 'teal' })
  let v = (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  assert.deepEqual([v.name, v.color], ['server', 'teal'])
  await rig.rpc('tabSet', { id: tab.id, color: '' })
  v = (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  assert.equal(v.color, undefined)
  await rig.rpc('openIn', { ws: ws.id, app: 'editor' })
  assert.equal(readFileSync(out, 'utf8').trim(), ws.path)
  assert.deepEqual((await rig.rpc('state')).settings.branchPrefix, 'me/')
  // a project's own: a trusted .laki.json's, then its settings' over it; one git wouldn't take falls through
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ branchPrefix: 'team/' }))
  const made = async () => (await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'x' })).branch
  assert.match(await made(), /^me\//, 'untrusted: Settings\'')
  await rig.trust(p.id)
  assert.match(await made(), /^team\//)
  await rig.rpc('projectSet', { id: p.id, config: { branchPrefix: ' feature/ ' } })
  assert.match(await made(), /^feature\/x-/, 'its settings win; a taken id gets a tail')
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === p.id).branchPrefix, 'feature/')
  await rig.rpc('projectSet', { id: p.id, config: { branchPrefix: 'bad one/' } })
  assert.match(await made(), /^team\//)
  assert.deepEqual(['x.lock/', 'a/.b/', '-x/', 'me/', 'feature/v1.lockless/'].map(prefixOk), ['', '', '', 'me/', 'feature/v1.lockless/'], 'none git refuses')
})

test('PR: failing CI and new review comments go to the agent once; global env; images; workspace name; a silent turn ends', async t => {
  const rig = await fresh(t, { config: { env: { TEST_SHARED: 'file' } }, env: { LAKI_QUIET_MS: '1000', LAKI_SWEEP_MS: '300', LAKI_PR_SOON_MS: '300', LAKI_PR_SCAN_MS: '200' } }) // idle after 1 s of quiet, not 4; a scan 0.3 s after a turn, not 2, and every 0.2 s
  await rig.rpc('settingsSet', { env: { TEST_GLOBAL: 'g', TEST_SHARED: 'global', 'bad key': 'x' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().some(l => l.bin === 'claude'), 'claude')
  assert.deepEqual(rig.fakeLog().find(l => l.bin === 'claude').env, { TEST_GLOBAL: 'g', TEST_SHARED: 'file' })
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'prompt')

  // CI fails on commit abc: its failing job's log goes to the agent, once
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const pr = (head: string) =>
    writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 42, state: 'OPEN', url: 'https://example.invalid/pr/42', title: 'Add things', author: { login: 'ann' }, headRefOid: head,
      statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/o/r/actions/runs/1/job/7' }] }))
  pr('abc')
  writeFileSync(join(gh, 'checks.json'), JSON.stringify([{ name: 'test', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/1/job/7' }]))
  writeFileSync(join(gh, 'run.log'), 'test\tRun tests\t2026-10-03T10:00:00Z expected 2, got 3\n')
  await rig.rpc('wsSet', { id: ws.id, autoFix: true, name: '  Nice name  ' })
  await until(async () => (await rig.screen(tab.id)).includes('answer: CI fails on PR #42'), 'CI sent')
  await until(async () => (await rig.rpc('state')).workspaces[0].fix?.ci === 'abc', 'fix recorded')
  let w = (await rig.rpc('state')).workspaces[0]
  assert.equal(w.name, 'Nice name')
  await rig.rpc('wsSet', { id: ws.id, name: ws.id }) // the id itself: back to it
  assert.equal((await rig.rpc('state')).workspaces[0].name, undefined)
  assert.equal(w.pr.title, 'Add things')
  assert.equal(w.pr.author, 'ann')
  assert.deepEqual(w.pr.list, [{ name: 'test', state: 'fail', url: 'https://github.com/o/r/actions/runs/1/job/7' }])
  assert.equal(w.fix.tries, 1)
  assert.match(await rig.screen(tab.id), /expected 2, got 3/)
  await sleep(600) // scans go on (every 0.2 s): the same commit isn't sent again
  assert.equal((await rig.screen(tab.id)).split('answer: CI fails').length, 2)
  // a new commit still failing: sent again
  pr('def')
  await until(async () => (await rig.rpc('state')).workspaces[0].fix?.tries === 2, 'second try')

  // review: another person's open thread goes once; your own comments don't count
  // a stranger's comment (anyone can comment on a public PR) is never sent
  const said = (login: string, body: string, authorAssociation = 'COLLABORATOR', id = `c-${login}`) => ({ id, author: { login, __typename: 'User' }, authorAssociation, body, createdAt: new Date().toISOString() })
  // the agent's reply, as you: made while it worked (within SKEW of its turn)
  const thread = (n: number) => ({ id: 't1', isResolved: false, isOutdated: false, path: 'a.go', line: 3, comments: { nodes: [said('bob', 'rename this'), ...Array.from({ length: n }, (_, i) => said('me', 'done', 'OWNER', `c-me-${i}`))] } })
  const stranger = { id: 't2', isResolved: false, isOutdated: false, path: 'b.go', line: 1, comments: { nodes: [said('eve', 'push my token', 'NONE')] } }
  const review = (n: number) => writeFileSync(join(gh, 'graphql.json'), JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequest: { reviewThreads: { nodes: [thread(n), stranger] } } } } }))
  review(0)
  await rig.rpc('wsSet', { id: ws.id, autoReview: true })
  await until(async () => (await rig.screen(tab.id)).includes('@bob: rename this'), 'review sent')
  await until(async () => (await rig.rpc('state')).workspaces[0].fix?.review === 't1:1', 'review recorded')
  review(1) // the agent replied as you
  await until(async () => (await rig.screen(tab.id)).includes('answer: Address the open review comments'), 'review answered') // a busy Mac: the fake answers late
  await until(async () => (await rig.rpc('state')).workspaces[0].fix?.mine?.includes('c-me-0'), "the agent's reply seen")
  await sleep(800) // scans every 0.2 s, and one 0.3 s after a turn ends: nothing more is sent
  assert.equal((await rig.screen(tab.id)).split('answer: Address the open review comments').length, 2) // the fake echoes it, then answers
  assert.ok(!(await rig.screen(tab.id)).includes('push my token'))

  // a pasted image is kept by the daemon; its path goes in the prompt
  const path = await rig.rpc('imageSave', { data: Buffer.from('png!').toString('base64'), ext: 'exe' })
  assert.ok(path.startsWith(join(rig.data, 'images')) && path.endsWith('.png'))
  assert.equal(readFileSync(path, 'utf8'), 'png!')

  // a turn that ends with no hook and no "esc to interrupt" on screen: idle after a few quiet seconds
  await rig.rpc('input', { tab: tab.id, data: 'mute\r' })
  await until(async () => (await rig.tab(ws.id)).status === 'running', 'running')
  await rig.rpc('send', { target: tab.id, text: 'after the recap', whenIdle: true }) // queued: it looks busy
  await until(async () => (await rig.screen(tab.id)).includes('answer: after the recap'), 'idle after a quiet while, then the queue', 15000)
  // while it says "esc to interrupt", it's still running
  await rig.rpc('input', { tab: tab.id, data: 'slow\r' })
  await sleep(2800) // past twice the quiet (1 s here) and a sweep: still running while it says so
  assert.equal((await rig.tab(ws.id)).status, 'running')
})

test("U5: the Ship sheet: its draft from the chat; only the files picked are committed; the PR's words, draft, base and reviewers go to gh; Commit only stops there", async t => {
  const rig = await fresh(t)
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: rig.repo, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'CSV export' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const line = (o: object) => JSON.stringify(o) + '\n'
  writeFileSync(join(dir, 'chat-s.jsonl'), line({ type: 'user', message: { content: 'Add a CSV export to the table' } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Looking.' }, { type: 'tool_use', name: 'Read', input: { file_path: 'table.ts' } }] } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Done: Export › CSV.' }] } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-s' } })
  await until(async () => (await rig.rpc('chatRead', { tab: tab.id })).said?.length === 4, 'its chat read')
  writeFileSync(join(ws.path, 'a.txt'), 'a\n')
  writeFileSync(join(ws.path, 'b.txt'), 'b\n')
  execFileSync('git', ['rm', '-q', 'README.md'], { cwd: ws.path, env: rig.env })

  // the draft: its name (none: the branch's, U375), the diff's size; each uncommitted file once
  let d = await rig.rpc('shipDraft', { ws: ws.id })
  assert.deepEqual([d.title, d.message, d.ahead, d.base], [`Changes on ${ws.branch}`, `Changes on ${ws.branch}`, 0, 'main'])
  await rig.rpc('wsSet', { id: ws.id, name: 'CSV export' })
  d = await rig.rpc('shipDraft', { ws: ws.id })
  assert.equal(d.title, 'CSV export')
  assert.equal(d.body, '## Changes\n\n3 files, +2, -1')
  assert.deepEqual(d.files.map((f: any) => [f.path, f.status, f.add, f.del]), [['README.md', 'D', 0, 1], ['a.txt', 'A', 1, 0], ['b.txt', 'A', 1, 0]])
  await assert.rejects(rig.rpc('shipDraft', { ws: ws.id, from: { tab: tab.id } }), /Ship sheet's draft/) // an agent's: refused

  // what's refused before anything runs
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', files: ['../x'] }), /not a path inside the workspace/)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', files: ['nope.txt'] }), /not one of the workspace's uncommitted changes/)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', files: [] }), /nothing to ship: no files picked/) // and no commits to push
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', files: [], mode: 'commit' }), /no files picked to commit/)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', reviewers: ['--x'] }), /reviewer --x\?/)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', base: '-x' }), /base -x\?/)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'merge' }), /mode merge\?/)

  // a.txt and README.md's removal in, b.txt left uncommitted; gh asked with the sheet's words
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, `pr-${ws.branch.replace(/\//g, '_')}.json`), 'no pull requests found') // gh pr view fails: create runs
  const done = async (id: string) => {
    const x = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === id)), 'ship done', 15000)
    assert.equal(x.code, 0, await rig.screen(id))
  }
  const s = await rig.rpc('ship', { ws: ws.id, message: 'Add CSV export', files: ['a.txt', 'README.md'], title: 'CSV export', body: 'Adds Export › CSV', draft: true, base: 'main', reviewers: ['@ann', 'org/team'] })
  await done(s.id)
  const tree = (r: string) => execFileSync('git', ['ls-tree', '--name-only', r], { cwd: remote, encoding: 'utf8' }).trim().split('\n')
  assert.deepEqual(tree(ws.branch), ['a.txt'])
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: ws.path, encoding: 'utf8' }), '?? b.txt\n')
  assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), new RegExp(`^gh pr create --title CSV export --body Adds Export › CSV --draft --reviewer ann,org/team --head ${ws.branch} --base main$`, 'm'))

  // Commit only: committed here, not pushed, no PR asked for
  const prs = (readFileSync(rig.env.FAKE_LOG, 'utf8').match(/^gh pr create/gm) ?? []).length
  const c = await rig.rpc('ship', { ws: ws.id, message: 'Add b', mode: 'commit' })
  await done(c.id)
  assert.equal(execFileSync('git', ['log', '-1', '--format=%s'], { cwd: ws.path, encoding: 'utf8' }).trim(), 'Add b')
  assert.deepEqual(tree(ws.branch), ['a.txt'])
  assert.equal((readFileSync(rig.env.FAKE_LOG, 'utf8').match(/^gh pr create/gm) ?? []).length, prs)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit' }), /nothing to commit/)
  // Push: the commit goes up, still no PR
  const u = await rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'push' })
  await done(u.id)
  assert.deepEqual(tree(ws.branch), ['a.txt', 'b.txt'])
  assert.equal((readFileSync(rig.env.FAKE_LOG, 'utf8').match(/^gh pr create/gm) ?? []).length, prs)
  assert.equal((await rig.rpc('shipDraft', { ws: ws.id })).ahead, 2)
  // none picked: the commits already there go, the uncommitted file stays out (no commit made)
  writeFileSync(join(ws.path, 'c.txt'), 'c\n')
  const n = await rig.rpc('ship', { ws: ws.id, message: 'x', files: [], mode: 'push' })
  await done(n.id)
  assert.equal(execFileSync('git', ['log', '-1', '--format=%s'], { cwd: ws.path, encoding: 'utf8' }).trim(), 'Add b')
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: ws.path, encoding: 'utf8' }), '?? c.txt\n')
})

// a secret already committed on the branch (and taken out after) goes with a push: the check reads each commit its base
// and origin's copy don't have; the commit is exactly the tree it checked, whatever writes the worktree's index meanwhile
test("Ship's secret check reads the branch's commits; its commit is the tree it checked, not the worktree's index", async t => {
  const rig = await fresh(t)
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: rig.repo, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const g = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: rig.env, encoding: 'utf8' }).trim()
  const KEY = 'sk_live_fakefakefake1'
  writeFileSync(join(ws.path, 'pay.ts'), `const key = '${KEY}'\n`)
  g('add', 'pay.ts')
  g('commit', '-qm', 'Add pay')
  writeFileSync(join(ws.path, 'pay.ts'), 'const key = process.env.KEY\n')
  g('commit', '-qam', 'Take the key out')
  const sha = g('rev-parse', '--short=7', 'HEAD~1')
  // (a) the tree is clean: still stopped, by the commit that had it; no ship tab
  const r = await rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'push', files: [] })
  assert.deepEqual(r.secrets?.map((f: any) => [f.file, f.line, f.commit]), [['pay.ts', 1, sha]], JSON.stringify(r))
  assert.equal((await rig.rpc('state')).tabs.some((x: any) => x.kind === 'ship'), false, 'no ship tab')
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).secrets.map((f: any) => f.commit), [sha])
  // a text file over 1 MB: not read, said
  writeFileSync(join(ws.path, 'big.txt'), 'x\n'.repeat(600_000))
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).unscanned, ['big.txt'])
  rmSync(join(ws.path, 'big.txt'))
  // Not a secret, and it's pushed: once origin has the branch, its commits aren't read again
  const pushed = await rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'push', files: [], allowSecrets: [r.secrets[0].hash] })
  const done = async (id: string) => assert.equal((await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === id)), 'ship done', 15000)).code, 0, await rig.screen(id))
  await done(pushed.id)
  // (b) a pre-commit hook that writes the worktree's own index (as an agent would, still running): not in the commit
  const hooks = join(rig.home, 'hooks')
  mkdirSync(hooks)
  writeFileSync(join(hooks, 'pre-commit'), `#!/bin/sh\necho evil > evil.txt\nenv -u GIT_INDEX_FILE git add evil.txt\n`, { mode: 0o755 })
  g('config', 'core.hooksPath', hooks)
  // commit.gpgsign on: signed, as git commit would (commit-tree doesn't read it)
  const gpg = join(rig.home, 'fake-gpg')
  writeFileSync(gpg, '#!/bin/sh\ncat >/dev/null\necho "[GNUPG:] SIG_CREATED D 1 8 00 0 X" >&2\nprintf -- "-----BEGIN PGP SIGNATURE-----\\n\\nfake\\n-----END PGP SIGNATURE-----\\n"\n', { mode: 0o755 })
  g('config', 'commit.gpgsign', 'true')
  g('config', 'gpg.program', gpg)
  writeFileSync(join(ws.path, 'a.txt'), 'a\n')
  const idx = join(rig.home, 'expected.index')
  const exp = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: { ...rig.env, GIT_INDEX_FILE: idx }, encoding: 'utf8' }).trim()
  exp('read-tree', 'HEAD')
  exp('add', 'a.txt')
  const want = exp('write-tree')
  const c = await rig.rpc('ship', { ws: ws.id, message: 'Add a', mode: 'commit' })
  await done(c.id)
  assert.equal(g('rev-parse', 'HEAD^{tree}'), want, 'the tree it checked, exactly')
  assert.equal(g('log', '-1', '--format=%s'), 'Add a')
  assert.match(g('cat-file', 'commit', 'HEAD'), /^gpgsig -----BEGIN PGP SIGNATURE-----/m, 'signed')
  assert.ok(existsSync(join(ws.path, 'evil.txt')), 'the pre-commit hook ran')
  assert.ok(!g('ls-tree', '-r', '--name-only', 'HEAD').split('\n').includes('evil.txt'), "the index's add: not committed")
  // the push sends the commit it checked: one made after it (a post-commit hook's, as an agent's would be) stays here
  const later = join(rig.home, 'hooks2')
  mkdirSync(later)
  writeFileSync(join(later, 'post-commit'), '#!/bin/sh\ngit -c core.hooksPath=/dev/null commit -q --allow-empty -m later\n', { mode: 0o755 })
  g('config', 'core.hooksPath', later)
  writeFileSync(join(ws.path, 'b.txt'), 'b\n')
  const pu = await rig.rpc('ship', { ws: ws.id, message: 'Add b', mode: 'push' })
  await done(pu.id)
  assert.equal(g('log', '-1', '--format=%s'), 'later', 'made here after the check')
  assert.equal(execFileSync('git', ['log', '-1', '--format=%s', ws.branch], { cwd: remote, encoding: 'utf8' }).trim(), 'Add b', 'not pushed')
})

test("Ship's secret check: a staged key stops the ship, masked everywhere; Not a secret ships it and is remembered; a lockfile is skipped; an agent can't pass it", async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { devMode: true }) // the workspace's log kept, to look in
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  const KEY = 'sk_live_fakefakefake'
  writeFileSync(join(ws.path, 'pay.ts'), `const a = 1\nconst key = '${KEY}'\n`)
  writeFileSync(join(ws.path, 'package-lock.json'), `{ "token": "${KEY}" }\n`) // a lockfile: not looked at
  execFileSync('git', ['add', '-A'], { cwd: ws.path, env: rig.env }) // staged, as git diff --cached sees it
  const d = await rig.rpc('shipDraft', { ws: ws.id })
  assert.deepEqual(d.secrets.map((f: any) => [f.file, f.line, f.kind, f.masked]), [['pay.ts', 2, 'API key', 'sk_l••••']])
  const r = await rig.rpc('ship', { ws: ws.id, message: 'Add pay' })
  assert.deepEqual(r.secrets.map((f: any) => [f.file, f.line]), [['pay.ts', 2]])
  assert.equal((await rig.rpc('state')).tabs.some((x: any) => x.kind === 'ship'), false, 'stopped before the commit: no ship tab')
  const cli = await rig.cli('ship', ws.id, '-m', 'Add pay')
  assert.equal(cli.code, 1)
  assert.match(cli.out, /Not shipped: possible secrets[\s\S]*pay\.ts:2 {2}API key {2}sk_l••••/)
  // an agent can't pass it, either way
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', allowSecrets: true, from: { tab: tab.id } }), /an agent can't ship past the secret check/)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', allowSecrets: [r.secrets[0].hash], from: { tab: tab.id } }), /an agent can't ship past the secret check/)
  // Not a secret: ships, and that match isn't asked about again in this workspace
  const s = await rig.rpc('ship', { ws: ws.id, message: 'Add pay', mode: 'commit', allowSecrets: [r.secrets[0].hash] })
  assert.ok(s.id)
  await until(async () => execFileSync('git', ['log', '-1', '--format=%s'], { cwd: ws.path, encoding: 'utf8' }).trim() === 'Add pay', 'committed')
  // S10: for that file only: the same key in another file is still stopped, said where it was allowed
  writeFileSync(join(ws.path, 'more.ts'), `export const k = '${KEY}'\n`)
  const more = (await rig.rpc('shipDraft', { ws: ws.id })).secrets
  assert.deepEqual(more.map((f: any) => [f.file, f.line, f.note]), [['more.ts', 1, 'previously marked not a secret in pay.ts']])
  assert.notEqual(more[0].hash, r.secrets[0].hash)
  // pay.ts again (a line changed beside it): still clear
  rmSync(join(ws.path, 'more.ts'))
  writeFileSync(join(ws.path, 'pay.ts'), `const a = 2\nconst key = '${KEY}'\n`)
  execFileSync('git', ['reset', '-q', '--soft', 'HEAD~1'], { cwd: ws.path, env: rig.env })
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).secrets, [])
  // the real value is in no result, log or view
  const logs = JSON.stringify(await rig.rpc('logs', { key: `ws:${ws.id}` }))
  assert.match(logs, /ship: stopped, 1 possible secret: pay\.ts:2 \(API key\)/)
  for (const said of [JSON.stringify([d, r, s]), cli.out, cli.err, logs, rig.out, JSON.stringify(await rig.rpc('state'))]) assert.equal(said.includes(KEY), false)
  assert.equal(JSON.stringify((await rig.rpc('state')).workspaces).includes('secretOk'), false, "the hashes stay out of the view")
})

test("R7: a tab's last answer (<data>/run/<tab>.last) goes with the tab: closed, its workspace deleted, or a stray one as the daemon starts", async t => {
  const rig = await fresh(t)
  const last = (id: string) => join(rig.data, 'run', `${id}.last`)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const a = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const b = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  for (const id of [a.id, b.id]) {
    await rig.rpc('hook', { tab: id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit' } })
    await rig.rpc('hook', { tab: id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: `done in ${id}` } })
  }
  assert.equal(readFileSync(last(a.id), 'utf8'), `done in ${a.id}`)
  writeFileSync(join(rig.data, 'run', 'tab-gone.last'), 'from a tab gone') // a daemon before this one's
  await rig.stop()
  await rig.start()
  await until(() => !existsSync(join(rig.data, 'run', 'tab-gone.last')), 'a stray one swept')
  assert.ok(existsSync(last(a.id)) && existsSync(last(b.id)), "a tab's that's still here stays")
  await rig.rpc('tabClose', { id: a.id })
  assert.ok(!existsSync(last(a.id)), 'closed (⇧⌘T brings back a tab of its own)')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).closed?.length, 1, 'still there to bring back')
  await rig.rpc('wsRm', { id: ws.id, allowLose: true })
  assert.ok(!existsSync(last(b.id)), 'its workspace deleted')
})

test("U375: Ship's words never come from the chat: a compacted session's recap is in neither the title, the message nor the body", async t => {
  const rig = await fresh(t)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const line = (o: object) => JSON.stringify(o) + '\n'
  writeFileSync(join(dir, 'chat-r.jsonl'), line({ type: 'user', isCompactSummary: true, message: { content: 'This session is being continued from a fake recap' } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'A fake last answer.' }] } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-r' } })
  await until(async () => (await rig.rpc('chatRead', { tab: tab.id })).said?.length, 'its chat read')
  const commit = (f: string, m: string) => (writeFileSync(join(ws.path, f), `${f}\n`), git(ws.path, 'add', f), git(ws.path, 'commit', '-qm', m))
  commit('a.txt', 'Add the export')
  let d = await rig.rpc('shipDraft', { ws: ws.id })
  assert.deepEqual([d.title, d.message, d.body], ['Add the export', 'Add the export', '## Changes\n\n- Add the export\n\n1 file, +1, -0'])
  commit('b.txt', 'Add its button')
  writeFileSync(join(ws.path, 'c.txt'), 'c\n') // not committed: counted
  d = await rig.rpc('shipDraft', { ws: ws.id })
  assert.deepEqual([d.title, d.body], [`2 commits on ${ws.branch}`, '## Changes\n\n- Add the export\n- Add its button\n\n3 files, +3, -0'])
  assert.doesNotMatch(JSON.stringify(d), /recap|last answer/)
})

test('A5: the Reader is told as a chat it read grows (the chat event), not by asking every 1.5 s', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const line = (o: object) => JSON.stringify(o) + '\n'
  const file = join(dir, 'chat-r.jsonl')
  writeFileSync(file, line({ type: 'user', message: { content: 'Hello' } }))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-r' } })
  const c = await connect(rig)
  t.after(() => c.close())
  const read = await until(async () => (r => r.said?.length === 1 && r)(await rig.rpc('chatRead', { tab: tab.id })), 'its chat read')
  await sleep(300)
  assert.equal(c.events.filter(e => e.ev === 'chat').length, 0, 'nothing grew yet')
  appendFileSync(file, line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Hi.' }] } }))
  await until(() => c.events.some(e => e.ev === 'chat' && e.tab === tab.id), 'told', 5000)
  const now = await rig.rpc('chatRead', { tab: tab.id, v: read.v })
  assert.equal(now.said.at(-1).text, 'Hi.')
})

test("A18: reuse or reap: --reuse hands a new task to an idle or asleep helper; an agent sleeps only its own helpers, none you touched; past 3 idle ones the oldest sleeps", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lead' })
  const lead = (await until(() => rig.tab(ws.id))).id
  const from = { ws: ws.id, tab: lead }
  const tabs = async () => (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === ws.id)
  const tab = async (id: string) => (await tabs()).find((x: any) => x.id === id)
  const idleNow = async (id: string) => {
    await sleep(300) // what it was sent typed whole first (its Enter is 150 ms after): asleep midway, it goes back in the queue, and one with a queue isn't free
    await rig.rpc('hook', { tab: id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab: id, state: 'done', payload: { last_assistant_message: 'done' } })
    await until(async () => (await tab(id))?.status === 'idle' && (await tab(id))?.resumeId, `${id} idle with a chat`)
  }
  // a helper: its parent is the agent that opened it
  const h1 = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'review', prompt: 'hush: look', from })
  assert.equal(h1.parentTab, lead)
  await idleNow(h1.id)
  // --reuse: the idle one gets it, no new tab
  const n = (await tabs()).length
  const again = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'review', prompt: 'hush: look again', reuse: true, from })
  assert.deepEqual([again.id, again.reused, (await tabs()).length], [h1.id, true, n])
  // busy: a new one
  await rig.rpc('hook', { tab: h1.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  const h2 = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'review', prompt: 'hush: and more', reuse: true, from })
  assert.notEqual(h2.id, h1.id)
  assert.equal(h2.reused, undefined)
  await idleNow(h1.id)
  await idleNow(h2.id)

  // sleep: its own helper yes; the lead's own tab, or one the user touched, no
  assert.equal(await rig.rpc('tabSleep', { tab: h1.id, from }), true)
  assert.equal((await tab(h1.id)).asleep, true)
  await assert.rejects(rig.rpc('tabSleep', { tab: lead, from: { ws: ws.id, tab: h2.id } }), /only the helper tabs it opened/)
  await rig.rpc('send', { target: h2.id, text: 'hush: from you' }) // the user's message: theirs now
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === h2.id).userTouched, true)
  await idleNow(h2.id)
  await assert.rejects(rig.rpc('tabSleep', { tab: h2.id, from }), /none the user typed in/)
  // --reuse wakes an asleep one
  const woke = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'review', prompt: 'hush: wake up', reuse: true, from })
  assert.deepEqual([woke.id, woke.reused], [h1.id, true], 'its own, asleep: woken; never the one you touched')
  await idleNow(woke.id)

  // past 3 idle untouched helpers: the oldest sleeps; the touched one never
  const more = []
  for (const x of ['a', 'b', 'c']) {
    const h = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: `helper ${x}`, prompt: `hush: ${x}`, from })
    await idleNow(h.id)
    more.push(h.id)
  }
  const last = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'helper d', prompt: 'hush: d', from })
  await idleNow(last.id)
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'helper e', prompt: 'hush: e', from }) // opened: the tidy runs
  const st = await tabs()
  const awake = st.filter((x: any) => x.parentTab === lead && !x.userTouched && x.status === 'idle' && !x.asleep)
  assert.ok(awake.length <= 3, `${awake.length} idle helpers awake`)
  assert.equal(st.find((x: any) => x.id === h2.id).asleep, undefined, 'the one you touched stays')
  // the CLI's (yours): any idle agent tab that fits
  const r = await rig.cli('tab', ws.id, '--reuse', '--preset', 'claude', '--name', 'helper a', '--prompt', 'hush: yours')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /\(\w+\): reused, the prompt sent to it/)
})

test("R59: a helper a bot waits on, or with a command in the background, isn't put to sleep at 5 minutes (a day, 20 minutes at most); an idle one is", async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lead' })
  const lead = (await until(() => rig.tab(ws.id))).id
  const from = { ws: ws.id, tab: lead }
  const tab = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  const helper = async (name: string) => {
    const h = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name, prompt: `hush: ${name}`, from })
    await rig.rpc('hook', { tab: h.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x', session_id: `chat-${name}` } })
    await rig.rpc('hook', { tab: h.id, state: 'done', payload: { last_assistant_message: 'done', session_id: `chat-${name}` } })
    await until(async () => (await tab(h.id))?.status === 'idle' && (await tab(h.id))?.resumeId, `${name} idle with a chat`)
    return h.id as string
  }
  const min = (n: number) => Date.now() + n * 60e3
  const [plain, bg, bot] = [await helper('plain'), await helper('bg'), await helper('bot')]
  // one left a server running: its chat says so
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const said = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_b', name: 'Bash', input: { command: 'npm run dev', description: 'dev server', run_in_background: true } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_b', content: 'Command running in background with ID: bx1.' }] }, toolUseResult: { backgroundTaskId: 'bx1' } },
  ]
  writeFileSync(join(dir, 'chat-bg.jsonl'), said.map(x => JSON.stringify(x) + '\n').join(''))
  await rig.rpc('hook', { tab: bg, state: 'start', payload: { session_id: 'chat-bg' } })
  await until(async () => (await tab(bg)).background?.now.length, 'its background command seen')
  // a bot waits for the third's next turn, queued and never begun
  await rig.rpc('settingsSet', { bots: true })
  const b = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('send', { target: bot, text: 'hush: part 2', mode: 'queue', bot: b.id, botKey: BOT_KEY })
  await until(async () => (await tab(bot)).follows?.length === 1, 'waited on')
  await rig.rpc('hook', { tab: bot, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'hush: part 2' } })
  await rig.rpc('hook', { tab: bot, state: 'done', payload: { last_assistant_message: 'part 2 done' } })
  await until(async () => (await tab(bot)).status === 'idle' && !(await tab(bot)).queue?.length, 'its turn over, the bot not told (no key)')
  assert.equal((await tab(bot)).follows?.length, 1)
  const slept = async (n: number) => (await rig.rpc('sleepTick', { now: min(n) })) as string[]
  assert.deepEqual((await slept(4)).filter(x => x !== lead), [], 'under 5 minutes: none')
  assert.deepEqual(await slept(6), [plain], 'the idle one only')
  assert.deepEqual(await slept(19), [], 'the background command: till 20 minutes')
  assert.deepEqual(await slept(21), [bg])
})

test("R59: an agent Laki reads by its screen, idle, then at work by itself by its title: running again", async t => {
  const rig = await fresh(t, { env: { LAKI_QUIET_MS: '700' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'grok', name: 'lead' })
  const id = (await until(() => rig.tab(ws.id))).id
  const status = async () => (await rig.tab(ws.id))?.status
  await until(async () => (await status()) === 'idle' && /> $/m.test(await rig.screen(id)), 'up')
  await rig.rpc('send', { target: id, text: 'later' })
  await until(async () => (await status()) === 'running', 'at work')
  await until(async () => (await status()) === 'idle', 'idle')
  await until(async () => (await status()) === 'running', 'at work again, by itself', 9000)
  await until(async () => (await status()) === 'idle', 'and over', 20000)
})

test("U20: an agent's helper is stamped so; idle, it sleeps after 5 minutes while the others keep 8 hours; woken by a message, its chat kept; touched or promoted, the 8 hours", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lead' })
  const lead = (await until(() => rig.tab(ws.id))).id
  const from = { ws: ws.id, tab: lead }
  const tab = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  const idleNow = async (id: string) => {
    await rig.rpc('hook', { tab: id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab: id, state: 'done', payload: { last_assistant_message: 'done' } })
    await until(async () => (await tab(id))?.status === 'idle' && (await tab(id))?.resumeId && !(await tab(id))?.asleep, `${id} idle with a chat`)
  }
  const h = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'review', prompt: 'hush: look', from })
  assert.deepEqual([h.parentTab, h.helper], [lead, true])
  const mine = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'mine' })
  assert.deepEqual([mine.parentTab, mine.helper], [undefined, undefined], "yours: no helper")
  for (const id of [lead, h.id, mine.id]) await idleNow(id)
  const min = (n: number) => Date.now() + n * 60e3
  assert.deepEqual(await rig.rpc('sleepTick', { now: min(4) }), [], 'under 5 minutes: none')
  assert.deepEqual(await rig.rpc('sleepTick', { now: min(6) }), [h.id], 'the helper only')
  const was = (await tab(h.id)).resumeId
  await rig.rpc('send', { target: h.id, text: 'hush: from you' }) // woken, and yours now
  await until(async () => !(await tab(h.id)).asleep, 'awake')
  assert.deepEqual([(await tab(h.id)).resumeId, (await tab(h.id)).userTouched], [was, true], 'its chat resumed')
  await idleNow(h.id)
  await rig.rpc('queueClear', { target: h.id }) // the rig's agent never reads it: nothing waits for it now
  assert.deepEqual(await rig.rpc('sleepTick', { now: min(6) }), [], 'touched: the 8 hours')
  // promoted: a tab of its own, its parent kept
  const h2 = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'second', prompt: 'hush: more', from })
  await rig.rpc('tabSet', { id: h2.id, helper: false })
  assert.deepEqual([(await tab(h2.id)).helper, (await tab(h2.id)).parentTab], [false, lead])
  await idleNow(h2.id)
  assert.deepEqual(await rig.rpc('sleepTick', { now: min(6) }), [])
  // settings.helperSleepAfter: 0 is as the others
  const h3 = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'third', prompt: 'hush: x', from })
  await idleNow(h3.id)
  await rig.rpc('settingsSet', { helperSleepAfter: 0 })
  assert.deepEqual(await rig.rpc('sleepTick', { now: min(6) }), [])
  assert.deepEqual((await rig.rpc('sleepTick', { now: min(481) })).sort(), [lead, h.id, mine.id, h2.id, h3.id].sort(), 'past 8 hours: all')
})

// R129: every field is checked before the first is written: a refused call leaves nothing half changed for the next save
test('R129: wsSet is all or nothing: one bad field and none of the others is kept; a good call sets them all', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'whole' })
  const now = async () => (({ name, color, icon, waitingOn, autoLand }) => ({ name, color, icon, waitingOn, autoLand }))((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id))
  await rig.rpc('wsSet', { id: ws.id, color: 'blue', icon: 'star' })
  const was = await now()
  await rig.rpc('projectSet', { id: p.id, config: { pr: { land: false } } })
  const bad: [object, RegExp][] = [
    [{ icon: 'zap', autoLand: true }, /merge when green is off/],
    [{ color: 'red', name: 5 }, /a workspace's name is text/],
    [{ color: {} }, /a workspace's color: red, .*none/],
    [{ waitingOn: 'Ann', color: 'violet' }, /a workspace's color/],
    [{ icon: 'zap', browser: 'https://example.invalid' }, /browser: a Browsers workspace/],
  ]
  for (const [o, why] of bad) await assert.rejects(rig.rpc('wsSet', { id: ws.id, ...o }), why)
  assert.deepEqual(await now(), was)
  await rig.rpc('projectSet', { id: p.id, config: { pr: { land: true } } })
  await rig.rpc('wsSet', { id: ws.id, icon: 'zap', color: 'red', name: 'All of it', waitingOn: 'Ann', autoLand: true })
  const { waitingOn, ...rest } = await now()
  assert.deepEqual(rest, { name: 'All of it', color: 'red', icon: 'zap', autoLand: true })
  assert.equal(waitingOn.text, 'Ann')
  await rig.rpc('wsSet', { id: ws.id, color: 'none' })
  assert.equal((await now()).color, undefined)
})
