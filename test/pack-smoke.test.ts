// scripts/pack-smoke.sh's own logic, without an app: its folder (scripts/smoke-home.ts: a killed run's leftovers ended,
// nothing else touched; a run still at it), its waits (what didn't come, said) and the order that keeps an ask from
// being made before a window hears it. The whole script runs on a packaged app only (npm run release, npm run dmg)
import assert from 'node:assert/strict'
import { type ChildProcess, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { endLeft, leftIn } from '../scripts/smoke-home.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const script = readFileSync(join(root, 'scripts/pack-smoke.sh'), 'utf8')
const mac = { skip: process.platform !== 'darwin' ? 'smoke-home.ts runs on macOS' : false }
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'laki-smoke-')))
const kids: ChildProcess[] = []
after(() => (kids.forEach(k => k.kill('SIGKILL')), rmSync(temp, { recursive: true, force: true })))
const gone = (k: ChildProcess) => k.exitCode !== null || k.signalCode !== null

const APP = '/w/dist/mac/Laki.app/Contents'
const NODE = `${APP}/Frameworks/Laki Node.app/Contents/MacOS/Laki Node ${APP}/Resources/app/out/main`
test('what a smoke test left: its daemon, pty host and window, by its folder; never your Laki, another run or an agent', () => {
  const home = '/private/tmp/laki-smoke-x64'
  const live = '/Applications/Laki.app/Contents'
  const all = [
    [1, `${NODE}/daemon.js`], // the run's
    [2, `${NODE}/ptyhost.js`],
    [3, `${APP}/MacOS/Laki --user-data-dir=/tmp/laki-smoke-x64/userdata --laki-capture=x`],
    [4, `${APP}/Frameworks/Laki Helper.app/Contents/MacOS/Laki Helper --type=gpu-process --user-data-dir=${home}/userdata`],
    [5, `${live}/Frameworks/Laki Node.app/Contents/MacOS/Laki Node ${live}/Resources/app/out/main/daemon.js`], // yours, with a picture of the run open
    [6, `${live}/MacOS/Laki`],
    [7, `${NODE}/daemon.js`], // the arm64 smoke's
    [8, `${APP}/MacOS/Laki --user-data-dir=${home}/userdata2`],
    [9, `${NODE}/cli.js mcp`], // an agent's, its folder there
    [10, `tail -f ${home}/daemon.out`],
  ].map(([pid, cmd]) => ({ pid: pid as number, group: 1, cmd: cmd as string }))
  const open = [
    { pid: 1, path: `${home}/daemon.out` },
    { pid: 2, path: `${home}/data/pty.sock` },
    { pid: 5, path: `${home}/shot.png` },
    { pid: 5, path: '/Users/me/.laki-electron/state.json' },
    { pid: 7, path: '/private/tmp/laki-smoke-x64-b/daemon.out' },
    { pid: 9, path: home },
    { pid: 10, path: `${home}/daemon.out` },
  ]
  assert.deepEqual(leftIn(['/tmp/laki-smoke-x64', home], all, open, ['/Users/me/.laki-electron', '/Applications/Laki.app']).map(p => p.pid), [1, 2, 3, 4])
})

// a process that ps shows as a packaged Laki's daemon, started in home, its log in data
const daemon = async (home: string, code = '', data = home) => {
  for (const d of [home, data]) mkdirSync(d, { recursive: true })
  const app = join(temp, 'Laki.app/Contents')
  const k = spawn(process.execPath, ['-e', `${code};setInterval(() => {}, 1e3);console.log("up")`, `${app}/Resources/app/out/main/daemon.js`], { argv0: `${app}/MacOS/Laki Node`, cwd: home, stdio: ['ignore', 'pipe', openSync(join(data, 'daemon.out'), 'a')] })
  kids.push(k)
  await new Promise(r => k.stdout!.once('data', r))
  return k
}
const cli = (what: string, dir: string, env = {}) => spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', join(root, 'scripts/smoke-home.ts'), what, dir], { encoding: 'utf8', env: { ...process.env, ...env } })

test('a killed run: its processes end, one that hangs by SIGKILL, and another folder’s go on', mac, async () => {
  const [mine, hung, other, yours] = [await daemon(join(temp, 'x64')), await daemon(join(temp, 'x64/data'), 'process.on("SIGTERM", () => {})'), await daemon(join(temp, 'arm64')), await daemon(join(temp, 'x64'), '', join(temp, 'your-data'))]
  assert.deepEqual((await endLeft(join(temp, 'x64'), 1000)).map(p => p.pid).sort(), [mine.pid, hung.pid].sort())
  await new Promise(r => setTimeout(r, 100))
  assert.ok(gone(mine) && hung.signalCode === 'SIGKILL', 'ended, the hung one too')
  assert.ok(!gone(other), "another run's goes on")
  assert.ok(!gone(yours), 'one with its data elsewhere, only started in there, goes on')
  assert.deepEqual(await endLeft(join(temp, 'x64')), [], 'nothing left: nothing done')
})

test('claim: a run still at it is said and left alone, a pid that is another program now is not one; only a temp folder', mac, async () => {
  const home = join(temp, 'busy')
  const d = await daemon(home)
  const other = spawn('bash', ['-c', 'sleep 60; :', 'pack-smoke.sh'], { stdio: 'ignore' })
  kids.push(other)
  writeFileSync(join(home, 'smoke.pid'), `${other.pid}\n`)
  const r = cli('claim', home)
  assert.equal(r.status, 1)
  assert.match(r.stderr, new RegExp(`another smoke test runs in ${home} \\(pid ${other.pid}\\): wait for it`))
  assert.ok(!gone(d), 'its daemon goes on')
  writeFileSync(join(home, 'smoke.pid'), `${process.pid}\n`) // stale: this test's
  const s = cli('claim', home)
  assert.equal(s.status, 0, s.stderr)
  assert.match(s.stdout, new RegExp(`never finished left running in ${home}: ${d.pid} daemon`))
  for (const dir of ['/usr/lib', realpathSync(tmpdir()), '/']) assert.match(cli('claim', dir).stderr, /isn't in the temp folder/, dir)
  const run = realpathSync(mkdtempSync('/tmp/laki-smoke-')) // a run from Laki's TMPDIR: in /tmp, and still never emptied itself
  after(() => rmSync(run, { recursive: true, force: true }))
  assert.match(cli('claim', run, { TMPDIR: run }).stderr, /isn't in the temp folder/, 'its TMPDIR')
  assert.equal(cli('claim', join(run, 'laki-smoke-x64'), { TMPDIR: run }).status, 0, "a folder in it: release.sh's")
})

test('waitfor: says what came and when, what did not in its time, and a process that ended meanwhile', () => {
  const fn = /^no\(\) \{[\s\S]*?^waitfor\(\) \{[\s\S]*?^\}/m.exec(script)![0]
  const run = (code: string) => spawnSync('bash', ['-c', `set -e\n${fn}\n${code}\necho went-on`], { encoding: 'utf8' })
  assert.match(run('waitfor 5 "the window" true').stdout, /^the window: after 0 s\nwent-on/)
  const late = run('waitfor 1 "the window, connected" false')
  assert.deepEqual([late.status, late.stdout], [1, 'the window, connected: not there in 1 s\n'])
  const died = run('sleep 0 & APP_PID=$!; wait $APP_PID; waitfor 30 "the window" false')
  assert.equal(died.status, 1)
  assert.match(died.stdout, /^the window: not there, and process \d+ ended\n$/)
})

test('pack-smoke.sh: a folder of its own each run, claimed before it is emptied; the ask only once the window is connected; a failure prints the logs', () => {
  const at = (s: string) => (i => (assert.ok(i > 0, s), i))(script.indexOf(s))
  at('H=${1:-$(mktemp -d /tmp/laki-pack.XXXXXX)}')
  assert.ok(at('\nown claim\n') < at('\nrm -rf "$H" &&') && at('\nrm -rf "$H" &&') < at('\necho $$ > "$H/smoke.pid"'))
  assert.ok(at('"the window, connected" drawn') < at('asked menu'))
  assert.ok(at('trap reap EXIT') < at('"$RES/daemon.js" >'), 'nothing started is left behind')
  for (const f of ['app.out', 'daemon.out']) assert.ok(/^dump\(\) \{[\s\S]*?^\}/m.exec(script)![0].includes(f), f)
  assert.match(script, /^TRIES=1 EACH=\$SLOW .*\n.*\n\[ "\$\(uname\)" = Linux \] \|\| file -b "\$BIN" \| grep -q "\$\(uname -m\)" \|\| QUICK=60 TRIES=5 EACH=60/m, 'one go but on a translated build')
  assert.doesNotMatch(script, /pkill -f|killall/, 'nothing ended by its name alone')
})

test('tries: one go natively, a few on a translated build, none after what it tries ended', () => {
  const fn = /^no\(\) \{[\s\S]*?^tries\(\) \{[\s\S]*?^\}/m.exec(script)![0]
  const run = (code: string) => (r => [r.status, r.stdout.trim().split('\n')])(spawnSync('bash', ['-c', `set -e\n${fn}\nN=0; ask() { N=$1; echo "ask $1"; }; third() { [ $N = 3 ]; }\n${code}\necho went-on`], { encoding: 'utf8' }))
  assert.deepEqual(run('TRIES=1 EACH=0; tries it third ask'), [1, ['ask 1', 'it (go 1 of 1 at most): not there in 0 s']])
  assert.deepEqual(run('TRIES=5 EACH=0; tries it third ask'), [0, ['ask 1', 'it (go 1 of 5 at most): not there in 0 s', 'ask 2', 'it (go 2 of 5 at most): not there in 0 s', 'ask 3', 'it (go 3 of 5 at most): after 0 s', 'went-on']])
  const ended = run('sleep 0 & DAEMON_PID=$!; wait $DAEMON_PID; TRIES=5 EACH=9; tries it third ask')
  assert.deepEqual([ended[0], ended.flat().filter(l => /^ask/.test(String(l))).length], [2, 1])
  assert.deepEqual(run('TRIES=5 EACH=0; no2() { return 1; }; tries it third no2'), [2, ['']], 'the asking itself failed')
})

test('an emulated Linux: as many goes as a translated Mac build, and only a notification that never came is skipped', () => {
  const at = script.indexOf('\nemulated && TRIES=5 EACH=60')
  assert.ok(at > script.indexOf('\nTRIES=1 EACH=$SLOW') && at < script.indexOf('\ntries "the agent\'s answer"'))
  const fn = /^no\(\) \{[\s\S]*?^tries\(\) \{[\s\S]*?^\}/m.exec(script)![0]
  const end = /^TOLD=0; [\s\S]*?^fi$/m.exec(script)![0]
  const run = (emulated: boolean, code: string) => (r => [r.status, /skipped: emulated/.test(r.stdout)])(spawnSync('bash', ['-c', `set -e\n${fn}\nemulated() { ${emulated}; }; asked() { false; }; menu() { true; }; TRIES=1 EACH=0\n${code}\n${end}`], { encoding: 'utf8' }))
  assert.deepEqual(run(true, ''), [0, true])
  assert.deepEqual(run(false, ''), [1, false], 'native: none is a failure')
  assert.deepEqual(run(true, 'menu() { false; }'), [1, false], 'laki new failed')
  assert.deepEqual(run(true, 'sleep 0 & DAEMON_PID=$!; wait $DAEMON_PID; EACH=9'), [1, false], 'the daemon ended')
})

test('a failure: its reason is the last line, after the logs (dmg.sh and a release show only the end)', () => {
  const part = (re: RegExp) => re.exec(script)![0]
  const run = (code: string) => {
    const r = spawnSync('bash', ['-c', `set -e\nown() { :; }\ndump() { echo logs; }\n${part(/^WHY=[\s\S]*?^no\(\).*$/m)}\n${part(/^reap\(\) \{[\s\S]*?^\}/m)}\n${part(/^trap reap EXIT\n.*$/m)}\n${code}\necho went-on`], { encoding: 'utf8', env: { ...process.env, LAKI_HOME: join(temp, 'none') } })
    return [r.status, ...r.stdout.trim().split('\n')]
  }
  assert.deepEqual(run('false || no "no window"'), [1, 'no window', 'logs', '--- the smoke test failed: no window'])
  assert.match(String(run('ls /nonexistent-laki 2> /dev/null').at(-1)), /^--- the smoke test failed: line \d+: ls \/nonexistent-laki/)
  assert.deepEqual(run('true || no "no window"'), [0, 'went-on'])
  const laki = `NODEBIN=false RES=/x\n${part(/^laki\(\) .*$/m)}`
  assert.equal(run(`${laki}\nlaki new repo --name packed`).at(-1), '--- the smoke test failed: laki new repo --name packed: exit 1', 'which laki call')
  assert.equal(run(`${laki}\nLAKI_HOME=${temp}; touch ${temp}/daemon.json; no "no window"`).at(-1), '--- the smoke test failed: no window', "not laki stop's")
})

test('drawn: once the terminal has another size, never because it is gone', () => {
  const fn = /^drawn\(\) .*$/m.exec(script)![0]
  const run = (stty: string) => spawnSync('bash', ['-c', `stty() { ${stty}; }\nTTY=/dev/null SIZE="32 120"\n${fn}\ndrawn`]).status
  assert.deepEqual([run('echo 32 120'), run('echo 50 170'), run('return 1')], [1, 0, 1])
})

test('by hand: the runs before are claimed and their folders go, one still at it or just starting keeps its own', () => {
  const at = mkdtempSync(join(temp, 'sweep-'))
  const dirs = ['laki-pack.killed', 'laki-pack.atwork', 'laki-pack.starts']
  for (const d of dirs) mkdirSync(join(at, d))
  for (const d of dirs.slice(0, 2)) writeFileSync(join(at, d, 'smoke.pid'), '1\n') // starts: before it has written its own
  const loop = /^  for H in \/tmp\/laki-pack\..*$/m.exec(script)![0].replace('/tmp/', `${at}/`)
  const r = spawnSync('bash', ['-c', `set -e\nown() { [[ $H != *atwork ]]; }\n${loop}\necho went-on`], { encoding: 'utf8' })
  assert.equal(r.stdout, 'went-on\n', r.stderr)
  assert.deepEqual(dirs.map(d => existsSync(join(at, d))), [false, true, true])
})

test('emulated: read from the shell itself, never from a process it has just started', () => {
  const fn = /^emulated\(\).*$/m.exec(script)![0]
  assert.doesNotMatch(fn, / & |\$!/)
  assert.equal(spawnSync('bash', ['-c', `uname() { echo Linux; }\nreadlink() { [ "$1" = -f ] && echo "$2" || echo "$EXE"; }\n${fn}\nEXE=$BASH; emulated && exit 1\nEXE=/run/rosetta/rosetta; emulated`]).status, 0)
})
