// Shell tabs: running until the prompt is back; the Terminals and Browsers projects.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { botCant, denyOf, waitKind } from '../src/shared/ask.ts'
import { shellAsk, shellKeys } from '../src/shared/shellAsk.ts'
import { skillTools, tools } from '../src/shared/tools.ts'
import { fresh, sleep, until } from './helpers.ts'

test('a shell tab running a command is running until its prompt is back', async t => {
  const rig = await fresh(t)
  const c = await rig.connect() // shells are checked only while someone looks
  t.after(() => c.ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const shell = await until(() => rig.tab(w.id, 'shell'), 'the shell tab')
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  assert.equal((await rig.tab(w.id, 'shell')).status, 'idle')
  await rig.rpc('input', { tab: shell.id, data: 'sleep 3\r' })
  await until(async () => (await rig.tab(w.id, 'shell')).status === 'running', 'running while sleep runs', 5000)
  await until(async () => (await rig.tab(w.id, 'shell')).status === 'idle', 'idle once it ends', 8000)

  // an agent typed there (node …/claude): its status off its screen, as an agent tab's; no spinner while it sits idle
  const bin = join(rig.home, 'agent')
  mkdirSync(bin)
  writeFileSync(
    join(bin, 'claude'),
    `#!/usr/bin/env node
const say = (s, ms) => setTimeout(() => process.stdout.write('\\x1b[2J\\x1b[H' + s), ms)
say('✻ Working… (esc to interrupt)\\r\\n', 0)
say('› 1. production\\r\\n  2. /admin', 5000)
say('\\x1b[?25lDo it?\\r\\n❯ 1. Yes\\r\\n  2. No\\r\\n', 10000)
setTimeout(() => {}, 60000)
`,
    { mode: 0o755 },
  )
  await rig.rpc('input', { tab: shell.id, data: `${join(bin, 'claude')}\r` })
  const sh = () => rig.tab(w.id, 'shell')
  await until(async () => (await sh()).runs === 'claude' && (await sh()).status === 'running', 'working', 5000)
  await until(async () => (await sh()).status === 'idle', 'idle: no spinner', 7000)
  assert.equal((await sh()).done, true, 'done: no one was looking')
  // a list typed into its prompt, the cursor on it: no menu (its real menus hide the cursor, as below)
  assert.match(await rig.screen(shell.id), /1\. production/)
  assert.equal((await sh()).status, 'idle')
  await until(async () => (await sh()).status === 'waiting', 'its menu', 8000)
  assert.deepEqual((await sh()).ask.options.map((o: any) => o.label), ['Yes', 'No'])
  await rig.rpc('input', { tab: shell.id, data: '\x03' })
  await until(async () => !(await sh()).runs && (await sh()).status === 'idle', 'the agent gone', 5000)
})

// R376: nobody looks (no window open, or the daemon's looks paused): what the last look saw stays in the view. laki_run
// looks again before it says no; a shell that marks its commands (OSC 133) is at its prompt the moment one ends
test('laki_run on a shell whose command ended while nobody looked: not refused; one still at work is, by its program', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const shell = await until(() => rig.tab(w.id, 'shell'), 'the shell tab')
  const run = tools(rig.rpc as never).concat(skillTools(rig.rpc as never)).find(x => x.name === 'laki_run')!.run
  const looked = async () => (await rig.rpc('state', { shells: true })).tabs.find((x: { id: string }) => x.id === shell.id).status
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  await rig.rpc('input', { tab: shell.id, data: 'sleep 2\r' })
  await until(async () => (await looked()) === 'running', 'seen at work')
  await assert.rejects(async () => run({ tab: shell.id, text: 'ls -secret-arg' }), /is running sleep: ask the user to stop it/)
  await sleep(2500)
  assert.equal((await rig.tab(w.id, 'shell')).status, 'running', 'the last look, old by now')
  await assert.rejects(async () => run({ tab: shell.id, text: 'ls' }), /only while Laki AI works/, 'past the check: on to its question')
  assert.equal((await rig.tab(w.id, 'shell')).status, 'idle')
  // marked: the end itself says so
  await rig.rpc('input', { tab: shell.id, data: "printf '\\033]133;A\\007$ \\033]133;B\\007make\\r\\n\\033]133;C\\007'; sleep 1.5; printf '\\033]133;D;0\\007'\r" })
  await until(async () => (await looked()) === 'running', 'at work again')
  await until(async () => (await rig.tab(w.id, 'shell')).status === 'idle', 'at its prompt, with no look', 5000)
})

test('U378: the lines that ask for a yes or no, or a password, and those that only look like it', () => {
  const asks = (l: string) => (a => a && (a.options.length ? shellKeys(a, 1).trim() : 'password'))(shellAsk(l))
  assert.deepEqual(['Publish 0.1.0? [y/N] ', 'Continue? [Y/n]', 'Go on (y/n)?', 'Delete it (yes/no): ', 'Ok to proceed? (y) '].map(asks), ['y', 'y', 'y', 'yes', 'y'])
  assert.equal(asks('Are you sure you want to continue connecting (yes/no/[fingerprint])? '), 'yes')
  assert.deepEqual(['Password:', '[sudo] password for demo: ', "Enter passphrase for key '/tmp/k': "].map(asks), ['password', 'password', 'password'])
  assert.deepEqual(['asked [y/N] and went on', 'Publish? [y/N] n', 'password: reset for 3 users', '$ ', '', 'press (x)'].map(asks), Array(6).fill(undefined))
  const a = shellAsk('Delete it (yes/no): ')!
  assert.equal(shellKeys(a, 2), 'no\r')
  assert.deepEqual([waitKind({ ask: a }), botCant({ ask: a }, true), denyOf(a)], ['ask', true, undefined], 'never a bot’s to answer, and no words with a no')
})

test('U378: a shell that asks [y/N] waits for you: Yes reaches it; a log line with [Y/n] in it, and a password, have no buttons', async t => {
  const rig = await fresh(t, { env: { LAKI_QUIET_MS: '600' } })
  const c = await rig.connect()
  t.after(() => c.ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const shell = await until(() => rig.tab(w.id, 'shell'), 'the shell tab')
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  const sh = () => rig.tab(w.id, 'shell')
  const told = () => c.events.filter((e: any) => e.ev === 'turn' && e.tab === shell.id && e.kind === 'waiting').map((e: any) => e.text)
  const script = join(rig.home, 'ask.sh')
  writeFileSync(script, `printf 'docs say [Y/n]\\n'; sleep 2; echo more; sleep 1
printf 'Publish? [y/N] '; read a; echo "got:$a"; sleep 1
printf 'Publish? [y/N] '; read a; echo "then:$a"
stty -echo; printf 'Password: '; read b; stty echo; echo; echo over
`)
  await rig.rpc('input', { tab: shell.id, data: `sh ${script}\r` })
  await until(async () => (await sh()).status === 'waiting', 'it waits', 12000)
  assert.deepEqual(told(), ['Publish? [y/N]'], 'the log line never did')
  assert.match(await rig.screen(shell.id), /docs say \[Y\/n\]\s+more/)
  const ask = (await sh()).ask
  assert.deepEqual([ask.question, ask.shell, ask.options.map((o: any) => o.label)], ['Publish? [y/N]', true, ['Yes', 'No']])
  await assert.rejects(rig.rpc('answer', { tab: shell.id, n: 2, label: 'No', say: 'rm it' }), /say goes with/)
  await assert.rejects(async () => tools(rig.rpc as never).concat(skillTools(rig.rpc as never)).find(x => x.name === 'laki_run')!.run({ tab: shell.id, text: 'ls' }), /asking the user something: only they answer it/)
  assert.deepEqual(await rig.rpc('answer', { tab: shell.id, n: 1, label: 'Yes' }), { picked: 'Yes' })
  await until(async () => (await rig.screen(shell.id)).includes('got:y'), 'its Yes')
  await until(async () => (await sh()).status === 'waiting', 'the same words again', 8000)
  await until(() => told().length === 2, 'told again')
  await rig.rpc('input', { tab: shell.id, data: 'n' }) // you began to type it yourself: no buttons
  await until(async () => (await sh()).status === 'running', 'yours to finish')
  await assert.rejects(rig.rpc('answer', { tab: shell.id, n: 1, label: 'Yes' }), /isn't asking anything now/)
  await rig.rpc('input', { tab: shell.id, data: '\r' })
  await until(async () => (await sh()).status === 'waiting' && /password/i.test((await sh()).ask?.question), 'the password', 8000)
  assert.deepEqual((await sh()).ask.options, [])
  await assert.rejects(rig.rpc('answer', { tab: shell.id, n: 1 }), /isn't asking anything with choices/)
  assert.match(await rig.screen(shell.id), /then:n/)
  await rig.rpc('input', { tab: shell.id, data: 'fake-secret\r' })
  await until(async () => (await sh()).status === 'idle', 'back at its prompt', 8000)
  // one that echoes nothing: its line stays up, answered: not asked again
  writeFileSync(script, "stty -echo; printf 'Deploy? [y/N] '; read a; sleep 6; stty echo; echo; echo \"sent:$a\"\n")
  await rig.rpc('input', { tab: shell.id, data: `sh ${script}\r` })
  await until(async () => (await sh()).ask?.question === 'Deploy? [y/N]', 'it waits', 8000)
  await rig.rpc('answer', { tab: shell.id, n: 1, label: 'Yes' })
  await until(async () => (await rig.screen(shell.id)).includes('sent:y'), 'its Yes', 12000)
  assert.equal(told().filter(x => /Deploy/.test(x)).length, 1)
  await until(async () => (await sh()).status === 'idle', 'back at its prompt', 8000)
  // one that takes a single key, then asks again: no Enter answers the next one for you
  writeFileSync(script, "read -p 'Build? [y/N] ' -n 1 -r; echo; read -p 'Delete? [Y/n] ' -n 1 -r; echo; echo \"deleted:[$REPLY]\"\n")
  await rig.rpc('input', { tab: shell.id, data: `bash ${script}\r` })
  await until(async () => (await sh()).ask?.question === 'Build? [y/N]', 'it waits', 8000)
  await rig.rpc('answer', { tab: shell.id, n: 1, label: 'Yes' })
  await until(async () => (await sh()).ask?.question === 'Delete? [Y/n]', 'the next one waits too', 8000)
  assert.doesNotMatch(await rig.screen(shell.id), /deleted:/)
  await rig.rpc('answer', { tab: shell.id, n: 2, label: 'No' })
  await until(async () => (await rig.screen(shell.id)).includes('deleted:[n]'), 'your No')
  await until(async () => (await sh()).status === 'idle', 'back at its prompt', 8000)
  await rig.rpc('input', { tab: shell.id, data: 'Publish? [y/N] ' }) // typed at the prompt: nobody asks
  await sleep(3500) // a tick (2 s) past its quiet
  assert.equal((await sh()).status, 'idle')
})

// a size sent right after a terminal starts: bash's readline reads the size and writes it back as it sets up, before
// its first prompt, so one set in between was lost (Session's begin holds it until the first output). The race on
// purpose: each new shell resized with no wait, to the other of two sizes (a new tab starts at the last size given)
test('a resize right after a shell starts reaches it: 50 shells, each resized at once and checked by stty size', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { presets: [{ name: 'tests', agent: 'command', cmd: 'exec cat' }] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'tests' })
  for (let i = 0; i < 50; i++) {
    const [cols, rows] = i % 2 ? [100, 40] : [90, 30]
    const sh = await rig.rpc('tabNew', { ws: ws.id })
    await rig.rpc('resize', { tab: sh.id, cols, rows })
    await rig.rpc('send', { target: sh.id, text: 'stty size' })
    const got = await until(async () => (await rig.screen(sh.id)).match(/^(\d+ \d+)\s*$/m)?.[1], `shell ${i}'s size`)
    assert.equal(got, `${rows} ${cols}`, `shell ${i}`)
    await rig.rpc('tabClose', { id: sh.id })
  }
})

test("a project's + › Terminal: a local workspace with a shell in the project's own folder, where it's put", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('quickNew', { kind: 'shells', project: p.id })
  const b = await rig.rpc('quickNew', { kind: 'shells', project: p.id, place: 'top' })
  assert.deepEqual([a.name, b.name, a.kind, a.path, a.project], ['terminal 1', 'terminal 2', 'local', p.path, p.id])
  assert.equal(b.term, true) // its menus close it, never a workspace's delete
  const v = await rig.rpc('state')
  assert.equal(v.tabs.filter((x: any) => x.workspace === b.id && x.kind === 'shell').length, 1)
  assert.equal(v.projects.some((x: any) => x.kind === 'shells'), false) // no Terminals project for it
  assert.equal(v.workspaces.find((w: any) => w.project === p.id).id, b.id) // placed first (a group's + gives its id)
  await assert.rejects(rig.rpc('quickNew', { kind: 'shells', project: 'nope' }), /no project nope/)
  // a terminal goes with its last tab (no empty row), the project's folder stays; a workspace's last tab leaves it
  const tabsOf = async (id: string) => (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === id)
  const two = await rig.rpc('tabNew', { ws: a.id, preset: 'shell' })
  await rig.rpc('tabClose', { id: two.id })
  assert.ok((await rig.rpc('state')).workspaces.some((w: any) => w.id === a.id), 'a tab left: it stays')
  await rig.rpc('tabClose', { id: (await tabsOf(a.id))[0].id })
  assert.equal((await rig.rpc('state')).workspaces.some((w: any) => w.id === a.id), false)
  assert.ok(existsSync(p.path))
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', local: true })
  for (const x of await until(() => tabsOf(ws.id).then(ts => ts.length && ts), 'its shell')) await rig.rpc('tabClose', { id: x.id })
  assert.ok((await rig.rpc('state')).workspaces.some((w: any) => w.id === ws.id), 'a workspace stays')
  await rig.rpc('wsRm', { id: ws.id })
  // `exit` in its last shell: the same
  await rig.rpc('send', { target: (await tabsOf(b.id))[0].id, text: 'exit' })
  await until(async () => !(await rig.rpc('state')).workspaces.some((w: any) => w.id === b.id), 'gone with its exit')
  for (let i = 0; i < 2; i++) await rig.rpc('quickNew', { kind: 'shells', project: p.id })
  // one made before the mark: marked as the daemon starts, by its name and its shells
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  for (const w of st.workspaces) delete w.term
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  assert.deepEqual((await rig.rpc('state')).workspaces.filter((w: any) => w.project === p.id).map((w: any) => w.term), [true, true])
})

test('Terminals and Browsers: a project each in the home folder, a workspace per terminal or page', async t => {
  const rig = await fresh(t)
  const [a, b] = await Promise.all([rig.rpc('quickNew', { kind: 'shells' }), rig.rpc('quickNew', { kind: 'shells' })]) // at once: one after the other
  const web = await rig.rpc('quickNew', { kind: 'browsers', url: 'https://example.com/' })
  await assert.rejects(rig.rpc('quickNew', { kind: 'browsers', url: 'file:///etc/passwd' }), /http\(s\) only/)
  await assert.rejects(rig.rpc('quickNew', { kind: 'nope' }), /shells or browsers/)
  const v = await rig.rpc('state')
  const shells = v.projects.find((p: any) => p.kind === 'shells')
  assert.deepEqual([shells.name, shells.path, shells.git], ['Terminals', rig.home, false])
  assert.deepEqual([a.name, b.name, a.kind, a.path, a.project, b.project], ['terminal 1', 'terminal 2', 'local', rig.home, shells.id, shells.id])
  assert.equal(v.tabs.filter((x: any) => x.workspace === a.id && x.kind === 'shell').length, 1)
  assert.deepEqual([web.name, web.browser, v.tabs.some((x: any) => x.workspace === web.id)], ['example.com', 'https://example.com/', false]) // the site, until its title
  assert.deepEqual([a.term, web.term], [true, undefined])
  assert.equal((await rig.rpc('quickNew', { kind: 'browsers' })).name, 'browser 1')
  await rig.rpc('wsSet', { id: web.id, browser: 'https://example.org/a', name: 'Example' })
  await assert.rejects(rig.rpc('wsSet', { id: web.id, browser: 'javascript:alert(1)' }), /http\(s\) page/)
  await assert.rejects(rig.rpc('wsSet', { id: a.id, browser: 'https://example.com/' }), /Browsers workspace/)
  await assert.rejects(rig.rpc('tabNew', { ws: web.id }), /a browser page: it has no tabs/)
  const w = (await rig.rpc('state')).workspaces.find((x: any) => x.id === web.id)
  assert.deepEqual([w.browser, w.name], ['https://example.org/a', 'Example'])
  assert.deepEqual((await rig.rpc('files', { ws: a.id })).files, []) // the home folder isn't walked
  // agents see which projects are Terminals and Browsers (the skill tells them to keep out)
  const ls = JSON.parse((await rig.cli('ls', '--json')).out)
  assert.deepEqual(ls.projects.map((p: any) => p.kind).sort(), ['browsers', 'shells'])
  // the home folder added as a project of its own isn't Terminals
  const home = await rig.rpc('projectAdd', { path: rig.home })
  assert.notEqual(home.id, shells.id)
  // a Shells project from 0.7 is Terminals after a restart; one you named stays
  await rig.rpc('projectSet', { id: shells.id, name: 'Shells' })
  await rig.rpc('projectSet', { id: (v.projects.find((p: any) => p.kind === 'browsers')).id, name: 'Shells' })
  await rig.stop()
  await rig.start()
  const names = (await rig.rpc('state')).projects.map((p: any) => `${p.kind}:${p.name}`).sort()
  assert.deepEqual(names.filter((x: string) => !x.startsWith('undefined')), ['browsers:Shells', 'shells:Terminals'])
})

test("a new shell beside a shell tab starts in that shell's folder; its folder noted every minute (a crash's restart opens it there)", async t => {
  const rig = await fresh(t, { env: { LAKI_SHELL_CWDS_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const shell = await until(() => rig.tab(w.id, 'shell'), 'the shell tab')
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  const sub = join(w.path, 'deep')
  mkdirSync(sub)
  await rig.rpc('input', { tab: shell.id, data: 'cd deep\r' })
  await until(async () => (await rig.screen(shell.id)).split('$').length > 2, 'cd done')
  // a relative path ⌘-clicked there (tabPath): from the shell's folder, then up (git's, from the repo's root); none: not there
  writeFileSync(join(sub, 'in.txt'), 'x')
  const at = async (path: string) => (r => r.path && realpathSync(r.path))(await rig.rpc('tabPath', { tab: shell.id, path }))
  assert.equal(await at('in.txt'), realpathSync(join(sub, 'in.txt')))
  assert.equal(await at('deep/in.txt'), realpathSync(join(sub, 'in.txt')))
  assert.equal(await at('nope.txt'), undefined)
  // shells.ts' shellCwds: the shell's folder in state.json as it moves (restoreNow's cwd after a crash)
  const noted = () => (JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).tabs as { id: string; again?: { cwd?: string } }[]).find(x => x.id === shell.id)?.again?.cwd
  await until(() => noted()?.endsWith('/deep'), 'its folder noted')
  const t2 = await rig.rpc('tabNew', { ws: w.id, cwdOf: shell.id })
  await until(async () => (await rig.screen(t2.id)).includes('$'), 'the new prompt')
  await rig.rpc('input', { tab: t2.id, data: 'pwd\r' })
  await until(async () => (await rig.screen(t2.id)).includes('/deep'), 'pwd in deep')
  // no such shell tab: the workspace's folder, as before
  const t3 = await rig.rpc('tabNew', { ws: w.id, cwdOf: 'nope' })
  await until(async () => (await rig.screen(t3.id)).includes('$'), 'its prompt')
  await rig.rpc('input', { tab: t3.id, data: 'pwd\r' })
  await until(async () => (await rig.screen(t3.id)).split('$').length > 2, 'pwd done')
  assert.equal((await rig.screen(t3.id)).includes('/deep'), false)
})

// shellCwds for a power cut: the daemon and the pty host gone at once (SIGKILL), nothing kept as they stop; the last
// minute's pass knew the shell's folder and what ran in front: it's back there, the command typed, not run
test("a crash and a dead pty host: a shell comes back in its folder with what ran in it typed (not run); back at the prompt, the command goes", async t => {
  const rig = await fresh(t, { env: { LAKI_SHELL_CWDS_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const shell = await until(() => rig.tab(w.id, 'shell'), 'the shell tab')
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  mkdirSync(join(w.path, 'deep'))
  const kept = () => (JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).tabs as { id: string; again?: { cwd?: string; cmd?: string; run?: boolean } }[]).find(x => x.id === shell.id)?.again
  // back at the prompt after a program: its cmd goes, the folder stays
  await rig.rpc('input', { tab: shell.id, data: 'cd deep && sleep 2\r' })
  await until(() => kept()?.cmd === 'sleep 2', 'sleep 2 noted')
  await until(() => kept() && !kept()!.cmd && kept()!.cwd?.endsWith('/deep'), 'its cmd gone once it ended')
  await rig.rpc('input', { tab: shell.id, data: 'sleep 300\r' })
  await until(() => kept()?.cmd === 'sleep 300', 'sleep 300 noted')
  assert.equal(kept()!.run, undefined, 'typed, never run on its own')
  const host = Number(/## Pty host\n[^\n]*pid (\d+)/.exec(await rig.rpc('diagnostics'))?.[1])
  assert.ok(host > 0, 'the pty host runs')
  const daemon = rig.info().pid
  process.kill(daemon, 'SIGKILL')
  process.kill(host, 'SIGKILL')
  const gone = (pid: number) => { try { return process.kill(pid, 0), false } catch { return true } }
  await until(() => gone(daemon) && gone(host), 'both gone')
  await rig.start()
  await until(async () => (s => s.includes('this was running here') && /\$ sleep 300\s*$/.test(s.trimEnd() + ' '))(await rig.screen(shell.id)), 'sleep 300 typed back')
  // not run: ^U clears the line, pwd runs at once, in deep
  await rig.rpc('input', { tab: shell.id, data: '\x15pwd\r' })
  await until(async () => (await rig.screen(shell.id)).trimEnd().split('\n').some(l => l.endsWith('/deep')), 'pwd in deep, nothing running')
})

test('an archived project: out of the view with its workspaces, its shells closed, no new workspace in it; back as it was', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const shell = await until(() => rig.tab(w.id, 'shell'), 'the shell tab')
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  await rig.rpc('projectArchive', { project: p.id })
  const v = await rig.rpc('state')
  assert.ok(!v.projects.some((x: { id: string }) => x.id === p.id))
  assert.ok(!v.workspaces.some((x: { id: string }) => x.id === w.id))
  assert.deepEqual(v.archivedProjects.map((x: { id: string; workspaces: number }) => [x.id, x.workspaces]), [[p.id, 1]])
  await assert.rejects(rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'more' }), /is archived: bring it back first/)
  // back: the project and its workspace again (the shell ended with the archive)
  await rig.rpc('projectArchive', { project: p.id, on: false })
  const back = await rig.rpc('state')
  assert.ok(back.projects.some((x: { id: string }) => x.id === p.id))
  assert.ok(back.workspaces.some((x: { id: string }) => x.id === w.id))
  assert.equal(back.archivedProjects, undefined)
  await until(async () => !(await rig.tab(w.id, 'shell')), 'its shell closed by the archive')
  // its folder added again (a drop on the window or the Dock icon): back from the archive too
  await rig.rpc('projectArchive', { project: p.id })
  assert.equal((await rig.rpc('projectAdd', { path: rig.repo })).id, p.id)
  assert.ok((await rig.rpc('state')).projects.some((x: { id: string }) => x.id === p.id))
})

// ⇧⌘T: a tab you closed comes back in its workspace (tabReopen), its chat resumed; kept in state.json, 10 at most
test('a closed tab reopens: claude and codex resumed, a gone chat starts anew, a shell in its folder; 10 kept, archive clears; an agent only in its own workspace, only what it could start', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const wsOf = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  const argsOf = (tab: string) => until(() => rig.fakeLog().find((l: any) => l.tab === tab)?.args, 'its start') as Promise<string[]>
  const transcript = (path: string) => (mkdirSync(join(path, '..'), { recursive: true }), writeFileSync(path, ''))
  // claude: its chat id (a turn ran), its transcript there: --resume
  const cw = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'first task', name: 'cl' })
  const c = await until(async () => (x => x?.resumeId && x)(await rig.tab(cw.id)), 'its chat id')
  transcript(join(rig.home, '.claude', 'projects', 'x', `${c.resumeId}.jsonl`))
  await rig.rpc('tabClose', { id: c.id })
  assert.deepEqual([(await wsOf(cw.id)).closed.length, (await wsOf(cw.id)).closed[0].resumeId], [1, c.resumeId])
  const c2 = await rig.rpc('tabReopen', { ws: cw.id })
  assert.deepEqual([c2.name, c2.fresh], [c.name, undefined])
  const a2 = await argsOf(c2.id)
  assert.equal(a2[a2.indexOf('--resume') + 1], c.resumeId)
  assert.equal((await wsOf(cw.id)).closed, undefined, 'taken off the list')
  // its chat gone: a new one, and the app is told (fresh)
  rmSync(join(rig.home, '.claude', 'projects'), { recursive: true })
  await rig.rpc('tabClose', { id: c2.id })
  const c3 = await rig.rpc('tabReopen', { ws: cw.id })
  assert.equal(c3.fresh, true)
  assert.ok(!(await argsOf(c3.id)).includes('--resume'))
  // codex: resume <thread>
  const xw = await rig.rpc('wsNew', { project: p.id, preset: 'codex', name: 'cx' })
  const x = await rig.tab(xw.id)
  await until(async () => (await rig.screen(x.id)).includes('fake codex'), 'codex up')
  await rig.rpc('send', { target: xw.id, text: 'hello codex' })
  const xr = (await until(async () => (await rig.tab(xw.id)).resumeId, 'its thread')) as string
  transcript(join(rig.home, '.codex', 'sessions', '2026', '11', '06', `rollout-1-${xr}.jsonl`))
  await rig.rpc('tabClose', { id: x.id })
  const x2 = await rig.rpc('tabReopen', { ws: xw.id })
  const xa = await argsOf(x2.id)
  assert.equal(xa[xa.indexOf('resume') + 1], xr)
  // a shell: back in the folder it was in
  const sh = await rig.rpc('tabNew', { ws: xw.id })
  await until(async () => (await rig.screen(sh.id)).includes('$'), 'its prompt')
  mkdirSync(join(xw.path, 'deep'))
  await rig.rpc('input', { tab: sh.id, data: 'cd deep\r' })
  await until(async () => (await rig.screen(sh.id)).split('$').length > 2, 'cd done')
  await rig.rpc('tabClose', { id: sh.id })
  assert.match((await wsOf(xw.id)).closed[0].cwd, /\/deep$/)
  const sh2 = await rig.rpc('tabReopen', { ws: xw.id })
  await until(async () => (await rig.screen(sh2.id)).includes('$'), 'the new prompt')
  await rig.rpc('input', { tab: sh2.id, data: 'pwd\r' })
  await until(async () => (await rig.screen(sh2.id)).includes('/deep'), 'pwd in deep')
  // an agent of another workspace can't; its own can, but not one it couldn't start itself: bypass permissions, a command
  await assert.rejects(rig.rpc('tabReopen', { ws: xw.id, from: { ws: cw.id, tab: c3.id } }), /in its own workspace only/)
  const by = { ws: xw.id, tab: x2.id }
  await rig.rpc('tabClose', { id: (await rig.rpc('tabNew', { ws: xw.id, preset: 'claude', perm: 'bypassPermissions', name: 'yolo' })).id })
  await assert.rejects(rig.rpc('tabReopen', { ws: xw.id, from: by }), /never asks/)
  await rig.rpc('tabClose', { id: (await rig.rpc('tabNew', { ws: xw.id, cmd: 'sleep 60', name: 'own' })).id })
  await assert.rejects(rig.rpc('tabReopen', { ws: xw.id, from: by }), /a command of its own/)
  await rig.rpc('presetSave', { name: 'boxed', add: true, set: { agent: 'claude', sandbox: true } })
  await rig.rpc('tabClose', { id: (await rig.rpc('tabNew', { ws: xw.id, preset: 'boxed', sandbox: false, name: 'open' })).id })
  await assert.rejects(rig.rpc('tabReopen', { ws: xw.id, from: by }), /outside its profile's sandbox/)
  assert.deepEqual((await wsOf(xw.id)).closed.map((c: any) => c.name).slice(0, 3), ['open', 'own', 'yolo'], 'kept for you')
  assert.equal((await rig.rpc('tabReopen', { ws: xw.id, index: 2 })).name, 'yolo') // yours
  // 10 at most, the newest first; an archive clears them
  for (let i = 0; i < 12; i++) await rig.rpc('tabClose', { id: (await rig.rpc('tabNew', { ws: xw.id, name: `s${i}` })).id })
  assert.deepEqual((await wsOf(xw.id)).closed.map((c: any) => c.name).slice(0, 2), ['s11', 's10'])
  assert.equal((await wsOf(xw.id)).closed.length, 10)
  await rig.rpc('wsArchive', { id: xw.id })
  assert.equal((await wsOf(xw.id)).closed, undefined)
})

test("several lines typed and not run (the Reader's Run) wait for a new terminal's bracketed paste: one paste, its lines kept", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  // a program that turns bracketed paste on half a second in, as a shell does with its first prompt
  const tab = await rig.rpc('tabNew', { ws: w.id, preset: 'custom', cmd: `sh -c "sleep 0.5; printf '\\033[?2004h'; exec cat -v"` })
  await rig.rpc('send', { target: tab.id, text: 'npm i\nnpm test', enter: false })
  const out = (await until(async () => ((s: string) => (s.includes('201~') ? s : null))(await rig.screen(tab.id)), 'the paste')) as string
  assert.match(out, /\^\[\[200~npm i\n[\s\S]*npm test\^\[\[201~/)
  // one line goes at once: nothing to keep apart
  const one = await rig.rpc('tabNew', { ws: w.id, preset: 'custom', cmd: 'cat' })
  await rig.rpc('send', { target: one.id, text: 'echo hi', enter: false })
  await until(async () => (await rig.screen(one.id)).includes('echo hi'), 'typed', 1500)
})

// Settings › Terminal › Shell: a picked shell (its full path, checked) for shell tabs, with $SHELL its own and what's
// typed into it quoted its way; agents keep the login shell; one gone since starts the login shell, said in the log;
// the user's alone (agents, remote access)
test('Shell: shell tabs start the picked one, checked; agents keep the login shell; one gone gives the login shell, logged', async t => {
  const rig = await fresh(t)
  const dir = join(rig.home, 'shells')
  mkdirSync(dir)
  const fish = join(dir, 'fish')
  writeFileSync(fish, '#!/bin/sh\necho "picked-shell $1 SHELL=$SHELL"\nexec /bin/sh\n', { mode: 0o755 })
  writeFileSync(join(dir, 'tcsh'), '#!/bin/sh\nexec /bin/sh\n', { mode: 0o755 })
  writeFileSync(join(dir, 'zsh'), 'not a program\n', { mode: 0o644 })
  for (const [v, why] of [['fish', /its full path/], [join(dir, 'tcsh'), /Laki starts sh, bash, zsh/], [join(dir, 'zsh'), /isn't a program on this Mac/], [join(dir, 'nu'), /isn't a program/]] as const) {
    await assert.rejects(rig.rpc('settingsSet', { termShell: v }), why, v)
    await assert.rejects(rig.rpc('termShells', { check: v }), why, v)
  }
  assert.equal((await rig.rpc('termShells', { check: fish })).ok, fish)
  const listed = await rig.rpc('termShells', {})
  assert.ok(listed.login && !listed.shells.includes(listed.login) && listed.shells.every((x: string) => x.startsWith('/')), 'the login shell, then the others')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const before = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'before' })
  const old = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === before.id), 'a shell on the login one')
  await rig.rpc('settingsSet', { termShell: fish })
  // one started before the change keeps its own shell's quoting (POSIX here), not the picked one's
  await rig.rpc('tabSet', { id: old.id, name: "it's" })
  await rig.rpc('send', { target: old.id, text: 'echo {{tab}}', vars: true })
  await until(async () => (await rig.screen(`${before.id}/${old.id}`)).includes("echo 'it'\\''s'"), 'POSIX quoting in the older tab')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const sh = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === ws.id), 'its shell')
  const target = `${ws.id}/${sh.id}`
  await until(async () => (await rig.screen(target)).includes(`picked-shell -l SHELL=${fish}`), 'the picked shell, as a login shell, $SHELL its own')
  // what Laki types into it is quoted as fish reads it
  await rig.rpc('tabSet', { id: sh.id, name: "it's" })
  await rig.rpc('send', { target: sh.id, text: 'echo {{tab}}', vars: true })
  await until(async () => (await rig.screen(target)).includes("echo 'it\\'s'"), "fish's quoting")
  // an agent keeps the login shell
  const ag = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await until(async () => (await rig.screen(`${ws.id}/${ag.id}`)).includes('> '), 'the agent up')
  assert.doesNotMatch(await rig.screen(`${ws.id}/${ag.id}`), /picked-shell/)
  // the user's alone: an agent and remote access can't change it (sent back as it is: fine)
  await assert.rejects(rig.rpc('settingsSet', { termShell: '/bin/sh', from: { ws: ws.id, tab: ag.id } }), /an agent can't change that setting/)
  await rig.rpc('settingsSet', { termShell: fish, from: { ws: ws.id, tab: ag.id } })
  // gone since: the login shell, and the workspace's log says why; the setting stays (Settings saves it back as it is)
  rmSync(fish)
  await rig.rpc('settingsSet', { termShell: fish })
  const two = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })
  await until(async () => (await rig.screen(`${ws.id}/${two.id}`)).length > 0, 'the second shell')
  assert.doesNotMatch(await rig.screen(`${ws.id}/${two.id}`), /picked-shell/)
  const app = await rig.connect()
  t.after(() => app.ws.close())
  const said = await until(() => app.events.find((e: any) => e.ev === 'notice' && e.title === 'Your shell is gone'), 'its notice, once')
  assert.match(said.text, /fish isn't there: shell tabs start your login shell/)
  assert.equal((await rig.rpc('state')).settings.termShell, fish)
  // '' is the login shell again (Settings' pick: undefined never reaches the daemon)
  await rig.rpc('settingsSet', { termShell: '' })
  assert.equal((await rig.rpc('state')).settings.termShell, undefined)
})

// Bots › Terminal: one a bot, in its folder; the same one till its shell ends; its folder kept when it's closed, the
// terminal gone with its bot
test("a bot's own terminal: one a bot, in its folder, the same after a restart; closed, its folder stays; gone with its bot", async t => {
  const rig = await fresh(t)
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' }).catch(() => {})
  await rig.rpc('settingsSet', { bots: true })
  const b = await rig.rpc('botAdd', { name: 'Keeper' })
  const home = join(rig.data, 'bots', b.id)
  const [one, same] = await Promise.all([rig.rpc('quickNew', { kind: 'shells', project: `bot:${b.id}` }), rig.rpc('quickNew', { kind: 'shells', project: `bot:${b.id}` })])
  assert.deepEqual([one.id, one.name, one.path, one.term, one.botTerm], [same.id, 'Keeper', home, true, b.id])
  const tabs = async () => (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === one.id)
  const [tab] = await tabs()
  assert.equal((await tabs()).length, 1)
  await rig.rpc('input', { tab: tab.id, data: 'pwd > where.txt\r' })
  await until(() => existsSync(join(home, 'where.txt')), 'its shell in the bot folder')
  assert.equal(realpathSync(readFileSync(join(home, 'where.txt'), 'utf8').trim()), realpathSync(home))
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('quickNew', { kind: 'shells', project: `bot:${b.id}` })).path, home)
  await assert.rejects(rig.rpc('quickNew', { kind: 'shells', project: 'bot:nope' }), /no project bot:nope/)
  await assert.rejects(rig.rpc('quickNew', { kind: 'browsers', project: `bot:${b.id}` }), /no project/)
  // closed: its folder stays, the next one is a new shell there
  const ws = (await rig.rpc('state')).workspaces.find((w: any) => w.botTerm === b.id)
  await rig.rpc('wsRm', { id: ws.id })
  assert.ok(existsSync(join(home, 'where.txt')))
  await rig.rpc('quickNew', { kind: 'shells', project: `bot:${b.id}` })
  assert.equal((await rig.rpc('state')).workspaces.filter((w: any) => w.botTerm === b.id).length, 1)
  await rig.rpc('botRm', { id: b.id })
  await until(async () => !(await rig.rpc('state')).workspaces.some((w: any) => w.botTerm), 'its terminal gone with it')
})
