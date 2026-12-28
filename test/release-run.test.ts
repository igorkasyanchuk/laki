// npm run release:laki (scripts/release-run.ts, docs/dev/release-from-laki.md): the real scripts/release.sh, its dry run
// whole, in a toy repo whose npm scripts do nothing but say they ran (toy.cjs: one can be held or made to fail), with a
// HOME of its own that must come out as it went in. macOS: release.sh releases from there only
// (about a minute: out of npm run test:fast, which takes the files that never call fresh())
import assert from 'node:assert/strict'
import { type ChildProcess, spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { spawn as pty } from '@lydell/node-pty'
import { files, out, trespass } from '../scripts/isolated.ts'
import { alive, current, dotEnv, fromOf, newStages, nextVersion, readLock, releaseEnv, type Run, reportText, spent, stagesOf, takeLock, told, waits } from '../scripts/release-run.ts'
import { fresh } from './helpers.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const mac = { skip: process.platform !== 'darwin' || process.arch !== 'arm64' ? 'release.sh runs on an Apple silicon Mac' : false }
const temps: string[] = []
const temp = (name: string) => (d => (temps.push(d), d))(realpathSync(mkdtempSync(join(tmpdir(), `laki-${name}-`))))
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
async function until<T>(f: () => T, what: string, ms = 60_000): Promise<NonNullable<T>> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) {
    const v = f()
    if (v) return v as NonNullable<T>
  }
  throw new Error(`timed out waiting for ${what}`)
}
// nothing of these tests runs on: whatever has one of their folders in its command, then the folders
after(async () => {
  for (const d of temps) spawnSync('pkill', ['-KILL', '-f', d])
  await sleep(200)
  for (const d of temps) {
    const runs = existsSync(join(d, 'base/runs')) ? readdirSync(join(d, 'base/runs')) : []
    for (const id of runs) (t => t?.startsWith('/private/tmp/laki-rel-') && rmSync(t, { recursive: true, force: true }))((JSON.parse(readFileSync(join(d, 'base/runs', id, 'run.json'), 'utf8')) as Run).tmp) // a killed one's
    rmSync(d, { recursive: true, force: true, maxRetries: 3 })
  }
})

// ---------- the parts

test('stagesOf: release.sh’s marks over the tries before: done, running, skipped, failed; fromOf: where it goes on', () => {
  const a = stagesOf(newStages(), '10\tpreflight\t\n12\tchecks\t\n70\tversion\t0.2.0\n71\tbuild\t\n')
  assert.deepEqual(a.stages.slice(0, 5).map(s => s.state), ['done', 'done', 'done', 'run', 'todo'])
  assert.deepEqual([a.stages[1].at, a.stages[1].end, a.values.version], [12_000, 70_000, '0.2.0'])
  assert.equal(fromOf(a.stages), 'build')
  assert.equal(fromOf(newStages()), undefined, 'nothing done: from the start')
  const failed = stagesOf(newStages(), '10\tpreflight\t\n12\tchecks\t\n', 1).stages
  assert.deepEqual([failed[1].state, fromOf(failed)], ['fail', undefined], 'failed checks run again')
  // the window skipped (LAKI_SKIP_UI=1), then a try that goes on from sign: what was done stays done
  const b = stagesOf(a.stages.map(s => (s.state === 'run' ? { id: s.id, state: 'todo' as const } : s)), '100\tpreflight\t\n101\tversion\t0.2.0\n102\tbuild\t\n103\tsheet\t\n104\tsign\t\n', 1).stages
  assert.deepEqual(b.slice(0, 7).map(s => s.state), ['done', 'done', 'done', 'done', 'skip', 'done', 'fail'])
  assert.equal(fromOf(b), 'sign')
  // that try's next one ends in the preflight (Docker not started): on from sign all the same
  assert.equal(fromOf(stagesOf(b.map(s => (s.state === 'fail' ? { id: s.id, state: 'todo' as const } : s)), '200\tpreflight\t\n', 1).stages), 'sign')
  // whose clone a new run removes: never the only copy of a draft's commit, tag and builds, its publish stopped halfway too
  const of = (o: Partial<Run>) => spent({ mode: 'real', job: 'release', status: 'failed', stages: newStages(), ...o } as Run)
  assert.deepEqual([of({}), of({ status: 'drafted' }), of({ job: 'publish' }), of({ job: 'publish', status: 'published' }), of({ mode: 'dry', status: 'drafted' })], [true, false, false, true, true])
  assert.equal(of({ stages: stagesOf(newStages(), '1\tcommit\t\n2\tupload\t\n', 1).stages }), false, 'its upload failed: the draft may be there')
  // its worker died in the tests, release.sh went on to the draft: run.json doesn't know, the stages file does
  const dir = temp('told')
  writeFileSync(join(dir, 'stages'), '1\tchecks\t\n2\tversion\t0.2.0\n3\tupload\t\n4\tdraft\thttps://d\n')
  const orphan = told(dir, { mode: 'real', job: 'release', status: 'running', stages: newStages() } as Run, newStages(), 1)
  assert.deepEqual([orphan.version, orphan.draft, spent(orphan)], ['0.2.0', 'https://d', false], 'its clone stays')
  assert.deepEqual([nextVersion('0.109.0'), nextVersion('0.109.3', 'patch'), nextVersion('0.109.0', 'major'), nextVersion('0.109.0', '1.0.0-beta.1'), nextVersion('0.109.0', 'preminor'), nextVersion('1.0.0-beta.1')], ['0.110.0', '0.109.4', '1.0.0', '1.0.0-beta.1', undefined, undefined])
})

test('the lock: one taker of many, a live one refused, a dead one and a pid another program has now taken over', async () => {
  const base = temp('lock')
  assert.equal(await takeLock(base, { pid: process.pid, what: 'a' }), undefined)
  assert.equal((await takeLock(base, { pid: process.pid, what: 'b' }))?.what, 'a', 'held: who has it')
  const dead = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' })
  for (const stale of [{ pid: Number(dead.stdout), started: 'Thu Dec 24 10:00:00 2026', what: 'crashed' }, { pid: process.pid, started: 'Thu Jan  1 00:00:00 2026', what: 'its pid is this test now' }]) {
    writeFileSync(join(base, 'lock.json'), JSON.stringify(stale))
    assert.equal(alive(readLock(base)), false, stale.what)
    // ten processes at once: one gets it, the others are told who (each lives on until all have asked)
    const kids = Array.from({ length: 10 }, (_, i) => spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', '-e', `import(${JSON.stringify(join(root, 'scripts/release-run.ts'))}).then(m => m.takeLock(${JSON.stringify(base)}, { pid: process.pid, what: '${i}' })).then(h => { console.log(h ? 'held by ' + h.what : 'got ${i}'); setInterval(() => {}, 1000) })`], { stdio: ['ignore', 'pipe', 'inherit'] }))
    const said = await Promise.all(kids.map(k => new Promise<string>(ok => k.stdout.once('data', d => ok(String(d).trim())))))
    const got = said.filter(s => s.startsWith('got'))
    assert.equal(got.length, 1, said.join(', '))
    assert.deepEqual([...new Set(said.filter(s => s.startsWith('held')))], [`held by ${got[0].slice(4)}`])
    for (const k of kids) k.kill('SIGKILL')
    await until(() => !alive(readLock(base)), 'its taker to be gone')
  }
  assert.deepEqual(readdirSync(base), ['lock.json'], 'no leftover file')
})

test("releaseEnv: only what's named goes on; a dry run has a HOME, a gh and no key of yours; no path of a Laki's", () => {
  const env = { HOME: '/Users/x', USER: 'x', PATH: `/w/node_modules/.bin:${userInfo().homedir}/.laki/bin:/real/bin:/usr/bin:bin:/usr/bin`, LAKI_TAB: 't', LAKI_HOME: '/real', PORT: '4000', CLAUDECODE: '1', GIT_DIR: '/g', AWS_SECRET: 's', OPENROUTER_API_KEY: 'fake-key', GH_TOKEN: 'fake-token', GH_CONFIG_DIR: '/gh', SSH_AUTH_SOCK: '/s', LAKI_SIGN_ID: 'T (T1)', APPLE_KEYCHAIN_PROFILE: 'p', LAKI_SKIP_UI: '1', TMPDIR: '/real-tmp' }
  const real = releaseEnv(env, '/run', 'real', '/tmp/r')
  assert.deepEqual(Object.keys(real).sort(), ['APPLE_KEYCHAIN_PROFILE', 'GH_CONFIG_DIR', 'GH_TOKEN', 'HOME', 'LAKI_HOME', 'LAKI_RELEASE_LIVE', 'LAKI_RELEASE_RUN', 'LAKI_SIGN_ID', 'LAKI_SKIP_UI', 'OPENROUTER_API_KEY', 'PATH', 'SSH_AUTH_SOCK', 'TERM', 'TMPDIR', 'USER'])
  assert.deepEqual([real.LAKI_HOME, real.TMPDIR, real.PATH], ['/tmp/r/laki-home', '/tmp/r', `${dirname(process.execPath)}:/usr/bin`])
  const dry = releaseEnv(env, '/run', 'dry', '/tmp/r')
  assert.deepEqual([dry.HOME, dry.PATH.split(':')[0], dry.GH_TOKEN ?? dry.GH_CONFIG_DIR, dry.OPENROUTER_API_KEY, dry.SSH_AUTH_SOCK, dry.LAKI_SIGN_ID, dry.LAKI_DRY_RUN], ['/run/home', '/run/bin', undefined, undefined, undefined, undefined, '1'])
})

test('isolated.ts: a file open in a data folder of yours is a trespass, one beside it or in this checkout is not', () => {
  const open = files('p12\nfcwd\nn/work/src\nn/Users/x/.laki-electron/state.json\nnlocalhost:80\np13\nn/Users/x/.laki-electronic/a\nn/Users/x/.laki-electron/worktrees/w/a.js\n')
  assert.equal(open.length, 4)
  assert.deepEqual(trespass(open, ['/Users/x/.laki-electron', '/Users/x/.laki'], ['/Users/x/.laki-electron/worktrees/w']), [{ pid: 12, path: '/Users/x/.laki-electron/state.json' }])
  assert.throws(() => out('/no/such/ps', []), /ENOENT/, 'a ps or lsof that did not run is no proof of anything')
})

test('a draft that waits is still the one publish takes after a later run failed or went out; one whose clone is gone is not', () => {
  const base = temp('two')
  const put = (id: string, o: Partial<Run>, cloned = true) => (mkdirSync(join(base, 'runs', id), { recursive: true }), writeFileSync(join(base, 'runs', id, 'run.json'), JSON.stringify({ v: 1, id, mode: 'real', job: 'release', stages: newStages(), ...o })), cloned && writeFileSync(join(base, 'runs', id, 'cloned'), 'x'))
  put('a', { status: 'drafted', startedAt: 1 })
  put('b', { status: 'drafted', startedAt: 2 }, false)
  put('c', { status: 'failed', startedAt: 3 })
  assert.deepEqual([current(base)?.run.id, current(base, waits)?.run.id], ['c', 'a'])
  put('d', { status: 'published', job: 'publish', startedAt: 4 })
  assert.deepEqual([current(base)?.run.id, current(base, waits)?.run.id], ['d', 'a'])
})

// ---------- the whole of it

const TOY = `const fs = require('fs'), path = require('path')
const name = process.argv[2], run = path.dirname(process.cwd()), at = f => path.join(run, '../..', f + '-' + name)
fs.appendFileSync(path.join(run, 'calls'), name + '\\n')
if (process.env.LAKI_HOME === undefined || process.env.LAKI_TAB) throw new Error('not its own world')
if (name === 'release' && process.env.LAKI_RELEASE_RUN) throw new Error('the tests would write into the run')
while (fs.existsSync(at('hold'))) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)
if (fs.existsSync(at('fail'))) { fs.rmSync(at('fail')); console.log(name + ' went wrong'); process.exit(1) }
if (name === 'sheet') console.log('changed: 0 of 1')
const said = process.argv.find(a => a.startsWith('--said='))
if (said && fs.existsSync(at('flaky'))) fs.writeFileSync(said.slice(7), 'flaky: test/a.test.ts\\n')
`
const BUILDER = `#!/usr/bin/env node
const fs = require('fs'), path = require('path'), cp = require('child_process')
const out = process.argv.find(a => a.startsWith('-c.directories.output=')).split('=')[1], v = path.basename(out)
if (!process.argv.includes('never')) throw new Error('it would publish')
const app = path.join(out, 'mac-arm64/Laki.app')
fs.mkdirSync(path.join(app, 'Contents/MacOS'), { recursive: true })
fs.copyFileSync('/usr/bin/true', path.join(app, 'Contents/MacOS/Laki'))
fs.writeFileSync(path.join(app, 'Contents/Info.plist'), '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>Laki</string><key>CFBundleIdentifier</key><string>dev.laki.toy</string></dict></plist>')
cp.execFileSync('codesign', ['-f', '-s', '-', app])
for (const f of ['Laki-' + v + '-arm64.dmg', 'Laki-' + v + '-arm64.zip', 'latest-mac.yml']) fs.writeFileSync(path.join(out, f), f)
`
const NPM = ['typecheck', 'audit:deps', 'test:release', 'build', 'size', 'test:ui', 'test:sheet', 'mem']
type World = ReturnType<typeof world>
function world() {
  const dir = temp('rel')
  const repo = join(dir, 'repo')
  const home = join(dir, 'home')
  const base = join(dir, 'base')
  for (const d of ['scripts', 'src/shared', 'docs', 'eb']) mkdirSync(join(repo, d), { recursive: true })
  mkdirSync(base)
  for (const f of ['release.sh', 'linux.sh', 'release-run.ts', 'release-gh.ts', 'isolated.ts', 'notes.ts', 'release-state.ts', 'test-stamp.ts']) cpSync(join(root, 'scripts', f), join(repo, 'scripts', f))
  for (const f of ['env.ts', 'secrets.ts']) cpSync(join(root, 'src/shared', f), join(repo, 'src/shared', f))
  writeFileSync(join(repo, 'toy.cjs'), TOY)
  writeFileSync(join(repo, 'scripts/pack-smoke.sh'), '#!/bin/bash\nset -e\n[ -t 0 ] && [ -d "$APP" ]\nmkdir -p "$1"\nnode toy.cjs smoke\n')
  writeFileSync(join(repo, 'eb/package.json'), JSON.stringify({ name: 'electron-builder', version: '1.0.0', bin: 'eb.cjs' }))
  writeFileSync(join(repo, 'eb/eb.cjs'), BUILDER, { mode: 0o755 })
  writeFileSync(join(repo, 'package.json'), `${JSON.stringify({ name: 'toy', version: '0.1.0', type: 'module', repository: 'github:o/laki', scripts: { ...Object.fromEntries(NPM.map(n => [n, `node toy.cjs ${n.replace('test:', '')}`])), 'release:laki': 'node --experimental-strip-types --no-warnings scripts/release-run.ts' }, devDependencies: { 'electron-builder': 'file:eb' }, build: { publish: { provider: 'github', owner: 'o', repo: 'laki-releases' } } }, null, 2)}\n`)
  writeFileSync(join(repo, 'docs/release-notes.md'), '# Notes\n\n## Next\n\n- A thing.\n\n## 0.1.0 · Dec 1, 2026\n\n- Before.\n')
  writeFileSync(join(repo, '.gitignore'), 'node_modules/\ndist/\n.env\n')
  // a home as yours: a live Laki's data, its build in a worktree, the installed one's window, git's settings
  for (const [f, s] of [['.laki-electron/state.json', '{}'], ['.laki-electron/worktrees/laki/live/dist/mac-arm64/Laki.app/Contents/MacOS/Laki', 'live'], ['.laki/state.json', '{}'], ['Library/Application Support/Laki/Preferences', '{}'], ['.laki-release/sheet/base/a.png', 'png'], ['.gitconfig', '[user]\n\tname = t\n\temail = t@t.invalid\n']]) mkdirSync(dirname(join(home, f)), { recursive: true }), writeFileSync(join(home, f), s)
  mkdirSync(join(dir, 'bin'))
  writeFileSync(join(dir, 'bin/caffeinate'), '#!/bin/sh\nshift\nexec "$@"\n', { mode: 0o755 }) // not this Mac's: it would light the screen
  writeFileSync(join(dir, 'bin/pmset'), '#!/bin/sh\necho "Now drawing from \'AC Power\'"\n', { mode: 0o755 }) // whatever this Mac runs on
  const env: Record<string, string> = { HOME: home, USER: 't', SHELL: '/bin/zsh', PATH: `${join(dir, 'bin')}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`, TMPDIR: tmpdir(), LAKI_RELEASE_DIR: base, LAKI_TAB: 'x', LAKI_HOME: join(home, '.laki-electron'), PORT: '4999', npm_config_cache: join(dir, 'npm') }
  const git = (...a: string[]) => (r => (assert.equal(r.status, 0, `${a.join(' ')}: ${r.stderr}`), r.stdout.trim()))(spawnSync('git', a, { cwd: repo, encoding: 'utf8', env }))
  assert.equal(spawnSync('npm', ['install', '--package-lock-only', '--no-audit', '--no-fund', '--offline'], { cwd: repo, env, encoding: 'utf8' }).status, 0)
  git('init', '-q', '-b', 'main')
  git('add', '-A')
  git('commit', '-qm', 'x')
  const args = (a: string[]) => ['--experimental-strip-types', '--no-warnings', 'scripts/release-run.ts', ...a]
  const run = (...a: string[]) => (r => ({ code: r.status, out: `${r.stdout}${r.stderr}` }))(spawnSync(process.execPath, args([...a, '--dry-run']), { cwd: repo, env, encoding: 'utf8', timeout: 120_000 }))
  const go = (...a: string[]): ChildProcess => spawn(process.execPath, args([...a, '--dry-run']), { cwd: repo, env, stdio: 'ignore' })
  const runs = () => (existsSync(join(base, 'runs')) ? readdirSync(join(base, 'runs')).sort() : [])
  const last = () => join(base, 'runs', runs().at(-1) ?? 'none')
  const read = (f: string) => (existsSync(join(last(), f)) ? readFileSync(join(last(), f), 'utf8') : '')
  const state = () => JSON.parse(read('run.json') || '{}') as Run
  return { dir, repo, home, base, env, args, git, run, go, runs, last, read, state, calls: () => read('calls').trim().split('\n'), gh: (what: RegExp) => read('github/calls.log').split('\n').filter(l => what.test(l)) }
}
const START = ['--skip=mac-x64,linux-arm64,linux-x64']
// every file under a folder with its size, time and mode: a run changes none of them
const print = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (p => (e.isDirectory() ? print(p) : [(s => `${p} ${s.size} ${s.mtimeMs} ${s.mode} ${s.ino}`)(statSync(p))]))(join(d, e.name)))
const origin = (w: World, ...a: string[]) => spawnSync('git', ['--git-dir', join(w.last(), 'origin.git'), ...a], { encoding: 'utf8' }).stdout.trim()
// the worker killed as a power cut does: it, and all it started
const crash = (w: World, all = true) => {
  const pid = w.state().pid!
  process.kill(all ? -pid : pid, 'SIGKILL')
  return until(() => !alive(readLock(w.base)), 'the worker to be gone')
}

test('a dry run, whole: its stages, files and report, a draft on the fake GitHub, then published once; your home, repo and live Laki as they were', mac, async () => {
  const w = world()
  const before = [print(w.home), print(w.repo).filter(l => !l.includes('/.git/')), w.git('show-ref')]
  const storage = join(w.dir, 'storage')
  mkdirSync(storage)
  w.env.LAKI_STORAGE_FOLDER = storage
  const r = w.run() // no option: 0.2.0 is no tenth minor, so Apple silicon alone (E82), no Docker asked for
  assert.equal(r.code, 0, r.out)
  const s = w.state()
  assert.deepEqual([s.given, s.args], [[], [...START, '--adhoc']])
  assert.match(r.out, /Not in this release: macOS Intel, Linux arm64, Linux x64/)
  assert.deepEqual([s.v, s.mode, s.status, s.version, s.tries, s.sha], [1, 'dry', 'drafted', '0.2.0', 1, w.git('rev-parse', 'HEAD')])
  assert.deepEqual(Object.fromEntries(s.stages.map(x => [x.id, x.state])), { preflight: 'done', checks: 'done', version: 'done', build: 'done', window: 'done', sheet: 'skip', sign: 'done', verify: 'done', smoke: 'done', linux: 'skip', memory: 'done', files: 'done', commit: 'done', upload: 'done', publish: 'todo', tap: 'todo' })
  assert.ok(s.stages.every(x => x.state !== 'done' || (x.at! >= s.startedAt - 1000 && x.end! >= x.at!)))
  assert.deepEqual(s.files!.map(f => f.name).sort(), ['Laki-0.2.0-arm64.dmg', 'Laki-0.2.0-arm64.zip', 'SHA256SUMS.txt', 'latest-mac.yml'])
  assert.match(s.files!.find(f => f.name.endsWith('.dmg'))!.sha256!, /^[0-9a-f]{64}$/)
  assert.equal(s.draft, `file://${join(w.last(), 'github/releases/v0.2.0')}`)
  assert.deepEqual(w.calls().toSorted(), ['audit:deps', 'build', 'mem', 'release', 'size', 'smoke', 'typecheck', 'ui'])
  // its log: each smoke test's proof, and what a dry run doesn't do, said
  const log = w.read('release.log')
  assert.equal(log.match(/^--- apart from your Laki: /gm)?.length, 3, log)
  assert.match(log, /kept out {3}.*\.laki-electron, /)
  assert.doesNotMatch(log, /NOT APART/)
  for (const said of [/\[dry run\] notarization: nothing goes to Apple/, /\[dry run\] SHA256SUMS\.txt not signed/, /\[dry run\] draft v0\.2\.0 made, 4 files/]) assert.match(log, said)
  // the report: in the run's folder, and in the workspace's storage
  const md = w.read('report.md')
  assert.match(md, /^# Dry run 0\.2\.0: a draft, not live yet\n\n\*\*A dry run\.\*\*/)
  assert.match(md, /\| ✓ \| Smoke test: the packaged app \|/)
  assert.match(md, /\| Laki-0\.2\.0-arm64\.dmg \| 0\.0 MB \| `[0-9a-f]{64}` \|/)
  assert.equal(readFileSync(join(storage, 'reports/laki-dry-run.md'), 'utf8'), md)
  assert.equal(origin(w, 'tag'), '', 'a draft: no tag pushed')
  assert.ok(!existsSync(s.tmp!), 'its temp folder gone')

  assert.equal(w.run('publish').code, 1, 'nobody to say Y: left a draft')
  for (const c of ['0.2.0', 'y', 'У']) assert.match((r => `${r.code} ${r.out}`)(w.run('publish', `--confirm=${c}`)), /^1 [^]*it takes a capital Y now/)
  assert.match(w.read('github/releases/v0.2.0/release.json'), /"isDraft":true/)
  // E82: an older release has an Intel build: the draft's notes link it by its tag, and the cask keeps Intel there
  const older = join(w.last(), 'github/releases/v0.1.5')
  mkdirSync(older)
  for (const [f, s] of [['release.json', '{"tagName":"v0.1.5","isDraft":false}'], ['Laki-0.1.5-x64.dmg', 'x'], ['SHA256SUMS.txt', `${'b'.repeat(64)}  Laki-0.1.5-x64.dmg\n`]]) writeFileSync(join(older, f), s)
  const up = spawnSync('/bin/bash', ['scripts/release.sh', 'upload', '0.2.0'], { cwd: join(w.last(), 'src'), encoding: 'utf8', env: { ...w.env, LAKI_RELEASE_RUN: w.last(), LAKI_DRY_RUN: '1', PATH: `${join(w.last(), 'bin')}:${w.env.PATH}` } })
  assert.equal(up.status, 0, up.stderr)
  assert.match(w.read('github/releases/v0.2.0/notes.md'), /^- A thing\.\n\n- On an Intel Mac, 0\.1\.5 stays the newest: \[its downloads\]\(https:\/\/github\.com\/[^)]+\/releases\/tag\/v0\.1\.5\)\.\n\n---/m, 'none with Linux: not a word of it')
  const p = w.run('publish', '--confirm=Y')
  assert.equal(p.code, 0, p.out)
  assert.deepEqual([w.state().status, w.state().live], ['published', s.draft])
  assert.match(w.read('github/releases/v0.2.0/release.json'), /"isDraft":false,.*"latest":true/)
  assert.match(w.read('github/tap/Casks/laki.rb'), /on_arm do\n {4}version "0\.2\.0"[^]*on_intel do\n {4}version "0\.1\.5"\n {4}sha256 "b{64}"/)
  assert.equal(origin(w, 'log', '--format=%s', 'main'), 'Release 0.2.0\nx', "the release commit on origin's main")
  assert.equal(origin(w, 'rev-parse', 'v0.2.0^{commit}'), origin(w, 'rev-parse', 'main'))
  assert.match(w.run('publish', '--confirm=Y').out, /published already/)
  assert.deepEqual([w.gh(/^release create/).length, w.gh(/--draft=false/).length, w.gh(/-X PUT/).length], [1, 1, 1])
  assert.deepEqual([print(w.home), print(w.repo).filter(l => !l.includes('/.git/')), w.git('show-ref')], before, 'nothing of yours touched')
})

test('a second start is refused and shows the running one; stop ends it, its version put back; a failed stage goes on from there', mac, async () => {
  const w = world()
  writeFileSync(join(w.base, 'hold-release'), '')
  const two = [w.go(...START), w.go(...START)] // both at once: one runs, the other never ends it
  await until(() => w.calls().includes('release') && two.some(p => p.exitCode === 1), 'the tests to begin, one start refused')
  assert.equal(w.state().status, 'running')
  for (const again of [w.run(...START), w.run(), w.run('fresh'), w.run('resume')]) {
    assert.equal(again.code, 1, again.out)
    assert.match(again.out, /A release is running already, no second one is started: the dry run \S+, pid \d+/)
    assert.match(again.out, /▸ Typecheck, tests, audit/)
  }
  assert.equal(w.runs().length, 1)
  assert.match(w.run('--help').out, /status \[--json\] \| follow/)
  // a terminal's npm run release takes the same lock
  const term = spawnSync(process.execPath, w.args(['_lock', String(process.pid)]), { cwd: w.repo, env: w.env, encoding: 'utf8' })
  assert.deepEqual([term.status, /A release is running already/.test(term.stderr)], [1, true])
  // a daemon a test started, in a group of its own, and a program of yours that only names a file of the clone
  const src = join(w.last(), 'src')
  mkdirSync(join(src, 'dist'), { recursive: true })
  writeFileSync(join(src, 'dist/daemon.cjs'), 'setInterval(() => {}, 1000)')
  const daemon = spawn(process.execPath, ['--no-warnings', join(src, 'dist/daemon.cjs')], { detached: true, stdio: 'ignore' })
  const tail = spawn('/usr/bin/tail', ['-f', join(src, 'package.json')], { stdio: 'ignore' })
  assert.equal(w.run('stop').code, 0)
  await until(() => daemon.signalCode, "the test's daemon to end with it")
  assert.deepEqual([tail.exitCode, tail.signalCode], [null, null], 'yours runs on')
  tail.kill()
  assert.equal(w.state().status, 'stopped')
  assert.equal(readLock(w.base), undefined)
  rmSync(join(w.base, 'hold-release'))

  writeFileSync(join(w.base, 'fail-mem'), '')
  const failed = w.run('resume')
  assert.equal(failed.code, 1, failed.out)
  assert.deepEqual([w.state().status, w.state().error?.slice(0, 22), w.state().stages.find(s => s.state === 'fail')?.id], ['failed', 'over the memory budget', 'memory'])
  assert.match(w.read('report.md'), /The end of its log:\n\n```\n[\s\S]*mem went wrong/)
  assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: join(w.last(), 'src'), encoding: 'utf8' }).stdout, '', 'the version put back')
  // main moved on since: said as it is, and nothing runs
  const bare = (...a: string[]) => (r => (assert.equal(r.status, 0, r.stderr), r.stdout.trim()))(spawnSync('git', ['--git-dir', join(w.last(), 'origin.git'), ...a], { encoding: 'utf8', env: w.env }))
  const main = bare('rev-parse', 'main')
  bare('update-ref', 'refs/heads/main', bare('commit-tree', 'main^{tree}', '-p', 'main', '-m', 'later'))
  assert.match(w.run('resume').out, /origin\/main has moved on since this release began[^\n]*fresh/)
  bare('update-ref', 'refs/heads/main', main)
  const ok = w.run('resume')
  assert.equal(ok.code, 0, ok.out)
  const calls = w.calls()
  assert.deepEqual([calls.filter(c => c === 'build').length, calls.filter(c => c === 'smoke').length, calls.filter(c => c === 'mem').length], [1, 2, 2], 'on from the smoke test: nothing built twice')
  assert.deepEqual([w.state().status, w.state().tries, w.runs().length], ['drafted', 4, 1])
})

test('killed midway, as in a power cut: said so, on from the stage it was in; the release shell left behind ends first; fresh starts over', mac, async () => {
  const w = world()
  writeFileSync(join(w.base, 'hold-smoke'), '')
  w.go(...START)
  await until(() => w.calls().includes('smoke'), 'the smoke test')
  await crash(w, false) // the worker alone: release.sh goes on without it
  // Docker with a Linux build of this run, and one of another's
  writeFileSync(join(w.dir, 'bin/docker'), `#!/bin/sh\ncase "$1 $4" in 'ps name=laki-release-') printf 'ours\\ntheirs\\n' ;; 'inspect ours') echo '["${join(w.last(), 'src')}:/src:ro"]' ;; 'inspect theirs') echo '["/other/src:/src:ro"]' ;; 'kill '*) echo "$2" >> '${join(w.dir, 'killed')}' ;; esac\n`, { mode: 0o755 })
  const st = JSON.parse(w.run('status', '--json').out)
  assert.deepEqual([st.status, st.crashed, st.version], ['running', true, '0.2.0'])
  assert.match(w.run().out, /stopped without a word \(its process is gone\)[\s\S]*resume/)
  assert.notEqual(spawnSync('git', ['status', '--porcelain'], { cwd: join(w.last(), 'src'), encoding: 'utf8' }).stdout, '', 'its version moved, not put back')
  const left = spawnSync('pgrep', ['-g', String(st.pid)], { encoding: 'utf8' }).stdout.trim().split('\n').map(Number)
  assert.ok(left.length > 1 && left[0], 'release.sh runs on')
  rmSync(join(w.base, 'hold-smoke'))
  writeFileSync(join(w.last(), 'src/.git/index.lock'), '') // a git the crash cut
  const r = w.run('resume')
  assert.equal(r.code, 0, r.out)
  for (const p of left) assert.throws(() => process.kill(p, 0), `${p} ended`)
  assert.equal(readFileSync(join(w.dir, 'killed'), 'utf8'), 'ours\n', 'its container ended, no other')
  assert.deepEqual([w.state().status, w.state().version, w.state().tries], ['drafted', '0.2.0', 2])
  assert.deepEqual(['release', 'build', 'ui'].map(c => w.calls().filter(x => x === c).length), [1, 1, 1], 'what passed runs once')
  assert.equal(w.gh(/^release create/).length, 1)

  // from the start instead: a new run, the crashed one's clone gone, its report's folder kept
  writeFileSync(join(w.base, 'hold-build'), '')
  w.go('fresh', ...START)
  await until(() => w.runs().length === 2 && w.calls().includes('build'), 'the second run’s build')
  await crash(w)
  rmSync(join(w.base, 'hold-build'))
  const f = w.run('fresh', ...START)
  assert.equal(f.code, 0, f.out)
  assert.deepEqual(w.runs().map(id => existsSync(join(w.base, 'runs', id, 'src'))), [false, false, true])
  assert.match(readFileSync(join(w.base, 'runs', w.runs()[1], 'run.json'), 'utf8'), /its process went without a word/)
})

// Docker's part played by a fake: an AppImage each, and arm64's tests as scripts/linux.sh leaves them in test.log
test('a test file that failed and passed alone, on the Mac or on Linux: said, in run.json and the report; one that failed twice on Linux stops it', mac, () => {
  const w = world()
  writeFileSync(join(w.dir, 'bin/docker'), `#!/bin/bash
case $1 in build) cat > /dev/null ;; run)
  for a in "$@"; do case $a in *:/out) out=\${a%:/out} ;; esac; done
  n=$([[ $out == *arm64 ]] && echo arm64 || echo x86_64)
  touch "$out/Laki-0.2.0-$n.AppImage" "$out/latest-linux-$n.yml"
  [ "$TESTS" = 0 ] && exit 0
  cp '${w.base}/linux-said' "$out/test.log"
  ! grep '^failed twice' "$out/test.log" ;;
esac
`, { mode: 0o755 })
  writeFileSync(join(w.base, 'flaky-release'), '')
  w.env.LANG = 'en_US.UTF-8' // as yours: a byte of the log that isn't UTF-8 hides nothing after it
  writeFileSync(join(w.base, 'linux-said'), Buffer.concat([Buffer.from([0xff, 10]), Buffer.from('test/b.test.ts failed: once more, alone\n\nflaky: test/b.test.ts\nfailed twice: test/c.test.ts test/d.test.ts\n')]))
  const bad = w.run('--skip=mac-x64')
  assert.equal(bad.code, 1, bad.out)
  const mac = { on: 'macOS', file: 'test/a.test.ts', passed: true }
  const b = { on: 'Linux arm64', file: 'test/b.test.ts', passed: true }
  assert.deepEqual([w.state().error, w.state().stages.find(s => s.state === 'fail')?.id], ['the Linux build failed: arm64 (dist/linux-<arch>.log): no release', 'linux'])
  assert.deepEqual(w.state().retried, [mac, b, { ...b, file: 'test/c.test.ts', passed: false }, { ...b, file: 'test/d.test.ts', passed: false }])
  writeFileSync(join(w.base, 'linux-said'), 'flaky: test/b.test.ts\n')
  const ok = w.run('resume')
  assert.equal(ok.code, 0, ok.out)
  assert.match(ok.out, /Linux arm64: test\/b\.test\.ts failed; run again alone, it passed/)
  assert.match(w.read('release.log'), /!!! Tests, macOS: test\/a\.test\.ts failed; run again alone, it passed/)
  const md = w.read('report.md')
  assert.match(md, /Test files run again:\n\n- macOS: test\/a\.test\.ts failed; run again alone, it passed\n- Linux arm64: test\/b\.test\.ts failed; run again alone, it passed\n- Linux arm64: test\/c\.test\.ts failed; run again alone, it failed too\n/)
  assert.equal(w.state().retried!.length, 4, 'the first try’s stay, the same one once')
  assert.deepEqual(w.state().files!.map(f => f.name).filter(f => f.endsWith('.AppImage')).sort(), ['Laki-0.2.0-arm64.AppImage', 'Laki-0.2.0-x86_64.AppImage'])
})

// its worker alone gone (memory, a full disk): release.sh goes on by itself, to the draft even
test('the worker killed in the tests, release.sh done without it: gone on with, its draft and tag are the ones; one left behind ends before a terminal’s release', mac, async () => {
  const w = world()
  writeFileSync(join(w.base, 'hold-release'), '')
  w.go(...START)
  await until(() => w.calls().includes('release'), 'the tests to begin')
  await crash(w, false)
  assert.equal(w.state().version, undefined, 'it died before the version')
  rmSync(join(w.base, 'hold-release'))
  await until(() => /\tdraft\t/.test(w.read('stages')), 'the draft, without its worker')
  const r = w.run('resume')
  assert.equal(r.code, 0, r.out)
  assert.deepEqual([w.state().status, w.state().version, w.calls().filter(c => c === 'release').length, w.gh(/^release create/).length], ['drafted', '0.2.0', 1, 1])

  writeFileSync(join(w.base, 'hold-release'), '')
  w.go('fresh', ...START)
  await until(() => w.runs().length === 2 && w.calls().includes('release'), 'the second run’s tests')
  await crash(w, false)
  const left = spawnSync('pgrep', ['-g', String(w.state().pid)], { encoding: 'utf8' }).stdout.trim().split('\n').map(Number)
  assert.ok(left[0], 'release.sh runs on')
  const term = spawnSync(process.execPath, w.args(['_lock', String(process.pid)]), { cwd: w.repo, env: w.env, encoding: 'utf8' })
  assert.equal(term.status, 0, term.stderr)
  for (const p of left) assert.throws(() => process.kill(p, 0), `${p} ended`)

  // stop ends one left behind too
  rmSync(join(w.base, 'lock.json')) // the terminal's: this test
  w.go('fresh', ...START)
  await until(() => w.runs().length === 3 && w.calls().includes('release'), 'the third run’s tests')
  await crash(w, false)
  const on = spawnSync('pgrep', ['-g', String(w.state().pid)], { encoding: 'utf8' }).stdout.trim().split('\n').map(Number)
  assert.ok(on[0], 'release.sh runs on')
  assert.equal(w.run('stop').code, 0)
  for (const p of on) assert.throws(() => process.kill(p, 0), `${p} ended`)
})

// the two moments a second go could double something: the release committed and tagged but not uploaded, and live but
// its tap not written. The fake gh is held there by a wrapper of this test's
test('killed while it uploads, then while it publishes: one commit, one tag, one release, one cask', mac, async () => {
  const w = world()
  const hold = (word: string) => {
    const gh = join(w.last(), 'bin/gh')
    const real = readFileSync(gh, 'utf8')
    writeFileSync(gh, real.replace('\n', `\ncase "$*" in *'${word}'*) while [ -e '${join(w.base, 'hold-gh')}' ]; do touch '${join(w.base, 'held-gh')}'; sleep 0.1; done ;; esac\n`))
  }
  writeFileSync(join(w.base, 'hold-gh'), '')
  writeFileSync(join(w.base, 'hold-mem'), '')
  const tab = w.go(...START)
  await until(() => existsSync(join(w.last(), 'next.json')) || existsSync(join(w.last(), 'run.json')), 'its worker to start')
  tab.kill('SIGKILL') // the tab closed at once, before its worker answers: it goes on
  await until(() => w.calls().includes('mem'), 'the last check')
  hold('release create')
  rmSync(join(w.base, 'hold-mem'))
  await until(() => existsSync(join(w.base, 'held-gh')), 'the upload')
  const src = join(w.last(), 'src')
  const git = (...a: string[]) => spawnSync('git', a, { cwd: src, encoding: 'utf8' }).stdout.trim()
  const made = git('rev-parse', 'v0.2.0')
  await crash(w)
  rmSync(join(w.base, 'hold-gh'))
  const r = w.run('resume')
  assert.equal(r.code, 0, r.out)
  assert.deepEqual([git('log', '--format=%s'), git('rev-parse', 'v0.2.0'), w.gh(/^release create/).length, w.state().status], ['Release 0.2.0\nx', made, 1, 'drafted'])

  rmSync(join(w.base, 'held-gh'), { force: true })
  writeFileSync(join(w.base, 'hold-gh'), '')
  hold('api repos')
  const p = w.go('publish', '--confirm=Y')
  await until(() => w.state().job === 'publish' && alive(readLock(w.base)), 'publish to begin')
  p.kill() // the tab closed: its worker goes on
  await until(() => existsSync(join(w.base, 'held-gh')), 'the tap')
  await crash(w)
  rmSync(join(w.base, 'hold-gh'))
  assert.match(w.read('github/releases/v0.2.0/release.json'), /"isDraft":false/, 'live already')
  const again = w.run('publish', '--confirm=Y')
  assert.equal(again.code, 0, again.out)
  assert.match(w.read('release.log'), /v0\.2\.0 is live already: only what comes after it is left/)
  assert.deepEqual([w.state().status, w.gh(/--draft=false/).length, w.gh(/-X PUT/).length, origin(w, 'tag')], ['published', 1, 1, 'v0.2.0'])

  // a later one is out since: publish of this one again takes neither the tap nor the builds back
  const json = join(w.last(), 'github/releases/v0.2.0/release.json')
  writeFileSync(json, readFileSync(json, 'utf8').replace('"latest":true', '"latest":false'))
  const byHand = () => spawnSync('/bin/bash', ['scripts/release.sh', 'publish', '0.2.0'], { cwd: src, encoding: 'utf8', env: { ...w.env, LAKI_RELEASE_RUN: w.last(), LAKI_DRY_RUN: '1', PATH: `${join(w.last(), 'bin')}:${w.env.PATH}` } })
  const old = byHand()
  assert.deepEqual([old.status, /isn't the latest/.test(old.stderr), w.gh(/-X PUT/).length], [1, true, 1], old.stderr)
  // nor does a draft of it, a newer one live
  writeFileSync(json, readFileSync(json, 'utf8').replace('"isDraft":false', '"isDraft":true'))
  mkdirSync(join(w.last(), 'github/releases/v0.10.0'))
  writeFileSync(join(w.last(), 'github/releases/v0.10.0/release.json'), '{"tagName":"v0.10.0","isDraft":false,"latest":true}')
  const late = byHand()
  assert.deepEqual([late.status, /v0\.10\.0 is live and newer than v0\.2\.0/.test(late.stderr), w.gh(/--draft=false/).length, w.gh(/-X PUT/).length], [1, true, 1, 1], late.stderr)
})

test('a real one: never without your terminal or from an agent, only main as origin has it, and no version made twice', mac, async () => {
  const w = world()
  delete w.env.LAKI_RELEASE_DIR // its HOME's .laki-release
  const bare = join(w.dir, 'origin.git')
  w.git('init', '-q', '--bare', '-b', 'main', bare)
  w.git('remote', 'add', 'origin', bare)
  w.git('push', '-q', '-u', 'origin', 'main')
  const noTty = spawnSync(process.execPath, w.args(START), { cwd: w.repo, env: w.env, encoding: 'utf8' })
  assert.deepEqual([noTty.status, /needs your terminal/.test(noTty.stderr)], [1, true])
  const eaten = spawnSync('npm', ['run', 'release:laki', '--dry-run'], { cwd: w.repo, env: w.env, encoding: 'utf8' })
  assert.deepEqual([eaten.status, /npm took that --dry-run for itself/.test(eaten.stderr)], [1, true], eaten.stderr)
  // who signs: the workspace's .env, else main's, as it is at each try
  const signs = (from: string) => (dotEnv(w.dir, from), readFileSync(join(w.dir, '.env'), 'utf8'))
  writeFileSync(join(w.repo, '.env'), 'LAKI_SIGN_ID=A')
  w.git('worktree', 'add', '-q', '--detach', join(w.dir, 'wt'))
  assert.equal(signs(join(w.dir, 'wt')), 'LAKI_SIGN_ID=A')
  writeFileSync(join(w.repo, '.env'), 'LAKI_SIGN_ID=B')
  assert.equal(signs(join(w.dir, 'wt')), 'LAKI_SIGN_ID=B')
  writeFileSync(join(w.dir, 'wt/.env'), 'LAKI_SIGN_ID=C')
  assert.equal(signs(join(w.dir, 'wt')), 'LAKI_SIGN_ID=C')
  // in a terminal, with no gh, then one that knows v0.2.0 as a draft or says not found
  const gh = (body: string) => writeFileSync(join(w.dir, 'bin/gh'), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  let says: string[] = []
  const inTab = (env = {}, ...a: string[]) =>
    new Promise<string>(ok => {
      const t = pty(process.execPath, w.args(a.length ? a : START), { cwd: w.repo, env: { ...w.env, ...env }, cols: 400, rows: 30 })
      let said = ''
      let asked = 0
      t.onData(d => ((said += d), said.split('[Y/n]').length - 1 > asked && t.write(`${says[asked++] ?? 'n'}\r`)))
      t.onExit(() => ok(said))
    })
  assert.match(await inTab(), /gh can't look at o\/laki-releases: spawnSync gh ENOENT/)
  gh('echo "release not found" >&2; exit 1')
  assert.match(await inTab({ CLAUDECODE: '1' }), /A release is the user's/)
  assert.match(await inTab({}, '--any-branch'), /are npm run release's/)
  assert.match(await inTab({}, '--from=upload'), /are npm run release's/)
  writeFileSync(join(w.repo, 'new.txt'), 'x')
  assert.match(await inTab(), /changes that aren't committed/)
  w.git('add', '-A')
  w.git('commit', '-qm', 'not pushed')
  assert.match(await inTab(), /This workspace is at \w{8}, origin\/main at \w{8}/)
  w.git('push', '-q', 'origin', 'main')
  // everything as it should be: only a capital Y starts it; ⏎ and n don't, the rest is asked again
  for (const no of ['', 'n']) {
    says = [no]
    assert.match(await inTab(), /Release 0\.2\.0 from origin\/main at \w{8} to a draft\? \(n or ⏎: no\) \[Y\/n\][\s\S]*Not started/)
  }
  says = ['y', 'yes', '0.2.0', 'У', '']
  const asked = await inTab()
  assert.deepEqual([asked.match(/A capital Y \(Latin\) says yes/g)?.length, /Not started/.test(asked)], [4, true])
  gh('echo true')
  assert.match(await inTab(), /v0\.2\.0 is on o\/laki-releases already \(a draft\): nothing made twice/)
  gh('echo false')
  assert.match(await inTab(), /already \(published\)/)
  gh('echo "HTTP 502" >&2; exit 1')
  assert.match(await inTab(), /gh can't look at o\/laki-releases: HTTP 502/)
  w.git('tag', 'v0.2.0')
  assert.match(await inTab(), /The tag v0\.2\.0 is there already/)
  assert.deepEqual(readdirSync(join(w.home, '.laki-release/runs')), [], 'none of them began')
})

test('in a tab, with --sheet and a page changed: nothing asked till the draft, that left as one with ⏎, published on a capital Y', mac, async () => {
  const w = world()
  const tab = (...a: string[]) => {
    const t = pty(process.execPath, w.args([...a, '--dry-run']), { cwd: w.repo, env: w.env, cols: 300, rows: 30 })
    const o = { said: '', code: undefined as number | undefined, type: (s: string) => t.write(s) }
    t.onData(d => (o.said += d))
    t.onExit(e => (o.code = e.exitCode))
    return o
  }
  writeFileSync(join(w.repo, 'toy.cjs'), TOY.replace('changed: 0 of 1', 'changed: 1 of 1'))
  w.git('commit', '-qam', 'a page changed')
  const t = tab(...START, '--sheet')
  await until(() => w.calls().includes('build') || t.code !== undefined, 'its log to go by')
  t.type('\r') // ⏎ before there's a question: no answer to it
  await until(() => t.said.includes('Publish 0.2.0? (') || t.code !== undefined, 'the draft')
  t.type('\r')
  await until(() => t.code !== undefined, 'the tab to end')
  assert.deepEqual([t.code, w.state().status, /Left as a draft/.test(t.said), w.calls().includes('sheet'), w.state().stages.find(x => x.id === 'sheet')?.state], [0, 'drafted', true, true, 'done'])
  const p = tab() // Run ▾ › Deploy… again
  await until(() => p.said.includes('Publish 0.2.0? (') || p.code !== undefined, 'to be asked again')
  p.type('y\r') // not one
  await until(() => p.said.split('[Y/n]').length === 3 || p.code !== undefined, 'asked again')
  assert.equal(w.state().status, 'drafted')
  p.type('Y\r')
  await until(() => p.code !== undefined, 'it to be published')
  assert.deepEqual([p.code, w.state().status], [0, 'published'])
  assert.ok(reportText(w.last(), w.state()).startsWith('# Dry run 0.2.0: published'))
  // a draft you deleted: fresh starts a new release from the same question
  const run = join(w.last(), 'run.json')
  writeFileSync(run, JSON.stringify({ ...w.state(), status: 'drafted', job: 'release' }))
  writeFileSync(join(w.base, 'fail-typecheck'), '')
  const n = tab()
  await until(() => n.said.includes('Publish 0.2.0? (') || n.code !== undefined, 'the draft again')
  n.type('fresh\r')
  await until(() => n.code !== undefined, 'the new one to end')
  assert.deepEqual([w.runs().length, w.state().args, w.state().status], [2, [...START, '--sheet', '--adhoc'], 'failed'])
})

test("Laki's Deploy: started in its tab, on when the daemon dies under it, shown again by the next one, published from there", mac, async t => {
  const w = world()
  writeFileSync(join(w.base, 'hold-release'), '')
  const vars = ['HOME', 'PATH', 'LAKI_RELEASE_DIR', 'npm_config_cache'].map(k => `${k}='${w.env[k]}'`).join(' ')
  const rig = await fresh(t, { config: { deploy: `cd '${w.repo}' && ${vars} '${process.execPath}' ${w.args(['--dry-run', ...START]).join(' ')}` } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true, preset: 'none' })
  const deploy = () => rig.rpc('run', { ws: ws.id, script: 'deploy' }) as Promise<{ id: string }>
  const screen = { is: '' }
  const shows = async (tab: string, what: RegExp) => {
    for (const end = Date.now() + 60_000; Date.now() < end && !what.test(screen.is); await sleep(100)) screen.is = await rig.screen(tab)
    assert.match(screen.is, what)
  }
  const first = await deploy()
  await shows(first.id, /▸ Typecheck, tests, audit/)
  await until(() => w.calls().includes('release'), 'the tests to begin')
  const pid = w.state().pid!
  process.kill(rig.info().pid, 'SIGKILL') // its daemon, the tab's terminal with it
  await sleep(1000) // the terminal's hang-up reaches what it reaches
  process.kill(pid, 0)
  assert.equal(readLock(w.base)?.pid, pid, 'the release goes on')
  await rig.start()
  const tab = await deploy()
  screen.is = ''
  await shows(tab.id, /A release is running already, no second one is started/)
  rmSync(join(w.base, 'hold-release'))
  await shows(tab.id, /Publish 0\.2\.0\? \(/)
  await rig.rpc('input', { tab: tab.id, data: 'Y\r' })
  await until(() => w.state().status === 'published', 'it to be published')
  assert.deepEqual([w.runs().length, w.state().tries, w.gh(/--draft=false/).length], [1, 1, 1])
})
