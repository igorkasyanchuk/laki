// P0, S12: a tab's start's keys (LAKI_HOOK, LAKI_TAB_TOKEN) are files of its own in Laki's data folder, never its
// environment, which any process of yours reads (ps eww, sysctl's KERN_PROCARGS2: no Seatbelt rule stops it). Its hooks
// still deliver with them; a wrapped (sandbox-exec) tab reads its own and no sibling's
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'
import { tmp } from './tmp.ts'

test("a tab's keys: 0600 files, not in its env (ps eww); its hooks deliver; a wrapped tab's profile reads its own, no sibling's", { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const rig = await fresh(t)
  const args = join(rig.home, 'sandbox-exec.args')
  writeFileSync(join(rig.home, 'bin', 'sandbox-exec'), `#!/bin/sh\nprintf '%s\\0' "$@" > '${args}'\nwhile [ $# -gt 0 ]; do case "$1" in -p|-D|-f) shift 2;; *) break;; esac; done\nexec "$@"\n`, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // a plain claude tab: its turn's hooks come with the key from its file
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hello', name: 'plain' })
  const tab = (await until(() => rig.tab(ws.id))).id
  await until(async () => (await rig.tab(ws.id)).done, 'its turn ended: the hook delivered', 15000)
  const keys = join(rig.data, 'tabkeys', tab)
  const hook = readFileSync(join(keys, 'hook'), 'utf8')
  const token = readFileSync(join(keys, 'token'), 'utf8')
  for (const f of ['hook', 'token']) assert.equal(statSync(join(keys, f)).mode & 0o777, 0o600, f)
  assert.equal(token.length, 64)
  // its processes' env as ps reads it: the files' paths, never the keys
  const ps = execFileSync('ps', ['eww', '-A', '-o', 'command='], { encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(l => l.includes(`LAKI_TAB=${tab} `))
  assert.ok(ps.length, "its agent's process is there to read")
  assert.ok(ps.every(l => l.includes(`LAKI_TAB_TOKEN_FILE=${join(keys, 'token')}`) && !l.includes(token) && !l.includes(hook) && !/ LAKI_(HOOK|TAB_TOKEN)=/.test(l)), ps.join('\n').slice(0, 400))
  // a wrapped one beside it: its profile reads its own keys, not the plain tab's (real sandbox-exec, the profile as Laki made it)
  await rig.rpc('presetSave', { name: 'gem-box', add: true, set: { agent: 'gemini', wrap: true } })
  const boxed = await rig.rpc('wsNew', { project: p.id, preset: 'gem-box', prompt: 'hello', name: 'boxed' })
  const bt = (await until(() => rig.tab(boxed.id))).id
  await until(() => existsSync(args) && /^-f\0[^]*\0\/bin\/sh\0-c\0[^]*\0$/.test(readFileSync(args, 'utf8')), 'its profile, its arguments written whole')
  const said = readFileSync(args, 'utf8').split('\0')
  const at = said.indexOf('/bin/sh')
  const cat = (f: string) => spawnSync('/usr/bin/sandbox-exec', [...said.slice(0, at), '/bin/cat', f], { encoding: 'utf8' })
  assert.equal(cat(join(rig.data, 'tabkeys', bt, 'token')).status, 0, 'its own')
  const other = cat(join(keys, 'token'))
  assert.notEqual(other.status, 0)
  assert.match(other.stderr, /Operation not permitted/)
  // S25: secrets given to its workspace: read, never written (a rename is one), and no other workspace's
  const profile = said[1] && readFileSync(said[1], 'utf8')
  const param = (path: string) => said.find(x => x.endsWith(`=${path}`))?.split('=')[0]
  const p0 = param(realpathSync(join(rig.data, 'ws-secrets', boxed.id)))!
  assert.ok(p0, 'its secrets folder, made before it started')
  const rules = profile.split(/\n(?=\()/).filter(r => r.includes(`(param "${p0}")`))
  assert.deepEqual(rules.map(r => r.split('\n')[0]), ['(allow file-read-data'])
  assert.equal(param(realpathSync(rig.data) + `/ws-secrets/${ws.id}`), undefined)
  const given = await rig.rpc('secretKeep', { value: 'fake-secret', label: 'key', ws: boxed.id })
  assert.equal(cat(given.path).stdout, 'fake-secret')
  const sibling = await rig.rpc('secretKeep', { value: 'fake-secret', label: 'key', ws: ws.id })
  assert.match(cat(sibling.path).stderr, /Operation not permitted/)
  // gone with its tab
  await rig.rpc('tabClose', { id: tab })
  await until(() => !existsSync(keys), 'its keys gone with it')
})

// S34: No project's folder holds every one of its workspaces': a wrapped tab in one reads its own, never the folder
test("S34: a wrapped tab in No project reads its own folder, not another's there", { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const rig = await fresh(t)
  const args = join(rig.home, 'sandbox-exec.args')
  writeFileSync(join(rig.home, 'bin', 'sandbox-exec'), `#!/bin/sh\nprintf '%s\\0' "$@" > '${args}'\nwhile [ $# -gt 0 ]; do case "$1" in -p|-D|-f) shift 2;; *) break;; esac; done\nexec "$@"\n`, { mode: 0o755 })
  const other = await rig.rpc('wsNew', { project: ':none', preset: 'shell', prompt: 'the other idea' })
  writeFileSync(join(other.path, 'secret.txt'), 'fake words')
  await rig.rpc('presetSave', { name: 'gem-box', add: true, set: { agent: 'gemini', wrap: true } })
  const ws = await rig.rpc('wsNew', { project: ':none', preset: 'gem-box', prompt: 'hello' })
  writeFileSync(join(ws.path, 'mine.txt'), 'mine')
  await until(() => existsSync(args) && /^-f\0[^]*\0\/bin\/sh\0-c\0[^]*\0$/.test(readFileSync(args, 'utf8')), 'its profile, its arguments written whole')
  const said = readFileSync(args, 'utf8').split('\0')
  const at = said.indexOf('/bin/sh')
  const run = (...cmd: string[]) => spawnSync('/usr/bin/sandbox-exec', [...said.slice(0, at), ...cmd], { encoding: 'utf8' })
  assert.equal(run('/bin/cat', join(ws.path, 'mine.txt')).stdout, 'mine')
  assert.match(run('/bin/cat', join(other.path, 'secret.txt')).stderr, /Operation not permitted/)
  assert.match(run('/bin/ls', join(rig.data, 'scratch')).stderr, /Operation not permitted/)
  const scratch = realpathSync(join(rig.data, 'scratch'))
  assert.deepEqual(said.filter(x => x.endsWith(`=${scratch}`)), [], "the folder itself isn't a parameter")
  assert.ok(said.some(x => x.endsWith(`=${join(scratch, ws.id)}`)))
})

// S25: what a wrapped tab may do in its secrets folder, by real sandbox-exec (the rig's data folder is in /tmp, which a
// wrapped tab writes: a profile with no temp folder here)
test('S25: a folder in allowRead is read, never written, renamed or swapped for a link', { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const { wrapProfile } = await import('../src/shared/wrap.ts')
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'laki-wrap-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const d of ['w', 'home', 'data/ws-secrets/a']) mkdirSync(join(root, d), { recursive: true })
  const at = join(root, 'data/ws-secrets/a')
  writeFileSync(join(at, 'key'), 'fake-secret')
  const p = wrapProfile({ agent: 'gemini', worktree: join(root, 'w'), home: join(root, 'home'), tmp: [], data: join(root, 'data'), allowRead: [at] })
  const run = (sh: string) => spawnSync('/usr/bin/sandbox-exec', [...p.params, '-p', p.text, '/bin/sh', '-c', sh], { encoding: 'utf8', cwd: join(root, 'w') })
  assert.equal(run(`cat '${at}/key'`).stdout, 'fake-secret')
  for (const sh of [`echo x > '${at}/key'`, `mv '${at}' '${root}/w/a'`, `rm '${at}/key'`, `ln -s / '${at}/x'`]) assert.match(run(sh).stderr, /not permitted/, sh)
  assert.equal(readFileSync(join(at, 'key'), 'utf8'), 'fake-secret')
})

// S29: signals stay in the sandbox: its own children, a job it left behind, itself; never another process of yours
test('S29: a wrapped agent and a shared MCP server signal their own processes only', { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const { mcpProfile, wrapProfile } = await import('../src/shared/wrap.ts')
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'laki-sig-')))
  const out = spawn('/bin/sleep', ['60'])
  t.after(() => (out.kill('SIGKILL'), rmSync(root, { recursive: true, force: true })))
  for (const p of [wrapProfile({ agent: 'gemini', worktree: root, home: root, tmp: [] }), mcpProfile({ home: root, data: join(root, 'data') })]) {
    const run = (sh: string) => spawnSync('/usr/bin/sandbox-exec', [...p.params, '-p', p.text, '/bin/sh', '-c', sh], { encoding: 'utf8' })
    const own = run('sleep 30 & kill $! && wait $!; echo "child $?"; n=$(sh -c "sleep 30 >/dev/null & echo \\$!"); kill -TERM $n && echo left; kill -0 $$ && echo self; trap "echo int" INT; kill -INT $$')
    assert.match(own.stdout, /child 143\nleft\nself\nint/, own.stderr)
    for (const s of ['-0', '-TERM', '-KILL']) assert.match(run(`/bin/kill ${s} ${out.pid}`).stderr, /Operation not permitted/, s)
  }
  assert.equal(out.exitCode ?? out.signalCode, null, 'still there')
})

// S13: the Linux wrapper's bubblewrap arguments (shared/wrap.ts bwrapArgv): the order its mounts go in (a later one
// on top), the secrets there hidden (a folder under a tmpfs, a file under /dev/null), none that isn't
test('S13: bwrapArgv: the system read-only, the data folder emptied, writes bound back, .git read-only, secrets hidden last', async () => {
  const { bwrapArgv } = await import('../src/shared/wrap.ts')
  const there = new Set(['/d', '/w/.git', '/h/.ssh', '/h/.npmrc', '/h/.codex', '/h/.mozilla', '/tmp/pty.sock'])
  const a = bwrapArgv({ agent: 'claude', worktree: '/w/', home: '/h', tmp: ['/tmp'], gitDirs: ['/r/.git/worktrees/w'], write: ['/d/hooks-late/t1'], data: '/d', allowRead: ['/d/hooks', '/elsewhere'], skills: ['/h/.codex/skills/x', '/h/.ssh/k'], net: 'off', ptySock: '/tmp/pty.sock' }, p => there.has(p))
  const pairs = (flag: string) => a.flatMap((x, i) => (x === flag ? [a[i + 1]] : []))
  assert.deepEqual(a.slice(0, 10), ['--die-with-parent', '--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs'])
  assert.deepEqual(pairs('--ro-bind-try'), ['/d/hooks', '/h/.codex/skills/x'], "the data folder's reads back, a shared skill of another agent's after its folder's hidden; never a secret's")
  assert.deepEqual(pairs('--bind-try'), ['/w', '/tmp', '/d/hooks-late/t1', '/h/.claude', '/h/.claude.json', '/r/.git/worktrees/w'])
  assert.deepEqual(pairs('--tmpfs'), ['/d', '/h/.ssh', '/h/.mozilla', '/h/.codex'], "only those there; its own ~/.claude isn't one")
  assert.ok(a.join(' ').includes('--ro-bind /w/.git /w/.git'), 'its .git read-only')
  assert.ok(a.join(' ').includes('--ro-bind /dev/null /h/.npmrc') && a.join(' ').includes('--ro-bind /dev/null /tmp/pty.sock'), 'a secret file and the pty host socket under /dev/null')
  const at = (s: string) => a.indexOf(s)
  assert.ok(at('/d') < at('/d/hooks-late/t1'), "R22: its hook spool's folder bound back over the emptied data folder (a folder: the daemon's rename of its file never strands the tab)")
  assert.ok(at('/d') < at('/w') && at('/w') < at('/w/.git') && at('/w/.git') < at('/r/.git/worktrees/w') && at('/r/.git/worktrees/w') < at('/h/.ssh'), 'the order: data, writes, .git, git, secrets')
  assert.ok(!a.includes('--unshare-net'), "net off: codex's own flag, never the whole process's network (codex's model)")
  assert.ok(!bwrapArgv({ agent: 'claude', worktree: '/w', home: '/h', tmp: ['/tmp'], net: 'list' }, () => false).includes('--unshare-net'), "list: its proxy by the environment (Laki's proxy and daemon are on the host's loopback)")
})

test("S13: a refused write on Linux (Read-only file system) is said like a Mac's", async () => {
  const { wrapRefused } = await import('../src/shared/wrap.ts')
  assert.equal(wrapRefused('/etc/x: Read-only file system'), '/etc/x')
  assert.equal(wrapRefused("EROFS: read-only file system, open '/usr/lib/y'"), '/usr/lib/y')
})

// S18: a shared MCP server's bubblewrap arguments (shared/wrap.ts mcpBwrapArgv): writable as it is, every secret there
// hidden (SECRET_HOME, LINUX_SECRET_HOME, SECRET_FILES, agents' settings), Laki's data folder emptied, the pty host's socket
test('S18: mcpBwrapArgv: secrets, Laki data and the pty socket hidden; the rest as it is', async () => {
  const { LINUX_SECRET_HOME, SECRET_FILES, SECRET_HOME, mcpBwrapArgv } = await import('../src/shared/wrap.ts')
  const a = mcpBwrapArgv({ home: '/h/', data: '/d', ptySock: '/tmp/pty.sock' })
  const pairs = (flag: string) => a.flatMap((x, i) => (x === flag ? [a[i + 1]] : []))
  assert.deepEqual(a.slice(0, 9), ['--die-with-parent', '--unshare-pid', '--bind', '/', '/', '--dev', '/dev', '--proc', '/proc'])
  const tmpfs = pairs('--tmpfs')
  assert.equal(tmpfs[0], '/d', "Laki's data folder first: its token, tabs' keys, its sockets")
  for (const rel of [...SECRET_HOME, ...LINUX_SECRET_HOME, '.claude', '.codex']) assert.ok(tmpfs.includes(`/h/${rel}`), rel)
  const nulled = a.flatMap((x, i) => (x === '--ro-bind' && a[i + 1] === '/dev/null' ? [a[i + 2]] : []))
  for (const rel of [...SECRET_FILES, '.claude.json']) assert.ok(nulled.includes(`/h/${rel}`), rel)
  assert.equal(nulled.at(-1), '/tmp/pty.sock', 'the pty host socket last')
  // only those there; a pty socket in the data folder: its tmpfs hides it
  const some = mcpBwrapArgv({ home: '/h', data: '/d', ptySock: '/d/pty.sock' }, p => ['/d', '/h/.ssh', '/d/pty.sock'].includes(p))
  assert.deepEqual(some, ['--die-with-parent', '--unshare-pid', '--bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/d', '--tmpfs', '/h/.ssh'])
})

// F41: a net list that names localhost:<port>: the sandbox lets those of this Mac's ports through, no other; none named:
// every one, as before (shared/wrap.ts ports)
test("F41: net list's localhost ports: a listed one reached, another refused; no ports: every one", { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const { createServer } = await import('node:net')
  const { wrapProfile } = await import('../src/shared/wrap.ts')
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'laki-ports-')))
  const servers = [createServer(), createServer()]
  await Promise.all(servers.map(s => new Promise<void>(ok => s.listen(0, '127.0.0.1', ok))))
  t.after(() => (servers.forEach(s => s.close()), rmSync(root, { recursive: true, force: true })))
  const [open, shut] = servers.map(s => (s.address() as { port: number }).port)
  const reach = (ports: number[] | undefined, port: number) => {
    const p = wrapProfile({ agent: 'gemini', worktree: root, home: root, tmp: [], net: 'list', ...(ports && { ports }) })
    return spawnSync('/usr/bin/sandbox-exec', [...p.params, '-p', p.text, '/usr/bin/nc', '-z', '-w', '2', '127.0.0.1', String(port)], { encoding: 'utf8' }).status === 0
  }
  assert.deepEqual([reach([open], open), reach([open], shut)], [true, false], 'localhost:<open> listed')
  assert.deepEqual([reach(undefined, open), reach(undefined, shut)], [true, true], 'no port named: every one')
  assert.ok(!wrapProfile({ agent: 'gemini', worktree: root, home: root, tmp: [], net: 'list', ports: [open] }).text.includes('localhost:*'))
})

// R97: a Keychain write from a wrapped agent or a shared MCP server fails at once: macOS never shows its "Keychain Not
// Found" window (Reset To Defaults) for it. A HOME of its own, so never your Keychain; the rules first, as without them
// the real run would show the window
test('R97: no macOS Keychain dialog from a sandbox: its services refused, the TLS one let through', { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const { mcpProfile, wrapProfile } = await import('../src/shared/wrap.ts')
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'laki-kc-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'home/Library/Keychains'), { recursive: true })
  const home = join(root, 'home')
  for (const p of [wrapProfile({ agent: 'gemini', worktree: root, home, tmp: [] }), mcpProfile({ home, data: join(root, 'data') })]) {
    const rule = p.text.split(/\n(?=\()/).find(r => r.startsWith('(deny mach-lookup')) ?? ''
    for (const n of ['com.apple.authd', 'com.apple.SecurityAgent', 'com.apple.security.agent']) assert.ok(rule.includes(`(global-name "${n}")`), n)
    assert.ok(!p.text.includes('trustd'), 'certificate checks')
    const w = spawnSync('/usr/bin/sandbox-exec', [...p.params, '-p', p.text, '/usr/bin/security', 'add-generic-password', '-a', 'probe', '-s', 'laki-throwaway', '-w', 'fake-secret'], { encoding: 'utf8', timeout: 20_000, env: { ...process.env, HOME: home } })
    assert.equal(w.signal, null, 'it never waits on a window')
    assert.notEqual(w.status, 0, w.stderr)
  }
})

// F302: an extension's sandbox (wrap.ts extProfile, by the real sandbox-exec; extBwrapArgv's mounts in order)
test('F302: an extension reads no key, sign-in or file of Laki’s but its own, and writes only its folder, the temp ones, its store and instances', { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const { extProfile } = await import('../src/shared/wrap.ts')
  const root = tmp(t, 'ext-box')
  const at = (...p: string[]) => join(realpathSync(root), ...p)
  for (const d of ['home/.ssh', 'home/.config/gh', 'home/code', 'data/widget-data/a', 'data/widget-data/b', 'ext', 'tmp']) mkdirSync(at(d), { recursive: true })
  for (const f of ['home/.ssh/id_rsa', 'home/.netrc', 'home/.config/gh/hosts.yml', 'home/code/x', 'data/daemon.json', 'data/widget-data/a.json', 'data/widget-data/b.json', 'data/widget-data/a/1.json', 'ext/widget.json']) writeFileSync(at(f), 'fake')
  const w = (id: string) => at('data/widget-data', id)
  const p = extProfile({ home: at('home'), data: at('data'), tmp: [at('tmp')], dir: at('ext'), store: w('a.kv.json'), write: [w('a')], read: [w('a.json')] })
  const ok = (sh: string) => spawnSync('/usr/bin/sandbox-exec', [...p.params, '-p', p.text, '/bin/sh', '-c', sh], { encoding: 'utf8', cwd: at('ext') }).status === 0
  const reads = (f: string) => ok(`cat '${at(f)}'`)
  const writes = (f: string) => ok(`echo x > '${at(f)}'`)
  assert.deepEqual(['home/.ssh/id_rsa', 'home/.netrc', 'home/.config/gh/hosts.yml', 'data/daemon.json', 'data/widget-data/b.json'].filter(reads), [])
  assert.deepEqual(['home/code/x', 'data/widget-data/a.json', 'data/widget-data/a/1.json', 'ext/widget.json'].filter(f => !reads(f)), [])
  // its settings file says whether it's on, trusted and sandboxed: never its to write
  assert.deepEqual(['home/code/x', 'home/new', 'home/.ssh/new', 'data/new', 'data/widget-data/a.json', 'data/widget-data/b.json', 'new'].filter(writes), [])
  assert.deepEqual(['ext/new', 'tmp/new', 'data/widget-data/a.kv.json', 'data/widget-data/a.kv.json.lock', 'data/widget-data/a/2.json'].filter(f => !writes(f)), [])
  assert.ok(ok(`mv '${w('a.kv.json.lock')}' '${w('a.kv.json')}' && echo y > /dev/null`), 'its store, renamed into place')
  assert.ok(!ok(`mv '${w('a.json')}' '${w('a.json.x')}'`) && !ok(`ln -s '${at('home')}' '${w('b')}/l'`))
  // what Laki opens by name outside the sandbox: no link in its place, made there or moved in, nor its folder swapped for one
  for (const sh of [`ln -s '${at('home')}' '${w('a.kv.json.1')}'`, `ln -s '${at('home')}' '${at('tmp/l')}' && mv '${at('tmp/l')}' '${w('a.kv.json.2')}'`, `ln -s '${at('home')}' '${w('a')}/ws'`, `mv '${w('a')}' '${at('tmp/a')}'`, `rm -rf '${w('a')}'; ln -s '${at('home')}' '${w('a')}'`]) {
    assert.ok(!ok(sh), sh)
    assert.ok(lstatSync(w('a')).isDirectory(), sh)
  }
  // a folder of its own that holds the data folder or ~ opens neither again
  // nor does macOS start anything for it: that would run outside
  const label = `laki-test-box-${process.pid}`
  writeFileSync(at('tmp/x.command'), `#!/bin/sh\ntouch '${at('tmp/opened')}'\n`, { mode: 0o755 })
  const job = ok(`launchctl submit -l ${label} -- /usr/bin/true`)
  if (job) spawnSync('launchctl', ['remove', label])
  assert.ok(!job && !ok(`open -g '${at('tmp/x.command')}'`) && !existsSync(at('tmp/opened')), 'no job, no app')
  const wide = extProfile({ home: at('home'), data: at('data'), tmp: [at('tmp')], dir: at(), store: w('a.kv.json'), write: [w('a')], read: [w('a.json')] })
  const wok = (sh: string) => spawnSync('/usr/bin/sandbox-exec', [...wide.params, '-p', wide.text, '/bin/sh', '-c', sh], { encoding: 'utf8' }).status === 0
  assert.ok(wok(`echo x > '${at('home/code/x')}'`))
  assert.deepEqual([`cat '${at('data/daemon.json')}'`, `echo x > '${at('data/new')}'`, `echo x > '${w('b.json')}'`, `echo x > '${at('home/.ssh/new')}'`].filter(wok), [])
})
test('F302: an extension reaches no socket that signs in for you: in ~/.gnupg and ~/.ssh, launchd’s ssh-agent whatever $SSH_AUTH_SOCK says; another one it does', { skip: process.platform !== 'darwin' && 'macOS: sandbox-exec' }, async t => {
  const { createServer } = await import('node:net')
  const { extProfile } = await import('../src/shared/wrap.ts')
  const d = `/private/tmp/lk-${process.pid}` // short: a socket's path is 103 characters at most
  const launchd = `/private/tmp/com.apple.launchd.laki${process.pid}`
  t.after(() => [d, launchd].forEach(x => rmSync(x, { recursive: true, force: true })))
  for (const x of [launchd, ...['h/.gnupg', 'h/.ssh', 'h/code', 'data', 'ext'].map(x => join(d, x))]) mkdirSync(x, { recursive: true })
  const at = [join(d, 'h/.gnupg/S.gpg-agent.ssh'), join(d, 'h/.ssh/mux'), join(launchd, 'Listeners'), join(d, 'h/code/app.sock')]
  const servers = await Promise.all(at.map(p => new Promise<import('node:net').Server>(ok => (s => s.listen(p, () => ok(s)))(createServer(c => c.end('in'))))))
  t.after(() => servers.forEach(s => s.close()))
  const p = extProfile({ home: join(d, 'h'), data: join(d, 'data'), tmp: [join(d, 'ext')], dir: join(d, 'ext'), store: join(d, 'data/s'), write: [join(d, 'data/w')], read: [join(d, 'data/r')] })
  const js = "const c=require('net').connect(process.argv[1]);c.on('data',d=>process.stdout.write(d)).on('error',e=>process.stdout.write(e.code))"
  const said = (path: string) => new Promise<string>(ok => (c => { let o = ''; c.stdout.on('data', x => (o += x)); c.on('close', () => ok(o)) })(spawn('/usr/bin/sandbox-exec', [...p.params, '-p', p.text, process.execPath, '-e', js, path], { stdio: ['ignore', 'pipe', 'ignore'] })))
  assert.deepEqual(await Promise.all(at.map(said)), ['EPERM', 'EPERM', 'EPERM', 'in'])
})
test('F302: extBwrapArgv: the system read-only, the data folder emptied after the temp ones, its own bound back, secrets hidden last', async () => {
  const { extBwrapArgv } = await import('../src/shared/wrap.ts')
  const o = { home: '/h', data: '/tmp/d', ptySock: '/tmp/pty.sock', socks: ['/tmp/agent.sock', '/tmp/gone.sock'], tmp: ['/tmp'], dir: '/p/ext', store: '/tmp/d/widget-data/a.kv.json', write: ['/tmp/d/widget-data/a'], read: ['/tmp/d/widget-data/a.json'] }
  const a = extBwrapArgv(o, p => ['/tmp/d', '/h/.ssh', '/h/.netrc', '/tmp/pty.sock', '/tmp/agent.sock'].includes(p))
  assert.deepEqual(a, [
    '--die-with-parent', '--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--bind-try', '/tmp', '/tmp', '--bind-try', '/p/ext', '/p/ext', '--tmpfs', '/tmp/d',
    '--ro-bind-try', '/tmp/d/widget-data/a.json', '/tmp/d/widget-data/a.json', '--bind-try', '/tmp/d/widget-data/a.kv.json', '/tmp/d/widget-data/a.kv.json',
    '--bind-try', '/tmp/d/widget-data/a', '/tmp/d/widget-data/a', '--tmpfs', '/h/.ssh', '--ro-bind', '/dev/null', '/h/.netrc', '--ro-bind', '/dev/null', '/tmp/pty.sock', '--ro-bind', '/dev/null', '/tmp/agent.sock',
  ])
  const inside = extBwrapArgv({ ...o, dir: '/tmp/d/widgets/a' }, () => false) // one of Laki's own folder: bound back after the data folder is emptied
  assert.ok(inside.lastIndexOf('/tmp/d/widgets/a') > inside.indexOf('/tmp/d/widget-data/a.json'))
})
