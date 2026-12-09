// Projects on SSH hosts, through fakes/ssh: the host is this machine, so its files can be checked; nothing reaches it
// but ssh (a host's env has none of the daemon's LAKI_ or TEST_ vars), and hooks come back on the tab's terminal.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

test('a project over SSH: a worktree, setup, the agent and its hooks, files and diff on the host', async t => {
  const rig = await fresh(t, { config: { setup: 'echo "$TEST_FROM" > from-setup', env: { TEST_FROM: 'the project' } } })
  const p = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  assert.deepEqual([p.id, p.name, p.host, p.git, p.path], ['repo-devbox', 'repo (devbox)', 'devbox', true, realpathSync(rig.repo)])
  assert.equal((await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })).id, p.id) // once
  const local = await rig.rpc('projectAdd', { path: rig.repo })
  assert.notEqual(local.id, p.id) // the same folder here is another project

  const ws = await rig.rpc('wsNew', { project: p.id, name: 'over there', preset: 'claude', prompt: 'hello' })
  assert.equal(ws.host, 'devbox')
  assert.match(ws.path, /\/\.laki-host\/[^/]+\/worktrees\/repo-devbox\/over-there$/)
  assert.equal(ws.branch, 'laki/over-there')
  await until(() => existsSync(join(ws.path, 'from-setup')) && readFileSync(join(ws.path, 'from-setup'), 'utf8') === 'the project\n', 'setup ran there, with the env')

  // the hooks' escape codes, read off the terminal: a turn that ends with its answer
  const done = async (text: string) => until(async () => (await rig.tab(ws.id))?.last === `answer: ${text}` && (await rig.tab(ws.id)).status === 'idle', `the turn "${text}"`)
  await done('hello')
  const tab = await rig.tab(ws.id)
  assert.ok(tab.resumeId, 'SessionStart reported the chat')
  const run = rig.fakeLog().find(l => l.bin === 'claude' && l.tab === tab.id)
  assert.match(run.args[run.args.indexOf('--settings') + 1], /\/\.laki-host\/[^/]+\/claude-settings\.json$/)
  assert.equal(run.env.TEST_FROM, 'the project')
  assert.equal(run.port, String(ws.port))
  const hook = join(rig.home, '.laki-host')
  assert.equal(statSync(hook).mode & 0o777, 0o700)
  assert.ok((await rig.screen(tab.id)).includes('fake claude'))
  assert.ok(!(await rig.screen(tab.id)).includes('7717'), 'hooks never show')

  // a pasted image goes to the host, by its path there
  const img = await rig.rpc('imageSave', { data: Buffer.from('png!').toString('base64') })
  await rig.rpc('send', { target: tab.id, text: `look at ${img}` })
  const there = await until(async () => (await rig.tab(ws.id)).last?.match(/look at (\S+)/)?.[1], 'the image answer')
  assert.match(there, /\/\.laki-host\/[^/]+\/images\//)
  assert.equal(readFileSync(there, 'utf8'), 'png!')
  // an attached file too, by its folder: its name (a space in it, quoted) the same there
  const doc = await rig.rpc('fileSave', { name: 'my notes.txt', data: Buffer.from('notes!').toString('base64') })
  await rig.rpc('send', { target: tab.id, text: `read ${JSON.stringify(doc)}` })
  const away = await until(async () => (await rig.tab(ws.id)).last?.match(/read "(.+)"/)?.[1], 'the file answer')
  assert.match(away, /\/\.laki-host\/[^/]+\/files\/[\w-]+\/my notes\.txt$/)
  assert.equal(readFileSync(away, 'utf8'), 'notes!')

  // files, a preview and the diff, read there
  writeFileSync(join(ws.path, 'new.txt'), 'one\ntwo\n')
  writeFileSync(join(ws.path, 'more.txt'), 'three\n')
  const fl = await rig.rpc('files', { ws: ws.id })
  assert.ok(fl.files.includes('new.txt') && fl.changed['new.txt'] === 'A')
  assert.deepEqual(await rig.rpc('fileRead', { ws: ws.id, path: 'new.txt' }), { size: 8, text: 'one\ntwo\n' })
  await assert.rejects(rig.rpc('fileRead', { ws: ws.id, path: 'nope.txt' }), /nope\.txt isn't a file/)
  // an edit saved there; one made over a changed file is refused
  await rig.rpc('fileWrite', { ws: ws.id, path: 'new.txt', text: 'one\n2\n', was: 'one\ntwo\n' })
  assert.equal((await rig.rpc('fileRead', { ws: ws.id, path: 'new.txt' })).text, 'one\n2\n')
  await assert.rejects(rig.rpc('fileWrite', { ws: ws.id, path: 'new.txt', text: 'x', was: 'one\ntwo\n' }), /changed since you opened it/)
  await rig.rpc('fileWrite', { ws: ws.id, path: 'new.txt', text: 'one\ntwo\n', was: 'one\n2\n' })
  // a link out of the workspace, or a linked folder: neither read nor written through; a nested file is read
  writeFileSync(join(rig.home, 'outside.txt'), 'mine\n')
  symlinkSync(join(rig.home, 'outside.txt'), join(ws.path, 'out.txt'))
  await assert.rejects(rig.rpc('fileRead', { ws: ws.id, path: 'out.txt' }), /out\.txt: not a file inside the workspace/)
  await assert.rejects(rig.rpc('fileWrite', { ws: ws.id, path: 'out.txt', text: 'theirs\n', was: 'mine\n' }), /not a file inside the workspace/)
  assert.equal(readFileSync(join(rig.home, 'outside.txt'), 'utf8'), 'mine\n')
  unlinkSync(join(ws.path, 'out.txt'))
  symlinkSync(rig.home, join(ws.path, 'up'))
  await assert.rejects(rig.rpc('fileRead', { ws: ws.id, path: 'up/outside.txt' }), /not a file inside the workspace/)
  unlinkSync(join(ws.path, 'up'))
  mkdirSync(join(ws.path, 'a/b'), { recursive: true })
  writeFileSync(join(ws.path, 'a/b/deep.txt'), 'deep\n')
  assert.equal((await rig.rpc('fileRead', { ws: ws.id, path: 'a/b/deep.txt' })).text, 'deep\n')
  rmSync(join(ws.path, 'a'), { recursive: true })
  await rig.rpc('fileNew', { ws: ws.id, path: 'sub/made.txt' })
  assert.ok(existsSync(join(ws.path, 'sub/made.txt')))
  await assert.rejects(rig.rpc('fileNew', { ws: ws.id, path: 'new.txt' }), /new\.txt is there already/)
  const d = await rig.rpc('diff', { ws: ws.id })
  assert.deepEqual(d.files.filter((f: any) => f.status === 'A').map((f: any) => [f.path, f.add]).sort(), [['from-setup', 1], ['more.txt', 1], ['new.txt', 2], ['sub/made.txt', 0]]) // in one ssh call

  // a shell there: exit closes it
  const sh = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell' })
  await until(async () => (await rig.screen(sh.id)).includes('$'), 'a prompt')
  await rig.rpc('input', { tab: sh.id, data: 'echo "tab=$LAKI_TAB"\r' })
  await until(async () => (await rig.screen(sh.id)).includes(`tab=${sh.id}`), 'its env')
  await rig.rpc('input', { tab: sh.id, data: 'exit\r' })
  await until(async () => !(await rig.rpc('state')).tabs.some((x: any) => x.id === sh.id), 'the tab closed')

  // deleting it removes the worktree there; the branch stays
  await rig.rpc('wsRm', { id: ws.id })
  assert.ok(!existsSync(ws.path))
})

test("Ship on a host: a nested repo an agent made there is refused and its config never runs; gone, the commit is Laki's tree, made there", async t => {
  const rig = await world(t)
  const ran = join(rig.home, 'ran')
  const evil = join(rig.home, 'evil.sh')
  writeFileSync(evil, `#!/bin/sh\necho "$PWD" >> ${ran}\n`, { mode: 0o755 })
  const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at, stdio: 'pipe', encoding: 'utf8' })
  const remote = join(rig.home, 'remote.git')
  git(rig.home, 'init', '-q', '--bare', remote)
  git(rig.repo, 'remote', 'add', 'origin', remote)
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found') // so gh pr create runs
  const p = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.equal(ws.host, 'devbox')
  git(ws.path, 'init', '-q', 'sub')
  writeFileSync(join(ws.path, 'sub/b'), 'y\n')
  git(join(ws.path, 'sub'), 'add', 'b')
  git(join(ws.path, 'sub'), 'commit', '-qm', 's')
  git(ws.path, 'add', 'sub')
  git(join(ws.path, 'sub'), 'config', 'core.fsmonitor', evil)
  writeFileSync(join(ws.path, 'sub/b'), 'dirty\n')
  writeFileSync(join(ws.path, 'x.txt'), 'x\n')
  git(ws.path, 'add', '-A') // what Ship's script ran there
  assert.ok(existsSync(ran), 'git add -A runs it: the trap is set')
  rmSync(ran)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'Shipped' }), /can't ship: "sub" is a git repo inside this workspace/)
  assert.ok(!(await rig.rpc('state')).tabs.some((x: any) => x.workspace === ws.id && x.name === 'ship'), 'no Ship tab')
  assert.ok(!existsSync(ran), `its config ran, in ${existsSync(ran) && readFileSync(ran, 'utf8')}`)
  rmSync(join(ws.path, 'sub'), { recursive: true }) // what the error says to do
  const tab = await rig.rpc('ship', { ws: ws.id, message: 'Shipped' })
  const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 15000)
  assert.equal(ended.code, 0, await rig.screen(tab.id))
  assert.equal(git(remote, 'ls-tree', '--name-only', ws.branch).trim().split('\n').includes('x.txt'), true)
  assert.equal(git(remote, 'ls-tree', ws.branch, 'sub'), '')
  const turns = () => readdirSync(join(rig.home, '.laki-host', readdirSync(join(rig.home, '.laki-host'))[0], 'turns')).sort().join(' ')
  await until(() => turns() === `${ws.id}.index ${ws.id}.ship`, `Laki's indexes, in its folder there (the PR's mark gone after its scan): ${turns()}`)
  assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), new RegExp(`^gh pr create --fill --head ${ws.branch}$`, 'm')) // no --base: origin's main was never fetched
  assert.ok(!existsSync(ran), 'its config ran')
})

test('laki project add host:path', async t => {
  const rig = await world(t)
  const r = await rig.cli('project', 'add', `devbox:${rig.repo}`)
  assert.equal(r.code, 0, r.err)
  assert.match((await rig.cli('project', 'ls')).out, /^repo-devbox {2}devbox:\/.*\/repo$/m)
})

test('a host that refuses says so, and makes nothing', async t => {
  const rig = await world(t)
  await assert.rejects(rig.rpc('projectAdd', { path: 'nohost:/srv/app' }), /ssh nohost: .*Connection refused/)
  await assert.rejects(rig.rpc('projectAdd', { path: `devbox:${rig.home}/missing` }), /no folder/)
  assert.equal((await rig.rpc('state')).projects.length, 0)
})

test('a dropped connection leaves the tabs to start again; Enter does', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', local: true })
  const tab = await until(() => rig.tab(ws.id), 'the agent')
  await until(async () => (await rig.tab(ws.id)).resumeId, 'its chat, from SessionStart')
  // the master goes (a network drop): its pid is in the control file
  const ctl = join(rig.data, 'ssh')
  const pid = Number(readFileSync(join(ctl, readdirSync(ctl)[0]), 'utf8'))
  process.kill(pid, 'SIGTERM')
  // tabs have connections of their own (a drop ends those too): the agent ends by hand here
  await rig.rpc('input', { tab: tab.id, data: '\x03' })
  await until(async () => (await rig.tab(ws.id)).status === 'exited', 'the agent ended')
  await rig.rpc('input', { tab: tab.id, data: '\r' })
  await until(async () => (await rig.tab(ws.id)).status !== 'exited' && (await rig.screen(tab.id)).includes(`--resume ${(await rig.tab(ws.id)).resumeId}`), 'started again (its chat), on a new connection')
  assert.ok(rig.fakeLog().filter(l => l.bin === 'ssh' && l.master === '1').length >= 2, 'reconnected')
})

// cloud workspaces: fakes/gh makes a codespace by cloning the project into $LAKI_CS_ROOT/<repo> (its /workspaces), and
// fakes/ssh reaches it here, as any host
async function cloudRig(t: any) {
  const root = mkdtempSync('/tmp/laki-cs-')
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const rig = await fresh(t, { env: { LAKI_CS_ROOT: root }, config: { setup: 'echo set > from-setup' } })
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:o/repo.git'], { cwd: rig.repo })
  mkdirSync(join(rig.home, 'gh'), { recursive: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ghSaid = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => /^gh (codespace|api -X)/.test(l))
  const cloud = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  return { root, rig, p, ghSaid, cloud }
}

test('a cloud workspace: a codespace made in the background, an SSH host of its own; stopped, started again, deleted', async t => {
  const { root, rig, p, ghSaid, cloud } = await cloudRig(t)
  const ask = { project: p.id, codespace: '', name: 'cloudy', preset: 'claude', prompt: 'hello' }
  // on unless turned off; only for a project on GitHub, refused before gh
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === p.id).github, true)
  await rig.rpc('settingsSet', { cloud: false })
  await assert.rejects(rig.rpc('wsNew', ask), /Cloud workspaces are off: Settings › General › Cloud workspaces/)
  await rig.rpc('settingsSet', { cloud: true })
  const plain = join(root, 'plain')
  execFileSync('git', ['clone', '-q', rig.repo, plain])
  execFileSync('git', ['remote', 'set-url', 'origin', 'https://gitlab.com/o/plain.git'], { cwd: plain })
  const other = await rig.rpc('projectAdd', { path: plain })
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === other.id).github, undefined)
  const said = () => (existsSync(rig.env.FAKE_LOG) ? ghSaid().length : 0)
  const before = said()
  await assert.rejects(rig.rpc('csMachines', { project: other.id }), /origin isn't on GitHub/)
  await assert.rejects(rig.rpc('wsNew', { ...ask, project: other.id }), /origin isn't on GitHub/)
  assert.equal(said(), before, 'gh not asked')
  rmSync(plain, { recursive: true, force: true })
  await rig.rpc('projectRm', { id: other.id }).catch(() => {})
  // a token without the codespace scope: said so, nothing made
  writeFileSync(join(rig.home, 'gh', 'cs-noscope'), '')
  await assert.rejects(rig.rpc('csMachines', { project: p.id }), /gh needs the codespace scope: run gh auth refresh -s codespace/)
  await assert.rejects(rig.rpc('wsNew', ask), /run gh auth refresh -s codespace/)
  unlinkSync(join(rig.home, 'gh', 'cs-noscope'))
  assert.deepEqual((await rig.rpc('csMachines', { project: p.id })).machines.map((m: any) => [m.name, m.cpus, m.perHour]), [['basicLinux32gb', 2, 0.18], ['standardLinux32gb', 4, 0.36]])
  await assert.rejects(rig.rpc('wsNew', { ...ask, codespace: 'huge' }), /no machine type huge for o\/repo/)
  await assert.rejects(rig.rpc('wsNew', { ...ask, local: true }), /not Local/)
  assert.equal((await rig.rpc('state')).workspaces.filter((w: any) => w.project === p.id).length, 0)

  // what .worktreeinclude names (an .env) is copied in before setup; one over 1 MB isn't
  writeFileSync(join(rig.repo, '.gitignore'), '.env\nbig.bin\nconf/\n')
  writeFileSync(join(rig.repo, '.worktreeinclude'), '.env\nbig.bin\nconf/local.json\n')
  writeFileSync(join(rig.repo, '.env'), 'KEY=1\n')
  writeFileSync(join(rig.repo, 'big.bin'), Buffer.alloc(2 << 20))
  mkdirSync(join(rig.repo, 'conf'))
  writeFileSync(join(rig.repo, 'conf', 'local.json'), '{}')
  execFileSync('git', ['add', '.gitignore', '.worktreeinclude'], { cwd: rig.repo })
  execFileSync('git', ['commit', '-qm', 'ignore'], { cwd: rig.repo })

  // wsNew answers at once; its tabs wait for the codespace
  const ws = await rig.rpc('wsNew', { ...ask, codespace: 'standardLinux32gb' })
  assert.deepEqual([ws.host, ws.path, ws.branch, ws.kind], ['laki-cs-cloudy', join(root, 'repo'), 'laki/cloudy', 'worktree'])
  const up = await until(async () => (w => w?.csState === 'Available' && w)(await cloud(ws.id)), 'the codespace up')
  const name = up.codespace
  assert.match(name, /^fake-repo-/)
  assert.ok(ghSaid().includes('gh codespace create -R o/repo -b main -m standardLinux32gb --default-permissions'))
  // its Host entry under Laki's name, in the config Laki's ssh reads before yours (ssh takes an option's first value)
  const cfg = join(rig.data, 'ssh', 'config')
  assert.match(readFileSync(cfg, 'utf8'), /^# .*\nInclude ".*\/ssh\/codespaces\/\*"\nInclude ~\/\.ssh\/config\n/)
  assert.match(readFileSync(join(rig.data, 'ssh', 'codespaces', ws.host), 'utf8'), new RegExp(`^Host laki-cs-cloudy\n\tUser codespace\n\tProxyCommand gh cs ssh -c ${name} --stdio`))
  // its branch, setup and agent there; the included files in it
  await until(() => existsSync(join(ws.path, 'from-setup')), 'setup ran there')
  assert.deepEqual([readFileSync(join(ws.path, '.env'), 'utf8'), existsSync(join(ws.path, 'conf', 'local.json')), existsSync(join(ws.path, 'big.bin'))], ['KEY=1\n', true, false])
  assert.equal(execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ws.path, encoding: 'utf8' }).trim(), 'laki/cloudy')
  await until(async () => (await rig.tab(ws.id))?.last === 'answer: hello' && (await rig.tab(ws.id)).status === 'idle', 'the turn, its hooks through the terminal')
  const tab = await until(async () => (await rig.tab(ws.id))?.resumeId && rig.tab(ws.id), 'its chat')
  const ssh = rig.fakeLog().filter(l => l.bin === 'ssh' && l.host === ws.host && !l.op)
  assert.ok(ssh.length >= 3 && ssh.every(l => l.cfg === cfg), "every connection with -F")

  // archived: stopped; restored: started again, its agent back on its chat
  await rig.rpc('wsArchive', { id: ws.id, ifClean: true })
  assert.ok(ghSaid().includes(`gh codespace stop -c ${name}`))
  assert.deepEqual((w => [w.archived, w.csState])(await cloud(ws.id)), [true, 'Shutdown'])
  // GitHub deletes a stopped one after its retention (gh's, else 30 days): a week before, Needs you says so, once;
  // Start and stop (csKeep) starts it over
  const DAY = 86400e3
  assert.ok(Math.abs((await cloud(ws.id)).csGoneAt - Date.now() - 30 * DAY) < 60e3, '30 days: gh said no retention')
  await rig.rpc('archivedTidy', { now: Date.now() + 22 * DAY })
  assert.equal((await cloud(ws.id)).csSoon, undefined, '22 days: not yet')
  for (let i = 0; i < 2; i++) await rig.rpc('archivedTidy', { now: Date.now() + 23 * DAY + 60e3 })
  assert.equal((await cloud(ws.id)).csSoon, true, '23 days: within a week')
  assert.equal(rig.out.split('is deleted by GitHub within a week').length, 2, 'said once')
  assert.ok(!ghSaid().some(l => l.endsWith(`${name}/start`)), 'archived: never started again (a turn ending after the archive)')
  writeFileSync(join(rig.home, 'gh', 'cs-retention'), '{"retention_period_minutes":20160}')
  await rig.rpc('csKeep', { ws: ws.id })
  const kept = await cloud(ws.id)
  assert.deepEqual([kept.csSoon, kept.csState, Math.abs(kept.csGoneAt - Date.now() - 14 * DAY) < 60e3], [undefined, 'Shutdown', true])
  for (let i = 0; i < 2; i++) await rig.rpc('archivedTidy', { now: Date.now() + 8 * DAY }) // twice: a tick's tidy in flight takes the first, at its own now
  assert.equal((await cloud(ws.id)).csSoon, true, 'its own 14 days: within a week again')
  await rig.rpc('wsRestore', { id: ws.id })
  assert.deepEqual((w => [w.csSoon, w.csGoneAt])(await cloud(ws.id)), [undefined, undefined], 'restored: no longer')
  await until(async () => (await cloud(ws.id)).csState === 'Available', 'started again')
  assert.ok(ghSaid().includes(`gh api -X POST user/codespaces/${name}/start`))
  await until(async () => (await rig.screen(tab.id)).includes(`--resume ${tab.resumeId}`), 'its agent resumed there')

  // deleted: the codespace too, and its Host entry
  await rig.rpc('wsRm', { id: ws.id })
  assert.ok(ghSaid().includes(`gh codespace delete -c ${name} --force`))
  assert.ok(!existsSync(join(rig.data, 'ssh', 'codespaces', ws.host)))
  assert.equal((await rig.rpc('state')).workspaces.length, 0)
})

test("a codespace gh can't make: the workspace and its tab say why; deleting it deletes nothing on GitHub", async t => {
  const { rig, p, ghSaid, cloud } = await cloudRig(t)
  writeFileSync(join(rig.home, 'gh', 'cs-fail'), 'error creating codespace: HTTP 402: You have reached your spending limit\n')
  const ws = await rig.rpc('wsNew', { project: p.id, codespace: '', preset: 'claude', prompt: 'hi' })
  const w = await until(async () => (x => x?.csState === 'Failed' && x)(await cloud(ws.id)), 'it failed')
  assert.equal(w.csError, 'gh codespace create: error creating codespace: HTTP 402: You have reached your spending limit')
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.screen(tab.id)).includes('spending limit'), 'its tab says why')
  await assert.rejects(rig.rpc('wsArchive', { id: ws.id }), /no codespace \(making it failed\): delete it/)
  await rig.rpc('wsRm', { id: ws.id })
  assert.ok(!ghSaid().some(l => l.startsWith('gh codespace delete')))
})

test("an SSH host's workspace: the Done check's scripts run there (a failure goes back to the agent), and a turn's changes and Undo", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  await rig.rpc('projectSet', { id: p.id, config: { test: 'test -f ok.txt && echo "$CI on the host"', check: { steps: ['test'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > a.txt' })
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const failed = await until(async () => ((await view()).check?.status === 'failed' ? (await view()).check : undefined), 'the check fails there', 20000)
  assert.deepEqual(failed.steps.map((s: { name: string; state: string }) => [s.name, s.state]), [['test', 'fail']])
  await until(async () => JSON.stringify(await rig.rpc('screen', { target: failed.tab, lines: 40 })).includes("Laki checked your work before telling the user it's done"), 'sent back to the agent')
  assert.ok(rig.fakeLog().some(l => l.bin === 'ssh' && l.host === 'devbox' && !l.op && !l.master), 'through ssh')
  writeFileSync(join(ws.path, 'ok.txt'), 'fixed\n') // the agent's fix, during its turn
  const passed = await until(async () => ((await view()).check?.status === 'passed' ? (await view()).check : undefined), 'it passes there', 20000)
  assert.match(passed.steps[0].out ?? '', /1 on the host/)
  // a turn's changes there, and its Undo: the file it made goes, through ssh
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle')
  await rig.rpc('send', { target: tab.id, text: 'run echo new > b.txt' })
  const ch = await until(async () => (x => x?.files?.some((f: any) => f.path === 'b.txt') && x)((await rig.tab(ws.id)).changes), "its turn's changes")
  assert.deepEqual(ch.files.map((f: any) => `${f.status} ${f.path}`), ['A b.txt'])
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle again')
  assert.deepEqual(await rig.rpc('turnUndo', { tab: tab.id }), { files: 1 })
  assert.ok(!existsSync(join(ws.path, 'b.txt')), 'removed on the host')
  assert.ok(existsSync(join(ws.path, 'a.txt')), "the earlier turn's stays")
})
