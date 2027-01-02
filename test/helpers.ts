// Test rig: a temp LAKI_HOME (and HOME), fake claude/codex/gh/open first on PATH, a test $SHELL without
// profiles, a temp git repo, and a daemon started from source. Nothing touches real data or the network.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { cpus, loadavg } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { after, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import WebSocket from 'ws'
import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { type Channel, channel, keyOf, PAGE } from '../src/daemon/e2e.ts'
// Cursor's bundle as this Mac has it (openIn.ts installedAs: a renamed one, Grok Build, opens too): what open -a names
export const CURSOR_APP = ['Cursor', 'Grok Build'].find(n => existsSync(`/Applications/${n}.app`)) ?? 'Cursor'
import '../scripts/leave-tab.ts'
import { STARTER_ENV } from '../src/shared/env.ts'
import { stopAllMark } from '../src/shared/conn.ts'
import { historyPaths } from '../scripts/test-report.ts'

// what started the tests (a terminal's GIT_CONFIG_PARAMETERS, GIT_DIR, npm's npm_*) never reaches a test's own git:
// gone from this process too (test:one runs no test-run.ts), the colors' left to node --test
for (const k of Object.keys(process.env)) if (STARTER_ENV.test(k) && k !== 'FORCE_COLOR' && k !== 'NO_COLOR') delete process.env[k]
const root = fileURLToPath(new URL('..', import.meta.url))
const fakes = join(root, 'test/fakes')
const node = [process.execPath, '--experimental-strip-types', '--no-warnings']
// The rig's daemon and CLI come from the build (out/main: npm test, test:one and test:changed build first, 2 s), which
// gives its hooks and laki calls their built scripts too (core.ts cliPath, hookPath): a daemon boots on a third of the
// CPU, and the suite is CPU-bound. From source with LAKI_TEST_SRC=1 (test:cov: coverage of src), or when the build is
// missing or older than any file it's made of (a node --test run by hand after an edit): said once, never stale code;
// checked at a file's first daemon or CLI call (test:fast's files start neither)
let builtAt: boolean | undefined
const built = () => (builtAt ??= (() => {
  if (process.env.LAKI_TEST_SRC === '1') return false
  const at = (f: string) => statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0
  const made = Math.min(...['daemon.js', 'cli.js', 'hook.js'].map(f => at(join(root, 'out/main', f))))
  const src = ['daemon', 'shared', 'cli', 'ptyhost'].flatMap(d => readdirSync(join(root, 'src', d), { recursive: true }).map(f => at(join(root, 'src', d, String(f)))))
  if (made && Math.max(...src) <= made) return true
  console.error(`test rig: ${made ? 'out/main is older than src' : 'no out/main'} (npm run build): the daemon runs from source, slower`)
  return false
})())
const entry = (src: string, out: string) => join(root, built() ? out : src)
export const daemonCmd = () => [...node, entry('src/daemon/main.ts', 'out/main/daemon.js')] // as rig.start runs it (api.test.ts: several at once)

// R9: one multiplier for every wait's limit (until, seen; not sleep): LAKI_TEST_SLOW, else from the load as this file
// starts (1 on a quiet machine, up to 3 with more runnable processes than cores: a release build beside the tests)
export const SLOW = Number(process.env.LAKI_TEST_SLOW) || Math.max(1, Math.min(3, Math.round(loadavg()[0] / cpus().length)))
// as written: a settle's length is part of some tests (a timer's seconds, a debounce). LAKI_TEST_SLEEPS=<file>: each
// one's caller (test/<file>:<line>) and ms appended there, a line each (the sleeps' list and total: how long tests wait
// on nothing)
export const sleep = (ms: number) => {
  if (process.env.LAKI_TEST_SLEEPS) appendFileSync(process.env.LAKI_TEST_SLEEPS, `${/(test\/[\w.-]+\.ts:\d+)/.exec(new Error().stack?.split('\n').slice(2).find(l => !l.includes('helpers.ts')) ?? '')?.[1] ?? '?'}\t${ms}\n`)
  return new Promise(r => setTimeout(r, ms))
}

// whether a process exists (signal 0 only checks)
export function running(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// a command under a terminal of its own (script): BSD's on a Mac (script -q /dev/null cmd…), util-linux's on Linux
// (script -qec "<cmd>" /dev/null, the line run by $SHELL: sh here, not the rig's fake one)
export const pty = (cmd: string[], env: NodeJS.ProcessEnv = process.env) =>
  process.platform === 'linux'
    ? { file: 'script', args: ['-qec', cmd.map(a => `'${a.replace(/'/g, "'\\''")}'`).join(' '), '/dev/null'], env: { ...env, SHELL: '/bin/sh' } }
    : { file: 'script', args: ['-q', '/dev/null', ...cmd], env }
export async function until<T>(f: () => T | Promise<T>, what = 'condition', ms = 20000): Promise<T> { // room for a loaded machine: a pass returns at once
  const end = Date.now() + ms * SLOW
  let last: unknown
  for (let n = 0; Date.now() < end; n++) {
    try {
      const v = await f()
      if (v) return v
    } catch (e) {
      last = e
    }
    await new Promise(r => setTimeout(r, n < 4 ? 5 << n : 50)) // 5, 10, 20, 40 ms, then every 50: most waits are short
  }
  throw new Error(`timed out after ${(ms * SLOW) / 1000} s waiting for ${what}${last ? `: ${last}` : ''}${SLOW > 1 ? ` (waits ×${SLOW}: LAKI_TEST_SLOW or the load)` : ''}`)
}
// a turn's start kept (turns.ts turnStarts): what its agent writes from here on is that turn's
export const turnKept = (rig: { data: string }, tab: string) =>
  until(() => { try { return tab in JSON.parse(readFileSync(join(rig.data, 'turns', 'inflight.json'), 'utf8')) } catch { return false } }, "the turn's start kept")
// a daemon event a connected window (connect's) got, or gets: no sleep, a clear message when it never comes
export const seen = <E extends { ev?: string }>(app: { events: E[] }, is: (e: E) => unknown, what = 'an event', ms?: number) => until(() => app.events.find(is), what, ms)
// E3: a view sent after from (app.events.length before the change) with that tab's status: changed()'s 30 ms passed
export const viewed = (app: { events: any[] }, from: number, tab: string, status: string) => until(() => app.events.slice(from).some(e => e.ev === 'state' && e.view.tabs.some((x: any) => x.id === tab && x.status === status)), `a view with ${tab} ${status}`)

// LAKI_TEST_PROFILE=1: fresh()'s parts on stderr, ms each (repo, the daemon's token, its first ping), then the whole
const profile = () => {
  if (!process.env.LAKI_TEST_PROFILE) return (_?: string) => {}
  const at = [performance.now()]
  const parts: string[] = []
  return (what?: string) => {
    const now = performance.now()
    if (what) return void (parts.push(`${what} ${Math.round(now - at[at.length - 1])}`), at.push(now))
    console.error(`fresh: ${parts.join(', ')}; ${Math.round(now - at[0])} ms`)
  }
}

// npm test's time in fresh(): a line per call (its test file, the ms until its daemon answered) that
// scripts/test-history.ts sums per file into .test-history.jsonl (fresh), npm run test:report's top 10
const FRESH_LOG = historyPaths().fresh // E5: the repo's shared git folder's, each line with its checkout (cwd)
const freshTook = (ms: number) => {
  try {
    appendFileSync(FRESH_LOG, `${JSON.stringify({ file: relative(process.cwd(), process.argv[1] ?? ''), ms: Math.round(ms), at: Date.now(), cwd: process.cwd() })}\n`)
  } catch {}
}

export type Rig = Awaited<ReturnType<typeof fresh>>
// links and my-prs (test/widgets: extensions that came with Laki before 0.44), copied into this rig as a folder of yours
// (Settings' extension folders), never the repo's own files; off until turned on, as any
export async function fixtureWidgets(rig: Rig) {
  const d = join(rig.home, 'fixture-widgets')
  cpSync(join(root, 'test', 'widgets'), d, { recursive: true })
  await rig.rpc('settingsSet', { widgetDirs: [d] })
  return d
}

// the rig's repo (README.md, and the test's .laki.json when it gives one, in one commit), made once per test process for
// each config and copied into each rig with its times (git status reads the index as it was): git init, add and commit
// were a quarter of fresh(). Gone as the process ends
const repos = new Map<string, string>()
// node's compile cache for the rig's daemons, CLIs, hooks and fakes, one per test process: the daemon's 1.4 MB bundle
// compiled once, not at every start (no daemon, HOME or data is shared: only V8's code for the same files)
let compiled: string | undefined
const compileCache = () => (compiled ??= (sweep(), mkdtempSync(`/tmp/laki-cc-${process.pid}-`)))
// both by this process's pid: a run killed midway (no exit handler then) leaves them, and the next one removes those
// whose process is gone
let swept = false
function sweep() {
  if (swept) return
  swept = true
  for (const n of readdirSync('/tmp')) {
    const pid = Number(/^laki-(?:cc|repo)-(\d+)-/.exec(n)?.[1])
    try {
      if (pid && pid !== process.pid && !running(pid)) rmSync(join('/tmp', n), { recursive: true, force: true })
    } catch {} // another's it can't remove: left
  }
}
// never a throw: a process still ending (the pty host, a fake) writes its compile cache as it exits (ENOTEMPTY), and an
// exit handler's throw failed a file whose tests passed; what's left, the next run's sweep removes
process.once('exit', () => {
  for (const d of [...[...repos.values()].map(r => dirname(r)), compiled])
    try {
      if (d) rmSync(d, { recursive: true, force: true })
    } catch {}
})
function repoFor(config: object | undefined, env: Record<string, string>) {
  const key = JSON.stringify(config ?? null)
  const made = repos.get(key)
  if (made) return made
  sweep()
  const r = join(mkdtempSync(`/tmp/laki-repo-${process.pid}-`), 'repo')
  const at = { ...env, HOME: dirname(r) } // no rig's home: its git config, if a test wrote one, isn't the template's
  execFileSync('git', ['init', '-q', '-b', 'main', r], { env: at })
  writeFileSync(join(r, 'README.md'), 'hello\n')
  if (config) writeFileSync(join(r, '.laki.json'), JSON.stringify(config))
  execFileSync('git', ['add', '-A'], { cwd: r, env: at })
  execFileSync('git', ['commit', '-qm', 'init'], { cwd: r, env: at })
  repos.set(key, r)
  return r
}

// the rig's zone: here it's about noon, whatever time the tests run at, so a tick some hours ahead crosses no midnight,
// no "every day at 2am" or 9am and no DST change. Time itself is real (Date.now() agrees in the test and its daemon),
// only the zone moves; an import of this file sets it for the test file and every process it starts.
// LAKI_TEST_HOUR=0…23: another hour, to try one (a test that fails there counts on the time of day)
const offset = ((Number(process.env.LAKI_TEST_HOUR || 12) - new Date().getUTCHours() + 36) % 24) - 12
process.env.TZ = `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}` // Etc's sign is the other way round

// noon of a day, local (today's): a day-bound test's clock (fresh({ now })), whatever time it runs at, a DST night too
export const localNoon = (d: Date | number = Date.now()) => new Date(d).setHours(12, 0, 0, 0)

// now: the daemon's clock starts there (shared/clock.ts' LAKI_NOW, the rig's only) and runs on; rig.now() reads it
export async function fresh(t: TestContext, o: { setup?: string; config?: object; env?: Record<string, string>; now?: number } = {}) {
  const mark = profile()
  const began = performance.now()
  const born = Date.now()
  const home = mkdtempSync('/tmp/laki-')
  const repo = join(home, 'repo')
  const env: Record<string, string> = {
    ...(process.env as Record<string, string>),
    HOME: home,
    XDG_CONFIG_HOME: join(home, '.config'), // never yours (OpenCode's skills go under it: skill.ts homeOf)
    LAKI_HOME: join(home, 'data'),
    // $HOME/bin: fakes a test installs (cloudflared); node for the fakes
    PATH: `${join(home, 'bin')}:${fakes}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`,
    SHELL: join(fakes, 'tsh'),
    FAKE_LOG: join(home, 'fake.log'),
    FAKE_GH: join(home, 'gh'), // the fake gh's answers, when there (fakes/gh)
    LAKI_PAGE: join(home, 'page'), // the page remote access serves: a test's own, never the build
    LAKI_TAILSCALE_APP: join(home, 'no-tailscale'), // the Mac app's place: none here, whatever this Mac has
    LAKI_TEST_PARENT: String(process.pid), // the daemon goes when this test process does (killed midway too)
    LAKI_TEST_BOT_KEY: BOT_KEY, // a test's call as a bot's own tool (botWork.ts botOfCall): `bot` with botKey BOT_KEY
    LAKI_PORT_SCAN_MS: '300',
    LAKI_PR_SCAN_MS: '500',
    LAKI_STAT_SCAN_MS: '300',
    LAKI_RESTORE_GAP: '0', // a restart's tabs all at once (restart.test.ts tries the queue)
    LAKI_SHUTDOWN_MS: '300', // a stop's wait for its terminals' ends: the 300 ms tests had, not the app's 1.5 s
    NODE_COMPILE_CACHE: compileCache(),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 't',
    GIT_AUTHOR_EMAIL: 't@t',
    GIT_COMMITTER_NAME: 't',
    GIT_COMMITTER_EMAIL: 't@t',
  }
  for (const k of Object.keys(env)) if (k.startsWith('CLAUDE') || k.startsWith('ELECTRON_') || k === 'TMUX' || k.startsWith('LAKI_TAB_TOKEN') || k.startsWith('LAKI_HOOK') || k.startsWith('LAKI_CLIENT_TOKEN') || k === 'CODEX_HOME' || k.startsWith('ANDROID_') || /^(ANTHROPIC|OPENAI|GEMINI)_API_KEY$/.test(k) || k === 'ANTHROPIC_BASE_URL' || k === 'FORCE_COLOR' || STARTER_ENV.test(k)) delete env[k] // U4: doctor's signed in by a key in the env; ANTHROPIC_BASE_URL: a Claude Code session's (claudeProxy.ts goes by it); FORCE_COLOR: node --test's, on a terminal: a node the daemon runs would print in color (an extension's console.log of a number) // ANDROID_HOME: the Simulator's adb, never this Mac's // STARTER_ENV: as the daemon drops them (starterEnv.ts); o.env may set one on purpose
  Object.assign(env, o.env)
  mkdirSync(join(home, 'bin'))
  // F302: a repo's extension runs in a sandbox: in a container with no bubblewrap, a pass-through one (what it shuts is checked on a Mac)
  if (process.platform === 'linux' && !existsSync('/usr/bin/bwrap')) writeFileSync(join(home, 'bin', 'bwrap'), '#!/bin/sh\n[ "$1" = --args ] && shift 2\nexec "$@"\n', { mode: 0o755 })
  cpSync(repoFor(o.config, env), repo, { recursive: true, preserveTimestamps: true })
  mark('repo')

  let daemon: ChildProcess | null = null
  const rig = {
    home,
    repo,
    env,
    data: env.LAKI_HOME,
    out: '', // what the daemon said (its daemon.log when detached), every start's
    app: '', // S1: the app's token, as main reads it from the daemon it starts (fd 3): the rig's calls are the app's window
    // the daemon's clock (fresh's now and the time since), Date.now() without it; a daemon started again goes on from here
    now: () => (o.now === undefined ? Date.now() : o.now + (Date.now() - born)),
    async start() {
      if (o.now !== undefined) (n => ((env.LAKI_NOW = new Date(o.now! + n - born).toISOString()), (env.LAKI_NOW_AT = String(n))))(Date.now()) // as rig.now(), whenever the daemon reads it
      daemon = spawn(node[0], daemonCmd().slice(1), { env: { ...env, LAKI_APP_PIPE: '3' }, stdio: ['ignore', 'pipe', 'pipe', 'pipe'] })
      daemon.stdout!.on('data', d => (rig.out += d))
      daemon.stderr!.on('data', d => (rig.out += d))
      let said = ''
      const d = daemon
      // the app's token as it comes (fd 3), else why not: its exit, or the wait's limit
      rig.app = await new Promise<string>((ok, no) => {
        const limit = setTimeout(() => no(new Error(`timed out after ${(20 * SLOW)} s waiting for daemon start (${rig.out})`)), 20000 * SLOW)
        const gone = () => (clearTimeout(limit), no(new Error(`the daemon ended before it started (${rig.out})`)))
        d.once('exit', gone)
        d.stdio[3]!.on('data', b => (said += b) && /^[0-9a-f]{64}\n/.test(said) && (clearTimeout(limit), d.off('exit', gone), ok(said.slice(0, 64))))
      })
      mark('token')
      await until(() => rig.rpc('ping').then(r => r === 'pong'), `daemon start (${rig.out})`)
      mark('ping')
    },
    async stop() {
      if (!daemon) return
      const d = daemon
      daemon = null
      rig.app = '' // that daemon's: a CLI's autostart gives none (S1)
      if (d.exitCode !== null || d.signalCode !== null) return // it stopped by itself (laki uninstall's)
      const gone = new Promise(r => d.once('exit', r))
      stopAllMark(d.pid!, env.LAKI_HOME) // R176: its terminals too
      d.kill('SIGTERM')
      await gone
    },
    info: () => JSON.parse(readFileSync(join(env.LAKI_HOME, 'daemon.json'), 'utf8')) as { port: number; token: string; pid: number },
    rpc(method: string, params: object = {}): Promise<any> {
      const r = rig.sendRpc(method, params)
      r.catch(() => {}) // a refusal awaited only after the call that answered its card isn't an unhandled one: a call answers once its change is on disk (E81), so the refusal may come first
      return r
    },
    async sendRpc(method: string, params: object): Promise<any> {
      const { port, token } = rig.info()
      // the app's token; a daemon the CLI started (no fd 3) or a stopped one's: daemon.json's
      const ask = (t: string) => fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${t}`, connection: 'close' /* a kept one the daemon closes as idle, under load, is an ECONNRESET for the next call */ }, body: JSON.stringify({ method, params }) })
      let res = await ask(rig.app || token)
      if (res.status === 401 && rig.app) res = await ask(token)
      return rig.answer(method, params, res)
    },
    async answer(method: string, params: object, res: Response): Promise<any> {
      if (res.status === 401) throw new Error('bad token')
      const b = await res.json()
      if (b.error) throw new Error(b.error)
      // a test's own .laki.json is trusted as its project comes (H1's tests add with untrusted: true)
      if (method === 'projectAdd' && !(params as { untrusted?: boolean }).untrusted) await rig.trust(b.result.id)
      return b.result
    },
    // its .laki.json trusted as it is now (the app's sheet: projectTrust)
    async trust(project: string) {
      const { hash, trusted } = await rig.rpc('projectTrust', { id: project })
      if (!trusted) await rig.rpc('projectTrust', { id: project, hash })
    },
    // the CLI, from source, against this rig's daemon; stdin: what it reads, then the end
    cli(...args: string[]): Promise<{ code: number; out: string; err: string }> {
      return rig.cliIn(undefined, ...args)
    },
    // the CLI's process itself, its stdin open: a test that talks to it as it runs (laki mcp)
    cliProc: (...args: string[]) => spawn(node[0], [...node.slice(1), entry('src/cli/main.ts', 'out/main/cli.js'), ...args], { env: { ...env, ...(rig.app && { LAKI_APP_TOKEN: rig.app }) } }), // S1: the app's, as your window's calls
    cliIn(stdin: string | undefined, ...args: string[]): Promise<{ code: number; out: string; err: string }> {
      return new Promise(r => {
        const p = rig.cliProc(...args)
        if (stdin !== undefined) p.stdin.end(stdin)
        let out = ''
        let err = ''
        p.stdout.on('data', d => (out += d))
        p.stderr.on('data', d => (err += d))
        p.on('exit', code => r({ code: code ?? 1, out, err }))
      })
    },
    // no file: no fake has run yet (the PR scan's gh logs here too, so it may or may not have made it by then)
    fakeLog: () =>
      (existsSync(env.FAKE_LOG) ? readFileSync(env.FAKE_LOG, 'utf8') : '')
        .split('\n')
        .filter(l => l.startsWith('{'))
        .map(l => JSON.parse(l)),
    tab: async (ws: string, name?: string) => {
      const v = await rig.rpc('state')
      return v.tabs.find((t: any) => t.workspace === ws && (name ? t.name === name : t.kind === 'agent'))
    },
    screen: (target: string) => rig.rpc('screen', { target, lines: 200 }) as Promise<string>,
    connect: (origin?: string) => connect(rig, origin),
  }
  t.after(async () => {
    await rig.stop()
    // a daemon the CLI started in this home (autostart): shut down by its pid (SIGTERM: its shutdown), daemon.json's
    if (existsSync(join(env.LAKI_HOME, 'daemon.json'))) {
      const { pid } = rig.info()
      try {
        stopAllMark(pid, env.LAKI_HOME)
        process.kill(pid, 'SIGTERM')
        await until(() => !running(pid), 'autostarted daemon gone').catch(() => {})
      } catch {}
    }
    // a child the daemon started (a PR scan's gh) may still write here a moment after it stopped
    for (let i = 0; ; i++) {
      try { rmSync(home, { recursive: true, force: true }); break } catch (e) {
        if (i === 4) throw e
        await new Promise(r => setTimeout(r, 300))
      }
    }
  })
  await rig.start()
  mark()
  freshTook(performance.now() - began)
  return rig
}

// One daemon for a test file's tests, instead of one each (fresh's ~200 ms): call it at the file's top level, then
// `const rig = await world(t)` in each test. Before each test after the first, the daemon's testReset (its state as it
// started: no projects, workspaces, tabs; its settings), $HOME emptied but the data folder, a new copy of the repo, an
// empty rig.out. Only for tests that pass fresh no options and never stop or start the daemon; what the data folder
// keeps (extensions, logs) and modules keep in memory (alerts, scans' caches) carries over: a test reading those takes fresh(t)
export function shared() {
  const ends: (() => unknown)[] = []
  let rig: Promise<Rig> | undefined
  after(async () => { for (const f of ends) await f() })
  return async (_t: TestContext) => {
    if (!rig) return (rig = fresh({ after: (f: () => unknown) => void ends.push(f) } as unknown as TestContext))
    const r = await rig
    await r.rpc('testReset')
    for (const f of readdirSync(r.home)) if (join(r.home, f) !== r.data) rmSync(join(r.home, f), { recursive: true, force: true }) // what the last test made there (a fake gh's answers, $HOME/bin)
    mkdirSync(join(r.home, 'bin'))
    cpSync(repoFor(undefined, r.env), r.repo, { recursive: true, preserveTimestamps: true })
    r.out = ''
    return r
  }
}

// S14: remote access's links: the page's token (#t=) and the end-to-end secret (#k=), kept by its origin for farFetch
// and farWs (a test reads the token off the link: tokenOf)
const farKeys = new Map<string, Buffer>()
export function tokenOf(link: string): string {
  const h = new URLSearchParams(link.split('#')[1] ?? '')
  const k = h.get('k')
  if (k) farKeys.set(new URL(link).origin, Buffer.from(k, 'base64url'))
  return h.get('t') ?? ''
}
export const farKey = (origin: string) => farKeys.get(origin)
// a /rpc as remote access's page would send it: sealed when its origin's secret is known (a salt of its own in
// x-laki-e2e), its answer opened; else as it is
export async function farFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}, secret = init.headers?.origin ? farKeys.get(init.headers.origin) : undefined) {
  if (!secret || !url.endsWith('/rpc')) return fetch(url, init)
  const salt = randomBytes(16)
  const ch = channel(keyOf(secret, salt), PAGE)
  const body = init.body ? JSON.stringify({ ...JSON.parse(init.body), at: Date.now() }) : '' // when it was sealed: the daemon refuses one over 5 minutes old
  const r = await fetch(url, { ...init, headers: { ...init.headers, 'x-laki-e2e': salt.toString('base64') }, body: new Uint8Array(ch.seal(body)) })
  const buf = Buffer.from(await r.arrayBuffer())
  const text = r.headers.get('content-type') === 'application/octet-stream' ? String(ch.open(buf)) : String(buf)
  return { status: r.status, ok: r.ok, headers: r.headers, json: async () => JSON.parse(text), text: async () => text }
}
// a WebSocket as remote access's page opens one (S14): the daemon's salt, then its auth and every frame sealed; 'open'
// once it's sent its auth, 'message' each opened frame (a Buffer, as ws gives), 'close' with the code and reason
export class FarWs extends EventEmitter {
  raw: WebSocket
  ch?: Channel
  salts?: Buffer // the daemon's salt, then its own: a quick tunnel's code (pins.ts confirmCode)
  private queued: string[] = []
  constructor(port: number, origin: string, headers: Record<string, string>, auth: string, secret = farKeys.get(origin), query = '') {
    super()
    this.raw = new WebSocket(`ws://127.0.0.1:${port}/ws${query}`, { origin, headers })
    this.raw.on('error', e => this.emit('error', e))
    this.raw.on('close', (code, reason) => this.emit('close', code, reason))
    this.raw.on('message', (raw, binary) => {
      if (!this.ch) {
        const j = JSON.parse(String(raw))
        if (j.e2e !== 1 || !secret) return
        const mine = randomBytes(16) // the page's salt too
        this.salts = Buffer.concat([Buffer.from(j.salt, 'base64'), mine])
        this.ch = channel(keyOf(secret, this.salts), PAGE)
        this.raw.send(Buffer.concat([mine, this.ch.seal(JSON.stringify({ auth }))]))
        this.queued.splice(0).forEach(t => this.raw.send(this.ch!.seal(t)))
        return void this.emit('open')
      }
      if (binary) this.emit('message', this.ch.open(raw as Buffer))
    })
  }
  get readyState() {
    return this.raw.readyState
  }
  get OPEN() {
    return WebSocket.OPEN
  }
  send(text: string) {
    if (this.ch) this.raw.send(this.ch.seal(text))
    else this.queued.push(text)
  }
  close(code?: number) {
    this.raw.close(code)
  }
  terminate() {
    this.raw.terminate()
  }
}

// A WebSocket client like the renderer's: requests by id, events collected.
// auth: as remote access's page (S11): the token in its first message, none in the URL; S14: sealed (FarWs). patch: as
// the renderer asks (P2: states as patches after the first)
export async function connect(rig: { info(): { port: number; token: string }; app?: string }, origin?: string, token?: string, auth = false, patch = false) {
  const { port, token: tk } = rig.info()
  // not auth: a node client's Authorization: Bearer (S1: the app's window's token unless another is given)
  const ws = auth && origin ? new FarWs(port, origin, {}, token ?? '', undefined, patch ? '?patch=1' : '') : new WebSocket(`ws://127.0.0.1:${port}/ws${patch ? '?patch=1' : ''}`, { ...(origin && { origin }), ...(!auth && { headers: { authorization: `Bearer ${token ?? (rig.app || tk)}` } }) })
  let seq = 0
  const waiting = new Map<number, (m: any) => void>()
  const events: any[] = []
  // before open: what the daemon sends as it connects (a due reminder) can come in the handshake's packet
  ws.on('message', raw => {
    const m = JSON.parse(String(raw))
    if (m.id !== undefined && !m.ev) waiting.get(m.id)?.(m) // an event with an id (a workflow run's) is still an event, as api.ts reads it
    else events.push(m)
  })
  await new Promise((res, rej) => {
    ws.once('open', res)
    ws.once('error', rej)
  })
  if (auth && !(ws instanceof FarWs)) ws.send(JSON.stringify({ auth: token ?? (origin ? '' : rig.app || tk) })) // a local one's: the app's, as api.ts sends it (API 263)
  return {
    ws,
    events,
    call(method: string, params: object = {}): Promise<any> {
      const id = ++seq
      ws.send(JSON.stringify({ id, method, params }))
      return new Promise((res, rej) => waiting.set(id, m => (m.error ? rej(new Error(m.error)) : res(m.result))))
    },
    notify(method: string, params: object) {
      ws.send(JSON.stringify({ method, params }))
    },
    data: (tab: string) =>
      events
        .filter(e => e.ev === 'data' && e.tab === tab)
        .map(e => e.d)
        .join(''),
    close() {
      ws.close()
    },
  }
}

// the rig's key for a test's call as a bot's own tool, outside its turn (fresh()'s LAKI_TEST_BOT_KEY)
export const BOT_KEY = 'rig-bot-key'

// a fake OpenRouter: each request to `answers`' next (or what `answer` gives for its body), recorded
export async function openrouter(t: { after: (f: () => void) => void }, answers: object[], answer?: (body: any) => object | Promise<object>) {
  const hits: { auth?: string; title?: string; url?: string; body: any }[] = []
  // its waits: none holds the test's process open (E11: a 60 s delay did, long after the last test), cleared as it ends
  const timers = new Set<NodeJS.Timeout>()
  const wait = (ms: number) => new Promise<void>(ok => { const x = setTimeout(() => (timers.delete(x), ok()), ms).unref(); timers.add(x) })
  const srv = createServer(async (q, r) => {
    let body = ''
    for await (const c of q) body += c
    hits.push({ auth: q.headers.authorization, title: q.headers['x-title'] as string | undefined, url: q.url, body: JSON.parse(body) })
    const a: object = (answer ? await answer(hits.at(-1)!.body) : answers[hits.length - 1]) ?? { error: { message: 'no more answers' } }
    if ('slow' in a) return // never answers: a stop ends it
    if ('delay' in a) await wait(Number(a.delay)) // answers that much later
    if ('sse' in a) {
      // A7: a streamed answer, a chunk at a time (gap ms apart), after a keep-alive comment
      r.writeHead(200, { 'content-type': 'text/event-stream' }).write(': OPENROUTER PROCESSING\n\n')
      for (const c of a.sse as object[]) await wait(Number((a as any).gap ?? 120)), r.write(`data: ${JSON.stringify(c)}\n\n`)
      return void r.end('data: [DONE]\n\n')
    }
    r.writeHead('status' in a ? Number(a.status) : 'error' in a ? 400 : 200, { 'content-type': 'application/json' }).end(JSON.stringify(a))
  })
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => (timers.forEach(clearTimeout), srv.closeAllConnections(), srv.close()))
  return { hits, answers, url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` } // answers: a test adds to it as it goes
}
export const reply = (message: object, usage = { prompt_tokens: 100, completion_tokens: 10, cost: 0.002 }) => ({ model: 'anthropic/claude-sonnet-5.5', choices: [{ message }], usage })

// main.ts' api table's methods, read from its text: each line's, and each module's table spread into it
// (`...botWork.botWorkApi`: botWork's `export const botWorkApi = { … }`), so a gate test misses none
export function apiKeys(): string[] {
  const main = readFileSync(new URL('../src/daemon/main.ts', import.meta.url), 'utf8')
  const at = main.indexOf('const api = {')
  const table = main.slice(at, main.indexOf('\n} satisfies', at))
  // a line of spreads (`...mod.table,` or a named import's `...table,`), several to a line
  const spread = [...table.matchAll(/^ {2}\.\.\..*$/gm)].flatMap(([line]) => [...line.matchAll(/\.\.\.(?:(\w+)\.)?(\w+),/g)]).flatMap(([, mod, name]) => {
    const file = (mod ? new RegExp(`import \\* as ${mod} from '\\./([\\w.]+)'`) : new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '\\./([\\w.]+)'`)).exec(main)?.[1]
    const src = file ? readFileSync(new URL(`../src/daemon/${file}`, import.meta.url), 'utf8') : ''
    const body = new RegExp(`export const ${name} = \\{([^}]*)\\}`).exec(src)?.[1]
    if (!body) throw new Error(`main.ts spreads ${mod ? `${mod}.` : ''}${name}: no \`export const ${name} = { … }\` in ${file ?? mod ?? name}`)
    return body.split(',').map(x => x.trim()).filter(Boolean)
  })
  // a line's methods, several to a line (`a: (p) => f(p), b: (p) => g(p), // …`): its first, then each after a call's `), `
  const own = [...table.matchAll(/^ {2}(?!\.\.\.).*$/gm)].flatMap(([line]) =>
    [...line.replace(/\s\/\/.*$/, '').matchAll(/^ {2}(\w+): |\), (\w+): (?:async )?\(/g)].map(m => m[1] ?? m[2]))
  return [...own, ...spread]
}

// F18: quick asks on Apple's on-device model (appleModel.ts): a fake laki-model answering as $0.mode says, one ask or
// (--serve, F25) a line each; old: it answers one line whatever it's started with; say: what it
// answers from then on (none: its prompt back)
export const fakeModel = (dir: string) => {
  const bin = join(dir, 'laki-model')
  const set = (m: string) => writeFileSync(`${bin}.mode`, m)
  writeFileSync(bin, `#!${process.execPath}
const fs = require('node:fs')
const serve = process.argv.includes('--serve')
const one = line => {
  const [mode, context] = fs.readFileSync(__filename + '.mode', 'utf8').split(' ')
  const req = JSON.parse(line)
  fs.appendFileSync(__filename + '.log', JSON.stringify({ ...req, pid: process.pid, serve, env: Object.keys(process.env) }) + '\\n')
  if (mode === 'hang') return setTimeout(() => {}, 60000)
  if (mode === 'crash' && req.op === 'complete') process.kill(process.pid, 'SIGKILL')
  if (mode === 'junk') console.log('Segmentation fault')
  else if (req.op === 'status') console.log(JSON.stringify({ state: ['old', 'crash'].includes(mode) ? 'ready' : mode, context: Number(context) || undefined }))
  else if (['ready', 'old'].includes(mode)) console.log(JSON.stringify({ text: fs.existsSync(__filename + '.say') ? fs.readFileSync(__filename + '.say', 'utf8') : 'local: ' + req.prompt.slice(0, 40) }))
  else console.log(JSON.stringify({ error: 'no', code: mode })), process.exitCode = 1
  if (mode === 'old') process.exit()
}
if (!serve) one(fs.readFileSync(0, 'utf8'))
else {
  let idle
  const arm = () => (clearTimeout(idle), idle = setTimeout(() => process.exit(0), Number(process.env.LAKI_APPLE_IDLE_MS) || 300000))
  arm()
  require('node:readline').createInterface({ input: process.stdin }).on('line', l => (arm(), one(l))).on('close', () => process.exit(0))
}
`, { mode: 0o755 })
  set('ready')
  return { bin, set, say: (text?: string) => (text === undefined ? rmSync(`${bin}.say`, { force: true }) : writeFileSync(`${bin}.say`, text)), log: () => readFileSync(`${bin}.log`, 'utf8').trim().split('\n').map(l => JSON.parse(l)) }
}

// R137: a git first on the rig's PATH that notes how many of the commands whose arguments hold `words` run at once
// (each a tenth of a second longer): the most seen so far
export function gitAtOnce(rig: Rig, words: string) {
  const seen = join(rig.home, 'at-once')
  mkdirSync(join(seen, 'on'), { recursive: true })
  writeFileSync(join(rig.home, 'bin', 'git'), `#!/bin/sh\ncase "$*" in *"${words}"*) ;; *) exec /usr/bin/git "$@" ;; esac\ntouch '${seen}/on/'$$\nls '${seen}/on' | wc -l >> '${seen}/n'\nsleep 0.1\n/usr/bin/git "$@"; c=$?\nrm -f '${seen}/on/'$$\nexit $c\n`, { mode: 0o755 })
  return () => Math.max(0, ...(existsSync(join(seen, 'n')) ? readFileSync(join(seen, 'n'), 'utf8') : '').trim().split('\n').map(Number))
}

// F95: a workspace (wsNew's o) whose $PORT nothing on this machine listens on: a rig's start at 3100 as this Mac's own do
export async function onFreePort(rig: Pick<Rig, 'rpc'>, project: string, o: object = { preset: 'none' }) {
  for (let i = 0; i < 20; i++) {
    const ws = await rig.rpc('wsNew', { project, ...o })
    const free = await new Promise<boolean>(r => {
      const s = createServer().once('error', () => r(false))
      s.listen(ws.port, '127.0.0.1', () => s.close(() => r(true)))
    })
    if (free) return ws
  }
  throw new Error('no free port for a workspace')
}
