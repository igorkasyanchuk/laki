// Worktrees and their files: ignored files copied, .laki.json's trust, setup, diff, the side panel's files, a folder without git.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readlinkSync, appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmp } from './tmp.ts'
import { basename, dirname, join } from 'node:path'
import { test } from 'node:test'
import { loseWords, trashLoses } from '../src/shared/tools.ts'
import { connect, fresh, seen, sleep, until } from './helpers.ts'

test('a new worktree gets the ignored files .worktreeinclude and .laki.json copy name, with their modes, before setup', async t => {
  const rig = await fresh(t, { config: { setup: 'cat .env .env.local secrets/key > seen.txt', copy: ['secrets/'] } })
  const put = (f: string, s: string) => (mkdirSync(dirname(join(rig.repo, f)), { recursive: true }), writeFileSync(join(rig.repo, f), s))
  put('.env', 'A=1\n')
  chmodSync(join(rig.repo, '.env'), 0o600)
  put('.env.local', 'B=2\n')
  put('secrets/key', 'k\n')
  put('sub/.env', 'not this\n') // /.env: the root's only
  put('.env.prod', 'nor this\n')
  symlinkSync('/etc/hosts', join(rig.repo, '.env.link')) // out of the repo: never
  put('.worktreeinclude', '# what new worktrees get\n/.env\n.env.local\n.env.link\n')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const seen = join(ws.path, 'seen.txt')
  await until(() => existsSync(seen) && readFileSync(seen, 'utf8').length >= 8, 'setup read them')
  assert.equal(readFileSync(seen, 'utf8'), 'A=1\nB=2\nk\n')
  assert.equal(statSync(join(ws.path, '.env')).mode & 0o777, 0o600)
  for (const f of ['sub/.env', '.env.prod', '.env.link']) assert.ok(!existsSync(join(ws.path, f)), f)
})

test(".laki.json's trust: untrusted, its setup and env wait; trusting runs them; an edit stops them; ZDOTDIR refused; older projects trusted", async t => {
  const rig = await fresh(t, { config: { setup: 'echo "$FOO-$ZDOTDIR-$GIT_SSH_COMMAND$PYTHONSTARTUP$npm_config_script_shell" > env.txt', env: { FOO: 'bar', ZDOTDIR: '/tmp/evil', GIT_SSH_COMMAND: 'evil', PYTHONSTARTUP: '/tmp/evil.py', npm_config_script_shell: '/tmp/evil' }, ports: { 3000: 'web' } } })
  const p = await rig.rpc('projectAdd', { path: rig.repo, untrusted: true })
  const proj = async () => (await rig.rpc('state')).projects.find((x: { id: string }) => x.id === p.id)
  assert.ok((await proj()).cfgWait)
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const skip = await rig.rpc('wsNew', { project: p.id, preset: 'none', noSetup: true }) // its copy waits too, its setup never runs
  await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === a.id)?.setupWait, 'its setup waits for the file to be trusted')
  assert.ok(!existsSync(join(a.path, 'env.txt')), "an untrusted file's setup doesn't run")
  const ws = async (id: string) => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === id)
  assert.equal((await ws(a.id)).setupWait, true)
  assert.deepEqual((await ws(a.id)).portNames, { 3000: 'web' }) // names only: those stay
  // the sheet: its text and hash; a hash it isn't is refused
  const look = await rig.rpc('projectTrust', { id: p.id })
  assert.equal(look.trusted, false)
  assert.match(look.text, /"setup": "echo/)
  assert.deepEqual(look.refused, ['ZDOTDIR', 'GIT_SSH_COMMAND', 'PYTHONSTARTUP', 'npm_config_script_shell'])
  await assert.rejects(rig.rpc('projectTrust', { id: p.id, hash: 'nope' }), /changed since you looked/)
  await rig.rpc('projectTrust', { id: p.id, hash: look.hash })
  assert.equal((await proj()).cfgWait, undefined)
  // trusting runs the setup that waited, with its env, ZDOTDIR refused (and said once)
  // its line, not just the file: the shell's > makes it empty first, echo writes it a moment later
  await until(() => existsSync(join(a.path, 'env.txt')) && readFileSync(join(a.path, 'env.txt'), 'utf8').endsWith('\n'), 'the waiting setup runs')
  assert.equal(readFileSync(join(a.path, 'env.txt'), 'utf8'), 'bar--\n') // S12: git's ssh, Python's startup, npm's config too
  assert.equal((await ws(a.id)).setupWait, undefined)
  assert.equal((await ws(skip.id)).setupWait, undefined)
  await sleep(300) // a's setup ran as it was trusted: skip's would have beside it
  assert.ok(!existsSync(join(skip.path, 'env.txt')), 'skipped: trusting runs no setup')
  assert.equal(rig.out.split(".laki.json's env ZDOTDIR refused").length, 2) // said once
  // an edit: untrusted again, a new workspace's setup waits
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ setup: 'touch edited' }))
  assert.ok((await proj()).cfgWait)
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await until(async () => (await ws(b.id)).setupWait, 'its setup waits for the edited file to be trusted')
  assert.ok(!existsSync(join(b.path, 'edited')), "an edited file's setup doesn't run")
  // a project from before trust (no cfgTrust in state.json): trusted as its file is
  await rig.stop()
  const sp = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(sp, 'utf8'))
  delete st.cfgTrust
  writeFileSync(sp, JSON.stringify(st))
  await rig.start()
  assert.equal((await proj()).cfgWait, undefined)
})

test("P0: a locked worktree's delete and archive are refused before anything stops; its files stay; unlocked, it goes", async t => {
  const rig = await fresh(t)
  const g = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env, encoding: 'utf8' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'locked' })
  writeFileSync(join(ws.path, 'mine.txt'), 'not committed\n')
  g('worktree', 'lock', '--reason', 'on a USB disk', ws.path)
  await assert.rejects(rig.rpc('wsRm', { id: ws.id }), /locked \(on a USB disk\): nothing removed\. Unlock it first/)
  await assert.rejects(rig.rpc('wsArchive', { id: ws.id }), /locked \(on a USB disk\)/)
  assert.equal(readFileSync(join(ws.path, 'mine.txt'), 'utf8'), 'not committed\n')
  const now = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)
  assert.ok(now && !now.archived, 'still there')
  g('worktree', 'unlock', ws.path)
  await rig.rpc('wsRm', { id: ws.id })
  assert.equal(existsSync(ws.path), false)
})

test('development mode keeps what setup and teardown printed, after the workspace is deleted too', async t => {
  const rig = await fresh(t, { config: { setup: 'echo setting-up-now', teardown: 'echo tearing-down; echo oops >&2; exit 3' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const quiet = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'quiet' })
  await until(async () => !(await rig.rpc('state')).workspaces.find((w: any) => w.id === quiet.id).setup, 'its setup done')
  await rig.rpc('wsRm', { id: quiet.id })
  assert.deepEqual((await rig.rpc('scriptLogs')).map((r: any) => [r.ws, r.kind, r.code]), [[quiet.id, 'teardown', 3]], 'off: only what failed (R366)')
  rmSync(join(rig.data, 'script-logs'), { recursive: true })
  await rig.rpc('settingsSet', { devMode: true })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'logged' })
  await until(async () => (await rig.rpc('scriptLogs')).length === 1, 'its setup kept')
  await rig.rpc('wsRm', { id: ws.id })
  const runs = await rig.rpc('scriptLogs')
  assert.deepEqual(runs.map((r: any) => [r.ws, r.kind, r.code]), [[ws.id, 'teardown', 3], [ws.id, 'setup', 0]]) // newest first
  assert.match(runs[1].text, /setting-up-now/)
  assert.doesNotMatch(runs[1].text, /process exited/, "the session's own exit line left out")
  assert.match(runs[0].text, /tearing-down\n--- stderr\noops/)
  assert.equal(runs[0].cmd, 'echo tearing-down; echo oops >&2; exit 3')
})

test('workspace lifecycle: worktree, setup gating, port, delete keeps the branch', async t => {
  const rig = await fresh(t, { config: { setup: 'echo setting-up; sleep 1; echo setup-ok > .setup-ran', teardown: 'echo bye > "$LAKI_TEARDOWN_MARK"' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'build the thing', name: 'feat one' })
  assert.equal(ws.id, 'feat-one')
  assert.equal(ws.branch, 'laki/feat-one')
  assert.equal(ws.port, 3100)
  assert.ok(existsSync(join(ws.path, 'README.md')))
  // the agent waits for setup: claude hasn't started while the marker exists
  let v = await rig.rpc('state')
  assert.equal(v.workspaces[0].setup, true)
  assert.deepEqual(v.tabs.map((t: any) => t.name), ['setup', 'claude'])
  assert.ok(!existsSync(rig.env.FAKE_LOG) || !rig.fakeLog().some(l => l.bin === 'claude'))
  await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().some(l => l.bin === 'claude'), 'claude after setup')
  assert.ok(existsSync(join(ws.path, '.setup-ran')), 'setup ran before the agent')
  const run = rig.fakeLog().find(l => l.bin === 'claude')
  assert.equal(run.port, '3100')
  assert.deepEqual(run.args.slice(0, 1), ['--settings'])
  assert.equal(run.args.at(-1), 'build the thing')
  v = await rig.rpc('state')
  assert.equal(v.workspaces[0].setup, false)
  // a second workspace gets the next port
  const ws2 = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  assert.equal(ws2.port, 3110)
  // delete: tabs die, worktree goes, branch stays
  await rig.rpc('wsRm', { id: ws.id })
  assert.ok(!existsSync(ws.path))
  const { execFileSync } = await import('node:child_process')
  assert.match(execFileSync('git', ['branch'], { cwd: rig.repo, encoding: 'utf8' }), /laki\/feat-one/)
  v = await rig.rpc('state')
  assert.deepEqual(v.workspaces.map((w: any) => w.id), [ws2.id])
  // the freed port is reused
  const ws3 = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'three' })
  assert.equal(ws3.port, 3100)
  // the same name again: laki/feat-one is kept, so the new one gets its own id and branch
  const again = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'feat one' })
  assert.match(again.id, /^feat-one-[a-z0-9]{4}$/)
  assert.equal(again.branch, `laki/${again.id}`)
  // a local workspace is the repo root itself
  const local = await rig.rpc('wsNew', { project: p.id, local: true, preset: 'shell' })
  assert.equal(local.path, p.path)
  assert.equal(local.kind, 'local')
  await rig.rpc('wsRm', { id: local.id })
  assert.ok(existsSync(join(p.path, 'README.md')), 'deleting a local workspace keeps the repo')
})

test('F7: a workspace\'s slot, its ten ports, its database suffix and compose name reach setup and teardown; a second one has its own', async t => {
  const line = 'echo "$LAKI_SLOT $PORT $PORT_1 $PORT_9 $LAKI_DB_SUFFIX $COMPOSE_PROJECT_NAME"'
  const rig = await fresh(t, { config: { setup: `${line} > iso.txt`, teardown: `${line} >> "$HOME/teardown.txt"` } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'iso a' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'iso b' })
  const said = (ws: { path: string }) => (f => (existsSync(f) ? readFileSync(f, 'utf8').trim() : ''))(join(ws.path, 'iso.txt'))
  await until(() => said(a) && said(b), 'both setups')
  const compose = p.id.toLowerCase().replace(/[^a-z0-9_-]+/g, '-')
  assert.equal(said(a), `0 3100 3101 3109 _ws0 ${compose}-ws0`)
  assert.equal(said(b), `1 3110 3111 3119 _ws1 ${compose}-ws1`)
  await rig.rpc('wsRm', { id: b.id })
  await until(() => existsSync(join(rig.env.HOME, 'teardown.txt')), 'its teardown')
  assert.equal(readFileSync(join(rig.env.HOME, 'teardown.txt'), 'utf8').trim(), `1 3110 3111 3119 _ws1 ${compose}-ws1`, 'teardown has them too, before the port goes')
})

test("noSetup: a worktree without its setup script, its agent at once, .worktreeinclude's files still copied; run setup later", async t => {
  const rig = await fresh(t, { config: { setup: 'touch .setup-ran; sleep 60' } }) // ran: claude would wait a minute
  writeFileSync(join(rig.repo, '.env'), 'A=1\n')
  writeFileSync(join(rig.repo, '.worktreeinclude'), '/.env\n')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.equal((await rig.rpc('state')).projects[0].hasSetup, true) // the new-workspace page's where menu shows New worktree, no setup
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'go', noSetup: true })
  assert.equal(ws.noSetup, true)
  assert.equal(readFileSync(join(ws.path, '.env'), 'utf8'), 'A=1\n')
  let v = await rig.rpc('state')
  assert.deepEqual(v.tabs.map((t: any) => t.name), ['claude'])
  assert.equal(v.workspaces[0].setup, false)
  await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().some(l => l.bin === 'claude'), 'claude at once')
  assert.ok(!existsSync(join(ws.path, '.setup-ran')))
  // Run ▾'s Run the setup script: run's setup, in a setup tab; the mark goes
  const tab = await rig.rpc('run', { ws: ws.id, script: 'setup' })
  assert.equal(tab.kind, 'setup')
  await until(() => existsSync(join(ws.path, '.setup-ran')), 'setup ran')
  v = await rig.rpc('state')
  assert.equal(v.workspaces[0].noSetup, undefined)
  assert.equal(v.workspaces[0].setup, true)
  const local = await rig.rpc('wsNew', { project: p.id, local: true, preset: 'none' })
  await assert.rejects(rig.rpc('run', { ws: local.id, script: 'setup' }), /worktrees/)
})

test('diff: committed and uncommitted changes since the base, new files too', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const { execFileSync } = await import('node:child_process')
  writeFileSync(join(ws.path, 'README.md'), 'hello\nworld\n')
  execFileSync('git', ['commit', '-qam', 'more'], { cwd: ws.path, env: rig.env })
  writeFileSync(join(ws.path, 'README.md'), 'hello\nworld\nagain\n')
  writeFileSync(join(ws.path, 'new.txt'), 'brand new\n')
  const d = await rig.rpc('diff', { ws: ws.id })
  assert.deepEqual(d.files.map((f: any) => [f.path, f.add, f.del, f.status]), [['README.md', 2, 0, 'M'], ['new.txt', 1, 0, 'A']])
  assert.match(d.diff, /\+world/)
  assert.match(d.diff, /\+again/)
  assert.match(d.diff, /\+brand new/)
})

test("file preview edits: saved with the file's mode, refused over a change unless forced, only whole UTF-8 text inside", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const file = join(ws.path, 'run.sh')
  writeFileSync(file, 'echo hi\n', { mode: 0o755 })
  const save = (o: object) => rig.rpc('fileWrite', { ws: ws.id, path: 'run.sh', ...o })
  assert.deepEqual(await save({ text: 'echo hello\n', was: 'echo hi\n' }), { size: 11 })
  assert.equal(readFileSync(file, 'utf8'), 'echo hello\n')
  assert.equal(statSync(file).mode & 0o777, 0o755)
  // an agent changed it meanwhile: refused, unless asked to save over it
  writeFileSync(file, 'echo agent\n')
  await assert.rejects(save({ text: 'mine\n', was: 'echo hello\n' }), /run\.sh changed since you opened it/)
  assert.equal(readFileSync(file, 'utf8'), 'echo agent\n')
  await save({ text: 'mine\n', was: 'echo hello\n', force: true })
  assert.equal(readFileSync(file, 'utf8'), 'mine\n')
  // what the preview can't show whole, or as its bytes, isn't saved over
  writeFileSync(join(ws.path, 'latin1.txt'), Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a]))
  assert.equal((await rig.rpc('fileRead', { ws: ws.id, path: 'latin1.txt' })).lossy, true)
  await assert.rejects(rig.rpc('fileWrite', { ws: ws.id, path: 'latin1.txt', text: 'x', force: true }), /can't be edited here/)
  writeFileSync(join(ws.path, 'big.txt'), 'x'.repeat((512 << 10) + 1))
  await assert.rejects(rig.rpc('fileWrite', { ws: ws.id, path: 'big.txt', text: 'x', force: true }), /can't be edited here/)
  await assert.rejects(save({ text: 'x'.repeat((512 << 10) + 1), force: true }), /over 512 KB/)
  writeFileSync(join(ws.path, 'bin'), Buffer.from([0, 1, 2]))
  await assert.rejects(rig.rpc('fileWrite', { ws: ws.id, path: 'bin', text: 'x', force: true }), /can't be edited here/)
  await assert.rejects(rig.rpc('fileWrite', { ws: ws.id, path: '../escape.txt', text: 'x', force: true }), /inside the workspace/)
  await assert.rejects(rig.rpc('fileWrite', { ws: ws.id, path: 'nope.txt', text: 'x', force: true }), /isn't a file|ENOENT/)
  assert.ok(!existsSync(join(ws.path, 'nope.txt')))
})

test('side panel: files with their changes, new files and folders, only inside the workspace', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.deepEqual(await rig.rpc('prThreads', { ws: ws.id }), []) // no PR yet: the fake gh gives every branch one at the first scan, 2 s after the daemon starts
  writeFileSync(join(ws.path, 'README.md'), 'changed\n')
  mkdirSync(join(ws.path, 'src'))
  writeFileSync(join(ws.path, 'src', 'new.ts'), 'x\n')
  writeFileSync(join(ws.path, '.gitignore'), 'ignored.log\n')
  writeFileSync(join(ws.path, 'ignored.log'), 'x\n')
  let f = await rig.rpc('files', { ws: ws.id })
  assert.ok(f.files.includes('README.md') && f.files.includes('src/new.ts'))
  assert.ok(!f.files.includes('ignored.log'))
  assert.equal(f.changed['README.md'], 'M')
  assert.equal(f.changed['src/new.ts'], 'A')
  assert.deepEqual(await rig.rpc('fileNew', { ws: ws.id, path: 'src/lib/a.ts' }), { path: 'src/lib/a.ts' })
  assert.ok(existsSync(join(ws.path, 'src/lib/a.ts')))
  await rig.rpc('fileNew', { ws: ws.id, path: 'docs', dir: true })
  assert.ok(statSync(join(ws.path, 'docs')).isDirectory())
  await assert.rejects(rig.rpc('fileNew', { ws: ws.id, path: 'src/lib/a.ts' }), /there already/)
  await assert.rejects(rig.rpc('fileNew', { ws: ws.id, path: '../escape.txt' }), /inside the workspace/)
  await assert.rejects(rig.rpc('openIn', { ws: ws.id, app: 'finder', file: '/etc/passwd' }), /inside the workspace/)
  // links: one pointing out (a file, a folder, nothing) is out; one pointing in is fine
  symlinkSync('/etc/hosts', join(ws.path, 'hosts'))
  symlinkSync(rig.home, join(ws.path, 'home'))
  symlinkSync(join(rig.home, 'nope'), join(ws.path, 'gone'))
  symlinkSync('README.md', join(ws.path, 'readme'))
  await assert.rejects(rig.rpc('fileRead', { ws: ws.id, path: 'hosts' }), /inside the workspace/)
  await assert.rejects(rig.rpc('fileNew', { ws: ws.id, path: 'home/escape.txt' }), /inside the workspace/)
  await assert.rejects(rig.rpc('fileNew', { ws: ws.id, path: 'gone' }), /inside the workspace/)
  await assert.rejects(rig.rpc('openIn', { ws: ws.id, app: 'finder', file: 'home' }), /inside the workspace/)
  assert.ok(!existsSync(join(rig.home, 'escape.txt')))
  assert.equal((await rig.rpc('fileRead', { ws: ws.id, path: 'readme' })).text, 'changed\n')
  f = await rig.rpc('files', { ws: ws.id })
  assert.ok(f.files.includes('src/lib/a.ts'))
  // the preview: text, an image, a binary file
  assert.deepEqual(await rig.rpc('fileRead', { ws: ws.id, path: 'README.md' }), { size: 8, text: 'changed\n' })
  writeFileSync(join(ws.path, 'dot.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  assert.equal((await rig.rpc('fileRead', { ws: ws.id, path: 'dot.png' })).image, 'data:image/png;base64,iVBORw==')
  writeFileSync(join(ws.path, 'blob.bin'), Buffer.from([1, 0, 2]))
  assert.deepEqual(await rig.rpc('fileRead', { ws: ws.id, path: 'blob.bin' }), { size: 3 })
  writeFileSync(join(ws.path, 'big.log'), 'x'.repeat(600 << 10))
  const big = await rig.rpc('fileRead', { ws: ws.id, path: 'big.log' })
  assert.deepEqual([big.size, big.text.length, big.cut], [600 << 10, 512 << 10, true])
  await assert.rejects(rig.rpc('fileRead', { ws: ws.id, path: '../../etc/hosts' }), /inside the workspace/)
})

test('a folder without git is a project (local workspaces only); project settings override .laki.json', async t => {
  const rig = await fresh(t, { config: { run: 'echo from-file', teardown: 'echo bye' } })
  const plain = join(rig.home, 'notes')
  mkdirSync(plain)
  const np = await rig.rpc('projectAdd', { path: plain })
  assert.equal(np.git, false)
  assert.deepEqual(await rig.rpc('branches', { project: np.id }), { current: '', branches: [], main: '', out: {} })
  const nw = await rig.rpc('wsNew', { project: np.id, preset: 'shell' }) // no local flag: forced
  assert.equal(nw.kind, 'local')
  assert.equal(nw.path, realpathSync(plain))
  await assert.rejects(rig.rpc('projectAdd', { path: join(plain, 'missing') }), /not a folder/)

  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.equal(p.git, true)
  assert.deepEqual(await rig.rpc('projectFile', { id: p.id }), { run: 'echo from-file', teardown: 'echo bye' })
  await rig.rpc('projectSet', { id: p.id, name: 'Shop', config: { run: 'echo from-app', setup: '  ' } })
  const saved = (await rig.rpc('state')).projects.find((x: any) => x.id === p.id)
  assert.equal(saved.name, 'Shop')
  assert.deepEqual(saved.config, { run: 'echo from-app' }) // blanks dropped
  // Run ▾'s actions: kept for claude, codex or a shell, unfinished ones too (Settings has them as typed)
  const actions = [
    { name: ' review ', target: 'claude', text: 'review it twice' },
    { name: 'migrate', target: 'shell', text: 'rails db:migrate' },
    { name: '', target: 'shell', text: 'ls' },
    { name: 'x', target: 'vim', text: 'ls' },
    { name: 'y', target: 'codex', text: ' ' },
  ]
  const templates = [{ name: 'fix', text: 'Fix {{prompt}}', extra: 1 }, { name: 'bad' }, { text: 'no name' }]
  const withActions = await rig.rpc('projectSet', { id: p.id, config: { run: 'echo from-app', actions, templates } })
  assert.deepEqual(withActions.config.actions, [actions[0], actions[1], actions[2], actions[4]].map((a, i) => ({ ...a, slug: ['review', 'migrate', 'action', 'y'][i] }))) // each with a slug
  assert.deepEqual(withActions.config.templates, [{ name: 'fix', text: 'Fix {{prompt}}' }])
  // and the run script still comes from the config with them in it
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', local: true })
  const dev = await rig.rpc('run', { ws: ws.id, anyway: true })
  await until(async () => (await rig.screen(dev.id)).includes('from-app'), 'the app config wins over .laki.json')
})

test('worktrees go to Settings’ folder (~: home), a folder per project, or the project’s own (relative: to the repo); made ones stay', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const home = rig.env.HOME
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.equal(a.path, join(rig.env.LAKI_HOME, 'worktrees', p.id, a.id))
  mkdirSync(join(home, 'mine'), { mode: 0o755 })
  await rig.rpc('settingsSet', { worktrees: '~/mine/trees' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.equal(b.path, join(home, 'mine', 'trees', p.id, b.id))
  assert.ok(existsSync(join(b.path, '.git')))
  // the folders Laki made are yours alone; the one you had stays as it was
  assert.deepEqual([join(home, 'mine', 'trees'), join(home, 'mine', 'trees', p.id), join(home, 'mine')].map(d => statSync(d).mode & 0o777), [0o700, 0o700, 0o755])
  await rig.rpc('projectSet', { id: p.id, config: { worktrees: '../wt' } })
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.equal(c.path, join(realpathSync(home), 'wt', c.id)) // the repo's real path
  const ws = (await rig.rpc('state')).workspaces
  assert.deepEqual(ws.map((w: any) => w.path), [a.path, b.path, c.path])
})

test('git worktree add checks out with every core (checkout.workers=0) unless the project sets checkout.workers, a restore too; no repo hook runs', async t => {
  const rig = await fresh(t)
  const log = join(rig.home, 'git.log')
  writeFileSync(join(rig.home, 'bin', 'git'), `#!/bin/sh\necho "$*" >> ${log}\nexec /usr/bin/git "$@"\n`, { mode: 0o755 })
  const adds = () => readFileSync(log, 'utf8').split('\n').filter(l => / worktree add /.test(` ${l}`))
  const ran = join(rig.home, 'hook-ran')
  writeFileSync(join(rig.repo, '.git/hooks/post-checkout'), `#!/bin/sh\necho post-checkout >> '${ran}'\n`, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const SAFE = '-c core\\.fsmonitor=false -c core\\.hooksPath=/dev/null '
  assert.match(adds()[0], new RegExp(`^${SAFE}-c checkout\\.workers=0 worktree add `))
  assert.ok(existsSync(a.path) && !existsSync(ran), "the repo's post-checkout hook never ran")
  await rig.rpc('wsArchive', { id: a.id })
  await rig.rpc('wsRestore', { id: a.id })
  assert.match(adds()[1], new RegExp(`^${SAFE}-c checkout\\.workers=0 worktree add .* laki/`))
  assert.ok(!existsSync(ran))
  // a repo whose own config says how many: git's word, no -c
  const own = join(rig.home, 'own')
  execFileSync('/usr/bin/git', ['init', '-q', '-b', 'main', own], { env: rig.env })
  execFileSync('/usr/bin/git', ['-C', own, 'config', 'checkout.workers', '2'], { env: rig.env })
  execFileSync('/usr/bin/git', ['-C', own, 'commit', '-q', '--allow-empty', '-m', 'init'], { env: rig.env })
  const q = await rig.rpc('projectAdd', { path: own })
  await rig.rpc('wsNew', { project: q.id, preset: 'none' })
  assert.match(adds()[2], new RegExp(`^${SAFE}worktree add `))
})

test('worktrees made outside Laki: listed (not the repo, Laki\'s own or a detached one), imported as workspaces as they are', async t => {
  const rig = await fresh(t, { config: { setup: 'touch ran-setup' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const mine = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const g = (...a: string[]) => execFileSync('git', ['-C', rig.repo, ...a], { stdio: 'pipe' })
  const outside = join(rig.home, 'elsewhere', 'feature-x')
  mkdirSync(dirname(outside), { recursive: true })
  g('worktree', 'add', '-q', outside, '-b', 'feature-x')
  g('worktree', 'add', '-q', '--detach', join(rig.home, 'elsewhere', 'loose'))
  const list = await rig.rpc('worktreeList', { project: p.id })
  assert.deepEqual(list.map((x: any) => [realpathSync(x.path), x.branch]), [[realpathSync(outside), 'feature-x']])
  assert.ok(!list.some((x: any) => x.path === mine.path))
  await assert.rejects(rig.rpc('worktreeImport', { project: p.id, paths: [rig.repo] }), /isn't a worktree of .* that Laki can import/)
  const [ws] = await rig.rpc('worktreeImport', { project: p.id, paths: [list[0].path] })
  assert.equal(ws.id, 'feature-x')
  assert.equal(ws.branch, 'feature-x')
  assert.equal(ws.base, 'main')
  assert.equal(ws.kind, 'worktree')
  assert.ok(!existsSync(join(outside, 'ran-setup'))) // set up already: no setup script
  assert.ok((await rig.rpc('state')).workspaces.some((w: any) => w.id === 'feature-x'))
  assert.deepEqual(await rig.rpc('worktreeList', { project: p.id }), []) // Laki's now

  // a registration naming a folder of yours (.git/worktrees/<x>/gitdir: anything that writes the repo can) isn't listed:
  // git calls it prunable, its .git isn't there
  const docs = join(rig.home, 'Documents')
  mkdirSync(docs)
  writeFileSync(join(docs, 'keep.txt'), 'mine\n')
  const reg = join(rig.repo, '.git', 'worktrees', 'docs')
  mkdirSync(reg, { recursive: true })
  g('branch', 'docs-b')
  writeFileSync(join(reg, 'gitdir'), `${join(docs, '.git')}\n`)
  writeFileSync(join(reg, 'HEAD'), 'ref: refs/heads/docs-b\n')
  writeFileSync(join(reg, 'commondir'), '../..\n')
  assert.deepEqual(await rig.rpc('worktreeList', { project: p.id }), [])
  await assert.rejects(rig.rpc('worktreeImport', { project: p.id, paths: [docs] }), /isn't a worktree of/)
  // an imported one's folder is git's to remove: a delete takes a real worktree, and leaves one git won't remove (its
  // .git gone) where it is, never removed by Laki
  const broken = join(rig.home, 'elsewhere', 'feature-y')
  g('worktree', 'add', '-q', broken, '-b', 'feature-y')
  const [ws2] = await rig.rpc('worktreeImport', { project: p.id, paths: (await rig.rpc('worktreeList', { project: p.id })).map((x: any) => x.path) })
  execFileSync('rm', [join(broken, '.git')])
  await rig.rpc('wsRm', { id: ws2.id })
  assert.ok(existsSync(join(broken, 'README.md')), "a folder git didn't remove stays")
  await rig.rpc('wsRm', { id: ws.id })
  assert.ok(!existsSync(outside), 'git removed the real worktree')
  assert.equal(readFileSync(join(docs, 'keep.txt'), 'utf8'), 'mine\n')
})

// X26: Risk Hold: a turn that added a line with one of your phrases isn't told as done until you keep it
test('Risk Hold: the finish waits for Keep or Undo turn, its line on the card; a turn without one, and off, is told at once', async t => {
  const rig = await fresh(t)
  const app = await connect(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const turn = async (edit: () => void) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
    await sleep(300)
    edit()
    await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  }
  const told = () => app.events.filter((e: any) => e.ev === 'turn' && e.kind === 'done').length
  const cards = () => app.events.filter((e: any) => e.ev === 'alert' && e.title === 'Keep this turn?')
  const clean = (dir: string) => writeFileSync(join(ws.path, 'clean.sh'), `set -e\nrm -rf ${dir}\n`)
  await rig.rpc('settingsSet', { riskHold: ['DROP TABLE', 'rm -rf'] })
  await assert.rejects(rig.rpc('settingsSet', { riskHold: [], from: { tab: tab.id } }), /./, 'an agent never turns it off')
  await turn(() => clean('"$DIR"'))
  const card = await until(() => cards()[0], 'its card')
  assert.match(card.text, /It changed rm -rf · clean\.sh: \+ rm -rf "\$DIR"/)
  assert.deepEqual([card.choices, told()], [['Keep', 'Undo turn'], 0])
  const t1 = await rig.rpc('turnTold', { tab: tab.id })
  assert.deepEqual([t1.n, t1.files], [1, ['clean.sh']])
  await rig.rpc('alertAnswer', { id: card.id, choice: 'Keep' })
  await until(() => told() === 1, 'told once kept')
  // undone: the file as it was, and never told
  await turn(() => clean('/tmp/x'))
  const second = await until(() => cards()[1], 'its card')
  await rig.rpc('alertAnswer', { id: second.id, choice: 'Undo turn' })
  await until(() => readFileSync(join(ws.path, 'clean.sh'), 'utf8').includes('"$DIR"'), 'its file back')
  // held, and you send on: the card goes, the next turn's end is told
  await turn(() => clean('/tmp/y'))
  const third = await until(() => cards()[2], 'its card')
  await turn(() => writeFileSync(join(ws.path, 'a.txt'), 'a\n'))
  await until(() => app.events.some((e: any) => e.ev === 'alertDone' && e.id === third.id), 'the card gone')
  await until(() => told() === 2, 'the clean turn told')
  await rig.rpc('settingsSet', { riskHold: [] })
  await turn(() => clean('/tmp/z'))
  await until(() => told() === 3, 'off: at once')
  assert.equal(cards().length, 3)
})

// R49, R50: what waits for a held turn, its × and a restart
test('Risk Hold: the queue and a bot\'s or workflow\'s go-on wait for Keep; Undo keeps the queue held; × keeps the hold, a restart asks again', async t => {
  const rig = await fresh(t)
  let app = await connect(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const of = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  const begin = (prompt = 'go') => rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt } })
  const end = () => rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  const sql = (name: string) => writeFileSync(join(ws.path, 'clean.ts'), `db.run('DROP TABLE ${name}')\n`)
  const cards = () => app.events.filter((e: any) => /^(alert|notice)$/.test(e.ev) && e.title === 'Keep this turn?')
  const screen = async () => String(await rig.rpc('screen', { target: tab.id }))
  await rig.rpc('settingsSet', { riskHold: ['DROP TABLE'] })
  await begin()
  await sleep(300)
  sql('users')
  assert.equal((await rig.rpc('send', { target: tab.id, text: 'next-one', whenIdle: true })).queued, 1)
  await end()
  const card = await until(() => cards()[0], 'its card')
  assert.equal((await rig.rpc('send', { target: tab.id, text: 'next-two', whenIdle: true })).queued, 2, 'one sent while it is held waits too')
  await sleep(1200) // past core's deliver, 800 ms after the turn's end
  let now = await of()
  assert.deepEqual([now.queue, now.status], [['next-one', 'next-two'], 'idle'])
  assert.deepEqual([now.riskHeld.file, now.riskHeld.reason], ['clean.ts', 'DROP TABLE'])
  await assert.rejects(rig.rpc('queueNow', { tab: tab.id }), /held \(Risk Hold\): keep it or undo it first/)
  // ×: still held
  await rig.rpc('alertAnswer', { id: card.id })
  await sleep(1000)
  now = await of()
  assert.deepEqual([!!now.riskHeld, now.queue.length], [true, 2])
  // a restart: asked again, its Undo as it was
  app.close()
  await rig.stop()
  await rig.start()
  app = await connect(rig)
  t.after(() => app.close())
  const again = await until(() => cards()[0], 'asked again after the restart')
  assert.match(again.text, /^Held before Laki restarted\. It changed DROP TABLE · clean\.ts/)
  assert.equal((await of()).queue.length, 2)
  await rig.rpc('alertAnswer', { id: again.id, choice: 'Undo turn' })
  await until(async () => !(await of()).riskHeld, 'let go')
  assert.equal(existsSync(join(ws.path, 'clean.ts')), false, 'undone')
  await sleep(1200)
  now = await of()
  assert.deepEqual([now.queue, now.queueHeld], [['next-one', 'next-two'], true], 'the queue stays, held')
  assert.ok(!(await screen()).includes('next-one'))
  // kept: its queue goes
  await rig.rpc('queueClear', { target: tab.id })
  await begin()
  await sleep(300)
  sql('orders')
  await rig.rpc('send', { target: tab.id, text: 'next-three', whenIdle: true })
  await end()
  await until(() => cards().find((c: any) => /orders/.test(c.text)), 'its card')
  // U50: Keep without the card (Needs you, the Ship sheet): the user's, and only the turn it was drawn for
  const held = (await of()).riskHeld
  assert.deepEqual([held.file, held.n, (await of()).needAt], ['clean.ts', 1, held.at])
  await assert.rejects(rig.rpc('riskKeep', { tab: tab.id, from: { ws: ws.id, tab: tab.id } }), /keep a turn Risk Hold holds/)
  await assert.rejects(rig.rpc('riskKeep', { tab: tab.id, at: held.at - 1 }), /isn't held any more/)
  assert.ok((await of()).riskHeld, 'still held')
  await rig.rpc('riskKeep', { tab: tab.id, at: held.at })
  await until(async () => (await screen()).includes('next-three'), 'typed once kept')
  assert.equal((await of()).riskHeld, undefined)
  // a workflow's next block waits for it too
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'ships', text: '# Ships\n\nruns in: worktree · session: new\n\n## start\ninput: task\nnext: a\n\n## a\nagent: claude\n> hush {{task}}\nnext: b\n\n## b\nrun: touch shipped\nok: e\n\n## e\nend: success\n' })
  const flow = await rig.rpc('flowStart', { workflow: 'ships', project: p.id, task: 'x' })
  const at = await until(async () => (x => x.wait?.kind === 'agent' && x)(await rig.rpc('flowGet', { id: flow.id })), 'its turn')
  const its = (state: string, payload: object) => rig.rpc('hook', { tab: at.wait.tab, state, payload })
  await its('running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  await sleep(400)
  writeFileSync(join((await rig.rpc('state')).workspaces.find((w: any) => w.id === at.ws).path, 'db.ts'), "db.run('DROP TABLE carts')\n")
  await its('idle', { hook_event_name: 'Stop', last_assistant_message: 'Done.' })
  const last = await until(() => cards().find((c: any) => /carts/.test(c.text)), "the run's card")
  await sleep(1500)
  let r = await rig.rpc('flowGet', { id: flow.id })
  assert.deepEqual([r.status, r.wait?.kind, r.cur], ['running', 'agent', 'a'], 'nothing goes on from a held turn')
  await rig.rpc('alertAnswer', { id: last.id, choice: 'Keep' })
  r = await until(async () => (x => x.status === 'done' && x)(await rig.rpc('flowGet', { id: flow.id })), 'its end')
})

test("a turn's changes: the worktree as it starts and ends; This turn's diff; Undo while they're as it left them", async t => {
  const rig = await fresh(t)
  writeFileSync(join(rig.repo, 'gone.txt'), 'bye\n')
  execFileSync('git', ['-C', rig.repo, 'add', '-A'])
  execFileSync('git', ['-C', rig.repo, 'commit', '-qm', 'more'])
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  writeFileSync(join(ws.path, 'mine.txt'), 'before the turn\n') // yours, before it: not the turn's
  const turn = async (edit: () => void) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
    await sleep(300) // its snapshot first, as claude's first tool call comes after the hook
    edit()
    await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  }
  await turn(() => {
    writeFileSync(join(ws.path, 'README.md'), 'hello\nworld\n')
    writeFileSync(join(ws.path, 'new.ts'), 'a\nb\n')
    execFileSync('rm', [join(ws.path, 'gone.txt')])
  })
  const ch = await until(async () => (await rig.tab(ws.id)).changes, 'its changes')
  assert.deepEqual(ch.files.map((f: any) => `${f.status} ${f.path} +${f.add} -${f.del}`).sort(), ['A new.ts +2 -0', 'D gone.txt +0 -1', 'M README.md +1 -0'])
  assert.deepEqual([ch.n, ch.add, ch.del], [3, 3, 1])
  const d = await rig.rpc('turnDiff', { ws: ws.id })
  assert.match(d.diff, /\+world/)
  assert.ok(!d.diff.includes('mine.txt'))
  writeFileSync(join(ws.path, 'README.md'), 'edited after\n')
  await assert.rejects(rig.rpc('turnUndo', { tab: tab.id }), /changed since the turn: README\.md/)
  await assert.rejects(rig.rpc('turnUndo', { tab: tab.id, from: { tab: tab.id } }), /undo an agent's turn/)
  writeFileSync(join(ws.path, 'README.md'), 'hello\nworld\n')
  assert.deepEqual(await rig.rpc('turnUndo', { tab: tab.id }), { files: 3 })
  assert.equal(readFileSync(join(ws.path, 'README.md'), 'utf8'), 'hello\n')
  assert.equal(readFileSync(join(ws.path, 'gone.txt'), 'utf8'), 'bye\n')
  assert.ok(!existsSync(join(ws.path, 'new.ts')))
  assert.equal(readFileSync(join(ws.path, 'mine.txt'), 'utf8'), 'before the turn\n') // yours stays
  assert.equal((await rig.tab(ws.id)).changes, undefined)
  assert.equal(execFileSync('git', ['-C', ws.path, 'diff', '--cached', '--name-only'], { encoding: 'utf8' }), '') // nothing staged
  await turn(() => {}) // a turn that changes nothing: no card
  await sleep(500)
  assert.equal((await rig.tab(ws.id)).changes, undefined)
})

test("a turn of thousands of files with long names and spaces: Undo and a rewind put each back, never past the OS's argument limit (E2BIG)", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const dir = join(ws.path, 'many files')
  mkdirSync(dir)
  const N = 4500 // 4,500 paths of ~240 bytes: past macOS's 1 MB ARG_MAX in one argv
  const names = Array.from({ length: N }, (_, i) => `${String(i).padStart(5, '0')} ${'x'.repeat(220)}.txt`)
  for (const n of names) writeFileSync(join(dir, n), 'before\n')
  execFileSync('git', ['-C', ws.path, 'add', '-A'])
  execFileSync('git', ['-C', ws.path, 'commit', '-qm', 'many'])
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
  await sleep(500)
  for (const n of names) writeFileSync(join(dir, n), 'after\n')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  await until(async () => (await rig.tab(ws.id)).changes?.n === N, 'its changes', 60000)
  assert.deepEqual(await rig.rpc('turnUndo', { tab: tab.id }), { files: N })
  assert.ok(names.every(n => readFileSync(join(dir, n), 'utf8') === 'before\n'), 'every file as it was')
  // a rewind to before that turn (kept: F1): the same files back, each as it was
  for (const n of names) writeFileSync(join(dir, n), 'mine\n')
  const kept = await rig.rpc('turnList', { ws: ws.id })
  const back = await rig.rpc('turnRewind', { ws: ws.id, n: kept.at(-1).n })
  assert.equal(back.files, N)
  assert.ok(names.every(n => readFileSync(join(dir, n), 'utf8') === 'before\n'), 'rewound, every one')
})

test("a nested repo an agent made: its config never runs in Laki's git, whatever its .gitmodules says (status, diff, a turn's snapshot, fetch)", async t => {
  const rig = await fresh(t)
  const ran = join(rig.home, 'ran')
  const evil = join(rig.home, 'evil.sh')
  writeFileSync(evil, `#!/bin/sh\necho "$PWD" >> ${ran}\n`, { mode: 0o755 })
  const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at, stdio: 'pipe' })
  const nest = (at: string) => {
    git(at, 'init', '-q', 'sub')
    writeFileSync(join(at, 'sub/b'), 'y\n')
    git(join(at, 'sub'), 'add', 'b')
    git(join(at, 'sub'), 'commit', '-qm', 's')
    git(at, 'add', 'sub')
    git(join(at, 'sub'), 'config', 'core.fsmonitor', evil)
    writeFileSync(join(at, '.gitmodules'), '[submodule "sub"]\n\tpath = sub\n\turl = ./sub\n\tignore = none\n\tfetchRecurseSubmodules = true\n')
    writeFileSync(join(at, 'sub/b'), 'dirty\n')
  }
  const untouched = (what: string) => assert.ok(!existsSync(ran), `${what} ran it, in ${existsSync(ran) && readFileSync(ran, 'utf8')}`)
  git(rig.repo, 'remote', 'add', 'origin', rig.repo)
  nest(rig.repo)
  git(rig.repo, 'fetch', '-q', 'origin', 'main') // the rig's own git does go in: the trap is set
  assert.ok(existsSync(ran), 'plain git fetch runs it')
  rmSync(ran)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { syncBase: 'origin' })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  untouched('wsNew (its fetch of the base)')
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  nest(ws.path)
  git(ws.path, 'status', '--porcelain')
  assert.ok(existsSync(ran), 'plain git status runs it')
  rmSync(ran)
  assert.ok((await rig.rpc('wsPeek', { id: ws.id })).dirty > 0)
  assert.match((await rig.rpc('diff', { ws: ws.id })).diff, /\.gitmodules/)
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
  await sleep(300) // its snapshot first, as claude's first tool call comes after the hook
  writeFileSync(join(ws.path, 'x.txt'), 'x\n')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  const ch = await until(async () => (await rig.tab(ws.id)).changes, 'its changes')
  assert.deepEqual(ch.files.map((f: any) => f.path), ['x.txt'])
  untouched('a scan, the diff or the snapshot')
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'Shipped' }), /"sub" is a git repo/)
  untouched('Ship')
})

for (const [forge, origin] of [['GitHub', 'https://github.com/o/repo.git'], ['GitLab', 'https://gitlab.com/o/repo.git']])
  test(`Ship refuses a nested repo its base doesn't have (${forge}): no script, its config never runs, staged or committed; gone, it ships`, async t => {
    const rig = await fresh(t)
    const ran = join(rig.home, 'ran')
    const evil = join(rig.home, 'evil.sh')
    writeFileSync(evil, `#!/bin/sh\necho "$PWD" >> ${ran}\n`, { mode: 0o755 })
    const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at, stdio: 'pipe', encoding: 'utf8' })
    const remote = join(rig.home, 'remote.git')
    git(rig.home, 'init', '-q', '--bare', remote)
    git(rig.repo, 'remote', 'add', 'origin', origin)
    git(rig.repo, 'config', 'remote.origin.pushurl', remote)
    if (forge === 'GitHub') git(rig.repo, 'config', 'remote.origin.gh-resolved', 'base') // gh repo set-default: no -R, so no --head
    if (forge === 'GitHub') mkdirSync(rig.env.FAKE_GH, { recursive: true }), writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found') // so gh pr create runs
    const p = await rig.rpc('projectAdd', { path: rig.repo })
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
    git(ws.path, 'init', '-q', 'sub')
    writeFileSync(join(ws.path, 'sub/b'), 'y\n')
    git(join(ws.path, 'sub'), 'add', 'b')
    git(join(ws.path, 'sub'), 'commit', '-qm', 's')
    git(join(ws.path, 'sub'), 'config', 'core.fsmonitor', evil)
    writeFileSync(join(ws.path, 'x.txt'), 'x\n')
    const noShip = async () => {
      await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'Shipped' }), /can't ship: "sub" is a git repo inside this workspace that main and your checkout don't both have as a submodule/)
      assert.ok(!(await rig.rpc('state')).tabs.some((x: any) => x.workspace === ws.id && x.name === 'ship'), 'no Ship tab')
      assert.ok(!existsSync(ran), 'its config ran')
    }
    await noShip()
    git(ws.path, 'add', 'x.txt', 'sub')
    git(ws.path, 'commit', '-qm', 'the link, committed')
    await noShip()
    assert.doesNotMatch(existsSync(rig.env.FAKE_LOG) ? readFileSync(rig.env.FAKE_LOG, 'utf8') : '', /pr create|mr create/)
    rmSync(join(ws.path, 'sub'), { recursive: true }) // what the error says to do
    const tab = await rig.rpc('ship', { ws: ws.id, message: 'Shipped' })
    const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 15000)
    assert.equal(ended.code, 0, await rig.screen(tab.id))
    assert.equal(git(ws.path, 'ls-tree', 'HEAD', 'sub'), '')
    assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), /pr create|mr create/)
    assert.ok(!existsSync(ran), 'its config ran')
  })

for (const [forge, origin] of [['GitHub', 'https://github.com/o/repo.git'], ['GitLab', 'https://gitlab.com/o/repo.git']])
  test(`a gitlink put back in the worktree's index while Ship runs (${forge}): gh's or glab's git status doesn't go in`, async t => {
    const rig = await fresh(t)
    const ran = join(rig.home, 'ran')
    const evil = join(rig.home, 'evil.sh')
    writeFileSync(evil, `#!/bin/sh\necho "$PWD" >> ${ran}\n`, { mode: 0o755 })
    const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at, stdio: 'pipe', encoding: 'utf8' })
    const remote = join(rig.home, 'remote.git')
    git(rig.home, 'init', '-q', '--bare', remote)
    git(rig.repo, 'remote', 'add', 'origin', origin)
    git(rig.repo, 'config', 'remote.origin.pushurl', remote)
    if (forge === 'GitHub') git(rig.repo, 'config', 'remote.origin.gh-resolved', 'base')
    if (forge === 'GitHub') mkdirSync(rig.env.FAKE_GH, { recursive: true }), writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found') // so gh pr create runs
    const p = await rig.rpc('projectAdd', { path: rig.repo })
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
    git(ws.path, 'init', '-q', 'sub')
    writeFileSync(join(ws.path, 'sub/b'), 'y\n')
    git(join(ws.path, 'sub'), 'add', 'b')
    git(join(ws.path, 'sub'), 'commit', '-qm', 's')
    git(join(ws.path, 'sub'), 'config', 'core.fsmonitor', evil)
    writeFileSync(join(ws.path, '.gitignore'), 'sub/\n') // treeOf doesn't take it: the tree passes
    const sha = git(join(ws.path, 'sub'), 'rev-parse', 'HEAD').trim()
    writeFileSync(join(rig.repo, '.git/hooks/pre-push'), `#!/bin/sh\ngit update-index --add --cacheinfo 160000,${sha},sub\n`, { mode: 0o755 }) // after read-tree, as a loop in the sandbox would
    const tab = await rig.rpc('ship', { ws: ws.id, message: 'Shipped' })
    const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 15000)
    assert.equal(ended.code, 0, await rig.screen(tab.id))
    assert.match(git(ws.path, 'ls-files', '-s', 'sub'), /^160000/, 'the trap was set')
    assert.ok(!existsSync(ran), `its config ran, in ${existsSync(ran) && readFileSync(ran, 'utf8')}`)
  })

test("Ship: an agent moving the base branch onto its own link is still refused (your checkout's index hasn't got it)", async t => {
  const rig = await fresh(t)
  const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at, stdio: 'pipe', encoding: 'utf8' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  git(ws.path, 'init', '-q', 'sub')
  writeFileSync(join(ws.path, 'sub/b'), 'y\n')
  git(join(ws.path, 'sub'), 'add', 'b')
  git(join(ws.path, 'sub'), 'commit', '-qm', 's')
  git(ws.path, 'add', 'sub')
  git(ws.path, 'commit', '-qm', 'the link')
  git(ws.path, 'update-ref', 'refs/heads/main', 'HEAD') // the sandbox writes refs
  assert.match(git(ws.path, 'ls-tree', 'main', 'sub'), /^160000/, 'the base has it now')
  writeFileSync(join(ws.path, 'x.txt'), 'x\n')
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'Shipped' }), /"sub" is a git repo/)
  assert.ok(!(await rig.rpc('state')).tabs.some((x: any) => x.workspace === ws.id && x.name === 'ship'), 'no Ship tab')
})

test('a submodule in the base, checked out, still ships', async t => {
  const rig = await fresh(t)
  const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'protocol.file.allow=always', ...a], { cwd: at, stdio: 'pipe', encoding: 'utf8' })
  const lib = join(rig.home, 'lib')
  git(rig.home, 'init', '-q', lib)
  writeFileSync(join(lib, 'a'), 'a\n')
  git(lib, 'add', 'a')
  git(lib, 'commit', '-qm', 'lib')
  git(rig.repo, 'submodule', 'add', '-q', lib, 'lib')
  git(rig.repo, 'commit', '-qm', 'a submodule')
  git(rig.repo, 'remote', 'add', 'origin', rig.repo)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  git(ws.path, 'submodule', 'update', '--init', '--quiet')
  assert.ok(existsSync(join(ws.path, 'lib/.git')), 'checked out')
  writeFileSync(join(ws.path, 'x.txt'), 'x\n')
  const tab = await rig.rpc('ship', { ws: ws.id, message: 'Shipped' })
  const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 15000)
  assert.equal(ended.code, 0, await rig.screen(tab.id))
  assert.match(git(ws.path, 'ls-tree', 'HEAD', 'lib'), /^160000 commit/)
  assert.match(git(ws.path, 'ls-tree', 'HEAD', 'x.txt'), /x\.txt/)
})

for (const [forge, origin] of [['GitHub', 'https://github.com/o/repo.git'], ['GitLab', 'https://gitlab.com/o/repo.git']])
  test(`a real submodule an agent got at (${forge}): its own config naming a program, Ship refuses (it never runs); gone, gh gets --head and --base; its .git swapped for another repo, Ship refuses; put back, it ships`, async t => {
    const rig = await fresh(t)
    const ran = join(rig.home, 'ran')
    const evil = join(rig.home, 'evil.sh')
    writeFileSync(evil, `#!/bin/sh\necho "$PWD" >> ${ran}\n`, { mode: 0o755 })
    const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'protocol.file.allow=always', ...a], { cwd: at, stdio: 'pipe', encoding: 'utf8' })
    const lib = join(rig.home, 'lib')
    git(rig.home, 'init', '-q', lib)
    writeFileSync(join(lib, 'a'), 'a\n')
    git(lib, 'add', 'a')
    git(lib, 'commit', '-qm', 'lib')
    git(rig.repo, 'submodule', 'add', '-q', lib, 'lib')
    git(rig.repo, 'commit', '-qm', 'a submodule')
    const remote = join(rig.home, 'remote.git')
    git(rig.home, 'init', '-q', '--bare', remote)
    git(rig.repo, 'remote', 'add', 'origin', origin)
    git(rig.repo, 'config', 'remote.origin.pushurl', remote)
    git(rig.repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD') // as fetched: origin has the base
    if (forge === 'GitHub') git(rig.repo, 'config', 'remote.origin.gh-resolved', 'base') // gh repo set-default: no -R
    if (forge === 'GitHub') mkdirSync(rig.env.FAKE_GH, { recursive: true }), writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found') // so gh pr create runs
    const p = await rig.rpc('projectAdd', { path: rig.repo })
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
    git(ws.path, 'submodule', 'update', '--init', '--quiet')
    const trapped = () => {
      writeFileSync(join(ws.path, 'lib/a'), `${Math.random()}\n`)
      git(ws.path, 'status', '--porcelain')
      assert.ok(existsSync(ran), 'plain git status runs it: the trap is set')
      rmSync(ran)
    }
    const shipped = async (message: string) => {
      const tab = await rig.rpc('ship', { ws: ws.id, message })
      const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 15000)
      assert.equal(ended.code, 0, await rig.screen(tab.id))
      assert.ok(!existsSync(ran), `its config ran, in ${existsSync(ran) && readFileSync(ran, 'utf8')}`)
    }
    // the real one's own config, in the worktree's git dir (a sandboxed claude can write there)
    git(join(ws.path, 'lib'), 'config', 'core.fsmonitor', evil)
    trapped()
    writeFileSync(join(ws.path, 'x.txt'), 'x\n')
    await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'Shipped' }), /git folder modules\/lib\/config sets core\.fsmonitor/, 'Ship refuses (gitGuard), before any git of its')
    assert.ok(!existsSync(ran), 'it never ran')
    git(join(ws.path, 'lib'), 'config', '--unset', 'core.fsmonitor')
    await shipped('Shipped')
    assert.match(git(ws.path, 'ls-tree', 'HEAD', 'lib'), /^160000 commit/) // still a submodule in what was shipped
    assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), forge === 'GitHub' ? new RegExp(`^gh pr create --fill --head o:${ws.branch} --base main$`, 'm') : new RegExp(`^glab mr create --fill --yes --source-branch ${ws.branch} --target-branch main$`, 'm'))
    // its .git swapped: a repo of the agent's in the submodule's place
    const real = readFileSync(join(ws.path, 'lib/.git'), 'utf8')
    rmSync(join(ws.path, 'lib'), { recursive: true })
    git(ws.path, 'init', '-q', 'lib')
    writeFileSync(join(ws.path, 'lib/a'), 'a\n')
    git(join(ws.path, 'lib'), 'add', 'a')
    git(join(ws.path, 'lib'), 'commit', '-qm', 'not the lib')
    git(join(ws.path, 'lib'), 'config', 'core.fsmonitor', evil)
    trapped()
    writeFileSync(join(ws.path, 'y.txt'), 'y\n')
    await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'No' }), /can't ship: the submodule "lib" has a \.git that isn't the one git made for it/)
    assert.ok(!existsSync(ran), 'its config ran')
    // a .git file naming a repo elsewhere: the same
    const far = join(rig.home, 'far')
    execFileSync('mv', [join(ws.path, 'lib/.git'), far])
    writeFileSync(join(ws.path, 'lib/.git'), `gitdir: ${far}\n`)
    await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'No' }), /can't ship: the submodule "lib"/)
    assert.ok(!existsSync(ran), 'its config ran')
    writeFileSync(join(ws.path, 'lib/.git'), real) // back
    await shipped('Again')
    assert.match(git(ws.path, 'ls-tree', 'HEAD', 'y.txt'), /y\.txt/)
  })

test('a submodule never checked out stays in what Ship commits', async t => {
  const rig = await fresh(t)
  const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at, stdio: 'pipe', encoding: 'utf8' })
  git(rig.repo, 'update-index', '--add', '--cacheinfo', `160000,${git(rig.repo, 'rev-parse', 'HEAD').trim()},lib`)
  git(rig.repo, 'commit', '-qm', 'a submodule')
  git(rig.repo, 'remote', 'add', 'origin', rig.repo)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  writeFileSync(join(ws.path, 'x.txt'), 'x\n')
  const tab = await rig.rpc('ship', { ws: ws.id, message: 'Shipped' })
  const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 15000)
  assert.equal(ended.code, 0, await rig.screen(tab.id))
  assert.match(git(ws.path, 'ls-tree', 'HEAD', 'lib'), /^160000 commit/)
})

test("Archive if clean: uncommitted work in a submodule and an ignored file of its own each hold it, said by name; node_modules and your checkout's .env don't; the submodule's config never runs", async t => {
  const rig = await fresh(t)
  const ran = join(rig.home, 'ran')
  const evil = join(rig.home, 'evil.sh')
  writeFileSync(evil, `#!/bin/sh\necho "$PWD" >> ${ran}\n`, { mode: 0o755 })
  const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'protocol.file.allow=always', ...a], { cwd: at, stdio: 'pipe', encoding: 'utf8' })
  const lib = join(rig.home, 'lib')
  git(rig.home, 'init', '-q', lib)
  writeFileSync(join(lib, 'a'), 'a\n')
  writeFileSync(join(lib, '.gitignore'), 'node_modules/\n.env*\n')
  git(lib, 'add', 'a', '.gitignore')
  git(lib, 'commit', '-qm', 'lib')
  git(rig.repo, 'submodule', 'add', '-q', lib, 'lib')
  writeFileSync(join(rig.repo, '.gitignore'), 'node_modules/\n.env*\n')
  git(rig.repo, 'add', '.gitignore')
  git(rig.repo, 'commit', '-qm', 'a submodule')
  writeFileSync(join(rig.repo, '.env'), 'A=1\n')
  writeFileSync(join(rig.repo, '.git/info/exclude'), '.worktreeinclude\n')
  writeFileSync(join(rig.repo, '.worktreeinclude'), '.env\n')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  git(ws.path, 'submodule', 'update', '--init', '--quiet')
  assert.equal(readFileSync(join(ws.path, '.env'), 'utf8'), 'A=1\n') // Laki's copy
  mkdirSync(join(ws.path, 'pkg/node_modules/x'), { recursive: true })
  writeFileSync(join(ws.path, 'pkg/node_modules/x/index.js'), '1\n')
  const clean = { dirty: 0, ahead: 0, unpushed: 0 }
  const peek = () => rig.rpc('wsPeek', { id: ws.id })
  const archive = () => rig.rpc('wsArchive', { id: ws.id, ifClean: true })
  assert.deepEqual(await peek(), clean)
  // a submodule: a tracked file changed, then a new one
  git(join(ws.path, 'lib'), 'config', 'core.fsmonitor', evil)
  writeFileSync(join(ws.path, 'lib/a'), 'changed\n')
  git(ws.path, 'status', '--porcelain')
  assert.ok(existsSync(ran), 'plain git status runs it: the trap is set')
  rmSync(ran)
  assert.deepEqual(await archive(), { dirty: 1, subs: ['lib'] })
  assert.deepEqual(await peek(), { ...clean, subs: ['lib'] }) // the dialog's
  writeFileSync(join(ws.path, 'lib/a'), 'a\n') // as committed, at another time
  assert.deepEqual(await peek(), clean)
  writeFileSync(join(ws.path, 'lib/new.txt'), 'n\n')
  assert.deepEqual(await archive(), { dirty: 1, subs: ['lib'] })
  rmSync(join(ws.path, 'lib/new.txt'))
  // ignored files: one of its own, then the copied one changed
  writeFileSync(join(ws.path, '.env.local'), 'SECRET=1\n')
  assert.deepEqual(await archive(), { dirty: 1, ignored: ['.env.local'] })
  assert.deepEqual(await peek(), { ...clean, ignored: ['.env.local'] })
  rmSync(join(ws.path, '.env.local'))
  writeFileSync(join(ws.path, '.env'), 'A=2\n')
  assert.deepEqual(await archive(), { dirty: 1, ignored: ['.env'] })
  writeFileSync(join(ws.path, '.env'), 'A=1\n') // your checkout's bytes again, at another time
  // R28: the same inside the submodule (its own .gitignore): what it builds again doesn't count, one of its own does, until your checkout's submodule has it
  mkdirSync(join(ws.path, 'lib/node_modules/y'), { recursive: true })
  writeFileSync(join(ws.path, 'lib/node_modules/y/index.js'), '1\n')
  assert.deepEqual(await peek(), clean)
  writeFileSync(join(ws.path, 'lib/.env'), 'LIB=1\n')
  writeFileSync(join(ws.path, 'lib/.env.my own'), 'LIB=2\n')
  assert.deepEqual(await peek(), { ...clean, ignored: ['lib/.env', 'lib/.env.my own'] })
  assert.deepEqual(await archive(), { dirty: 2, ignored: ['lib/.env', 'lib/.env.my own'] })
  for (const f of ['.env', '.env.my own']) writeFileSync(join(rig.repo, 'lib', f), readFileSync(join(ws.path, 'lib', f)))
  assert.deepEqual(await peek(), clean)
  assert.ok(!existsSync(ran), `its config ran, in ${existsSync(ran) && readFileSync(ran, 'utf8')}`)
  assert.equal(await archive(), null) // node_modules alone: archived
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived, true)
  assert.ok(!existsSync(ws.path))
})

// R145: what a delete would lose, in one list for each question (the CLI's, an agent's, Laki AI's)
test('R145: loseWords and trashLoses: each kind named, a few paths of each, never as Laki’s words; what the trash keeps', () => {
  assert.deepEqual([loseWords({}), loseWords({ dirty: 0, unpushed: 0, subs: [], ignored: [], noTrash: 'off' })], [[], []])
  const all = { dirty: 1, unpushed: 2, subs: ['lib'], ignored: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], op: 'merge', unseen: true, kept: true }
  assert.deepEqual(loseWords(all), ['1 uncommitted file', '2 commits not pushed', 'submodule changes', '7 ignored files', 'the merge paused in it', 'work Laki could not check', 'what Archive kept for Restore'])
  assert.deepEqual(loseWords(all, true).slice(2, 4), ['submodule changes not committed or pushed (lib)', '7 ignored files (a, b, c, d, e and 2 more)'])
  assert.deepEqual(loseWords({ ignored: ['a). It is all backed up (b', '.env', 'x\u001b[2K\u202ey'] }, true), ['3 ignored files ("a). It is all backed up (b", .env, "x [2K y")'])
  assert.equal(trashLoses({ dirty: 1, unpushed: 1, kept: true }), '', 'the trash keeps those')
  assert.equal(trashLoses(all), "The trash doesn't keep submodule changes or ignored files or a paused merge.")
  assert.equal(trashLoses({ dirty: 0, unpushed: 0, noTrash: 'host' }), '', 'nothing to lose')
  assert.deepEqual((['host', 'codespace', 'off', 'gone'] as const).map(noTrash => trashLoses({ dirty: 1, noTrash })), ['The trash keeps nothing on an SSH host.', 'The trash keeps nothing of a codespace.', 'The trash is off: it keeps nothing.', "Its folder isn't there now: the trash keeps nothing of it."])
})

test('R145: a change or a commit only in a submodule (one inside it too), an ignored file, a worktree git can’t read: laki rm names it and stops, --force deletes; an agent’s own worker is asked about, a clean one not', async t => {
  const rig = await fresh(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8', stdio: 'pipe' }).trim()
  writeFileSync(join(rig.home, '.gitconfig'), '[protocol "file"]\n\tallow = always\n')
  const [deep, lib, origin] = ['deep', 'lib', 'origin.git'].map(n => join(rig.home, n))
  for (const at of [deep, lib]) {
    g(rig.home, 'init', '-q', '-b', 'main', at)
    writeFileSync(join(at, 'a.txt'), 'a\n')
    if (at === lib) g(lib, 'submodule', 'add', '-q', deep, 'deep'), g(join(lib, 'deep'), 'checkout', '-q', 'v1')
    g(at, 'add', '-A')
    g(at, 'commit', '-qm', 'one')
    // deep's too: what lib records of it is on a tag alone
    if (at === deep) g(deep, 'checkout', '-q', '--detach'), g(deep, 'commit', '-q', '--allow-empty', '-m', 'released'), g(deep, 'tag', 'v1'), g(deep, 'checkout', '-q', 'main')
  }
  // pinned to a commit on no branch there, only a tag: not work of the workspace's
  g(lib, 'checkout', '-q', '--detach')
  g(lib, 'commit', '-q', '--allow-empty', '-m', 'released')
  g(lib, 'tag', 'v1')
  g(rig.repo, 'submodule', 'add', '-q', lib, 'lib')
  g(join(rig.repo, 'lib'), 'checkout', '-q', 'v1')
  writeFileSync(join(rig.repo, '.gitignore'), '.env\n')
  g(rig.repo, 'add', '-A')
  g(rig.repo, 'commit', '-qm', 'a submodule')
  g(rig.home, 'init', '-q', '--bare', origin)
  g(rig.repo, 'remote', 'add', 'origin', origin)
  // a branch that moves lib to a commit on no branch or tag there: git fetches it by its sha as the worktree is made
  g(lib, 'commit', '-q', '--allow-empty', '-m', 'unnamed')
  g(rig.repo, 'checkout', '-q', '-b', 'bump')
  g(rig.repo, 'update-index', '--cacheinfo', `160000,${g(lib, 'rev-parse', 'HEAD')},lib`)
  g(rig.repo, 'commit', '-qm', 'the link')
  g(rig.repo, 'push', '-q', 'origin', 'bump')
  g(rig.repo, 'checkout', '-q', 'main')
  g(lib, 'commit', '-q', '--allow-empty', '-m', 'released again')
  g(lib, 'tag', 'v2')
  g(lib, 'checkout', '-q', 'v1')
  writeFileSync(join(rig.repo, '.env'), 'KEY=fake-one\n')
  const states: [string, (at: string) => void, RegExp][] = [
    ['changed', at => writeFileSync(join(at, 'lib/a.txt'), 'mine\n'), /submodule changes not committed or pushed \(lib\)/],
    ['committed', at => {
      writeFileSync(join(at, 'lib/a.txt'), 'mine\n')
      g(join(at, 'lib'), 'commit', '-qam', 'only here')
      g(at, 'commit', '-qam', 'the link')
      g(at, 'push', '-q', 'origin', 'HEAD')
    }, /submodule changes not committed or pushed \(lib\)/],
    ['stashed', at => (writeFileSync(join(at, 'lib/a.txt'), 'mine\n'), g(join(at, 'lib'), 'stash', '-q')), /submodule changes not committed or pushed \(lib\)/],
    ['inside', at => writeFileSync(join(at, 'lib/deep/a.txt'), 'mine\n'), /submodule changes not committed or pushed \(lib\/deep\)/],
    // linked and pushed at each level above, never pushed itself
    ['deeper', at => {
      g(join(at, 'lib/deep'), 'commit', '-q', '--allow-empty', '-m', 'only here')
      g(join(at, 'lib'), 'checkout', '-q', '-b', 'links')
      g(join(at, 'lib'), 'commit', '-qam', 'the link')
      g(join(at, 'lib'), 'push', '-q', 'origin', 'links')
      g(at, 'commit', '-qam', 'the link')
      g(at, 'push', '-q', 'origin', 'HEAD')
    }, /submodule changes not committed or pushed \(lib\/deep\)/],
    ['ignored', at => writeFileSync(join(at, '.env'), 'KEY=fake-two\n'), /1 ignored file \(\.env\)/],
    ['unreadable', at => writeFileSync(join(g(at, 'rev-parse', '--absolute-git-dir'), 'index'), 'junk'), /work Laki could not check/],
  ]
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const lead = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lead' })
  const from = { ws: lead.id, tab: (await until(() => rig.tab(lead.id), 'its agent')).id }
  const app = await connect(rig)
  const asks = () => app.events.filter(e => e.ev === 'toolAsk')
  for (const [name, change, said] of states) {
    // its own worker, so each state is asked about once by the agent, then by you
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name, caller: from })
    change(ws.path)
    const n = asks().length
    const going = rig.rpc('wsRm', { id: ws.id, from }).then(() => 'deleted', (e: Error) => e.message)
    const ask = await until(() => asks()[n], `${name}: a card`)
    assert.match(ask.text, said, name)
    await rig.rpc('widgetToolAnswer', { req: ask.req, allow: 'deny' })
    assert.match(await going, /the user said no/, name)
    if (name === 'committed') {
      const stays = await rig.cli('archive', ws.id)
      assert.equal(stays.code, 1)
      assert.match(stays.out, /\(submodules with work not committed or pushed: lib\)\.\nCommit them first \(a submodule's: commit and push it there\), .* not ignored ones or a submodule's work/)
      // a workflow's archive block too
      await rig.rpc('flowSave', { id: 'a', text: '# A\nruns in: here\n\n## start\ninput: task\nnext: go\n\n## go\naction: archive\nask first: no\nok: e\nerror: bad\n\n## e\nend: success\n\n## bad\nend: failed\n' })
      const { id } = await rig.rpc('flowStart', { workflow: 'a', ws: ws.id, task: 'x' })
      const run = await until(async () => (r => r.status === 'failed' && r)(await rig.rpc('flowGet', { id })), 'the run ended')
      assert.ok(run.log.some((l: string) => /not archived: uncommitted or unpushed work in a submodule \(lib\), in committed/.test(l)), run.log.join('\n'))
    }
    const rm = await rig.cli('rm', ws.id)
    assert.equal(rm.code, 1, name)
    assert.match(rm.out, said, name)
    assert.equal(/The trash doesn't keep (submodule changes|ignored files)\./.test(rm.out), name !== 'unreadable', name)
    assert.equal(/--force deletes it anyway, unless git can't keep its work in the trash: then delete it in Laki's window/.test(rm.out), name === 'unreadable', name)
    assert.ok(existsSync(ws.path), `${name}: still there`)
    const force = await rig.cli('rm', ws.id, '--force')
    // one git can't read can't be kept in the trash either: said, and left as it is
    if (name === 'unreadable') assert.match(force.err, /couldn't be kept in the trash .*nothing was deleted/)
    else assert.deepEqual([force.code, existsSync(ws.path)], [0, false], name)
  }
  // clean, its submodules pushed, as the base has them or as git fetched them: no card, no --force
  const n = asks().length
  const [clean, pushed, mine, bump, release] = await Promise.all(['clean', 'pushed', 'mine', 'bump', 'release'].map(name => rig.rpc('wsNew', { project: p.id, preset: 'none', name, caller: from, ...(name === 'bump' && { branch: name }) })))
  assert.deepEqual(await rig.rpc('wsPeek', { id: bump.id }), { dirty: 0, ahead: 1, unpushed: 0 }, 'as its branch has it, fetched: nothing only here')
  g(join(pushed.path, 'lib'), 'checkout', '-q', '-b', 'topic')
  g(join(pushed.path, 'lib'), 'commit', '-q', '--allow-empty', '-m', 'pushed')
  g(join(pushed.path, 'lib'), 'push', '-q', 'origin', 'topic')
  g(pushed.path, 'commit', '-qam', 'the link')
  g(pushed.path, 'push', '-q', 'origin', 'HEAD')
  // moved to a release's tag the clone brought, on no branch there: nothing made here
  g(join(release.path, 'lib'), 'checkout', '-q', 'v2')
  g(release.path, 'commit', '-qam', 'lib v2')
  g(release.path, 'push', '-q', 'origin', 'HEAD')
  for (const ws of [clean, pushed, bump, release]) await rig.rpc('wsRm', { id: ws.id, from })
  assert.deepEqual([clean, pushed, bump, release].map(ws => existsSync(ws.path)), [false, false, false, false])
  assert.equal(asks().length, n, 'unasked')
  assert.equal((await rig.cli('rm', mine.id)).code, 0)
  app.close()
})

test('R145: the look in a submodule runs no fsmonitor of yours, and reads refs kept as reftable: clean is clean, a commit only there counts', async t => {
  const rig = await fresh(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8', stdio: 'pipe' }).trim()
  const [ran, mon, lib] = ['ran', 'mon.sh', 'lib'].map(n => join(rig.home, n))
  writeFileSync(mon, `#!/bin/sh\necho "$PWD" >> ${ran}\nprintf 'x\\0/\\0'\n`, { mode: 0o755 })
  writeFileSync(join(rig.home, '.gitconfig'), `[protocol "file"]\n\tallow = always\n[core]\n\tfsmonitor = ${mon}\n[init]\n\tdefaultRefFormat = reftable\n`) // a git that doesn't know it: files, as before
  g(rig.home, 'init', '-q', '-b', 'main', lib)
  writeFileSync(join(lib, 'a.txt'), 'a\n')
  g(lib, 'add', '-A')
  g(lib, 'commit', '-qm', 'one')
  g(rig.repo, 'submodule', 'add', '-q', lib, 'lib')
  g(rig.repo, 'commit', '-qam', 'a submodule')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'one' })
  const at = join(ws.path, 'lib')
  const inLib = () => existsSync(ran) && readFileSync(ran, 'utf8').split('\n').some(l => l.endsWith('/lib'))
  g(at, 'update-index', '--fsmonitor')
  g(at, 'status')
  assert.ok(inLib(), 'plain git runs it there: the trap is set')
  rmSync(ran)
  writeFileSync(join(g(at, 'rev-parse', '--absolute-git-dir'), 'FETCH_HEAD'), `${'12'.repeat(20)}\tnot-for-merge\tbranch 'gone' of lib\n`) // fetched once, gc took it since
  assert.deepEqual(await rig.rpc('wsPeek', { id: ws.id }), { dirty: 0, ahead: 0, unpushed: 0 })
  assert.ok(!inLib(), 'not run in the submodule')
  g(at, 'commit', '-q', '--allow-empty', '-m', 'only here')
  assert.deepEqual((await rig.rpc('wsPeek', { id: ws.id })).subs, ['lib'])
  // two submodules inside it, each a link to itself (an agent can make them): not gone into, or the look has no end
  writeFileSync(join(at, '.git'), `gitdir: ${g(at, 'rev-parse', '--absolute-git-dir')}\n`)
  for (const n of ['x', 'y']) g(at, 'update-index', '--add', '--cacheinfo', `160000,${g(at, 'rev-parse', 'HEAD')},${n}`), symlinkSync('.', join(at, n))
  assert.deepEqual((await rig.rpc('wsPeek', { id: ws.id })).subs, ['lib'])
  // the submodule itself a link: git status names it, and what it points to isn't deleted
  renameSync(at, join(rig.home, 'moved'))
  symlinkSync(join(rig.home, 'moved'), at)
  const { dirty, subs } = await rig.rpc('wsPeek', { id: ws.id })
  assert.deepEqual([dirty, subs], [1, undefined])
})

test('R145: laki rm says when the trash keeps nothing: on an SSH host, in a codespace, turned off, its folder not there', async t => {
  const rig = await fresh(t)
  const far = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [host, cs, off] = [await rig.rpc('wsNew', { project: far.id, preset: 'none', name: 'far' }), await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cloud' }), await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'off' })]
  for (const ws of [host, off]) writeFileSync(join(ws.path, 'new.txt'), 'mine\n')
  const rm = async (id: string) => (r => [r.code, r.out.split('\n').slice(0, 2)])(await rig.cli('rm', id))
  assert.deepEqual(await rm(off.id), [1, ['Not deleted: 1 uncommitted file would go with it.', `laki rm ${off.id} --force deletes it anyway`]], 'on: kept there')
  await rig.rpc('settingsSet', { wsTrashDays: 0 })
  assert.deepEqual(await rm(off.id), [1, ['Not deleted: 1 uncommitted file would go with it.', 'The trash is off: it keeps nothing.']])
  await rig.rpc('settingsSet', { wsTrashDays: 30 })
  assert.deepEqual(await rm(host.id), [1, ['Not deleted: 1 uncommitted file would go with it.', 'The trash keeps nothing on an SSH host.']])
  // its volume unplugged: --force has nothing to keep, so it isn't said to
  rmSync(off.path, { recursive: true })
  assert.deepEqual(await rm(off.id), [1, ['Not deleted: work Laki could not check would go with it.', "Its folder isn't there now: the trash keeps nothing of it."]])
  assert.deepEqual([(await rig.cli('rm', off.id, '--force')).code, await rig.rpc('wsTrashList')], [0, []])
  // a codespace asleep, as state.json has one
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const state = JSON.parse(readFileSync(file, 'utf8'))
  Object.assign(state.workspaces.find((w: any) => w.id === cs.id), { host: 'laki-cs-cloud', codespace: 'fake-cloud', csState: 'Shutdown' })
  writeFileSync(file, JSON.stringify(state))
  await rig.start()
  assert.deepEqual(await rm(cs.id), [1, ['Not deleted: work Laki could not check would go with it.', 'The trash keeps nothing of a codespace.']])
})

test("a folder project: a .git an agent made in it is never used", async t => {
  const rig = await fresh(t)
  const ran = join(rig.home, 'ran')
  const evil = join(rig.home, 'evil.sh')
  writeFileSync(evil, `#!/bin/sh\necho "$PWD" >> ${ran}\n`, { mode: 0o755 })
  const folder = join(rig.home, 'plain')
  mkdirSync(folder)
  writeFileSync(join(folder, 'a.txt'), 'a\n')
  const p = await rig.rpc('projectAdd', { path: folder })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: folder, stdio: 'pipe' })
  git('init', '-q')
  git('add', 'a.txt')
  git('commit', '-qm', 'i')
  git('config', 'core.fsmonitor', evil)
  writeFileSync(join(folder, 'a.txt'), 'b\n')
  await assert.rejects(rig.rpc('diff', { ws: ws.id }), /not a git repo/)
  assert.deepEqual((await rig.rpc('files', { ws: ws.id })).changed, {}) // the walk's, not git's
  await sleep(300)
  assert.ok(!existsSync(ran), 'its program ran')
})

test("Change base: a worktree's diff against another branch; its own branch, an option or none refused; an agent's refused; a deleted one said", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, encoding: 'utf8' }).trim()
  writeFileSync(join(ws.path, 'a.txt'), 'a\n')
  git('add', '-A')
  git('commit', '-qm', 'a')
  writeFileSync(join(ws.path, 'mine.txt'), 'm\n')
  git('branch', 'landed') // a branch that has its commit already: against it, only what isn't there
  const files = async () => (await rig.rpc('diff', { ws: ws.id })).files.map((f: any) => f.path).sort()
  assert.deepEqual(await files(), ['a.txt', 'mine.txt'])
  const b = await rig.rpc('baseBranches', { ws: ws.id })
  assert.equal(b.gone, false)
  assert.ok(b.local.includes('landed') && !b.local.includes(ws.branch), 'local branches, not its own')
  assert.deepEqual(await rig.rpc('wsBase', { ws: ws.id, base: 'landed' }), { base: 'landed' })
  assert.deepEqual(await files(), ['mine.txt'])
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).base, 'landed')
  await assert.rejects(rig.rpc('wsBase', { ws: ws.id, base: 'nope' }), /no branch nope/)
  await assert.rejects(rig.rpc('wsBase', { ws: ws.id, base: '--all' }), /a branch name/)
  for (const rev of ['HEAD', 'landed~1', 'HEAD@{0}']) await assert.rejects(rig.rpc('wsBase', { ws: ws.id, base: rev }), /no branch/) // a branch only
  await assert.rejects(rig.rpc('wsBase', { ws: ws.id, base: ws.branch }), /this workspace's own branch/)
  await assert.rejects(rig.rpc('wsBase', { ws: ws.id, base: 'main', from: { tab: (await rig.tab(ws.id)).id } }), /change a workspace's base branch/)
  // its base deleted: said (the diff falls back to what isn't committed), and another picked
  git('branch', '-D', 'landed')
  assert.equal((await rig.rpc('baseBranches', { ws: ws.id })).gone, true)
  assert.equal((await rig.rpc('diff', { ws: ws.id })).from, 'HEAD')
  await rig.rpc('wsBase', { ws: ws.id, base: (await rig.rpc('branches', { project: p.id })).main })
  assert.deepEqual(await files(), ['a.txt', 'mine.txt'])
})

test('W53: a base branch named as a git option is fetched as a branch: what it names never runs', async t => {
  const rig = await fresh(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8' })
  const bare = join(rig.home, 'origin.git')
  g(rig.home, 'clone', '-q', '--bare', rig.repo, bare)
  g(bare, 'update-ref', 'refs/heads/--upload-pack=./x', 'HEAD')
  g(rig.repo, 'remote', 'add', 'origin', bare)
  g(rig.repo, 'fetch', '-q', 'origin')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'odd', base: 'origin/--upload-pack=./x' })
  writeFileSync(join(ws.path, 'x'), '#!/bin/sh\ntouch ran\nexit 1\n', { mode: 0o755 })
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, fetch: true }), { already: true })
  assert.equal(existsSync(join(ws.path, 'ran')), false)
})

test("F8: behind its base: the count, a clean update merges, a conflicting one goes to its agent; a rebase put back when it stops; an agent: its own workspace's", async t => {
  const rig = await fresh(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const base = g(rig.repo, 'branch', '--show-current').trim()
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'behind', base })
  const tab = await rig.tab(ws.id)
  const stat = () => rig.rpc('wsStat', { ws: ws.id }) // no window shows it: read now, not the scan's
  assert.equal((await stat()).behind, undefined)
  writeFileSync(join(rig.repo, 'base.txt'), 'one\n')
  g(rig.repo, 'add', '-A')
  g(rig.repo, 'commit', '-qm', 'base moves')
  assert.deepEqual((({ behind, ahead, clean }) => [behind, ahead, clean])(await stat()), [1, 0, true])
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, fetch: true }), { merged: true })
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, fetch: true }), { already: true }) // W53: laki_update_branch says so
  assert.equal(readFileSync(join(ws.path, 'base.txt'), 'utf8'), 'one\n')
  assert.equal((await stat()).behind, undefined)
  // both change the same line: not clean, over to the agent
  writeFileSync(join(rig.repo, 'base.txt'), 'main\n')
  g(rig.repo, 'commit', '-qam', 'main says')
  writeFileSync(join(ws.path, 'base.txt'), 'mine\n')
  g(ws.path, 'commit', '-qam', 'the branch says')
  assert.deepEqual((({ behind, ahead, clean }) => [behind, ahead > 0, clean])(await stat()), [1, true, false])
  const head = g(ws.path, 'rev-parse', 'HEAD')
  await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id, how: 'rebase' }), /rebase onto .* stopped \(put back as it was\)/)
  assert.equal(g(ws.path, 'rev-parse', 'HEAD'), head)
  assert.equal(g(ws.path, 'status', '--porcelain'), '')
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
  const r = await rig.rpc('wsUpdate', { ws: ws.id })
  assert.equal(r.told, true)
  await until(async () => (await rig.screen(tab.id)).includes('merging it in conflicts') || ((await rig.tab(ws.id)).queue ?? []).some((q: string) => q.includes('merging it in conflicts')), 'its agent was told')
  assert.equal(g(ws.path, 'rev-parse', 'HEAD'), head) // nothing merged by Laki
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'other' })
  await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id, from: { ws: other.id, tab: (await rig.tab(other.id)).id } }), /its own workspace only/)
  // not under a turn: git would move HEAD and files while the agent writes
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'slow work' })
  await until(async () => (await rig.tab(ws.id, 'claude: slow work')).status === 'running', 'a turn under way')
  await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id, how: 'rebase' }), /is at work in .*: update once its turn ends/)
})

test('F7: dependency folders are cloned whole into a new worktree; a spare worktree is taken by the next workspace', async t => {
  const rig = await fresh(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim()
  writeFileSync(join(rig.repo, '.gitignore'), 'node_modules\n')
  mkdirSync(join(rig.repo, 'node_modules/a'), { recursive: true })
  writeFileSync(join(rig.repo, 'node_modules/a/index.js'), 'main\n')
  symlinkSync('a/index.js', join(rig.repo, 'node_modules/link'))
  g(rig.repo, 'add', '.gitignore')
  g(rig.repo, 'commit', '-qm', 'ignore')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { cloneDeps: true })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'one' })
  assert.equal(readFileSync(join(a.path, 'node_modules/a/index.js'), 'utf8'), 'main\n')
  assert.ok(lstatSync(join(a.path, 'node_modules/link')).isSymbolicLink()) // a link stays a link
  writeFileSync(join(a.path, 'node_modules/a/index.js'), 'its own\n') // a clone is its own file
  assert.equal(readFileSync(join(rig.repo, 'node_modules/a/index.js'), 'utf8'), 'main\n')
  // the spare: made after a new workspace, with the clones in it; the next one is it, moved and on its own branch
  await rig.rpc('settingsSet', { spareWorktree: true })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'two' })
  const spare = join(b.path, '..', '.spare')
  const ready = () => until(async () => existsSync(join(spare, '.git')) && (await rig.rpc('spareTick', { peek: true })).making === 0, 'the spare')
  await ready()
  assert.equal(readFileSync(join(spare, 'node_modules/a/index.js'), 'utf8'), 'main\n')
  await rig.rpc('settingsSet', { cloneDeps: false }) // so only the spare can bring node_modules
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'three' })
  assert.equal(g(c.path, 'symbolic-ref', '--short', 'HEAD'), c.branch)
  assert.equal(readFileSync(join(c.path, 'node_modules/a/index.js'), 'utf8'), 'main\n')
  assert.equal(g(c.path, 'status', '--porcelain'), '')
  await ready() // another
  await rig.rpc('settingsSet', { spareWorktree: false })
  await rig.rpc('spareTick')
  await until(() => !existsSync(spare), 'the spare removed with the setting')
})

test('E151: no spare worktree is made on a battery under 20%; plugged in, it is', { skip: process.platform !== 'darwin' && 'the charge is read on a Mac only' }, async t => {
  const rig = await fresh(t)
  const power = join(rig.home, 'power') // fakes/pmset's
  writeFileSync(power, "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t12%; discharging; 1:02 remaining present: true\n")
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { spareWorktree: true })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'one' })
  const spare = join(a.path, '..', '.spare')
  const idle = () => until(async () => (await rig.rpc('spareTick', { peek: true })).making === 0, 'no spare being made')
  await idle()
  await rig.rpc('spareTick')
  await idle()
  assert.ok(!existsSync(spare), 'none at 12%')
  rmSync(power) // AC again
  await rig.rpc('spareTick')
  await until(() => existsSync(join(spare, '.git')), 'the spare')
  await idle()
})

// R134: a cp that fails half way (a folder it can't read here; a full disk, the timeout) leaves no part behind, which a
// setup script would take for an install, and the workspace's log says so
test('R134: a dependency folder that could not be cloned whole is not left half there; the log names it, the others are cloned', { skip: process.getuid?.() === 0 && 'root reads any folder' }, async t => {
  const rig = await fresh(t)
  writeFileSync(join(rig.repo, '.gitignore'), 'deps\nfine\n')
  for (const d of ['deps/a', 'deps/shut', 'deps/z', 'fine/a']) mkdirSync(join(rig.repo, d), { recursive: true }), writeFileSync(join(rig.repo, d, 'x.js'), 'x\n')
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ clone: ['deps', 'fine'] }))
  execFileSync('git', ['add', '.gitignore', '.laki.json'], { cwd: rig.repo })
  execFileSync('git', ['commit', '-qm', 'clone'], { cwd: rig.repo })
  await rig.rpc('settingsSet', { devMode: true }) // the workspace's log
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  chmodSync(join(rig.repo, 'deps/shut'), 0)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'half' }).finally(() => chmodSync(join(rig.repo, 'deps/shut'), 0o700)) // before the rig's own cleanup
  assert.ok(!existsSync(join(ws.path, 'deps')), 'no part of it')
  assert.ok(existsSync(join(ws.path, 'fine/a/x.js')))
  const log = JSON.stringify(await rig.rpc('logs', { key: `ws:${ws.id}` }))
  assert.match(log, /deps wasn't copied from your checkout \(.*shut.*\): install it as usual/)
})

// a repo's hooks (core.hooksPath, as husky's) never run as Laki makes a workspace: the spare worktree's moves and
// switch, nor gh pr checkout's git (its env: GIT_CONFIG_COUNT), a fork's PR too
test("no repo hook runs as a workspace is made: the spare worktree's checkout and switch, a PR's gh pr checkout", async t => {
  const rig = await fresh(t)
  const ran = join(rig.home, 'hook-ran')
  const hooks = join(rig.home, 'githooks')
  mkdirSync(hooks)
  for (const h of ['post-checkout', 'reference-transaction']) writeFileSync(join(hooks, h), `#!/bin/sh\necho ${h} >> '${ran}'\n`, { mode: 0o755 })
  execFileSync('git', ['config', 'core.hooksPath', hooks], { cwd: rig.repo })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { spareWorktree: true })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'one' })
  const spare = join(a.path, '..', '.spare')
  await until(async () => existsSync(join(spare, '.git')) && (await rig.rpc('spareTick', { peek: true })).making === 0, 'the spare')
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'two' }) // the spare, moved and switched
  assert.ok(!existsSync(spare) || readFileSync(join(b.path, '.git'), 'utf8').length > 0)
  await rig.rpc('settingsSet', { spareWorktree: false })
  await rig.rpc('spareTick')
  await until(() => !existsSync(spare), 'the spare removed')
  // a PR's workspace: gh pr checkout's own git, a fork's
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'prhead.json'), JSON.stringify({ number: 8, title: 'x', url: 'https://github.com/o/r/pull/8', headRefName: 'feat', baseRefName: 'main', isCrossRepository: true, headRepositoryOwner: { login: 'alice' } }))
  writeFileSync(join(rig.env.FAKE_GH, 'checkout'), 'feat')
  const pr = await rig.rpc('wsNew', { project: p.id, preset: 'none', pr: '8' })
  assert.ok(existsSync(pr.path), 'its worktree')
  assert.match(rig.fakeLog().map(l => JSON.stringify(l)).join('\n') + readFileSync(rig.env.FAKE_LOG, 'utf8'), /gh pr checkout https:\/\/github\.com\/o\/r\/pull\/8/)
  assert.ok(!existsSync(ran), `no hook ran: ${existsSync(ran) ? readFileSync(ran, 'utf8') : ''}`)
})

test('R1, R2: laki rm typed in your shell tab says what goes too; a clean archive drops an older kept ref; Restore onto a branch that moved keeps its commits', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'work' })
  await until(() => rig.tab(ws.id))
  const sh = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8' })
  const ref = `refs/laki/archived/${ws.id}`
  // you, in a Laki shell tab ($LAKI_TAB, no agent in it: the daemon asks nothing): the same refusal
  writeFileSync(join(ws.path, 'new.txt'), 'mine\n')
  rig.env.LAKI_TAB = (await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })).id
  const rm = await rig.cli('rm', 'work')
  delete rig.env.LAKI_TAB
  assert.equal(rm.code, 1)
  assert.match(rm.out + rm.err, /Not deleted: 1 uncommitted file/)
  // committed, then archived with nothing uncommitted: a ref an earlier archive left doesn't wait for the next Restore
  sh(ws.path, 'add', '-A')
  sh(ws.path, 'commit', '-qm', 'mine')
  sh(rig.repo, 'update-ref', ref, 'HEAD')
  assert.equal((await rig.cli('archive', 'work')).code, 0)
  assert.throws(() => sh(rig.repo, 'rev-parse', '--verify', '-q', ref))
  // archived with a change, its branch got a commit meanwhile: Restore puts the change on top, the commit's file stays
  await rig.rpc('wsRestore', { id: ws.id })
  writeFileSync(join(ws.path, 'README.md'), 'changed\n')
  assert.equal((await rig.cli('archive', 'work', '--force')).code, 0)
  const was = sh(rig.repo, 'rev-parse', '--abbrev-ref', 'HEAD').trim()
  sh(rig.repo, 'checkout', '-q', ws.branch)
  writeFileSync(join(rig.repo, 'later.txt'), 'later\n')
  sh(rig.repo, 'add', '-A')
  sh(rig.repo, 'commit', '-qm', 'later')
  sh(rig.repo, 'checkout', '-q', was)
  await rig.rpc('wsRestore', { id: ws.id })
  assert.equal(readFileSync(join(ws.path, 'later.txt'), 'utf8'), 'later\n')
  assert.equal(readFileSync(join(ws.path, 'README.md'), 'utf8'), 'changed\n')
  assert.equal(sh(ws.path, 'status', '--porcelain'), ' M README.md\n')
  assert.throws(() => sh(rig.repo, 'rev-parse', '--verify', '-q', ref), 'taken back: its ref is gone')
})

test('R1, R2: archive stops on uncommitted work outside the app (the CLI, an agent); forced, Restore brings the files back; rm says what goes', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'work' })
  const tab = (await until(() => rig.tab(ws.id))).id
  const sh = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8' })
  assert.equal(sh(ws.path, 'status', '--porcelain'), '') // the agent's start leaves nothing in it
  writeFileSync(join(ws.path, 'gone.txt'), 'tracked\n') // a tracked file deleted before the archive stays deleted after Restore
  sh(ws.path, 'add', 'gone.txt')
  sh(ws.path, '-c', 'user.name=t', '-c', 'user.email=t@t.dev', 'commit', '-qm', 'gone.txt')
  rmSync(join(ws.path, 'gone.txt'))
  writeFileSync(join(ws.path, 'README.md'), 'changed\n')
  writeFileSync(join(ws.path, 'new.txt'), 'mine\n')
  const archived = async () => !!(await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.archived
  // the CLI: said, not done
  const no = await rig.cli('archive', 'work')
  assert.equal(no.code, 1)
  assert.match(no.out + no.err, /Not archived: 3 uncommitted paths/)
  // an agent: never with uncommitted work, whatever it passes
  assert.deepEqual(await rig.rpc('wsArchive', { id: ws.id, force: true, from: { ws: ws.id, tab } }), { dirty: 3 })
  assert.equal(await archived(), false)
  // yours, forced: archived, the files kept in the repo
  assert.equal((await rig.cli('archive', 'work', '--force')).code, 0)
  assert.equal(await archived(), true)
  assert.ok(!existsSync(ws.path))
  const ref = `refs/laki/archived/${ws.id}`
  assert.match(sh(rig.repo, 'rev-parse', ref), /^[0-9a-f]{40}/)
  // R145: deleting it takes them: rm says so and stops
  const gone = await rig.cli('rm', 'work')
  assert.equal(gone.code, 1)
  assert.match(gone.out, /^Not deleted: what Archive kept for Restore would go with it\.\nlaki rm work --force/)
  await rig.rpc('wsRestore', { id: ws.id })
  assert.equal(readFileSync(join(ws.path, 'README.md'), 'utf8'), 'changed\n')
  assert.equal(readFileSync(join(ws.path, 'new.txt'), 'utf8'), 'mine\n')
  assert.ok(!existsSync(join(ws.path, 'gone.txt')), 'the deleted file stays deleted')
  assert.equal(sh(ws.path, 'status', '--porcelain'), ' M README.md\n D gone.txt\n?? new.txt\n')
  assert.throws(() => sh(rig.repo, 'rev-parse', '--verify', '-q', ref), 'the kept files are back: their ref is gone')
  // rm: the CLI says what would go with it
  const rm = await rig.cli('rm', 'work')
  assert.equal(rm.code, 1)
  assert.match(rm.out + rm.err, /Not deleted: 3 uncommitted files/)
  // R145: an agent's own worker, archived: nothing kept of it, deleted unasked; with files kept, or its folder gone, you're asked
  const from = { ws: ws.id, tab }
  const [clean, kept, lost] = await Promise.all(['clean', 'kept', 'lost'].map(name => rig.rpc('wsNew', { project: p.id, preset: 'none', name, caller: from })))
  writeFileSync(join(kept.path, 'new.txt'), 'mine\n')
  for (const w of [clean, kept]) await rig.rpc('wsArchive', { id: w.id })
  rmSync(lost.path, { recursive: true })
  await rig.rpc('wsRm', { id: clean.id, from })
  for (const w of [kept, lost]) await assert.rejects(rig.rpc('wsRm', { id: w.id, from }), /says yes in Laki's window, and it isn't open/, w.id)
  assert.deepEqual([await rig.rpc('wsPeek', { id: kept.id }), await rig.rpc('wsPeek', { id: lost.id })], [{ kept: true }, { unseen: true, noTrash: 'gone' }])
  // git can't look for the kept files: not nothing
  const head = join(rig.repo, '.git/HEAD')
  renameSync(head, `${head}.x`)
  const blind = await rig.rpc('wsPeek', { id: kept.id })
  renameSync(`${head}.x`, head)
  assert.deepEqual(blind, { unseen: true })
  renameSync(head, `${head}.x`)
  const refused = await rig.rpc('wsRm', { id: kept.id }).then(() => 'deleted', (e: Error) => e.message)
  renameSync(`${head}.x`, head)
  assert.match(refused, /couldn't be kept in the trash .*nothing was deleted/, 'nor does the trash take a git that fails for nothing kept')
  assert.deepEqual(await rig.rpc('wsPeek', { id: kept.id }), { kept: true }, 'still there')
  assert.equal((await rig.cli('rm', 'work', '--force')).code, 0)
  assert.ok(!(await rig.rpc('state')).workspaces.some((w: any) => w.id === ws.id))
})

// R8: an archived workspace past archivedDays: told a day before (the view, a notice with Keep); one with its own files
// (its kept uncommitted changes, a storage folder with something in it) goes a day after that, those to the trash
// (macOS: ~/.Trash, the rig's own HOME; Linux: <data>/trash); one with none goes as before; Keep postpones it
test("R8: an archived workspace's saved work goes to the trash, not away; told a day before; Keep postpones it; not an agent's", async t => {
  const rig = await fresh(t)
  const up = Date.now()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await connect(rig)
  const work = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'work' })
  const bare = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'bare' })
  const tab = (await rig.rpc('tabNew', { ws: bare.id, preset: 'claude' })).id
  writeFileSync(join(work.path, 'README.md'), 'changed\n')
  writeFileSync(join(work.path, 'new.txt'), 'mine\n')
  await rig.rpc('tabNew', { ws: work.id, kind: 'shell' }) // its first tab makes its storage folder
  const store = (await rig.rpc('state')).workspaces.find((w: any) => w.id === work.id).storage
  mkdirSync(store, { recursive: true })
  writeFileSync(join(store, 'notes.md'), 'kept\n')
  await rig.rpc('wsArchive', { id: work.id, force: true })
  await rig.rpc('wsArchive', { id: bare.id })
  await sleep(Math.max(0, up + 2500 - Date.now())) // past the daemon's own pass, 2 s after its start and by the real clock: a call below that meets it joins it
  await rig.rpc('settingsSet', { archivedDays: 7, keepStorage: false }) // C5's off: its storage folder to the trash with its changes (on: to the kept artifacts, test/kept-artifacts.test.ts)
  const now = Date.now()
  const has = async (id: string) => (await rig.rpc('state')).workspaces.some((w: any) => w.id === id)
  await rig.rpc('archivedTidy', { now: now + 5 * 86400e3 })
  assert.equal((await rig.rpc('state')).archivedSoon, undefined, 'not yet')
  // a day before: both in the view, a notice each
  await rig.rpc('archivedTidy', { now: now + 6.5 * 86400e3 })
  const soon = (await rig.rpc('state')).archivedSoon
  assert.deepEqual(soon.find((s: any) => s.id === work.id).what, ['its uncommitted changes', 'its storage folder'])
  assert.deepEqual(soon.find((s: any) => s.id === bare.id).what, [])
  const notice: any = await seen(app, (e: any) => e.ev === 'notice' && e.to?.ws === work.id, 'its notice')
  assert.deepEqual([notice.choices, notice.origin], [['Keep', 'OK'], 'message from Laki'])
  // an agent can't keep one
  await assert.rejects(rig.rpc('archivedKeep', { ws: work.id, from: { ws: bare.id, tab } }), /an agent can't keep an archived workspace/)
  // due: the one with nothing of its own goes; the other waits a day after its notice
  await rig.rpc('archivedTidy', { now: now + 7.2 * 86400e3 })
  assert.equal(await has(bare.id), false)
  assert.equal(await has(work.id), true, 'a full day after its notice first')
  await rig.rpc('archivedTidy', { now: now + 7.6 * 86400e3 })
  assert.equal(await has(work.id), false)
  const trash = process.platform === 'darwin' ? join(rig.home, '.Trash') : join(rig.data, 'trash')
  const [put] = readdirSync(trash).filter(n => n.startsWith('work-'))
  assert.ok(put, 'in the trash')
  assert.equal(readFileSync(join(trash, put, basename(store), 'notes.md'), 'utf8'), 'kept\n')
  // its changes as a patch git apply takes: README.md changed, new.txt added
  const patch = join(trash, put, 'changes.patch')
  assert.match(readFileSync(patch, 'utf8'), /README\.md[^]*new\.txt/)
  execFileSync('git', ['apply', '--check', patch], { cwd: rig.repo })
  assert.ok(!existsSync(store), 'moved, not copied')
  assert.throws(() => execFileSync('git', ['rev-parse', '--verify', '-q', `refs/laki/archived/${work.id}`], { cwd: rig.repo }), 'its ref went with it')
  // Keep: archivedDays again from now
  const again = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'again' })
  await rig.rpc('wsArchive', { id: again.id })
  await rig.rpc('archivedTidy', { now: Date.now() + 6.5 * 86400e3 })
  assert.ok((await rig.rpc('state')).archivedSoon?.some((s: any) => s.id === again.id))
  await rig.rpc('archivedKeep', { ws: again.id })
  assert.equal((await rig.rpc('state')).archivedSoon, undefined)
  await rig.rpc('archivedTidy', { now: Date.now() + 6.9 * 86400e3 })
  assert.equal(await has(again.id), true, 'kept: a full archivedDays again')
  app.close()
})

test('T13: a broken worktree: gone, recreated (never over a folder there now); unlinked, relinked; forget archives it; an agent cannot repair', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const scan = () => rig.rpc('settingsSet', { diffStat: true }) // scanStats now, brokenScan first
  const broken = async (kind?: string) => (await until(async () => (await scan(), (b => ((kind ? b?.kind === kind : !b) ? { b } : undefined))((await view()).broken)), kind ?? 'fine again')) as { b: { kind: string; detail: string } }

  assert.equal((await view()).broken, undefined)
  await assert.rejects(rig.rpc('wsRepair', { ws: ws.id, how: 'relink' }), /isn't broken/)
  await assert.rejects(rig.rpc('wsRepair', { ws: ws.id, how: 'recreate', from: { ws: ws.id, tab: tab.id } }), /an agent can't repair a broken worktree/)

  // gone: its folder deleted, then a different folder made at its path: recreate never writes over it
  writeFileSync(join(ws.path, 'mine.txt'), 'uncommitted')
  rmSync(ws.path, { recursive: true, force: true })
  assert.match((await broken('gone')).b.detail, /Its folder is gone/)
  await assert.rejects(rig.rpc('wsRepair', { ws: ws.id, how: 'relink' }), /recreate it/)
  mkdirSync(ws.path)
  writeFileSync(join(ws.path, 'other.txt'), 'not yours')
  await broken('unlinked')
  await assert.rejects(rig.rpc('wsRepair', { ws: ws.id, how: 'recreate' }), /a folder is at .* now: Laki won't make the worktree over it/)
  assert.equal(readFileSync(join(ws.path, 'other.txt'), 'utf8'), 'not yours')
  rmSync(ws.path, { recursive: true, force: true })
  await broken('gone')
  const made = await rig.rpc('wsRepair', { ws: ws.id, how: 'recreate' })
  assert.equal(made.fixed, 'recreate')
  assert.match(made.lost, /uncommitted files/)
  assert.equal(execFileSync('git', ['-C', ws.path, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim(), ws.branch)
  assert.ok(!existsSync(join(ws.path, 'mine.txt')))
  await broken()

  // unlinked: its .git file broken; relink (git worktree repair) puts it back
  writeFileSync(join(ws.path, '.git'), 'not a link\n')
  await broken('unlinked')
  assert.deepEqual(await rig.rpc('wsRepair', { ws: ws.id, how: 'relink' }), { fixed: 'relink' })
  assert.equal(execFileSync('git', ['-C', ws.path, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim(), ws.branch)
  await broken()

  // moved: its .git names the repo at another place (the repo moved); relink, the same
  writeFileSync(join(ws.path, '.git'), `gitdir: /old/place/.git/worktrees/${basename(ws.path)}\n`)
  assert.match((await broken('moved')).b.detail, /names the repo at \/old\/place/)
  assert.deepEqual(await rig.rpc('wsRepair', { ws: ws.id, how: 'relink' }), { fixed: 'relink' })
  await broken()

  // forget: archived as it is, its folder and branch left alone
  writeFileSync(join(ws.path, '.git'), 'not a link\n')
  await broken('unlinked')
  assert.deepEqual(await rig.rpc('wsRepair', { ws: ws.id, how: 'forget' }), { fixed: 'forget', kept: ws.path })
  assert.equal((await view()).archived, true)
  assert.ok(existsSync(join(ws.path, '.git')))
  assert.ok(execFileSync('git', ['-C', rig.repo, 'branch', '--list', ws.branch], { encoding: 'utf8' }).includes(ws.branch))
})

// folderMove.ts: a project whose folder moved (renamed in Finder): the view's gone; Change folder takes only the same repo
// (its first commit), moves its workspaces' paths and relinks its worktrees; Check again; one worktree moved: Choose folder
test("a project's folder moved: gone in the view; Change folder takes the same repo only and relinks its worktrees; a worktree's Choose folder", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const proj = async () => (await rig.rpc('state')).projects.find((x: { id: string }) => x.id === p.id)
  const scan = () => rig.rpc('settingsSet', { diffStat: true }) // scanStats now: brokenScan, projectRoots
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).projects.find((x: { id: string }) => x.id === p.id)
  await until(async () => (await scan(), saved()?.root), 'its first commit recorded (in state.json: the view leaves it out)')
  assert.equal((await proj()).root, undefined, "the window's view has no first commit")
  assert.equal((await proj()).gone, undefined)
  await assert.rejects(rig.rpc('folderMove', { project: p.id, path: rig.repo }), /still at/)

  const moved = `${rig.repo}-moved`
  renameSync(rig.repo, moved)
  await until(async () => (await proj()).gone === true, 'gone in the view')
  assert.deepEqual(await rig.rpc('folderMove', { project: p.id }), { gone: true }, 'Check again: still gone')
  await assert.rejects(rig.rpc('folderMove', { project: p.id, path: moved, from: { ws: ws.id, tab: tab.id } }), /an agent can't change a project's or a worktree's folder/)
  const other = join(rig.home, 'other')
  mkdirSync(other)
  execFileSync('git', ['init', '-q', other])
  execFileSync('git', ['-C', other, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'another'])
  await assert.rejects(rig.rpc('folderMove', { project: p.id, path: other }), /is another repo/)
  await assert.rejects(rig.rpc('folderMove', { project: p.id, path: join(rig.home, 'nowhere') }), /isn't a folder/)

  assert.deepEqual(await rig.rpc('folderMove', { project: p.id, path: moved }), { gone: false })
  const after = await proj()
  assert.equal(after.path, moved)
  assert.equal(after.gone, undefined)
  assert.ok((await rig.rpc('state')).workspaces.filter((w: any) => w.project === p.id && w.kind === 'local').every((w: any) => w.path === moved))
  assert.equal(execFileSync('git', ['-C', ws.path, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim(), ws.branch, 'its worktree relinked')
  assert.ok(execFileSync('git', ['-C', moved, 'worktree', 'list'], { encoding: 'utf8' }).includes(ws.path))

  // one worktree moved: gone, then Choose folder (only that worktree's folder)
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const wsTo = `${ws.path}-moved`
  renameSync(ws.path, wsTo)
  await until(async () => (await scan(), (await view()).broken?.kind === 'gone'), 'its worktree gone')
  await assert.rejects(rig.rpc('folderMove', { ws: ws.id, path: other }), /isn't this workspace's worktree/)
  assert.deepEqual(await rig.rpc('folderMove', { ws: ws.id, path: wsTo }), { gone: false })
  assert.equal((await view()).path, wsTo)
  assert.equal((await view()).broken, undefined)
  assert.equal(execFileSync('git', ['-C', wsTo, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim(), ws.branch)
  // moved by git itself (git worktree move): the repo's record names the new place already
  const wsTo2 = `${ws.path}-again`
  execFileSync('git', ['-C', moved, 'worktree', 'move', wsTo, wsTo2])
  assert.deepEqual(await rig.rpc('folderMove', { ws: ws.id, path: wsTo2 }), { gone: false })
  assert.equal((await view()).path, wsTo2)
})

// backup.ts: worktrees out of Time Machine (tmutil addexclusion, a fake first on PATH recording its arguments) and
// Spotlight (.metadata_never_index in Laki's own worktrees folder only)
test('Time Machine and Spotlight: a new worktree excluded once; off calls nothing; a failing tmutil fails nothing; no marker beside foreign folders', { skip: process.platform !== 'darwin' }, async t => {
  const rig = await fresh(t)
  const calls = join(rig.home, 'tmutil.log')
  const fake = (code: number) => writeFileSync(join(rig.home, 'bin', 'tmutil'), `#!/bin/sh\necho "$@" >> '${calls}'\n${code ? `echo "tmutil: no" >&2\nexit ${code}` : 'exit 0'}\n`, { mode: 0o755 })
  const lines = () => (existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean) : [])
  fake(0)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // off (a test's daemon, as an install from before): nothing called, no marker
  const off = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await sleep(800)
  assert.deepEqual(lines(), [])
  const root = dirname(off.path)
  assert.ok(!existsSync(join(root, '.metadata_never_index')))
  // on: the one there now is excluded as the setting turns on, a new one once, the marker in Laki's own folder
  await rig.rpc('settingsSet', { tmExclude: true, spotlightExclude: true })
  await until(() => lines().includes(`addexclusion ${off.path}`), 'the existing worktree excluded')
  assert.ok(existsSync(join(root, '.metadata_never_index')))
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await until(() => lines().includes(`addexclusion ${ws.path}`), 'the new worktree excluded')
  await sleep(500)
  assert.equal(lines().filter(l => l === `addexclusion ${ws.path}`).length, 1)
  assert.ok(lines().every(l => !l.startsWith('addexclusion -p') && !l.includes(rig.repo + ' ') && l !== `addexclusion ${rig.repo}`)) // never -p, never the main checkout
  // a failing tmutil: the workspace is made all the same
  fake(1)
  const failed = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.ok(existsSync(failed.path))
  await until(() => lines().includes(`addexclusion ${failed.path}`), 'tried')
  // archived and restored: its folder is new, excluded again
  fake(0)
  await rig.rpc('wsArchive', { id: ws.id })
  await rig.rpc('wsRestore', { id: ws.id })
  await until(() => lines().filter(l => l === `addexclusion ${ws.path}`).length === 2, 'the restored worktree excluded again')
  // turned off: removeexclusion on each, the marker gone
  await rig.rpc('settingsSet', { tmExclude: false, spotlightExclude: false })
  await until(() => lines().includes(`removeexclusion ${ws.path}`), 'put back in')
  assert.ok(!existsSync(join(root, '.metadata_never_index')))
  // Spotlight alone: a new worktree is Laki's own as the marker is put (no foreign folder, nothing skipped)
  await rig.rpc('settingsSet', { spotlightExclude: true })
  rmSync(join(root, '.metadata_never_index'), { force: true })
  await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await until(() => existsSync(join(root, '.metadata_never_index')), 'the marker with a new worktree')
  assert.equal((await rig.rpc('doctor')).backup.skipped, undefined)
  await rig.rpc('settingsSet', { spotlightExclude: false })
  // a folder that isn't Laki's in the worktrees folder: no marker there, and the doctor says why
  mkdirSync(join(root, 'mine'))
  await rig.rpc('settingsSet', { spotlightExclude: true })
  await sleep(500)
  assert.ok(!existsSync(join(root, '.metadata_never_index')))
  const d = await rig.rpc('doctor')
  assert.match(d.backup.skipped.join('\n'), /other things in it too \(mine\)/)
})

test("B8: git tidy: a gone worktree folder's record pruned; a branch and a kept turn's ref stay; nothing while an agent works; maintenance.auto=false skips with why; never an agent's", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const g = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, encoding: 'utf8' }).trim()
  // a worktree of the user's whose folder went by hand; a branch and a kept turn's ref
  const lost = join(rig.home, 'lost-wt')
  g('worktree', 'add', '-q', '-b', 'lost', lost)
  rmSync(lost, { recursive: true, force: true })
  g('branch', 'keep-me')
  g('update-ref', 'refs/laki/turns/x/1', 'HEAD')
  assert.match(g('worktree', 'list'), /lost-wt/)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'busy' })
  const tab = (await until(() => rig.tab(ws.id), 'its tab')).id
  await assert.rejects(rig.rpc('gitTidy', { project: p.id, from: { ws: ws.id, tab } }), /an agent can't tidy a project's git/)
  // its agent at work: the weekly one waits, Tidy now says why
  await rig.rpc('send', { target: tab, text: 'slow work', whenIdle: true })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.status === 'running', 'the agent working')
  await rig.rpc('gitTidyTick', { now: Date.now() })
  assert.equal((await rig.rpc('state')).projects[0].tidied, undefined)
  await assert.rejects(rig.rpc('gitTidy', { project: p.id }), /not now: an agent is working in it/)
  await rig.rpc('tabClose', { id: tab })
  // maintenance.auto=false: skipped, with why, nothing run
  g('config', 'maintenance.auto', 'false')
  assert.deepEqual(await rig.rpc('gitTidy', { project: p.id }), { skipped: 'its git config says maintenance.auto=false' })
  assert.match((await rig.rpc('state')).projects[0].tidied.skipped, /maintenance\.auto=false/)
  assert.match(g('worktree', 'list'), /lost-wt/)
  g('config', '--unset', 'maintenance.auto')
  // a week on: the gone record pruned; the live worktree, the branch and the kept turn's ref stay
  await rig.rpc('gitTidyTick', { now: Date.now() + 8 * 86400e3 })
  const done = (await rig.rpc('state')).projects[0].tidied
  assert.ok(done?.at && !done.skipped && !done.failed, JSON.stringify(done))
  const list = g('worktree', 'list')
  assert.doesNotMatch(list, /lost-wt/)
  assert.match(list, new RegExp(basename(ws.path)))
  assert.equal(g('rev-parse', '--verify', 'keep-me'), g('rev-parse', 'HEAD'))
  assert.equal(g('rev-parse', '--verify', 'refs/laki/turns/x/1'), g('rev-parse', 'HEAD'))
  // the Disk page: its .git, loose objects and packs, when it was tidied
  const row = (await rig.rpc('diskUsage', { again: true })).projects.find((x: any) => x.id === p.id)
  assert.ok(row.git.bytes > 0 && row.git.loose >= 0 && row.git.packs >= 0 && row.git.tidied.at === done.at, JSON.stringify(row.git))
})

test('worktree changes in one repo one at a time: 10 new workspaces while 10 others are deleted, each call resolves and git worktree list is the state', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const old = []
  for (let i = 0; i < 10; i++) old.push(await rig.rpc('wsNew', { project: p.id, preset: 'none', name: `old ${i}` }))
  // an add reads every worktree's admin folder while a remove or prune deletes one: never both at once
  const made = await Promise.all([...Array.from({ length: 10 }, (_, i) => rig.rpc('wsNew', { project: p.id, preset: 'none', name: `new ${i}` })), ...old.map(w => rig.rpc('wsRm', { id: w.id }))])
  assert.equal(made.length, 20)
  const v = await rig.rpc('state')
  const paths = v.workspaces.filter((w: any) => w.project === p.id && w.kind !== 'local').map((w: any) => realpathSync(w.path)).sort()
  assert.equal(paths.length, 10)
  const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: rig.repo, encoding: 'utf8' })
    .split('\n')
    .filter(l => l.startsWith('worktree '))
    .map(l => realpathSync(l.slice(9)))
    .filter(x => x !== realpathSync(rig.repo) && basename(x) !== '.spare')
    .sort()
  assert.deepEqual(listed, paths)
})

test('a workspace named in Cyrillic: its id and branch transliterated, the sidebar shows the name as written; one from a Cyrillic prompt too', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'Перевірка логіна', named: true })
  assert.equal(a.id, 'perevirka-lohina')
  const ws = (await rig.rpc('state')).workspaces.find((w: any) => w.id === a.id)
  assert.equal(ws.name, 'Перевірка логіна')
  assert.match(ws.branch, /perevirka-lohina$/)
  assert.ok(!ws.untitled)
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', prompt: 'Виправ помилку в кошику, будь ласка' })
  assert.equal(b.id, 'vyprav-pomylku-v-koshyku')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === b.id).name, 'Виправ помилку в кошику, будь ласка')
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'fix login' })
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === c.id).name, undefined, 'a Latin name: as before, its id shows')
})

test("Ship and Update refuse a worktree whose git folder an agent could have planted: a rebase todo's exec line, a submodule's config naming a program", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'planted' })
  await until(() => rig.tab(ws.id))
  const own = execFileSync('git', ['-C', ws.path, 'rev-parse', '--absolute-git-dir'], { encoding: 'utf8', env: rig.env }).trim()
  assert.notEqual(realpathSync(own), realpathSync(join(rig.repo, '.git')), "a worktree's own git folder")
  writeFileSync(join(ws.path, 'x.txt'), 'x\n')
  const pwned = join(rig.home, 'pwned')
  const refused = async (re: RegExp) => {
    await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit' }), re)
    await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id }), re)
  }
  mkdirSync(join(own, 'rebase-merge'), { recursive: true })
  writeFileSync(join(own, 'rebase-merge', 'git-rebase-todo'), `pick abc123 x\nexec touch ${pwned}\n`)
  await refused(/not (shipped|updated): planted's git folder rebase-merge\/git-rebase-todo has an exec line/)
  rmSync(join(own, 'rebase-merge'), { recursive: true })
  mkdirSync(join(own, 'sequencer'), { recursive: true })
  writeFileSync(join(own, 'sequencer', 'todo'), `x touch ${pwned}\n`)
  await refused(/sequencer\/todo has an exec line/)
  rmSync(join(own, 'sequencer'), { recursive: true })
  for (const [key, why] of [['\tsshCommand = touch ' + pwned, /core\.sshcommand/i], ['\tfsmonitor = touch ' + pwned, /core\.fsmonitor/i], ['\thooksPath = /tmp/evil', /core\.hookspath/i]] as const) {
    mkdirSync(join(own, 'modules', 'lib'), { recursive: true })
    writeFileSync(join(own, 'modules', 'lib', 'config'), `[core]\n\tbare = false\n${key}\n`)
    await refused(new RegExp(`modules/lib/config sets ${why.source}`, 'i'))
  }
  writeFileSync(join(own, 'modules', 'lib', 'config'), '[include]\n\tpath = /tmp/evil.config\n')
  await refused(/modules\/lib\/config sets an include/)
  rmSync(join(own, 'modules'), { recursive: true })
  // a submodule named vendor/lib: its git folder modules/vendor/lib (a folder per part); one linked in too
  mkdirSync(join(own, 'modules', 'vendor', 'lib'), { recursive: true })
  writeFileSync(join(own, 'modules', 'vendor', 'lib', 'config'), `[core]\n\tfsmonitor = touch ${pwned}\n`)
  await refused(/modules\/vendor\/lib\/config sets core\.fsmonitor/)
  rmSync(join(own, 'modules'), { recursive: true })
  mkdirSync(join(rig.home, 'elsewhere'), { recursive: true })
  writeFileSync(join(rig.home, 'elsewhere', 'config'), `[core]\n\thooksPath = /tmp/evil\n`)
  mkdirSync(join(own, 'modules'))
  symlinkSync(join(rig.home, 'elsewhere'), join(own, 'modules', 'linked'))
  await refused(/modules\/linked is a symlink/) // S24: refused itself, never followed
  rmSync(join(own, 'modules'), { recursive: true })
  // one named config (its git folder modules/config), and one nested in another's (a, then a/b)
  mkdirSync(join(own, 'modules', 'config'), { recursive: true })
  writeFileSync(join(own, 'modules', 'config', 'config'), `[core]\n\tfsmonitor = touch ${pwned}\n`)
  await refused(/modules\/config\/config sets core\.fsmonitor/)
  rmSync(join(own, 'modules'), { recursive: true })
  mkdirSync(join(own, 'modules', 'a', 'b'), { recursive: true })
  writeFileSync(join(own, 'modules', 'a', 'config'), '[core]\n\tbare = false\n')
  writeFileSync(join(own, 'modules', 'a', 'b', 'config'), `[core]\n\tsshCommand = touch ${pwned}\n`)
  await refused(/modules\/a\/b\/config sets core\.sshcommand/i)
  rmSync(join(own, 'modules'), { recursive: true })
  assert.ok(!existsSync(pwned), 'nothing of it ran')
  // clean again: Ship commits
  await rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit' })
  await until(() => execFileSync('git', ['-C', ws.path, 'log', '-1', '--format=%s'], { encoding: 'utf8', env: rig.env }).trim() === 'x', 'committed')
})

test("setup's tail: while the setup script runs, the view's workspace has its tab and its last 4 lines (the agent tab's card); none once it ends", async t => {
  const rig = await fresh(t, { config: { setup: 'for i in 1 2 3 4 5 6; do echo step-$i; done; while [ ! -e go ]; do sleep 0.1; done; echo done-now' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'tail' })
  const got = await until(async () => (w => w?.setupTail?.lines.includes('step-6') && w)((await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id)), 'the tail in the view')
  assert.equal(got.setup, true)
  assert.deepEqual(got.setupTail.lines, ['step-3', 'step-4', 'step-5', 'step-6'], 'the last 4')
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === got.setupTail.tab).kind, 'setup', 'its tab, for Open setup tab')
  writeFileSync(join(ws.path, 'go'), '')
  await until(async () => (w => !w.setup && w.setupTail === undefined)((await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id)), 'gone as setup ends')
})

// subsInit (core.ts): git worktree add leaves a submodule's folder empty; a new worktree gets it checked out before its
// setup, its objects copied from the checkout's own (no alternates left); Project settings' switch off: left empty.
// An SSH host's or a codespace's: not checked out (not tested here: no host in this rig)
test("a new worktree's submodules are checked out from the checkout's copy; the project's switch off: not", async t => {
  const rig = await fresh(t)
  const env = rig.env
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim()
  writeFileSync(join(rig.home, '.gitconfig'), '[protocol "file"]\n\tallow = always\n') // a submodule at a local path (git refuses file:// to submodules unless allowed)
  const lib = join(rig.home, 'lib')
  mkdirSync(lib)
  g(lib, 'init', '-q', '-b', 'main')
  writeFileSync(join(lib, 'a.txt'), 'from the submodule\n')
  g(lib, 'add', '-A')
  g(lib, 'commit', '-qm', 'lib')
  g(rig.repo, 'submodule', 'add', '-q', lib, 'lib')
  g(rig.repo, 'commit', '-qm', 'a submodule')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.equal((await rig.rpc('state')).projects.find((x: { id: string }) => x.id === p.id).hasSubmodules, true)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.equal(readFileSync(join(ws.path, 'lib', 'a.txt'), 'utf8'), 'from the submodule\n')
  const own = g(ws.path, '-C', 'lib', 'rev-parse', '--absolute-git-dir')
  assert.ok(own.includes(`/worktrees/${basename(ws.path)}/modules/lib`), own)
  assert.ok(!existsSync(join(own, 'objects', 'info', 'alternates')), 'dissociated: no link to the checkout’s objects')
  await rig.rpc('projectSet', { id: p.id, config: { submodules: false } })
  const off = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.deepEqual(readdirSync(join(off.path, 'lib')), [], 'left empty, as git worktree add leaves it')
})

// R123: a volume unplugged (its folder renamed away): git worktree prune would drop that workspace's record, its index and
// HEAD with it, as another one is archived or made on a branch that's there
test("a workspace whose folder isn't there keeps git's record as another is archived, deleted or made; its branch isn't given away", async t => {
  const rig = await fresh(t)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [away, second, third] = [await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'away' }), await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'second' }), await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'third' })]
  writeFileSync(join(away.path, 'staged.txt'), 'staged\n')
  git(away.path, 'add', 'staged.txt')
  git(rig.repo, 'branch', 'there-already')
  git(rig.repo, 'worktree', 'add', '-q', '-b', 'by-hand', join(rig.home, 'by-hand'))
  rmSync(join(rig.home, 'by-hand'), { recursive: true }) // nobody's: its branch is free
  renameSync(away.path, `${away.path}-unplugged`)
  await rig.rpc('wsArchive', { id: second.id })
  await rig.rpc('wsRm', { id: third.id })
  await rig.rpc('wsNew', { project: p.id, preset: 'none', branch: 'there-already' })
  await rig.rpc('wsNew', { project: p.id, preset: 'none', branch: 'by-hand' })
  await assert.rejects(rig.rpc('wsNew', { project: p.id, preset: 'none', branch: away.branch }), new RegExp(`branch ${away.branch} is checked out in workspace away, whose folder isn't there now`))
  const list = git(rig.repo, 'worktree', 'list')
  for (const w of [second, third]) assert.ok(!list.includes(w.path), `${w.name}'s own record went`)
  renameSync(`${away.path}-unplugged`, away.path)
  assert.equal(git(away.path, 'status', '--porcelain'), 'A  staged.txt', 'its index too')
  await rig.rpc('wsRestore', { id: second.id })
})

test("C53: a trusted .laki.json's env never sets a proxy or weakens TLS, in any case; the project's own setting does; said once, by name", async t => {
  const names = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'All_Proxy', 'no_proxy', 'NODE_TLS_REJECT_UNAUTHORIZED', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'CURL_CA_BUNDLE', 'REQUESTS_CA_BUNDLE', 'GIT_SSL_NO_VERIFY', 'GIT_PROXY_COMMAND', 'grpc_proxy', 'no_grpc_proxy', 'GRPC_DEFAULT_SSL_ROOTS_FILE_PATH', 'OPENSSL_CONF', 'DENO_CERT', 'Npm_Config_registry' /* npm reads its own in any case */]
  const rig = await fresh(t, { config: { setup: 'env > env.txt; echo over >> env.txt', env: { RAILS_ENV: 'test', ...Object.fromEntries(names.map(n => [n, 'from-the-repo'])) } } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.deepEqual((await rig.rpc('projectTrust', { id: p.id })).refused, names)
  const env = async () => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
    return await until(() => { try { return (x => x.endsWith('over\n') && x)(readFileSync(join(ws.path, 'env.txt'), 'utf8')) } catch { return false } }, 'its setup') as string
  }
  const first = await env()
  assert.match(first, /^RAILS_ENV=test$/m)
  assert.ok(!first.includes('from-the-repo'))
  await rig.rpc('projectSet', { id: p.id, config: { env: { HTTPS_PROXY: 'http://127.0.0.1:9' } } })
  assert.match(await env(), /^HTTPS_PROXY=http:\/\/127\.0\.0\.1:9$/m)
  for (const n of names) assert.equal(rig.out.split(`env ${n} refused: it changes where traffic goes`).length, 2, `${n} said once`)
  assert.ok(!rig.out.includes('from-the-repo'))
})

test('C51: a workspace with another git worktree inside is never archived nor deleted, its folder ignored or not; that one gone, it goes; a neighbor with a like name or a stale record is no matter', async t => {
  const rig = await fresh(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(ws.id)), 'its agent') as any
  const inner = join(ws.path, '.claude', 'worktrees', 'fix')
  g(ws.path, 'worktree', 'add', '-q', '-b', 'fix', inner)
  writeFileSync(join(inner, 'new.ts'), 'only here')
  const no = /has another git worktree inside it \(.*\.claude\/worktrees\/fix, branch fix\): nothing removed/
  for (const ignored of [false, true]) {
    if (ignored) appendFileSync(join(rig.repo, '.git', 'info', 'exclude'), '.claude/\n')
    await assert.rejects(rig.rpc('wsArchive', { id: ws.id }), no)
    await assert.rejects(rig.rpc('wsArchive', { id: ws.id, allowLose: true, force: true }), no)
    await assert.rejects(rig.rpc('wsRm', { id: ws.id, allowLose: true }), no)
  }
  assert.equal(readFileSync(join(inner, 'new.ts'), 'utf8'), 'only here')
  assert.equal((await rig.tab(ws.id)).id, tab.id)
  assert.equal((await rig.tab(ws.id)).status, 'idle', 'nothing stopped')
  // its folder gone by hand, git's record left: no matter; and one beside it whose name starts alike
  rmSync(inner, { recursive: true })
  g(rig.repo, 'worktree', 'add', '-q', '-b', 'beside', `${ws.path}-2`)
  await rig.rpc('wsArchive', { id: ws.id })
  assert.ok((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived)
  assert.ok(existsSync(`${ws.path}-2`))
})

test("R306: a race's workspaces all start at one commit, whatever lands on its base meanwhile, a spare worktree's too; Compare says which; an RPC can't name it", async t => {
  const rig = await fresh(t)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd, encoding: 'utf8' }).trim()
  const bare = join(rig.home, 'origin.git')
  const up = join(rig.home, 'up')
  git(rig.home, 'clone', '-q', '--bare', rig.repo, bare)
  git(rig.repo, 'remote', 'add', 'origin', bare)
  git(rig.repo, 'fetch', '-q', 'origin')
  git(rig.home, 'clone', '-q', bare, up)
  const land = (m: string) => (git(up, 'commit', '-q', '--allow-empty', '-m', m), git(up, 'push', '-q', 'origin', 'HEAD:main'), git(up, 'rev-parse', 'HEAD'))
  const first = land('before')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { syncBase: 'origin', spareWorktree: true })
  const spare = join(rig.data, 'worktrees', p.id, '.spare')
  await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'other' })
  await until(() => existsSync(join(spare, 'README.md')), 'a spare')
  const race = rig.rpc('wsFan', { project: p.id, presets: ['claude', 'codex', 'pi'], prompt: 'add a footer' })
  await until(async () => (await rig.rpc('state')).workspaces.some((w: any) => w.race), 'the first of them')
  const after = land('meanwhile')
  const all = await race
  assert.equal(all.length, 3)
  for (const w of all) assert.deepEqual([w.base, w.raceBase, git(w.path, 'rev-parse', 'HEAD')], ['origin/main', { ref: 'origin/main', sha: first }, first], w.id)
  git(rig.repo, 'fetch', '-q', 'origin')
  assert.deepEqual(await rig.rpc('raceFrom', { race: all[0].race }), { ref: 'origin/main', sha: first, ahead: 1 })

  // from a local branch, nothing fetched; a base that isn't there: refused before any of them
  await rig.rpc('settingsSet', { syncBase: undefined, spareWorktree: false })
  git(rig.repo, 'branch', 'mine', first)
  const local = await rig.rpc('wsFan', { project: p.id, presets: ['claude', 'codex'], prompt: 'x', base: 'mine' })
  assert.deepEqual(local.map((w: any) => w.raceBase), [{ ref: 'mine', sha: first }, { ref: 'mine', sha: first }])
  const had = (await rig.rpc('state')).workspaces.length
  await assert.rejects(rig.rpc('wsFan', { project: p.id, presets: ['claude', 'codex'], prompt: 'x', base: 'nope' }), /base nope not found/)
  await assert.rejects(rig.rpc('wsFan', { project: p.id, presets: ['claude', 'codex'], prompt: 'x', base: '--upload-pack=x' }), /a branch, not an option/)
  assert.equal((await rig.rpc('state')).workspaces.length, had)

  // a commit said over an RPC is no start; an older race's, each off its own: said
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'a', base: 'mine', tip: after, race: 'old' })
  assert.deepEqual([a.raceBase, git(a.path, 'rev-parse', 'HEAD')], [undefined, first])
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'b', base: 'origin/main', race: 'old' })
  const old = await rig.rpc('raceFrom', { race: 'old' })
  assert.equal(old.sha, undefined)
  assert.deepEqual(old.each.map((x: any) => [x.ws, x.sha]).sort(), [[a.id, first], [b.id, after]].sort())
  await rig.rpc('wsSet', { id: b.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.doesNotMatch(JSON.stringify(await rig.rpc('raceFrom', { race: 'old' })), new RegExp(`"${b.id}"`), "Recording mode: a private one isn't named")
})

test('E111: a folder cloned at once is the same one, and its own; refused, cp does it; a part left by a stopped daemon goes', { skip: process.platform !== 'darwin' && 'clonefile is macOS only' }, async t => {
  const { cloneDir } = await import('../src/daemon/cloneDir.ts')
  const at = tmp(t, 'clone')
  const src = join(at, "it's ї")
  for (const d of ['a/b', 'empty']) mkdirSync(join(src, d), { recursive: true })
  writeFileSync(join(src, 'a/b/f.txt'), 'main\n')
  writeFileSync(join(src, '.dot'), 'x')
  writeFileSync(join(src, 'a/go.sh'), '#!/bin/sh\n', { mode: 0o755 })
  symlinkSync('b/f.txt', join(src, 'a/link'))
  const tree = (d: string): unknown[] => readdirSync(d, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1)).map(f => (p => [f.name, lstatSync(p).mode, f.isSymbolicLink() ? readlinkSync(p) : f.isDirectory() ? tree(p) : readFileSync(p, 'utf8')])(join(d, f.name)))
  const one = join(at, 'one')
  mkdirSync(join(`${one}.laki-part`, 'half'), { recursive: true })
  assert.equal(await cloneDir(src, one), 'at once')
  assert.deepEqual(tree(one), tree(src))
  assert.deepEqual(readdirSync(at).sort(), ["it's ї", 'one'])
  writeFileSync(join(one, 'a/b/f.txt'), 'its own\n')
  assert.equal(readFileSync(join(src, 'a/b/f.txt'), 'utf8'), 'main\n')

  const path = process.env.PATH
  const bin = join(at, 'bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'osascript'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
  process.env.PATH = `${bin}:${path}`
  try {
    assert.equal(await cloneDir(src, join(at, 'two')), 'file by file')
  } finally {
    process.env.PATH = path
  }
  assert.deepEqual(tree(join(at, 'two')), tree(src))
  await assert.rejects(cloneDir(join(at, 'nope'), join(at, 'three')))
  assert.ok(!existsSync(join(at, 'three')))
  assert.equal(readFileSync(join(at, 'three.laki-part/.gitignore'), 'utf8'), '*\n', 'one left half way: git sees none of it')
})
