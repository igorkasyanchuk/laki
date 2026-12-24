// The laki CLI against a daemon in a temp home: the data folder, projects, workspaces and tabs, progress, hooks, help,
// every command as text, the daemon's start, schedules, presets (laki mcp, wait, doctor, events…: cli-tools.test.ts)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { dataDir } from '../src/shared/conn.ts'
import { fresh, pty, running, until } from './helpers.ts'

// a dev server on two ports
// F95: its $PORT; this Mac's own Laki may have that one on 127.0.0.1: then on ::1 (lsof sees a port either way)
const LISTEN = `exec node -e 'const h = require("http"), s = h.createServer(); s.once("error", () => h.createServer().listen(process.env.PORT, "::1")).listen(process.env.PORT, "127.0.0.1")'`
test('data folder: ~/.laki, or the ~/.laki-electron a Mac already has; LAKI_HOME over both', t => {
  const was = process.env.LAKI_HOME
  t.after(() => (was === undefined ? delete process.env.LAKI_HOME : (process.env.LAKI_HOME = was)))
  delete process.env.LAKI_HOME
  const home = mkdtempSync('/tmp/laki-home-')
  assert.equal(dataDir(home), join(home, '.laki'))
  mkdirSync(join(home, '.laki-electron'))
  assert.equal(dataDir(home), join(home, '.laki-electron'))
  mkdirSync(join(home, '.laki'))
  assert.equal(dataDir(home), join(home, '.laki'))
  process.env.LAKI_HOME = '/x'
  assert.equal(dataDir(home), '/x')
})

test('cli: project add, new, ls, send, screen, rm (--json)', async t => {
  const rig = await fresh(t)
  let r = await rig.cli('project', 'add', rig.repo, '--json')
  assert.equal(r.code, 0, r.err)
  const proj = JSON.parse(r.out)
  r = await rig.cli('new', proj.id, '--preset', 'shell', '--name', 'cli-ws', '--no-setup', '--json')
  assert.equal(r.code, 0, r.err)
  const ws = JSON.parse(r.out)
  assert.equal(ws.branch, 'laki/cli-ws')
  assert.equal(ws.noSetup, true)
  // laki wait-on: one line, out of Needs you; --done ends it (a flag, never the words)
  r = await rig.cli('wait-on', 'CI on main', '--ws', ws.id)
  assert.equal(r.code, 0, r.err)
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).waitingOn.text, 'CI on main')
  r = await rig.cli('wait-on', '--done', '--ws', ws.id)
  assert.equal(r.code, 0, r.err)
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).waitingOn, undefined)
  // agents read it: no settings, env or project config in it
  await rig.rpc('settingsSet', { env: { SECRET: 'from-settings' }, webhook: { url: 'https://hook.example/bot-token' } })
  await rig.rpc('projectSet', { id: proj.id, config: { env: { SECRET: 'from-project' } } })
  r = await rig.cli('ls', '--json')
  assert.doesNotMatch(r.out, /from-settings|from-project|bot-token/)
  const v = JSON.parse(r.out)
  assert.deepEqual(v.workspaces.map((w: any) => w.id), ['cli-ws'])
  assert.doesNotMatch((await rig.cli('project', '--json')).out + (await rig.cli('project', 'add', rig.repo, '--json')).out, /from-project/)
  r = await rig.cli('ls')
  assert.match(r.out, /cli-ws {2}laki\/cli-ws {2}:3100/)
  r = await rig.cli('send', 'cli-ws/shell', 'echo', 'from-the-cli')
  assert.match(r.out, /sent/)
  await until(async () => (await rig.cli('screen', 'cli-ws/shell')).out.includes('from-the-cli\n'), 'echoed')
  r = await rig.cli('send', 'cli-ws/shell', '--when-idle', 'x')
  assert.equal(r.code, 1)
  assert.match(r.err, /doesn't report when it's done/)
  r = await rig.cli('new', 'nope')
  assert.equal(r.code, 1)
  assert.match(r.err, /no project nope/)
  r = await rig.cli('rm', 'cli-ws')
  assert.equal(r.code, 0, r.err)
  r = await rig.cli('ls', '--json')
  assert.deepEqual(JSON.parse(r.out).workspaces, [])
})

test('cli: laki progress, an agent\'s estimate on its tab until its turn ends; LAKI_PROGRESS with the setting', async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { progress: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'slow work' })
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((t: any) => t.workspace === ws.id && t.status === 'running'), 'claude at work')
  // its tab's own claude (LAKI_TAB): the fakes log every run as their bin, a usage or model probe's too (E6)
  const started = await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().find((l: any) => l.bin === 'claude' && l.tab === tab.id), 'claude started')
  assert.equal(started.env.LAKI_PROGRESS, '1')
  // told at start (the skill loads only for Laki's tasks), and allowed to report without asking
  const note = started.args[started.args.indexOf('--append-system-prompt') + 1]
  assert.match(note, /' progress <0-100>/)
  const allow = JSON.parse(readFileSync(started.args[started.args.indexOf('--settings') + 1], 'utf8')).permissions.allow[0]
  assert.ok(note.includes(allow.slice(5, -3)), allow)
  const cx = await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  const codex = await until(() => rig.fakeLog().find((l: any) => l.bin === 'codex' && l.tab === cx.id), 'codex started')
  assert.ok(codex.args.includes(`developer_instructions=${JSON.stringify(note)}`), 'codex is told the same')
  let r = await rig.cli('progress', '40', 'reading', 'the', 'code', '--tab', tab.id)
  assert.equal(r.out, '40%\n', r.err)
  const cur = async () => (await rig.rpc('state')).tabs.find((t: any) => t.id === tab.id).progress
  assert.deepEqual(await cur(), { pct: 40, note: 'reading the code' })
  assert.equal((await rig.cli('progress', '140%', '--tab', tab.id)).out, '100%\n', 'what the tab shows')
  assert.deepEqual(await cur(), { pct: 100 })
  r = await rig.cli('progress', 'lots', '--tab', tab.id)
  assert.match(r.err, /a percentage/)
  assert.match((await rig.cli('progress', '5')).err, /which tab/)
  await rig.rpc('input', { tab: tab.id, data: '\x1b' })
  await until(async () => (await rig.rpc('state')).tabs.find((t: any) => t.id === tab.id).status === 'idle', 'interrupted').catch(async e => { throw new Error(`${e.message}; its screen: ${await rig.screen(tab.id)}`) })
  assert.deepEqual(await cur(), { pct: 100 }, 'F46: kept past its turn, till the next prompt')
  await rig.rpc('send', { target: tab.id, text: 'next one' })
  await until(async () => (await cur()) === undefined, 'gone as the next turn starts')
})

test('cli: hook never fails, even without a daemon', async t => {
  const rig = await fresh(t)
  await rig.stop()
  const started = Date.now()
  rig.env.LAKI_TAB = 'nope'
  const r = await rig.cli('hook', 'idle')
  assert.equal(r.code, 0)
  assert.ok(Date.now() - started < 5000) // its own cap is 1 s; the rest is node starting under a loaded run (no daemon started, no wait for one)
})

test('cli: help, usage errors, open', async t => {
  const rig = await fresh(t)
  for (const a of [[], ['help'], ['--help'], ['-h']]) {
    const r = await rig.cli(...a)
    assert.equal(r.code, 0)
    assert.match(r.out, /^laki: coding agents/)
  }
  // one command's lines and its details: help <command>, <command> --help, <command> <sub> -h; no daemon for any
  for (const a of [['help', 'new'], ['new', '--help']]) {
    const r = await rig.cli(...a)
    assert.equal(r.code, 0, r.err)
    assert.match(r.out, /^  laki new <project\|\.>[\s\S]*--race claude,codex[\s\S]*laki new \. --prompt/)
    assert.doesNotMatch(r.out, /laki ai /) // not a command where new is an alternative
  }
  let h = await rig.cli('widget', 'new', '-h')
  assert.match(h.out, /^  laki widget new <name>/)
  assert.doesNotMatch(h.out, /laki widget dev/)
  h = await rig.cli('help', 'archive') // an alternative on another command's line
  assert.match(h.out, /^  laki rm <ws> \[--force\] \[--keep-artifacts \| --delete-artifacts\] \| archive <ws>/)
  h = await rig.cli('help', 'stop')
  assert.equal(h.out.trim().split('\n').length, 1, 'not the lines whose words say "stop it"')
  h = await rig.cli('send', 'nope', '--', '--help') // after --: text to send, not a help request
  assert.match(h.err, /no workspace nope/)
  assert.doesNotMatch(h.out, /laki send /)
  h = await rig.cli('help', 'constructor') // not an inherited key
  assert.equal(h.code, 1)
  h = await rig.cli('help', 'nope')
  assert.equal(h.code, 1)
  assert.match(h.err, /no command nope/)
  const was = rig.env.LAKI_HOME
  rig.env.LAKI_HOME = join(rig.home, 'none') // a data dir with no daemon: help doesn't start one
  h = await rig.cli('send', '--help')
  rig.env.LAKI_HOME = was
  assert.match(h.out, /^  laki send /)
  assert.ok(!existsSync(join(rig.home, 'none/daemon.json')), 'help starts no daemon')
  let r = await rig.cli('frob')
  assert.equal(r.code, 1)
  assert.match(r.err, /unknown command frob/)
  // A6: a typo is two lines (the nearest commands, where to look), not all of USAGE
  r = await rig.cli('sned', 'hi')
  assert.equal(r.code, 1)
  assert.equal(r.err, 'laki: unknown command sned. Did you mean: send, new?\nlaki help lists every command\n')
  assert.ok(r.err.split('\n').length < 5)
  r = await rig.cli('qwxz')
  assert.equal(r.err, 'laki: unknown command qwxz.\nlaki help lists every command\n', 'nothing near: no guess')
  // a subcommand's: that command's own lines of USAGE, not its examples or anyone else's
  r = await rig.cli('preset', 'ad', 'x')
  assert.equal(r.code, 1)
  assert.match(r.err, /^laki: unknown preset command ad\. Did you mean: add\?\n  laki preset \[ls\]/)
  assert.ok(r.err.split('\n').every(l => !l.trim() || /^(laki: |  laki preset |\s{6,})/.test(l)), r.err)
  r = await rig.cli('plan', 'raed', '.', 'spec', 'x')
  assert.match(r.err, /^laki: unknown plan command raed\. Did you mean: read\?/)
  r = await rig.cli('ext', 'frob')
  assert.match(r.err, /^laki: unknown widget command frob\.\n  laki widget \[ls\] \| reload/)
  r = await rig.cli('new')
  assert.match(r.err, /usage: laki new <project>/)
  // open: this checkout's build when there is one, else the app by its bundle id (the fake open only records it)
  r = await rig.cli('open')
  assert.equal(r.code, 0, r.err)
  assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), /^open (-b dev\.laki\.app|\S.*\/Laki\.app)$/m)
  rig.env.FAKE_OPEN_MISSING = 'Laki'
  r = await rig.cli('open')
  assert.equal(r.code, 1)
  assert.match(r.err, /Laki\.app not found: build it with `npm run pack`/)
})

test("cli: laki new's permission and fast mode, template, action and group; laki tab with a prompt", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { templates: [{ name: 'review', text: 'Review: {{prompt}}' }], actions: [{ name: 'audit', target: 'claude', text: 'Audit it' }] })
  await rig.rpc('projectSet', { id: p.id, seps: [{ id: 'sep-rv', name: 'Reviews' }], rows: ['sep-rv'] })
  let r = await rig.cli('new', p.id, '--name', 'a', '--no-setup', '--perm', 'acceptEdits', '--fast', '--group', 'reviews', '--template', 'review', 'the', 'login')
  assert.equal(r.code, 0, r.err)
  const a = await rig.tab('a')
  assert.deepEqual([a.perm, a.fast, (await rig.rpc('state')).projects[0].rows], ['acceptEdits', true, ['sep-rv', 'a']]) // first under Reviews
  await until(() => rig.fakeLog().some((l: any) => l.bin === 'claude' && l.args.includes('Review: the login')), 'through the template')
  r = await rig.cli('new', p.id, '--name', 'b', '--action', 'audit', '--prompt', 'the footer')
  await until(() => rig.fakeLog().some((l: any) => l.bin === 'claude' && l.args.includes('Audit it\n\nthe footer')), "the action's prompt, then the words")
  assert.match((await rig.cli('new', p.id, '--group', 'nope', 'x')).err, /no group nope/)
  assert.match((await rig.cli('new', p.id, '--perm', 'yolo', 'x')).err, /permission mode yolo\?/)
  // a tab with a prompt: its agent on it, named and in its own mode
  r = await rig.cli('tab', 'a', '--preset', 'codex', '--name', 'codex review', '--perm', 'plan', 'review', 'it')
  assert.match(r.out, /^codex review \(\w+\)\n$/)
  const cx = (await rig.rpc('state')).tabs.find((t: any) => t.name === 'codex review')
  assert.equal(cx.perm, 'plan')
  await until(() => rig.fakeLog().some((l: any) => l.bin === 'codex' && l.tab === cx.id && l.args.at(-1) === 'review it'), 'codex on the prompt')
})

test('cli: every command, as text', async t => {
  const rig = await fresh(t, { config: { setup: 'true', run: LISTEN } })
  let r = await rig.cli('project', 'add', rig.repo)
  assert.equal(r.out, `added ${rig.repo}\n`)
  await rig.trust('repo')
  const plain = join(rig.home, 'notes')
  mkdirSync(plain)
  await rig.cli('project', 'add', plain)
  r = await rig.cli('project')
  assert.match(r.out, /^repo {2}\S+\/repo\nnotes {2}\S+\/notes\n$/)
  r = await rig.cli('new', 'repo', '--name', 'one', '--model', 'opus', '--effort', 'high', 'first', 'task')
  assert.match(r.out, /^one {2}\S+\/one {2}\(branch laki\/one, PORT 3100\)\n$/)
  assert.deepEqual([(await rig.tab('one')).model, (await rig.tab('one')).effort], ['opus', 'high'])
  const path = r.out.split('  ')[1]
  r = await rig.cli('new', 'notes', '--preset', 'none')
  assert.match(r.out, /^notes {2}\S+\/notes {2}\(folder, PORT 3110\)\n$/)
  await until(async () => (await rig.tab('one')).last === 'answer: first task', 'the prompt answered')
  r = await rig.cli('run', 'one')
  assert.match(r.out, /^started dev \(\w+\)\n$/)
  await until(async () => (await rig.rpc('state')).workspaces[0].ports.length === 1 && (await rig.rpc('state')).workspaces[0].pr, 'ports and PR scanned')
  // the agent asks for a permission; a follow-up waits for its turn to end
  assert.equal((await rig.cli('send', 'one', 'ask', 'me')).out, 'sent\n')
  await until(async () => (await rig.tab('one')).status === 'waiting', 'waiting')
  await rig.cli('send', 'one', '--when-idle', 'later')
  r = await rig.cli('ls')
  assert.match(r.out, /^repo {2}\S+\/repo$/m)
  assert.match(r.out, /^ {2}one {2}laki\/one {2}:3100 {2}PR #42 OPEN {2}listening 3100$/m)
  assert.match(r.out, /^ {4}✓ {2}setup \(\w+\)$/m) // ended cleanly
  assert.match(r.out, /^ {4}◆● claude \(\w+\) \+1 queued$/m) // waiting, a turn ended unseen, one queued
  assert.match(r.out, /^ {4}○ {2}dev \(\w+\)$/m)
  assert.match(r.out, /^ {2}notes {2}folder {2}:3110$/m)
  // after "--" everything is text, flags too
  r = await rig.cli('tab', 'one', '--cmd', 'cat')
  assert.match(r.out, /^cat \(\w+\)\n$/)
  assert.equal((await rig.cli('send', 'one/cat', '--', '--json', '-m')).out, 'sent\n')
  await until(async () => (await rig.cli('screen', 'one/cat', '--lines', '1')).out === '--json -m\n', 'the text echoed')
  writeFileSync(join(path, 'new.txt'), 'brand new\n')
  r = await rig.cli('diff', 'one')
  assert.match(r.out, /^\+brand new$/m)
  // U5: --files, --title, --draft reach the daemon (a file that didn't change: refused before anything runs)
  r = await rig.cli('ship', 'one', '-m', 'x', '--files', 'new.txt,nope.txt', '--title', 'T', '--draft')
  assert.match(r.err, /nope\.txt: not one of the workspace's uncommitted changes/)
  r = await rig.cli('ship', 'one', '--message', 'Ship it')
  assert.match(r.out, /^shipping in tab ship \(\w+\)\n$/)
  // its commit first: archive refuses a worktree with uncommitted files (new.txt) till the ship's tab has committed it
  // no lock of its own: git status' index refresh ran into the ship's, which then leaves the index as it was
  await until(() => !execFileSync('git', ['--no-optional-locks', 'status', '--porcelain'], { cwd: path, encoding: 'utf8' }).trim(), 'the ship committed')
  assert.equal((await rig.cli('archive', 'one')).out, 'ok\n')
  await until(async () => /^ {2}one {2}laki\/one {2}archived {2}PR #42 OPEN$/m.test((await rig.cli('ls')).out), 'archived, its ports gone')
  assert.equal((await rig.cli('restore', 'one')).out, `one  ${path}\n`)
  r = await rig.cli('fork', 'one')
  assert.match(r.out, /^one-fork {2}\S+\/one-fork\n$/)
  assert.deepEqual(JSON.parse((await rig.cli('rm', 'one-fork', '--json')).out), { ok: true })
  r = await rig.cli('project', 'rm', 'repo')
  assert.equal(r.code, 1)
  assert.match(r.err, /repo has workspaces: delete them first \(one\)/)
  r = await rig.cli('rm', 'one') // R1: its commits are on no remote
  assert.equal(r.code, 1)
  assert.match(r.out, /^Not deleted: .*on no remote would go with it\.\nlaki rm one --force deletes it anyway/)
  await rig.cli('rm', 'one', '--force')
  assert.equal((await rig.cli('project', 'rm', 'repo')).out, 'removed repo\n')
})

test('cli: starts the daemon when none runs; stop ends it', async t => {
  const rig = await fresh(t)
  await rig.stop()
  delete rig.env.LAKI_PORT_SCAN_MS // its own scan intervals
  delete rig.env.LAKI_PR_SCAN_MS
  let r = await rig.cli('ls', '--json')
  assert.equal(r.code, 0, r.err)
  assert.deepEqual(JSON.parse(r.out).projects, [])
  const { pid } = rig.info()
  assert.match(readFileSync(join(rig.data, 'daemon.log'), 'utf8'), new RegExp(`laki daemon on 127\\.0\\.0\\.1:\\d+ \\(pid ${pid}`))
  // S1: a daemon the CLI started gives no app token, and no window is open to allow a terminal: the one that started
  // it is yours from the start (LAKI_START_PID). sh under script: one terminal for both commands
  process.kill(pid)
  await until(() => !running(pid), 'the first daemon gone')
  const laki = `${process.execPath} --experimental-strip-types --no-warnings ${fileURLToPath(new URL('../src/cli/main.ts', import.meta.url))}`
  const sh = pty(['sh', '-c', `${laki} ls --json > /dev/null && ${laki} stop`], rig.env)
  const said = execFileSync(sh.file, sh.args, { env: sh.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  assert.doesNotMatch(said, /isn't allowed|couldn't tell/)
  assert.equal(readFileSync(join(rig.data, 'daemon.log'), 'utf8').split('laki daemon on 127.0.0.1').length - 1, 2, 'a second daemon, started from the terminal')
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped from the terminal that started it')
  assert.ok(!existsSync(join(rig.data, 'daemon.json')))
  r = await rig.cli('stop') // none running: nothing to do
  assert.equal(r.code, 0)
  rig.env.LAKI_TAB = 'x' // a hook with no daemon returns at once
  assert.equal((await rig.cli('hook', 'done', '{"thread-id":"t"}')).code, 0)
})

test('cli: schedule add, ls, run, log, off, rm; the defaults a new one takes', async t => {
  const rig = await fresh(t)
  const proj = JSON.parse((await rig.cli('project', 'add', rig.repo, '--json')).out)
  let r = await rig.cli('schedule')
  assert.equal(r.out.trim(), 'no scheduled tasks')
  r = await rig.cli('schedule', 'add', proj.id, '--when', 'weekdays at 9am', '--json', 'check', 'the', 'build')
  assert.equal(r.code, 0, r.err)
  const s = JSON.parse(r.out)
  assert.deepEqual([s.prompt, s.preset, s.ws, s.on], ['check the build', 'claude', 'new', true])
  r = await rig.cli('schedule', 'add', proj.id, '--when', 'daily at 3am', '--only-if', 'limit:week:30', '--json', 'big', 'refactor')
  assert.deepEqual(JSON.parse(r.out).onlyIf, { kind: 'limit', window: 'week', left: 30 }, r.err)
  r = await rig.cli('schedule', 'add', proj.id, 'no', 'when')
  assert.match(r.err, /when\? laki schedule add <project> --when/)
  r = await rig.cli('schedule', 'add', proj.id, '--when', 'whenever', 'x')
  assert.deepEqual([r.code, r.err.trim()], [1, 'laki: At what time? (every day at 9am)'])
  r = await rig.cli('schedule', 'add', proj.id, '--when', 'daily at 8pm', '--where', 'folder', '--preset', 'codex', '--name', 'Notes {{DD-MM}}', 'tidy')
  assert.match(r.out, / on {3}Every day at 20:00, next .+ · codex · folder {2}Notes \{\{DD-MM\}\}$/m)
  r = await rig.cli('schedule', 'add', proj.id, '--when', 'daily at 9pm', '--where', 'folder-new', 'sum', 'up')
  assert.match(r.out, / · claude · folder-new {2}sum up$/m)
  r = await rig.cli('schedule', 'ls')
  assert.match(r.out, new RegExp(`^${s.id} {2}on {3}Weekdays at 09:00, next .+ {2}${proj.id} · claude · new {2}check the build$`, 'm'))
  r = await rig.cli('schedule', 'run', s.id)
  assert.match(r.out, /^✓ started in a new workspace, /)
  // T1: ◐ while its agent works, ✓ once done (E6: waited for, not read once: its run's state comes as its agent starts)
  await until(async () => /[◐✓] {2}check the build {2}started in a new workspace/.test((await rig.cli('schedule', 'log')).out), 'its run in the log')
  assert.equal((await rig.cli('schedule', 'off', s.id)).out.trim(), `${s.id} off`)
  assert.equal(JSON.parse((await rig.cli('schedule', '--json')).out).find((x: any) => x.id === s.id).on, false)
  assert.equal((await rig.cli('schedule', 'rm', s.id)).out.trim(), `removed ${s.id}`)
  r = await rig.cli('schedule', 'xyzzy') // far from every command: no Did you mean
  assert.match(r.err, /^laki: unknown schedule command xyzzy\.\n  laki schedule \[ls\]/)
})

test('cli: preset ls, add, set, off, rm; bad fields refused', async t => {
  const rig = await fresh(t)
  let r = await rig.cli('preset', 'add', 'claude-ask', '--perm', 'auto', '--model', 'opus', '--env', 'A=1', '--env', 'B=x=y')
  assert.equal(r.code, 0, r.err)
  assert.equal(r.out.trim(), 'added claude-ask')
  const v = await rig.rpc('stateOwn') // S3: state's has the env's names only
  assert.deepEqual(v.presets.find((p: any) => p.name === 'claude-ask'), { name: 'claude-ask', agent: 'claude', perm: 'auto', model: 'opus', env: { A: '1', B: 'x=y' } })
  assert.deepEqual((await rig.rpc('state')).presets.find((p: any) => p.name === 'claude-ask').env, { A: '•••', B: '•••' })
  r = await rig.cli('preset', 'set', 'claude-ask', '--model', '', '--effort', 'high', '--name', 'ask')
  assert.equal(r.code, 0, r.err)
  r = await rig.cli('preset', 'off', 'ask')
  assert.equal(r.out.trim(), 'turned off ask')
  r = await rig.cli('preset')
  assert.match(r.out, /^ask {15}claude {4}high · perm auto · A=… B=… {2}\(off\)$/m)
  assert.equal((await rig.cli('preset', 'add', 'ask')).err.trim(), 'laki: there\'s a profile ask already: laki preset set ask …')
  assert.match((await rig.cli('preset', 'set', 'ask', '--effort', 'huge')).err, /effort: low, medium/)
  assert.match((await rig.cli('preset', 'add', 'x', '--agent', 'command')).err, /needs --cmd/)
  assert.match((await rig.cli('preset', 'set', 'nope', '--model', 'm')).err, /no profile nope/)
  assert.equal((await rig.cli('preset', 'rm', 'ask')).out.trim(), 'removed ask')
  assert.ok(!(await rig.rpc('state')).presets.some((p: any) => p.name === 'ask'))
})

test('cli: new --fan, --issue, browser', async t => {
  const rig = await fresh(t)
  const proj = JSON.parse((await rig.cli('project', 'add', rig.repo, '--json')).out)
  let r = await rig.cli('new', proj.id, '--fan', 'claude,codex', '--name', 'race', 'make', 'it', 'fast')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /^race-claude .*\nrace-codex /)
  mkdirSync(join(rig.home, 'gh'), { recursive: true })
  writeFileSync(join(rig.home, 'gh', 'issue.json'), JSON.stringify({ number: 12, title: 'Dark mode', url: 'https://github.com/o/r/issues/12' }))
  r = await rig.cli('new', proj.id, '--issue', '12', '--preset', 'shell')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /^issue-12-dark-mode /)
  r = await rig.cli('browser', 'race-claude', 'text')
  assert.equal(r.code, 1)
  assert.match(r.err, /needs Laki's window/)
  rig.env.LAKI_WORKSPACE = 'race-codex' // in a tab: its workspace
  r = await rig.cli('browser', 'open', 'https://example.com')
  assert.match(r.err, /localhost only/)
  r = await rig.cli('browser', 'race-codex', 'nope')
  assert.match(r.err, /usage: laki browser/)
  // batch: a step a line on stdin; the first that fails stops it (exit 1), saying which; a line that's no op: none run
  r = await rig.cliIn('# a login\nopen https://example.com\nclick "button[type=submit]"\n', 'browser', 'batch')
  assert.equal(r.code, 1)
  assert.match(r.out, /^step 1 open failed: .*localhost only/)
  assert.doesNotMatch(r.out, /step 2/)
  r = await rig.cliIn('open /x\nfly away\n', 'browser', 'batch')
  assert.match(r.err, /step 2: fly is no op/)
})
