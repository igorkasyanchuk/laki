// A daemon that starts again: one at a time, agents resumed, shells brought back, archive and restore, a broken state.json;
// a test's daemon gone with its test process.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { get } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { INSTALL, notInstalled, tabAgent } from '../src/shared/install.ts'
import { API, LABS } from '../src/shared/types.ts'
import { connect, fresh, running, sleep, until } from './helpers.ts'

test('single instance: a second daemon exits', async t => {
  const rig = await fresh(t)
  const pid = JSON.parse(readFileSync(join(rig.data, 'daemon.json'), 'utf8')).pid
  const r = await rig.cli('daemon')
  assert.match(r.out, /already running/)
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'daemon.json'), 'utf8')).pid, pid)
  assert.equal((await rig.rpc('state')).api, API) // or the app offers to restart it
})

test('a blocked event loop: one line in the log with how long and the API method that held it', async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_BUSY: 'cliState', LAKI_LOOP_REPORT_MS: '400' } }) // the loop's report every 0.4 s, not 2
  await rig.rpc('cliState') // 3 s of a busy loop inside the call
  await until(() => /the event loop was blocked for [2-9]\.\d s \(API methods running then: [^)]*cliState/.test(rig.out), "the blocked loop's line").catch(e => {
    throw new Error(`${e.message}; the log then: ${rig.out.slice(-600)}`) // as it was at the timeout, not as the wait began
  })
  await rig.rpc('cliState')
  await sleep(900) // past main.ts' next report, which would say it again
  assert.equal(rig.out.match(/the event loop was blocked/g)?.length, 1, 'once a minute at most')
})

test('a daemon stopped a while (SIGSTOP, as a Mac asleep): no blocked-loop line, it burned no CPU', async t => {
  const rig = await fresh(t, { env: { LAKI_LOOP_REPORT_MS: '400' } })
  const { pid } = rig.info()
  process.kill(pid, 'SIGSTOP') // the rig's own daemon, never another
  await sleep(3000) // past the 2 s a block needs
  process.kill(pid, 'SIGCONT')
  assert.equal(await rig.rpc('ping'), 'pong')
  await sleep(900) // past main.ts' next two reports
  assert.doesNotMatch(rig.out, /the event loop was blocked/)
})

test("a test's daemon goes with its test process (LAKI_TEST_PARENT): a run killed midway leaves none behind", async t => {
  const rig = await fresh(t)
  await rig.stop()
  const parent = spawn('sleep', ['60']) // stands in for the test process
  const daemon = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/daemon/main.ts', import.meta.url))], {
    env: { ...rig.env, LAKI_TEST_PARENT: String(parent.pid), LAKI_PARENT_MS: '200' }, // its parent looked at every 0.2 s, not 2
    stdio: 'ignore',
  })
  t.after(() => (parent.kill(), daemon.kill()))
  await until(() => rig.rpc('ping').then(r => r === 'pong'), 'the daemon up')
  await sleep(700) // a check or more (every 0.2 s here) while its parent lives
  assert.ok(running(daemon.pid!), 'stays while its parent runs')
  parent.kill()
  await until(() => !running(daemon.pid!), 'gone with its parent')
  assert.ok(!existsSync(join(rig.data, 'daemon.json')), 'shut down, not killed: its daemon.json removed')
})

// its stdout and stderr pipes' reader gone (the test process killed, `laki serve | head`): its log lines are dropped,
// not an EPIPE that's uncaught, logged and fails again (a loop at 100% CPU, the parent's check starved: it never ended)
test("a daemon whose log's reader is gone still answers and ends with its parent", async t => {
  const rig = await fresh(t)
  await rig.stop()
  const parent = spawn('sleep', ['60'])
  const daemon = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/daemon/main.ts', import.meta.url))], {
    env: { ...rig.env, LAKI_TEST_PARENT: String(parent.pid), LAKI_PARENT_MS: '200' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  t.after(() => (parent.kill(), daemon.kill('SIGKILL')))
  await until(() => rig.rpc('ping').then(r => r === 'pong'), 'the daemon up')
  daemon.stdout!.destroy()
  daemon.stderr!.destroy()
  // a WebSocket from another Origin, refused, and logged once per Origin (fetch won't send an upgrade: node:http does)
  const refused = (origin: string) =>
    new Promise<void>(ok => get({ port: rig.info().port, host: '127.0.0.1', path: '/ws', headers: { connection: 'Upgrade', upgrade: 'websocket', origin } }).on('error', () => ok()).on('response', r => (r.resume(), ok())).on('upgrade', (_, so) => (so.destroy(), ok())))
  for (let i = 0; i < 3; i++) await refused(`https://x${i}.example`)
  assert.equal(await rig.rpc('ping'), 'pong')
  parent.kill()
  await until(() => !running(daemon.pid!), 'gone with its parent', 10000)
})

test('resume after a daemon restart: agents get --resume <id>, shells start fresh', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'remember me' })
  await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  await rig.rpc('tabNew', { ws: ws.id })
  const tab = await until(async () => {
    const t = await rig.tab(ws.id, 'claude')
    return t.resumeId && t
  }, 'session id')
  const codex = await rig.tab(ws.id, 'codex')
  await rig.rpc('send', { target: codex.id, text: 'hi' })
  const thread = (await until(async () => (await rig.tab(ws.id, 'codex')).resumeId, 'thread id')) as string
  await rig.stop()
  await rig.start()
  await until(() => rig.fakeLog().filter(l => l.bin === 'claude').length === 2, 'claude restarted')
  const again = rig.fakeLog().filter(l => l.bin === 'claude')[1]
  assert.deepEqual(again.args.slice(4, 6), ['--resume', tab.resumeId]) // then the note about Laki
  await until(() => rig.fakeLog().filter(l => l.bin === 'codex').length === 2, 'codex restarted')
  const cx = rig.fakeLog().filter(l => l.bin === 'codex')[1]
  assert.deepEqual(cx.args.slice(0, 2), ['resume', thread])
  const v = await rig.rpc('state')
  assert.deepEqual(v.tabs.map((t: any) => [t.name, t.status === 'exited']), [['claude', false], ['codex', false], ['shell', false]])
})

test("agents that didn't resume after a restart: one notice naming them, each a Needs you card with why; Retry starts them again", async t => {
  const rig = await fresh(t, { env: { LAKI_RESUME_WATCH: '1500' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'api-fix' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'codex', name: 'docs' })
  const ok = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fine' })
  const claude = await until(async () => (t => t.resumeId && t)(await rig.tab(a.id)), 'session id')
  await until(async () => (await rig.tab(ok.id)).resumeId, 'its session id')
  await rig.tab(b.id)
  await rig.stop()
  // a chat the agent no longer has (it exits 1), and a folder gone meanwhile (its start throws)
  const s = JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8'))
  s.tabs.find((x: { id: string }) => x.id === claude.id).resumeId = 'gone-1'
  writeFileSync(join(rig.data, 'state.json'), JSON.stringify(s))
  renameSync(b.path, `${b.path}.away`)
  await rig.start()
  const w = await connect(rig)
  const n = (await until(() => w.events.find(e => e.ev === 'notice' && /didn't resume/.test(e.title)), 'the notice', 15000)) as { id: string; title: string; text: string; choices: string[] }
  assert.equal(n.title, "2 agents didn't resume")
  assert.match(n.text, /api-fix, docs|docs, api-fix/)
  assert.deepEqual(n.choices, ['Retry', 'Details'])
  assert.equal(w.events.filter(e => e.ev === 'notice').length, 1) // one, quiet till then
  const tabs = (await rig.rpc('state')).tabs as { workspace: string; failed?: string }[]
  assert.match(tabs.find(x => x.workspace === a.id)!.failed!, /Didn't resume after the restart: ended with code 1/)
  assert.match(tabs.find(x => x.workspace === b.id)!.failed!, /is gone/)
  assert.equal(tabs.find(x => x.workspace === ok.id)!.failed, undefined)
  // Retry: its folder back, it starts (resumed) and its card goes
  renameSync(`${b.path}.away`, b.path)
  const runs = rig.fakeLog().filter(l => l.bin === 'codex').length
  await w.call('alertAnswer', { id: n.id, choice: 'Retry' })
  await until(() => rig.fakeLog().filter(l => l.bin === 'codex').length === runs + 1, 'codex started again')
  await until(async () => !((await rig.rpc('state')).tabs as { workspace: string; failed?: string }[]).find(x => x.workspace === b.id)!.failed, 'its card gone')
})

test("a restart's tabs start in turn: the rest wait as asleep, a look, a message or a shown workspace starts one now", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const wss = []
  for (const name of ['one', 'two', 'three']) wss.push(await rig.rpc('wsNew', { project: p.id, name, preset: 'claude', prompt: `hi ${name}` }))
  const ids = []
  for (const ws of wss) ids.push((await until(async () => (t => t?.resumeId && t)(await rig.tab(ws.id, 'claude')), 'session id')).id)
  await rig.stop()
  rig.env.LAKI_RESTORE_GAP = '60000' // the first now, the next a minute later: past this test
  await rig.start()
  const claudes = () => rig.fakeLog().filter(l => l.bin === 'claude').length
  const asleep = async () => (await rig.rpc('state')).tabs.filter((x: any) => x.asleep && x.queued).map((x: any) => x.id) // queued: its tooltip says so
  await until(() => claudes() === 4, 'the oldest resumed')
  assert.deepEqual(await asleep(), [ids[1], ids[2]]) // live (not exited), waiting their turn
  await rig.rpc('tabWake', { tab: ids[2] }) // a look
  await until(() => claudes() === 5, 'the one looked at')
  assert.deepEqual(await asleep(), [ids[1]])
  const app = await rig.connect()
  await app.call('view', { tab: null, ws: wss[1].id, focused: true }) // a window shows its workspace
  await until(async () => claudes() === 6 && (await asleep()).length === 0, 'the shown workspace')
  await sleep(500)
  assert.equal(claudes(), 6, 'each once')
})

test("a restart leaves agents unused past sleepAfter asleep, not queued, until something wants them", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const wss = []
  for (const name of ['old', 'new']) wss.push(await rig.rpc('wsNew', { project: p.id, name, preset: 'claude', prompt: `hi ${name}` }))
  const ids: string[] = []
  for (const ws of wss) ids.push((await until(async () => (t => t?.resumeId && t)(await rig.tab(ws.id, 'claude')), 'session id')).id)
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  const old = st.tabs.find((x: any) => x.id === ids[0])
  assert.ok(Date.now() - old.usedAt < 60_000, 'its turns kept usedAt')
  old.usedAt = Date.now() - 9 * 3600_000 // past the default 8 hours
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  const claudes = () => rig.fakeLog().filter(l => l.bin === 'claude').length
  await until(() => claudes() === 3, 'the one used lately resumed')
  await sleep(500)
  assert.equal(claudes(), 3, 'the old one waits')
  const tab = (await rig.rpc('state')).tabs.find((x: any) => x.id === ids[0])
  assert.equal(tab.asleep, true)
  assert.equal(tab.queued, undefined, 'its tooltip: asleep, not waiting its turn')
  await rig.rpc('tabWake', { tab: ids[0] }) // a look
  await until(() => claudes() === 4, 'resumed as it was wanted')
  assert.deepEqual(rig.fakeLog().filter(l => l.bin === 'claude')[3].args.slice(4, 6), ['--resume', old.resumeId])
})

test('Check for updates saved off before 0.33 is on again, once: off after that stays off', async t => {
  const rig = await fresh(t)
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  st.settings = { ...st.settings, updateCheck: false }
  delete st.updatesOn
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  assert.equal((await rig.rpc('state')).settings.updateCheck, undefined, 'on: unset')
  await rig.rpc('settingsSet', { updateCheck: false })
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('state')).settings.updateCheck, false, 'your off now stays')
})

test('shells come back after a daemon restart: their folder, an agent resumed, a command typed back, a Run tab again', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { run: 'sleep 300' } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  mkdirSync(join(ws.path, 'sub'))
  const agent = await until(() => rig.tab(ws.id, 'shell'), 'a shell')
  const cmd = await rig.rpc('tabNew', { ws: ws.id })
  const idle = await rig.rpc('tabNew', { ws: ws.id })
  await rig.rpc('run', { ws: ws.id, anyway: true })
  for (const s of [agent, cmd, idle]) await until(async () => (await rig.screen(s.id)).includes('$'), 'a prompt')
  // claude typed in a shell: it keeps its chat id in ~/.claude/sessions/<pid>.json
  const bin = join(rig.home, 'agent')
  mkdirSync(bin)
  writeFileSync(join(bin, 'claude'), `#!/usr/bin/env node
const fs = require('fs'), dir = process.env.HOME + '/.claude/sessions'
fs.mkdirSync(dir, { recursive: true })
fs.writeFileSync(dir + '/' + process.pid + '.json', JSON.stringify({ pid: process.pid, sessionId: 'chat-in-a-shell' }))
setTimeout(() => {}, 300000)
`, { mode: 0o755 })
  await rig.rpc('input', { tab: agent.id, data: `cd sub && ${join(bin, 'claude')}\r` })
  writeFileSync(join(bin, 'serve'), "#!/usr/bin/env node\nconsole.log('serving')\nsetTimeout(() => {}, 300000)\n", { mode: 0o755 }) // ps: node /…/serve --port 3000
  await rig.rpc('input', { tab: cmd.id, data: `${join(bin, 'serve')} --port 3000\r` })
  await rig.rpc('input', { tab: idle.id, data: 'cd sub\r' })
  await until(() => existsSync(join(rig.home, '.claude/sessions')) && readdirSync(join(rig.home, '.claude/sessions')).length > 0, "claude's session file")
  await until(async () => (await rig.screen(cmd.id)).includes('\nserving'), 'the command running')
  await sleep(300)
  await rig.stop()
  await rig.start()
  // the agent resumes its chat, in its folder (the fake claude on PATH logs it)
  await until(() => rig.fakeLog().some(l => l.bin === 'claude' && l.args.join(' ') === '--resume chat-in-a-shell'), 'claude --resume, run', 15000)
  assert.match(await rig.screen(agent.id), /Laki restarted · resuming it/)
  // another program is typed back by its name, not run
  await until(async () => /\$ serve --port 3000\s*$/.test(await rig.screen(cmd.id)), 'serve typed', 15000)
  assert.match(await rig.screen(cmd.id), /⏎ runs it again/)
  // an idle shell starts where it was
  await rig.rpc('input', { tab: idle.id, data: 'pwd\r' })
  await until(async () => (await rig.screen(idle.id)).includes(join(realpathSync(ws.path), 'sub')), 'in sub')
  const dev = await rig.tab(ws.id, 'dev')
  assert.equal(dev?.status, 'idle', 'the Run tab started again')
  assert.equal(dev.again, undefined)
})

// R161: a shell comes back in its own folder: past an lsof that can't say at the stop (what the minute's scan kept), with
// letters past ASCII (lsof writes them \\xd1\\x82 with no UTF-8 locale), and one whose folder went says so
test("R161: each shell tab comes back in the folder it was last in; a folder that went: the workspace's, and it says so", async t => {
  const rig = await fresh(t, { env: { LAKI_SHELL_CWDS_MS: '300', LANG: '', LC_ALL: '' } })
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  const broken = join(rig.home, 'lsof-broken')
  writeFileSync(join(rig.home, 'bin/lsof'), `#!/bin/sh\n[ -f "${broken}" ] && { sleep 3; exit 1; }\nexec ${existsSync('/usr/sbin/lsof') ? '/usr/sbin/lsof' : '/usr/bin/lsof'} "$@"\n`, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  const dirs = ['one', 'тека', 'gone'].map(d => join(realpathSync(ws.path), d))
  for (const d of dirs) mkdirSync(d)
  const tabs = [await until(() => rig.tab(ws.id, 'shell'), 'a shell'), await rig.rpc('tabNew', { ws: ws.id }), await rig.rpc('tabNew', { ws: ws.id })]
  for (const [i, s] of tabs.entries()) {
    await until(async () => (await rig.screen(s.id)).includes('$'), 'a prompt')
    await rig.rpc('input', { tab: s.id, data: i === 1 ? 'cd [!a-zA-Z]*/\r' /* typed so: this bash has no UTF-8 locale either */ : `cd ${dirs[i]}\r` })
  }
  const kept = () => (JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).tabs as { id: string; again?: { cwd?: string } }[]).filter(x => tabs.some(s => s.id === x.id)).map(x => x.again?.cwd)
  await until(() => JSON.stringify(kept()) === JSON.stringify(dirs), 'their folders kept')
  const back = async (at: string[]) => {
    for (const [i, s] of tabs.entries()) {
      await until(async () => (await rig.screen(s.id)).includes('$'), 'a prompt again')
      await rig.rpc('input', { tab: s.id, data: 'echo "at=[$(pwd -P)]"\r' })
      await until(async () => (await rig.screen(s.id)).replace(/\n/g, '').includes(`at=[${at[i]}]`), `${tabs[i].id} in ${at[i]}`).catch(async e => { throw new Error(`${(e as Error).message}\n${await rig.screen(s.id)}`) })
    }
  }
  await rig.stop()
  await rig.start()
  await back(dirs)
  await until(() => JSON.stringify(kept()) === JSON.stringify(dirs), 'kept again')
  // lsof too slow at the stop, and one folder gone meanwhile
  writeFileSync(broken, '')
  await rig.stop()
  rmSync(broken)
  rmSync(dirs[2], { recursive: true })
  await rig.start()
  await back([dirs[0], dirs[1], realpathSync(ws.path)])
  assert.match((await rig.screen(tabs[2].id)).replace(/\n/g, ''), /\[.*\/gone isn't there any more: started in the workspace's folder\]/)
  // Restart tab (a new secret for its env): in its folder too
  await rig.rpc('secretsRestart', { tab: tabs[0].id })
  await until(async () => !/at=\[/.test(await rig.screen(tabs[0].id)), 'started again')
  await back([dirs[0], dirs[1], realpathSync(ws.path)])
})

test('archive keeps the branch and resume ids; restore brings them back', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'keep' })
  const id = await until(async () => (await rig.tab(ws.id)).resumeId, 'session id')
  await rig.rpc('wsArchive', { id: ws.id })
  let v = await rig.rpc('state')
  assert.equal(v.workspaces[0].archived, true)
  assert.ok(!existsSync(ws.path))
  await rig.rpc('wsRestore', { id: ws.id })
  await until(() => rig.fakeLog().filter(l => l.bin === 'claude').length === 2, 'claude resumed')
  assert.deepEqual(rig.fakeLog().filter(l => l.bin === 'claude')[1].args.slice(4, 6), ['--resume', id])
  v = await rig.rpc('state')
  assert.equal(v.workspaces[0].archived, false)
  assert.ok(existsSync(join(ws.path, 'README.md')))
  // fork: a new worktree from this branch, the chat forked
  const fork = await rig.rpc('wsFork', { id: ws.id })
  assert.equal(fork.base, 'laki/keep')
  await until(() => rig.fakeLog().some(l => l.bin === 'claude' && l.args.includes('--fork-session')), 'forked claude')
  assert.deepEqual(rig.fakeLog().find(l => l.bin === 'claude' && l.args.includes('--fork-session')).args.slice(4, 7), ['--resume', id, '--fork-session'])
})

test('an unreadable state.json is kept aside and the last good one loads: nothing is written over', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.stop()
  await rig.start() // loads it: state.json.bak
  await rig.stop()
  const statePath = join(rig.data, 'state.json')
  writeFileSync(statePath, readFileSync(statePath, 'utf8').slice(0, 40)) // a crash mid-write
  await rig.start()
  assert.ok((await rig.rpc('state')).projects.some((x: any) => x.id === p.id))
  assert.ok(readdirSync(rig.data).some(f => f.startsWith('state.json.broken-')))
})

// R7: a state a newer Laki wrote (a higher v) is copied aside before the first save, and the view says so; one dated
// backup a day, the 7 newest kept; a note that won't parse is set aside, never saved over
test('R7: a newer state is copied aside, 7 dated backups, a broken note kept', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.stop()
  const statePath = join(rig.data, 'state.json')
  const s = JSON.parse(readFileSync(statePath, 'utf8'))
  assert.equal(s.v, 2, 'stamped')
  writeFileSync(statePath, JSON.stringify({ ...s, v: 99, future: 'theirs' }))
  const day = (k: number) => (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date(Date.now() - k * 86400_000))
  for (const k of [2, 3, 4, 5, 6, 7, 8]) writeFileSync(join(rig.data, `state.json.bak-${day(k)}`), '{}') // 7 days before
  await rig.start()
  const v = await rig.rpc('state')
  assert.equal(v.newerData, 99)
  assert.ok(v.projects.some((x: any) => x.id === p.id))
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json.v99'), 'utf8')).future, 'theirs', 'as the newer Laki wrote it')
  await rig.rpc('settingsSet', { dimPanes: false }) // a save
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json.v99'), 'utf8')).v, 99, 'the copy stays')
  const baks = readdirSync(rig.data).filter(f => /^state\.json\.bak-/.test(f)).sort()
  assert.equal(baks.length, 7, baks.join(' '))
  assert.equal(baks.at(-1), `state.json.bak-${day(0)}`, "today's")
  assert.ok(!baks.includes(`state.json.bak-${day(8)}`), 'the oldest gone')
  assert.equal(JSON.parse(readFileSync(join(rig.data, baks.at(-1)!), 'utf8')).v, 99, 'the state that loaded')

  const n = await rig.rpc('noteNew', { title: 'mine' })
  const file = join(rig.data, 'notes', `${n.id}.json`)
  writeFileSync(file, '{"id": "half')
  assert.deepEqual((await rig.rpc('noteList')).map((x: any) => x.id), [])
  const broken = readdirSync(join(rig.data, 'notes')).find(f => f.startsWith(`${n.id}.json.broken-`))
  assert.ok(broken, 'set aside')
  await assert.rejects(rig.rpc('noteSave', { id: n.id, title: 'over it', blocks: [], md: '' }), /no such note/)
  assert.equal(readFileSync(join(rig.data, 'notes', broken!), 'utf8'), '{"id": "half', 'not written over')
})

test('a chat that cannot be resumed is dropped: Enter starts a new one', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  await until(async () => (await rig.tab(ws.id, 'claude')).resumeId, 'session id')
  await rig.stop()
  // the chat was never saved (no message sent): claude can't resume it
  const statePath = join(rig.data, 'state.json')
  writeFileSync(statePath, readFileSync(statePath, 'utf8').replace(/"resumeId": *"[^"]*"/, '"resumeId": "gone-1"'))
  await rig.start()
  const tab = await until(async () => {
    const t = await rig.tab(ws.id, 'claude')
    return t.status === 'exited' && !t.resumeId && t
  }, 'the dead id dropped')
  await until(async () => (await rig.screen(tab.id)).includes('press Enter to start a new one'), 'the hint')
  await rig.rpc('input', { tab: tab.id, data: '\r' })
  await until(() => rig.fakeLog().filter(l => l.bin === 'claude').length === 3, 'a new claude')
  assert.ok(!rig.fakeLog().filter(l => l.bin === 'claude')[2].args.includes('--resume'))
})

test("a restart stopped a claude chat's background commands: the resumed tab is told once, by name; one whose task ended is told nothing", async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const chat = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, name, preset: 'claude', prompt: `hi ${name}` })
    return until(async () => (x => x?.last && x.resumeId && x)(await rig.tab(ws.id, 'claude')), 'its first turn')
  }
  const live = await chat('live')
  const ended = await chat('ended')
  // their transcripts (as reader.test's): a dev server and a background subagent left running; a migration that ended
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const at = new Date().toISOString()
  const lines = (...o: object[]) => o.map(x => JSON.stringify({ timestamp: at, ...x })).join('\n') + '\n'
  const bash = (id: string, cmd: string) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: cmd, description: 'run it', run_in_background: true } }] } })
  const started = (id: string, task: string) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: `Command running in background with ID: ${task}.` }] }, toolUseResult: { backgroundTaskId: task } })
  writeFileSync(join(dir, `${live.resumeId}.jsonl`), lines(
    bash('toolu_1', 'npm run dev'), started('toolu_1', 'b1'),
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_2', name: 'Agent', input: { description: 'Scan deps', run_in_background: true } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_2', content: 'launched' }] }, toolUseResult: { isAsync: true, agentId: 'ag1' } },
  ))
  writeFileSync(join(dir, `${ended.resumeId}.jsonl`), lines(bash('toolu_3', './migrate.sh'), started('toolu_3', 'b3'), { type: 'user', message: { content: '<task-notification>\n<task-id>b3</task-id>\n<status>completed</status>\n</task-notification>' } }))
  await rig.stop()
  await rig.start()
  const told = 'Laki restarted and stopped the background commands you had running: `npm run dev`. Start again the ones you still need. It also stopped your background subagents: Scan deps. Start them again if you still need them.'
  await until(async () => (await rig.tab(live.workspace, 'claude')).last === `answer: ${told}`, 'told')
  // nor shown as running in the status bar's Background chip (their ends never come)
  await sleep(800)
  assert.deepEqual((await rig.rpc('state')).tabs.find((x: any) => x.id === live.id).background?.now ?? [], [])
  await sleep(500) // 1.3 s past the other's: said in the same pass
  assert.ok(!(await rig.screen(ended.id)).includes('Laki restarted'), 'its task ended: nothing said')
  // again: those were named already (their ends never come), nothing new to say
  await rig.stop()
  await rig.start()
  await until(async () => (await rig.screen(live.id)).includes('fake claude'), 'resumed again')
  await sleep(1500) // as long as the first start's took to tell it, and more
  assert.ok(!(await rig.screen(live.id)).includes('Laki restarted'), 'not named twice')
})

test("sleep stopped a claude chat's background command: the woken tab is told so, once", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, name: 'watch', preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.last && x.resumeId && x)(await rig.tab(ws.id, 'claude')), 'its first turn')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const at = new Date().toISOString()
  writeFileSync(join(dir, `${tab.resumeId}.jsonl`), [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_w', name: 'Bash', input: { command: 'npm run watch', run_in_background: true } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_w', content: 'Command running in background with ID: w1.' }] }, toolUseResult: { backgroundTaskId: 'w1' } },
  ].map(x => JSON.stringify({ timestamp: at, ...x })).join('\n') + '\n')
  assert.equal(await rig.rpc('tabSleep', { tab: tab.id }), true)
  assert.equal(await rig.rpc('tabWake', { tab: tab.id }), true)
  const told = 'Laki put this tab to sleep to free memory, which stopped the background commands you had running: `npm run watch`. Start again the ones you still need.'
  await until(async () => (await rig.tab(ws.id, 'claude')).last === `answer: ${told}`, 'told', 15000)
  assert.ok(rig.fakeLog().filter((l: any) => l.tab === tab.id && l.args).at(-1).args.includes('--resume'), 'its chat resumed')
  assert.deepEqual((await rig.tab(ws.id, 'claude')).bgTold, undefined, "the daemon's own, not in the view")
  await until(() => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).tabs.find((x: any) => x.id === tab.id).bgTold?.includes('w1'), 'kept: never named again')
})

test('R4: a full disk: the state stays in memory and the view says so; saved once there is room; no worktree made meanwhile', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const flag = join(rig.data, 'test-disk-full')
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8'))
  writeFileSync(flag, '')
  await rig.rpc('settingsSet', { prScan: 7 }) // a save: it fails, nothing thrown
  const v = await rig.rpc('state')
  assert.equal(typeof v.diskFull?.free, 'number')
  assert.equal(v.settings.prScan, 7, 'in memory')
  assert.notEqual(saved().settings?.prScan, 7, 'not on disk')
  await assert.rejects(rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'no-room' }), /MB free: not enough to make a worktree/)
  rmSync(flag)
  await rig.rpc('settingsSet', { prScan: 8 }) // the next save
  assert.equal((await rig.rpc('state')).diskFull, undefined)
  assert.equal(saved().settings.prScan, 8)
  // each save's temp copy is its own and gone after; ones a killed daemon left go as the next one starts
  await until(() => !readdirSync(rig.data).some(f => f.startsWith('state.json') && f.endsWith('.tmp')), 'no temp copy left') // another save may be at it now
  await rig.stop()
  for (const f of ['state.json.tmp', 'state.json.1.0123abcd.tmp']) writeFileSync(join(rig.data, f), '{}')
  await rig.start()
  assert.deepEqual(readdirSync(rig.data).filter(f => f.endsWith('.tmp') && f.startsWith('state.json')), [])
  assert.equal(saved().settings.prScan, 8)
})

test("R12: an agent that isn't installed ends its tab with 127 (the strip's sign); installed, Enter starts it", async t => {
  assert.equal(notInstalled({ kind: 'agent', status: 'exited', code: 127 }), true)
  assert.equal(notInstalled({ kind: 'agent', status: 'exited', code: 1 }), false)
  assert.equal(notInstalled({ kind: 'shell', status: 'exited', code: 127 }), false)
  assert.deepEqual([tabAgent({ preset: 'codex' }), tabAgent({ preset: 'fast' }, [{ name: 'fast', agent: 'claude' }]), tabAgent({ preset: 'nope' })], ['codex', 'claude', undefined])
  for (const a of Object.values(INSTALL)) assert.ok(!a.cmd || /^(curl -fsSL https:\/\/\S+ \| bash|npm install -g @[\w-]+\/[\w-]+)$/.test(a.cmd), String(a.cmd))

  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.stop()
  const fakes = fileURLToPath(new URL('./fakes', import.meta.url))
  rig.env.PATH = rig.env.PATH.split(':').filter((d: string) => d !== fakes).join(':') // no agent anywhere
  await rig.start()
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'none' })
  const gone = await until(async () => (x => x?.status === 'exited' && x)(await rig.tab(ws.id)), 'its tab ended', 20000)
  assert.equal(gone.code, 127)
  assert.equal(notInstalled(gone), true)
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  symlinkSync(join(fakes, 'claude'), join(rig.home, 'bin', 'claude')) // installed
  await rig.rpc('input', { tab: gone.id, data: '\r' }) // Check again
  await until(async () => (await rig.tab(ws.id)).status !== 'exited', 'it runs', 20000)
})

test("a Mac's install from before Frosted, on Classic: the view asks once (askFrosted); answered or another design, never again", async t => {
  if (process.platform !== 'darwin') return t.skip('a Mac only')
  const rig = await fresh(t, { env: { LAKI_TEST_ASK_FROSTED: '1' } })
  assert.equal((await rig.rpc('state')).askFrosted, undefined, 'a new data folder: not asked')
  await rig.stop()
  await rig.start() // now an install from before, its design unset (Classic)
  assert.equal((await rig.rpc('state')).askFrosted, true)
  await rig.rpc('settingsSet', { design: 'cards' })
  assert.equal((await rig.rpc('state')).askFrosted, undefined, 'another design: not asked while it is')
  await rig.rpc('settingsSet', { design: 'classic' })
  assert.equal((await rig.rpc('state')).askFrosted, true)
  await rig.rpc('settingsSet', { frostedAsked: true }) // Keep Classic
  assert.equal((await rig.rpc('state')).askFrosted, undefined)
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('state')).askFrosted, undefined, 'asked once')
  assert.equal((await rig.rpc('state')).settings.design, 'classic')
})

test('U1, U2: a new install starts small (Labs off, no achievements game); one from before keeps its pages', async t => {
  const rig = await fresh(t)
  assert.equal((await rig.rpc('state')).settings?.labs, undefined) // a test's daemon: left alone
  await rig.rpc('settingsSet', { notes: true, fun: false })
  await rig.stop()
  rig.env.LAKI_TEST_LEAN = '1'
  await rig.start() // an install from before Labs
  let s = (await rig.rpc('state')).settings
  assert.deepEqual([s.labs, s.notes, s.fun, s.desk, s.achievements, s.theme, s.themeAuto, s.syncBase, s.notifyOn, s.accent, s.railHide, s.railColors], [true, true, false, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined]) // its theme and accent too, and U10's defaults
  assert.deepEqual([s.design, s.motion, s.diffLook], [process.platform === 'darwin' ? 'frosted' : undefined, 'high', undefined], 'the look it never picked: the default one')
  await rig.rpc('settingsSet', { design: 'classic', motion: 'low' })
  await rig.stop()
  await rig.start()
  s = (await rig.rpc('state')).settings
  assert.deepEqual([s.design, s.motion], ['classic', 'low'], 'a pick is kept')
  await rig.stop()
  for (const f of readdirSync(rig.data).filter(f => f.startsWith('state.json'))) rmSync(join(rig.data, f), { force: true }) // its dated backups too (R7)
  await rig.start() // a new one
  s = (await rig.rpc('state')).settings
  assert.equal(s.labs, false)
  for (const k of LABS) assert.equal(s[k], false, k)
  assert.deepEqual([s.workflows, s.desk, s.notes, s.railShells, s.railBrowsers], [undefined, undefined, undefined, undefined, undefined]) // core, out of Labs: on
  assert.deepEqual([s.railHide, s.railColors], [['board', 'browsers'], { schedules: 'red', desk: 'lime', ai: 'pink' }]) // the rail: Board and Browser in More, three colors
  assert.deepEqual(s.achievements, { off: true })
  assert.deepEqual([s.theme, s.themeAuto, s.themeLight, s.themeDark], ['laki', true, 'laki-light', 'laki']) // B2: Laki's own pair, as the system is
  assert.deepEqual([s.design, s.diffLook, s.frostedAsked], process.platform === 'darwin' ? ['frosted', 'quiet', true] : [undefined, undefined, undefined]) // a Mac's window: the Frosted design, its Quiet diffs, never asked
  assert.equal(s.motion, 'high')
  assert.equal(s.accent, undefined) // in Laki's orange: macOS's accent color only when picked
  // U10: the base from origin, the row's next-step chip, memory compaction off, no notification as a turn finishes
  assert.deepEqual([s.syncBase, s.rowMarks, s.memoryCompact, s.notifyOn], ['origin', { step: true }, { on: false }, { done: false }])
  await rig.rpc('noteList', {}) // Notes: core, on
  await assert.rejects(rig.rpc('todoListGet', {}), /To-dos are off/) // a Labs page: off
  await rig.rpc('settingsSet', { todoList: true }) // each its own switch still
  await rig.rpc('todoListGet', {})
  // an install that saved Workflows and the rail's Terminal and Browser off (with Labs, before they were core): on once
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const old = JSON.parse(readFileSync(file, 'utf8'))
  delete old.coreOn
  writeFileSync(file, JSON.stringify({ ...old, settings: { ...old.settings, workflows: false, desk: false, notes: false, railShells: false, railBrowsers: false } }))
  await rig.start()
  s = (await rig.rpc('state')).settings
  assert.deepEqual([s.workflows, s.desk, s.notes, s.railShells, s.railBrowsers], [undefined, undefined, undefined, undefined, undefined])
  // one that ran the first step only (coreOn: true, before Notes): Notes on, Workflows as the user left it
  await rig.stop()
  const one = JSON.parse(readFileSync(file, 'utf8'))
  writeFileSync(file, JSON.stringify({ ...one, coreOn: true, settings: { ...one.settings, workflows: false, notes: false } }))
  await rig.start()
  s = (await rig.rpc('state')).settings
  assert.deepEqual([s.workflows, s.notes], [false, undefined])
  // one that ran two (before My Desk): My Desk on, Notes as the user left it
  await rig.stop()
  const two = JSON.parse(readFileSync(file, 'utf8'))
  writeFileSync(file, JSON.stringify({ ...two, coreOn: 2, settings: { ...two.settings, notes: false, desk: false } }))
  await rig.start()
  s = (await rig.rpc('state')).settings
  assert.deepEqual([s.notes, s.desk], [false, undefined])
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('settingsSet', { workflows: false }) // then the user's: off stays off
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('state')).settings.workflows, false)
})

test("#S1: a shell tab's last screen comes back after a restart, dimmed, above a line with when; a Private workspace's isn't kept; a closed tab's file goes", async t => {
  const rig = await fresh(t, { env: { LAKI_SCREEN_SAVE_MS: '400' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  const hidden = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  await rig.rpc('wsSet', { id: hidden.id, private: true })
  const one = await until(() => rig.tab(ws.id, 'shell'), 'a shell')
  const two = await until(() => rig.tab(hidden.id, 'shell'), "the Private one's shell")
  const gone = await rig.rpc('tabNew', { ws: ws.id })
  for (const s of [one, two, gone]) await until(async () => (await rig.screen(s.id)).includes('$'), 'a prompt')
  await rig.rpc('input', { tab: one.id, data: 'echo MARK-$((40+2))\r' })
  await rig.rpc('input', { tab: two.id, data: 'echo SECRET-$((40+2))\r' })
  await until(async () => (await rig.screen(one.id)).includes('MARK-42'), 'the marker')
  const file = (id: string) => join(rig.data, 'screens', `${id}.txt`)
  await until(() => existsSync(file(one.id)) && readFileSync(file(one.id), 'utf8').includes('MARK-42'), 'kept on the tick', 10000)
  assert.equal(statSync(file(one.id)).mode & 0o777, 0o600)
  assert.equal(statSync(join(rig.data, 'screens')).mode & 0o777, 0o700)
  await until(() => existsSync(file(gone.id)), "the other tab's", 10000)
  await rig.rpc('tabClose', { id: gone.id })
  await until(() => !existsSync(file(gone.id)), 'a closed tab takes its file')
  await sleep(1000) // ticks past the Private one's echo
  assert.ok(!existsSync(file(two.id)), "a Private workspace's never kept")
  await rig.stop()
  await rig.start()
  await until(async () => /MARK-42[\s\S]*──── before the restart, [^\n]+ ────[\s\S]*\$/.test(await rig.screen(one.id)), 'the old screen, the line, a new prompt', 15000)
  const after = await rig.screen(two.id)
  assert.ok(!after.includes('SECRET-42'), after)
  assert.ok(!after.includes('before the restart'))
})

test('#S1: a stop keeps the screens too, between ticks', async t => {
  const rig = await fresh(t) // the tick: 5 minutes, not reached
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  const one = await until(() => rig.tab(ws.id, 'shell'), 'a shell')
  await until(async () => (await rig.screen(one.id)).includes('$'), 'a prompt')
  await rig.rpc('input', { tab: one.id, data: 'echo STOP-$((40+2))\r' })
  await until(async () => (await rig.screen(one.id)).includes('STOP-42'), 'the marker')
  assert.ok(!existsSync(join(rig.data, 'screens', `${one.id}.txt`)))
  await rig.stop()
  assert.match(readFileSync(join(rig.data, 'screens', `${one.id}.txt`), 'utf8'), /STOP-42/)
})

test("#S1: a saved screen's tail starts at a line: no half escape sequence or character at its top", async () => {
  process.env.LAKI_HOME = mkdtempSync(join(tmpdir(), 'laki-screens-')) // screens.ts' import: never yours
  const { screenTail } = await import('../src/daemon/screens.ts')
  assert.equal(screenTail('short\r\n', 100), 'short\r\n', 'under the cap: as it is')
  const text = `\x1b[38;5;196mред one\r\n\x1b[1mtwo\r\nthree\r\n`
  const cut = screenTail(text, Buffer.byteLength(text) - 6) // inside the first line's escape sequence
  assert.equal(cut, '\x1b[1mtwo\r\nthree\r\n')
  assert.equal(screenTail('x'.repeat(50), 10), 'x'.repeat(10), 'no line break: the bytes')
  const long = `${'x'.repeat(20)}\x1b[38;5;196mred`
  assert.equal(screenTail(long, 11), 'red', 'one long line, a color sequence cut in half: its rest dropped')
  assert.equal(screenTail(long, 12), 'red', 'cut inside its parameters')
  assert.equal(screenTail(long, 13), 'red', 'cut right after ESC')
  assert.equal(screenTail(`${'x'.repeat(20)}[INFO] up`, 9), '[INFO] up', "text's brackets stay")
  assert.equal(screenTail(`${'x'.repeat(20)}\x1b[mok`, 4), 'ok', 'a cut reset')
  assert.equal(screenTail(`${'x'.repeat(20)}12 apples`, 9), '12 apples', 'digits that are text stay')
  for (const n of [5, 9, 11, 12, 15]) assert.ok(Buffer.byteLength(screenTail(long, n)) <= n && !/^[[0-9;:]+m|^\x1b(?!\[[0-9;]*m)/.test(screenTail(long, n)), `no raw fragment at ${n}`)
  assert.equal(screenTail(`ab\n${'ж'.repeat(3)}`, 5), 'жж', 'no line break, a cut through a character: from the first whole one')
})

// R131: what a Restore from Deleted workspaces cut by a restart leaves: its worktree made, its record still in the trash
test('R131: a trash Restore cut half way goes on from its own worktree: files, queue and tab back, the record gone; another folder there is refused', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const gone = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    await until(async () => /> /.test(await rig.screen((await rig.tab(ws.id)).id)), 'claude up')
    writeFileSync(join(ws.path, 'wip.txt'), 'only here\n')
    await rig.rpc('send', { target: ws.id, text: 'slow one' })
    await until(async () => /esc to interrupt/.test(await rig.screen((await rig.tab(ws.id)).id)), 'its turn') // typed: one still on its way goes back in the queue (R118)
    await rig.rpc('send', { target: ws.id, text: 'and then this', whenIdle: true })
    assert.equal((await rig.rpc('wsRm', { id: ws.id })).trashed, true)
    return ws
  }
  const ws = await gone('cut')
  const other = await gone('foreign')
  await rig.stop()
  execFileSync('git', ['-C', rig.repo, 'worktree', 'add', '-q', ws.path, ws.branch])
  mkdirSync(other.path, { recursive: true })
  writeFileSync(join(other.path, 'theirs.txt'), 'theirs\n')
  await rig.start()
  const [a, b] = await Promise.all([rig.rpc('wsTrashRestore', { id: ws.id }), rig.rpc('wsTrashRestore', { id: ws.id }).catch(() => undefined)])
  if (b) assert.equal(a.id, b.id, 'asked twice: one Restore')
  assert.equal(readFileSync(join(ws.path, 'wip.txt'), 'utf8'), 'only here\n')
  const s = await rig.rpc('state')
  assert.equal(s.workspaces.filter((w: any) => w.path === ws.path).length, 1)
  assert.deepEqual((await rig.tab(ws.id)).queue, ['and then this'])
  assert.deepEqual((await rig.rpc('wsTrashList')).map((r: any) => r.id), [other.id])
  await assert.rejects(rig.rpc('wsTrashRestore', { id: other.id }), /is there already, and it isn't this workspace's worktree/)
  assert.equal(readFileSync(join(other.path, 'theirs.txt'), 'utf8'), 'theirs\n')
  assert.ok(!existsSync(join(other.path, 'wip.txt')))
})

test("#S1: what a program prints in the millisecond of a save is kept by the next one", async () => {
  process.env.LAKI_HOME ??= mkdtempSync(join(tmpdir(), 'laki-screens-'))
  const { screensSave } = await import('../src/daemon/screens.ts')
  const { sessions, state } = await import('../src/daemon/core.ts')
  const { dir } = await import('../src/daemon/dir.ts')
  assert.ok(dir.startsWith(tmpdir()), dir) // never yours
  let text = '$ echo MARK'
  const now = Date.now
  const at = now()
  state.workspaces.push({ id: 'w-ms' } as never)
  state.tabs.push({ id: 't-ms', kind: 'shell', workspace: 'w-ms' } as never)
  sessions.set('t-ms', { lastOutput: at, saved: () => text } as never)
  try {
    Date.now = () => at
    screensSave()
    text += '\nMARK' // the same millisecond: lastOutput as it was
    Date.now = () => at + 400
    screensSave()
    assert.match(readFileSync(join(dir, 'screens', 't-ms.txt'), 'utf8'), /\nMARK$/)
  } finally {
    Date.now = now
    sessions.delete('t-ms'), state.tabs.pop(), state.workspaces.pop()
  }
})

test("R191: one cut off goes with its project; a restore's is not this Mac's: finished since, your work in its folder stays", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const state = join(rig.data, 'state.json')
  const cut = async () => {
    await rig.stop()
    const s = JSON.parse(readFileSync(state, 'utf8'))
    s.makingWs = [{ id: 'cut', project: p.id, path: join(rig.data, 'worktrees', p.id, 'cut'), branch: 'laki/cut', base: 'main', madeBranch: true, o: { preset: 'none', prompt: 'hi' }, at: Date.now() }]
    writeFileSync(state, JSON.stringify(s))
    await rig.start()
    return (await rig.rpc('state')).unfinished?.length
  }
  assert.equal(await cut(), 1)
  const file = join(rig.home, 'b.tgz')
  await rig.rpc('dataBackup', { file })
  await rig.rpc('makingDo', { id: 'cut', do: 'finish' })
  const work = join((await rig.rpc('state')).workspaces[0].path, 'work.txt')
  writeFileSync(work, 'days of it')
  const { pid } = rig.info()
  await rig.rpc('dataRestore', { file, force: true })
  await until(() => !running(pid), 'it ended')
  await rig.start()
  const s = await rig.rpc('state')
  assert.deepEqual([s.unfinished, s.workspaces.length, existsSync(work)], [undefined, 0, true])
  assert.equal(await cut(), 1)
  await rig.rpc('projectRm', { id: p.id })
  assert.equal((await rig.rpc('state')).unfinished, undefined)
})

test('R191: a workspace cut off by a kill -9 as its files were copied: there with its prompt, its id taken; Finish makes it once, Remove leaves no worktree and no branch but one with a commit of its own', async t => {
  const rig = await fresh(t, { config: { clone: ['deps'] } })
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' }).trim()
  mkdirSync(join(rig.repo, 'deps')), writeFileSync(join(rig.repo, 'deps/x.js'), 'x\n'), writeFileSync(join(rig.repo, '.git/info/exclude'), 'deps\n')
  const slow = join(rig.home, 'slow-cp')
  writeFileSync(join(rig.home, 'bin/cp'), `#!/bin/sh\nwhile [ -f '${slow}' ]; do touch '${slow}.at'; sleep 0.1; done\nexec /bin/cp "$@"\n`, { mode: 0o755 })
  writeFileSync(join(rig.home, 'bin/osascript'), '#!/bin/sh\nexit 1\n', { mode: 0o755 }) // no clone in one call: by cp
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const left = async () => (await rig.rpc('state')).unfinished
  const cut = async (prompt: string, name: string, o: object = {}, meanwhile = () => {}) => {
    rmSync(`${slow}.at`, { force: true }), writeFileSync(slow, '')
    rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt, name, ...o }).catch(() => {})
    await until(() => existsSync(`${slow}.at`), 'its copy under way', 20000)
    assert.equal(await left(), undefined, 'under way, not left')
    const { pid } = rig.info()
    process.kill(pid, 'SIGKILL')
    await until(() => !running(pid), 'killed')
    rmSync(slow), meanwhile()
    await rig.stop(), await rig.start()
    return (await left())[0]
  }
  const one = await cut('add the export', 'export')
  assert.deepEqual([one.id, one.prompt, one.project], ['export', 'add the export', p.id])
  const app = await connect(rig)
  assert.deepEqual((await rig.rpc('state')).workspaces, [])
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'export' })
  assert.notEqual(other.id, 'export', 'its id stays taken')
  await rig.rpc('wsRm', { id: other.id, force: true })
  assert.deepEqual(await rig.rpc('makingDo', { id: 'export', do: 'finish' }), { id: 'export' })
  let s = await rig.rpc('state')
  assert.deepEqual([s.unfinished, s.workspaces.map((w: any) => [w.id, w.branch]), s.tabs.filter((x: any) => x.kind === 'agent').length], [undefined, [['export', one.branch]], 1])
  assert.ok(existsSync(join(s.workspaces[0].path, 'deps/x.js')))
  await assert.rejects(rig.rpc('makingDo', { id: 'export', do: 'finish' }), /isn't waiting/)
  // Remove: nothing of it left, the prompt in the history
  const two = await cut('fix the login', 'login')
  const at = git(rig.repo, 'worktree', 'list').split('\n').find(l => l.includes(two.branch))!.split(' ')[0]
  await assert.rejects(rig.rpc('makingDo', { id: 'login', do: 'remove', from: { ws: 'export', tab: s.tabs.find((x: any) => x.kind === 'agent').id } }), /the user's/)
  await rig.rpc('makingDo', { id: 'login', do: 'remove' })
  assert.deepEqual([existsSync(at), git(rig.repo, 'branch', '--list', two.branch), await left()], [false, '', undefined])
  assert.ok((await rig.rpc('prompts')).some((x: any) => x.text === 'fix the login'))
  // a commit made on its branch since: it stays
  const three = await cut('third', 'third')
  git(git(rig.repo, 'worktree', 'list').split('\n').find(l => l.includes(three.branch))!.split(' ')[0], 'commit', '-q', '--allow-empty', '-m', 'mine')
  await rig.rpc('makingDo', { id: 'third', do: 'remove' })
  assert.match(git(rig.repo, 'log', '-1', '--format=%s', three.branch), /mine/)
  // one that can't be made again waits on, prompt and all; made, it has the limits it was asked with; its worktree on no branch yet is Laki's too
  const state = join(rig.data, 'state.json')
  const preset = (to: string) => writeFileSync(state, JSON.stringify((s => (s.makingWs[0].o.preset = to, s))(JSON.parse(readFileSync(state, 'utf8')))))
  const four = await cut('fourth', 'fourth', { sandbox: true, cap: '$5' }, () => preset('gone'))
  git(git(rig.repo, 'worktree', 'list').split('\n').find(l => l.includes(four.branch))!.split(' ')[0], 'checkout', '-q', '--detach')
  await assert.rejects(rig.rpc('makingDo', { id: 'fourth', do: 'finish' }))
  assert.deepEqual((await left()).map((m: any) => [m.id, m.prompt]), [['fourth', 'fourth']])
  await rig.stop(), preset('claude'), await rig.start()
  assert.deepEqual(await rig.rpc('makingDo', { id: 'fourth', do: 'finish' }), { id: 'fourth' })
  s = await rig.rpc('state')
  assert.deepEqual([s.workspaces.find((w: any) => w.id === 'fourth').cap, s.tabs.find((x: any) => x.workspace === 'fourth' && x.kind === 'agent').sandbox], [{ usd: 5 }, true])
  // an agent's: its lead's MCP servers stay off and it turns none on; a later start stays later
  const caller = { ws: 'fourth', tab: s.tabs.find((x: any) => x.workspace === 'fourth' && x.kind === 'agent').id }
  await rig.rpc('wsTools', { id: 'fourth', mcp: { docs: false } })
  const later = Date.now() + 3600e3
  await cut('fifth', 'fifth', { caller, mcp: { docs: true, mail: false }, startAt: later })
  await rig.rpc('makingDo', { id: 'fifth', do: 'finish' })
  s = await rig.rpc('state')
  assert.deepEqual((w => [w.mcp, w.pending.at, s.tabs.some((x: any) => x.workspace === 'fifth' && x.kind === 'agent')])(s.workspaces.find((w: any) => w.id === 'fifth')), [{ docs: false, mail: false }, later, false])
  // cut in git worktree add itself (git's lock still on it), its folder moved away since, as Laki says to: made again all the same
  const six = await cut('sixth', 'sixth')
  const was = git(rig.repo, 'worktree', 'list').split('\n').find(l => l.includes(six.branch))!.split(' ')[0]
  writeFileSync(join(git(was, 'rev-parse', '--absolute-git-dir'), 'locked'), 'initializing')
  renameSync(was, `${was}-aside`)
  assert.deepEqual(await rig.rpc('makingDo', { id: 'sixth', do: 'finish' }), { id: 'sixth' })
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === 'sixth').branch, six.branch)
  // a start with nothing cut off: none
  await rig.stop(), await rig.start()
  s = await rig.rpc('state')
  assert.equal(s.unfinished, undefined)
  app.ws.close()
})
