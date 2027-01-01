// npm run release:laki: a release started from Laki (the project's Deploy script, Run ▾ › Deploy…), docs/dev/release-from-laki.md.
// scripts/release.sh does the releasing, every check of it as in a terminal; this runs it as a process of its own (a
// new session, no terminal, a clean environment), so the deploy tab, Laki's window and its daemon can go meanwhile, in a
// clone of its own at origin/main, and shows it in the tab: the stages, the log, its questions, the report at the end.
// One release at a time (lock.json: pid and start time). Run again, it shows the one under way, or goes on with the last
// one: a stopped one from the stage it stopped at, a draft to Publish (a capital Y), else a new one
//   npm run release:laki [-- <release.sh's options>]     as above
//   npm run release:laki -- state [--json]    where the release stands, from the merged PRs to Homebrew, each with its proof (release-state.ts)
//   npm run release:laki -- status [--json] | follow | resume | fresh | publish | answer y|n | stop
//   … --dry-run     all of it against a fake GitHub on this Mac, ad-hoc signed: nothing leaves it (its own folder and lock)
// <base> (~/.laki-release; a dry run's: $TMPDIR/laki-release-dry; LAKI_RELEASE_DIR: tests'): lock.json, runs/<id>/: run.json
// (Run, below), release.log, report.md, stages (release.sh's mark), src (the clone, its dist/release/<v>)
import { spawn, spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, closeSync, copyFileSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync, constants } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { files as openFiles, out, procs, real, under, yours } from './isolated.ts'
import { type Build, type Facts, missing, platformsOf, releaseState, type RunFacts, stateText, withPlatforms } from './release-state.ts'

const self = fileURLToPath(import.meta.url)
const here = realpathSync(dirname(dirname(self)))
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const plain = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]|\r(?=\n)/g, '')

// ---------- a run, as run.json has it (v: 1; written whole, by rename)
// the stages in release.sh's order; from: where a run that stopped in it starts again (its --from; none: the start)
export const STAGES = [
  { id: 'preflight', label: 'Preflight' },
  { id: 'checks', label: 'Typecheck, tests, audit' },
  { id: 'version', label: 'Version', from: 'build' },
  { id: 'build', label: 'Build', from: 'build' },
  { id: 'window', label: 'Smoke test: the window', from: 'build' },
  { id: 'sheet', label: 'Contact sheet', from: 'build' },
  { id: 'sign', label: 'Package, sign, notarize', from: 'sign' },
  { id: 'verify', label: 'Verify the signatures', from: 'sign' },
  { id: 'smoke', label: 'Smoke test: the packaged app', from: 'smoke' },
  { id: 'linux', label: 'Linux builds', from: 'smoke' },
  { id: 'memory', label: 'Memory budget', from: 'smoke' },
  { id: 'files', label: 'Release files', from: 'upload' },
  { id: 'commit', label: 'Commit and tag', from: 'upload' },
  { id: 'upload', label: 'Upload the draft', from: 'upload' },
  { id: 'publish', label: 'Publish' },
  { id: 'tap', label: 'Homebrew tap' },
] as const satisfies readonly { id: string; label: string; from?: string }[]
export type StageId = (typeof STAGES)[number]['id']
export type Stage = { id: StageId; state: 'todo' | 'run' | 'done' | 'skip' | 'fail'; at?: number; end?: number } // skip: release.sh passed it by (LAKI_SKIP_UI=1, --skip, --from)
export type Run = {
  v: 1
  id: string
  mode: 'real' | 'dry'
  job: 'release' | 'publish'
  status: 'running' | 'failed' | 'stopped' | 'built' /* --no-upload */ | 'drafted' | 'published' // running with its process gone: crashed (alive())
  args: string[] // release.sh's, the platforms left out worked out (withPlatforms)
  given?: string[] // the options as they were given (older runs: none)
  skips?: string[] // the LAKI_SKIP_* it was started with
  tree?: string // sha's tree: the same code, whatever its commit
  repo: string // the checkout it was started from
  sha: string // what it releases: origin/main then (a dry run: that checkout's HEAD)
  version?: string
  tries: number // 1, and one more for each resume
  startedAt: number
  updatedAt: number
  endedAt?: number
  pid?: number // its worker, the leader of its process group
  tmp?: string // its TMPDIR, short (a socket's path holds 104 bytes), gone at the end
  stages: Stage[]
  ask?: string // it waits for your answer to this
  error?: string
  draft?: string // the links
  live?: string
  out?: string // dist/release/<v> in its clone
  files?: { name: string; size: number; sha256?: string }[]
  left?: string[] // what's still yours to do
  retried?: { on: string; file: string; passed: boolean }[] // test files that failed and ran once more alone, by platform, every try's
  checked?: string // once live: what a reader with no sign-in finds wrong ('' nothing)
  storage?: string // the workspace's storage folder in Laki: the report goes to its reports/
}
export const newStages = (): Stage[] => STAGES.map(s => ({ id: s.id, state: 'todo' }))
// release.sh's stages file (a line a mark: seconds, stage, value) over what earlier tries did: a stage passed by stays
// done if it was; ended: its exit code
export function stagesOf(was: Stage[], text: string, ended?: number): { stages: Stage[]; values: Record<string, string> } {
  const stages = was.map(s => ({ ...s }))
  const values: Record<string, string> = {}
  let cur: Stage | undefined
  for (const line of text.split('\n')) {
    const [at, id, value] = line.split('\t')
    if (!id) continue
    if (value) values[id] = value
    const s = stages.find(x => x.id === id)
    if (!s) continue // draft, live: only a value
    const ms = Number(at) * 1000
    if (cur) (cur.state = 'done'), (cur.end = ms)
    for (const p of stages.slice(0, stages.indexOf(s))) if (p.state === 'todo') p.state = 'skip'
    Object.assign(s, { state: 'run', at: ms, end: undefined })
    cur = s
  }
  if (cur && ended !== undefined) (cur.state = ended ? 'fail' : 'done'), (cur.end = Date.now())
  return { stages, values }
}
// the LAKI_SKIP_* (and E113's LAKI_WITH_SHEET) a run was started with, and those of each try since (release-state.ts missing: asked not to do)
export const withSkips = (had: string[] | undefined, env: NodeJS.ProcessEnv = process.env) => (k => (k.length ? k : undefined))([...new Set([...(had ?? []), ...Object.keys(env).filter(x => /^LAKI_(SKIP_(UI|MEM|AUDIT|EVAL)|WITH_SHEET)$/.test(x) && env[x] === '1')])])
// where a run that stopped goes on: the first stage it didn't get through (none: from the start). Not the preflight or
// the version, which each try runs: one that ended there (Docker not started) builds and notarizes nothing again
export const fromOf = (stages: Stage[]) => (s => (s ? (STAGES.find(x => x.id === s.id) as { from?: string }).from : 'upload'))(stages.find(s => s.id !== 'preflight' && s.id !== 'version' && s.state !== 'done' && s.state !== 'skip'))
// the version a bump gives (undefined for npm version's own: the pre… ones, and any from a pre-release, 1.0.0-beta.1's
// minor being 1.0.0; release.sh checks it then)
export const nextVersion = (v: string, bump = 'minor') =>
  /^\d+\.\d+\.\d+/.test(bump) ? bump : v.includes('-') ? undefined : (([a, b, c]) => ({ major: `${a + 1}.0.0`, minor: `${a}.${b + 1}.0`, patch: `${a}.${b}.${c + 1}` })[bump])(v.split('.').map(Number))
export const bumpOf = (args: string[]) => args.find(a => !a.startsWith('-')) ?? 'minor'

const write = (f: string, text: string) => (writeFileSync(`${f}.${process.pid}.tmp`, text, { mode: 0o600 }), renameSync(`${f}.${process.pid}.tmp`, f))
export const saveRun = (dir: string, r: Run) => write(join(dir, 'run.json'), `${JSON.stringify({ ...r, updatedAt: Date.now() }, null, 2)}\n`)
export function readRun(dir: string): Run | undefined {
  try {
    const r = JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')) as Run
    return r.v === 1 && Array.isArray(r.stages) ? r : undefined
  } catch {
    return undefined
  }
}
// '' for none: read at once, not looked for first (release.sh removes its ask meanwhile, and a throw here ends the worker)
function text(f: string) {
  try {
    return readFileSync(f, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    return ''
  }
}

// ---------- the lock: <base>/lock.json, by hard link from a file already written, so it's never read half made
export type Lock = { pid: number; started: string; run?: string; what: string }
function startedAt(pid: number) {
  const r = spawnSync('/bin/ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { LC_ALL: 'C', TZ: 'UTC' } })
  if (r.error) throw r.error // ps itself didn't run (a Mac out of processes): never read as the holder gone
  return r.stdout.trim()
}
const lockOf = (s: string): Lock | undefined => {
  try {
    return JSON.parse(s) as Lock
  } catch {
    return undefined
  }
}
export const readLock = (base: string) => lockOf(text(join(base, 'lock.json')))
// its process is there, and it's that one: a pid another program has now started at another time
export const alive = (l: Lock | undefined) => !!l && !!l.started && startedAt(l.pid) === l.started
// takes it: undefined, or who has it. One whose process is gone (a crash, a power cut) is taken over, one taker at a
// time (lock.d: mkdir is atomic; one left by a taker that died goes after 10 s), so nobody removes another's new lock
export async function takeLock(base: string, l: Omit<Lock, 'started'>): Promise<Lock | undefined> {
  const at = join(base, 'lock.json')
  const guard = join(base, 'lock.d')
  const mine = join(base, `lock.${process.pid}.${randomBytes(4).toString('hex')}`)
  writeFileSync(mine, JSON.stringify({ ...l, started: startedAt(l.pid) } satisfies Lock), { mode: 0o600 })
  try {
    for (const end = Date.now() + 30_000; Date.now() < end; await sleep(20)) {
      try {
        linkSync(mine, at)
        return undefined
      } catch {}
      const l = readLock(base) // looked at once: read again, one let go meanwhile would be undefined, as if taken
      if (alive(l)) return l
      try {
        mkdirSync(guard)
      } catch {
        if (Date.now() - (statSync(guard, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > 10_000) rmSync(guard, { recursive: true, force: true })
        continue
      }
      try {
        // read again: only a holder of the guard removes one, and only one it read. Not there: let go meanwhile, and what's
        // there by now is another's, just taken
        if (!alive(lockOf(readFileSync(at, 'utf8')))) rmSync(at, { force: true })
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      } finally {
        rmSync(guard, { recursive: true, force: true })
      }
    }
    throw new Error(`${at} can't be taken`)
  } finally {
    rmSync(mine, { force: true })
  }
}
const dropLock = (base: string, pid = process.pid) => readLock(base)?.pid === pid && rmSync(join(base, 'lock.json'), { force: true })

// ---------- the worker: _work <run's folder>, detached
const sh = (cmd: string, args: string[], o: { cwd?: string; ok?: boolean } = {}) => {
  const r = spawnSync(cmd, args, { cwd: o.cwd, encoding: 'utf8', maxBuffer: 64 << 20 })
  if (r.status !== 0 && !o.ok) throw new Error(`${cmd} ${args.join(' ')}: ${(r.stderr || r.stdout || r.error?.message || '').trim().slice(-400)}`)
  return r.status === 0 ? r.stdout.trim() : ''
}
// what a run that died left running: its process group (only when something in it works in the run's folder: a pid may be
// another program's by now), then whatever runs from its clone (a smoke test's app, daemon: in a group of their own; not
// what only names it, your tail or editor) and its Linux containers
async function endLeftovers(dir: string, pid?: number) {
  const src = `${join(dir, 'src')}/`
  const from = (cmd: string) => cmd.startsWith(src) || !!/^(?:\S*\/)?(?:node|bash|sh)(?: -\S+)* (.*)$/.exec(cmd)?.[1].startsWith(src)
  const mine = () => {
    const all = procs().filter(p => p.pid !== process.pid)
    const group = pid && pid !== process.pid ? all.filter(p => p.group === pid) : []
    const cwd = group.length ? openFiles(out('/usr/sbin/lsof', ['-nP', '-a', '-d', 'cwd', '-p', group.map(p => p.pid).join(','), '-Fpn'])) : [] // whatever its code: 1 once any of them is gone
    return [...(cwd.some(f => under(f.path, real(dir))) ? group : []), ...all.filter(p => from(p.cmd))].map(p => p.pid)
  }
  for (const sig of ['SIGTERM', 'SIGKILL'] as const) {
    for (const p of mine())
      try {
        process.kill(p, sig)
      } catch {} // gone by itself
    for (let i = 0; i < 50 && mine().length; i++) await sleep(200)
  }
  const docker = (...a: string[]) => spawnSync('docker', a, { encoding: 'utf8', timeout: 20_000 }).stdout?.trim() ?? '' // none here, or not started: none to end
  for (const id of docker('ps', '-q', '--filter', 'name=laki-release-').split('\n').filter(Boolean)) if (docker('inspect', '-f', '{{json .HostConfig.Binds}}', id).includes(`"${join(dir, 'src')}:`)) docker('kill', id)
  if (mine().length) throw new Error(`processes of the run before are still there: ${mine().join(', ')}`)
}
// what a new run makes of those before it, the lock held (so one that says running has crashed, and no other start's is
// touched): that one's processes end, and a spent one's clone goes (about 3 GB), its report and log stay
// a draft's clone has its commit, tag and builds until it's live: its publish stopped halfway too, and its upload (the
// draft may be there by then)
export const spent = (r: Run) => r.mode === 'dry' || r.status === 'published' || (r.status !== 'drafted' && r.job !== 'publish' && r.stages.find(s => s.id === 'upload')?.state === 'todo')
// a run as its stages file has it by now, over was (what the tries before did): release.sh may have gone on without its worker
export const told = (dir: string, run: Run, was: Stage[], end?: number) => (s => Object.assign(run, { stages: s.stages, version: s.values.version ?? run.version, draft: s.values.draft ?? run.draft, live: s.values.live ?? run.live, retried: retriedOf(text(join(dir, 'retried'))) }))(stagesOf(was, text(join(dir, 'stages')), end))
// release.sh's retried file: a line each (platform, file, passed or failed), the same one of two tries once
export const retriedOf = (t: string) => (l => (l.length ? l : undefined))([...new Set(t.split('\n').filter(Boolean))].map(l => l.split('\t')).map(([on, file, how]) => ({ on, file, passed: how === 'passed' })))
const againSays = (r: Run) => (r.retried ?? []).map(x => `${x.on}: ${x.file} failed; run again alone, it ${x.passed ? 'passed' : 'failed too'}`)
async function endBefore(base: string, id: string) {
  for (const old of readdirSync(join(base, 'runs')).filter(x => x !== id)) {
    const dir = join(base, 'runs', old)
    const r = readRun(dir)
    if (r?.status === 'running') {
      await endLeftovers(dir, r.pid)
      dropTmp(r.tmp)
      told(dir, r, r.stages, 1) // to the tag and the draft, maybe: its clone has the only copy (spent)
      saveRun(dir, { ...r, status: 'failed', error: 'its process went without a word', endedAt: r.updatedAt })
    }
    if (r && spent(r)) for (const f of ['src', 'home', 'origin.git', 'cloned']) rmSync(join(dir, f), { recursive: true, force: true })
  }
}
function dropTmp(d: string | undefined) {
  if (!d || !/^\/(private\/)?tmp\/laki-rel-\w+$/.test(d)) return
  try {
    rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  } catch (e) {
    console.log(`${d} is still there: ${(e as Error).message}`) // a test's read-only folder: never what a release fails of
  }
}
// its clone: release.sh's checkout, main at origin/main, apart from every worktree. The objects come from the checkout
// it was started from (no download); a dry run's origin is a bare copy in the run's folder, so its pushes end there
function clone(dir: string, run: Run) {
  const src = join(dir, 'src')
  const git = (...a: string[]) => sh('git', a, { cwd: src })
  rmSync(src, { recursive: true, force: true })
  mkdirSync(src)
  git('init', '-q', '-b', 'main')
  git('fetch', '-q', run.repo, 'HEAD')
  let origin = sh('git', ['remote', 'get-url', 'origin'], { cwd: run.repo, ok: run.mode === 'dry' })
  if (run.mode === 'dry') {
    origin = join(dir, 'origin.git')
    rmSync(origin, { recursive: true, force: true }) // a try cut before its push left it empty
    sh('git', ['init', '-q', '--bare', '-b', 'main', origin])
    git('push', '-q', origin, `${run.sha}:refs/heads/main`)
  } else if (!/^[a-z+]+:\/\/|^[^/]+:/.test(origin)) origin = resolve(run.repo, origin) // a path, from that checkout
  git('remote', 'add', 'origin', origin)
  git('fetch', '-q', '--tags', 'origin', '+refs/heads/main:refs/remotes/origin/main')
  git('checkout', '-q', '-B', 'main', '--track', 'origin/main')
  if (git('rev-parse', 'HEAD') !== run.sha) throw new Error(`origin/main moved while it started: ${git('rev-parse', '--short', 'HEAD')} now, not ${run.sha.slice(0, 8)}. Start it again`)
  for (const k of ['user.name', 'user.email']) (v => v && git('config', k, v))(run.mode === 'dry' ? 'laki-dry-run' : sh('git', ['config', k], { cwd: run.repo, ok: true }))
  writeFileSync(join(dir, 'cloned'), run.sha)
}
// who signs and notarizes (gitignored), from the checkout this was started in, else main's: at each try, so one you fixed
// after a failed one counts
export function dotEnv(src: string, from: string) {
  const env = [from, mainCheckout(from)].map(d => d && join(d, '.env')).find(f => f && existsSync(f))
  if (env) copyFileSync(env, join(src, '.env')), chmodSync(join(src, '.env'), 0o600)
}
const mainCheckout = (repo: string) => /^worktree (.+)\n(?:HEAD .+\n)?branch refs\/heads\/main$/m.exec(sh('git', ['worktree', 'list', '--porcelain'], { cwd: repo, ok: true }))?.[1]

async function work(dir: string) {
  const base = dirname(dirname(dir))
  const next = join(dir, 'next.json') // launch's: run.json is written with the lock held only, so a refused start leaves the running one's as it is
  const run = JSON.parse(readFileSync(next, 'utf8')) as Run
  const crashed = run.status === 'running' ? run.pid : undefined // the try before, gone without a word
  const held = await takeLock(base, { pid: process.pid, run: run.id, what: `${run.mode === 'dry' ? 'the dry run' : 'the release'} ${run.id}` })
  const tell = (m: object) => process.send?.(m, () => {}) // the tab closed meanwhile: nobody to tell, and it goes on (with no callback, the EPIPE would end it)
  if (held) return process.send ? void process.send({ held }, () => process.exit(3)) : process.exit(3)
  rmSync(next, { force: true })
  let stopping = false
  process.on('SIGTERM', () => (stopping = true)) // stop's, to the whole group: release.sh puts its version back first
  const src = join(dir, 'src')
  const save = () => saveRun(dir, run)
  const step = (s: string) => console.log(`\x1b[90m${s}\x1b[0m`) // into release.log, its stdout
  Object.assign(run, { status: 'running', pid: process.pid, endedAt: undefined, error: undefined, ask: undefined, left: undefined })
  const tmpWas = run.tmp
  run.tmp = process.env.TMPDIR
  save()
  tell({ ok: true })
  if (process.connected) process.disconnect?.()
  let code = 1
  let upOnly = false // committed and tagged by a try before: only its draft was left
  try {
    if (crashed) await endLeftovers(dir, crashed), told(dir, run, run.stages) // release.sh may have gone on without its worker, to the tag and the draft
    const before = run.stages.map((s): Stage => (s.state === 'run' || s.state === 'fail' ? { id: s.id, state: 'todo' } : s)) // the one it stopped in runs again
    dropTmp(tmpWas)
    for (const f of ['ask', 'answer', 'error', 'stages']) rmSync(join(dir, f), { force: true })
    mkdirSync(process.env.LAKI_HOME!, { recursive: true, mode: 0o700 })
    const kept = text(join(dir, 'cloned')) === run.sha
    if (!kept) await endBefore(base, run.id), step(`A clone at ${run.sha.slice(0, 8)}: ${src}`), clone(dir, run)
    let cmd: string[]
    if (run.job === 'publish') cmd = ['publish', run.version!]
    else {
      const tagged = run.version && sh('git', ['rev-parse', '-q', '--verify', `refs/tags/v${run.version}^{commit}`], { cwd: src, ok: true })
      if (tagged && tagged === sh('git', ['rev-parse', 'HEAD'], { cwd: src })) (upOnly = true), cmd = ['upload', run.version!] // committed and tagged: only its draft is left
      else {
        rmSync(join(src, '.git/index.lock'), { force: true }) // a git cut by a crash left it, and what ran here has ended
        sh('git', ['reset', '-q', '--hard', run.sha], { cwd: src }) // a crash left the version moved, or the commit without its tag
        if (run.mode === 'real') dotEnv(src, here)
        const from = kept && run.tries > 1 && fromOf(before) // a new clone has none of its builds
        cmd = [...run.args, ...(from ? [`--from=${from}`] : [])]
        if (from) step(`On from ${from}: what came before passed on this very commit`)
      }
    }
    await new Promise(r => setImmediate(r)) // a stop that came meanwhile: signals are seen before this, not before a timer
    if (stopping) throw new Error('stopped before release.sh began')
    step(`scripts/release.sh ${cmd.join(' ')}`)
    const child = spawn('/bin/bash', ['scripts/release.sh', ...cmd], { cwd: src, stdio: ['ignore', 'inherit', 'inherit'] })
    const ended = new Promise<number>((ok, no) => (child.on('error', no), child.on('exit', (c, sig) => ok(c ?? (sig ? 128 : 1)))))
    const look = (end?: number) => {
      const was = JSON.stringify([run.stages, run.version, run.ask, run.draft, run.live, run.retried])
      told(dir, run, before, end)
      run.ask = (end === undefined && text(join(dir, 'ask')).trim()) || undefined
      if (was !== JSON.stringify([run.stages, run.version, run.ask, run.draft, run.live, run.retried])) save()
    }
    const timer = setInterval(look, 300)
    code = await ended
    clearInterval(timer)
    look(code)
    if (code) run.error = text(join(dir, 'error')).trim() || `${STAGES.find(s => s.id === run.stages.find(x => x.state === 'fail')?.id)?.label ?? 'release.sh'} failed (exit ${code})`
    else if (run.job === 'publish') pushMain(src, run, step)
  } catch (e) {
    code = 1
    run.error = (e as Error).message
    step(run.error)
  }
  if (code && run.job === 'release') await endLeftovers(dir).catch(e => step((e as Error).message)) // a stop ends its group: a test's daemon has one of its own
  if (run.version) run.out = join(src, 'dist/release', run.version), (run.files = filesOf(run.out))
  // E43: an exit 0 says nothing of a stage that never ran (a mark that's gone, a branch of release.sh's passed by)
  const not = !code && run.job === 'release' && !upOnly ? missing(run) : []
  if (not.length) (code = 1), (run.error = `exit 0, but ${not.map(id => STAGES.find(s => s.id === id)!.label).join(', ')} didn't run`), step(run.error)
  run.status = stopping && code ? 'stopped' : code ? 'failed' : run.job === 'publish' ? 'published' : run.args.includes('--no-upload') ? 'built' : 'drafted'
  if (run.status === 'stopped') run.error = 'you stopped it'
  run.endedAt = Date.now()
  if (run.status === 'published' && run.mode === 'real') run.checked = await readBack(run).catch(e => `not checked: ${(e as Error).message}`), step(run.checked ? `Live, but ${run.checked}` : 'Live, and read back signed out')
  keepRehearsal(run)
  dropTmp(run.tmp)
  report(dir, run)
  save()
  dropLock(base)
  process.exit(code)
}
// once it's live: the release commit onto origin's main. Moved meanwhile: said, for you to merge (the tag has it)
function pushMain(src: string, run: Run, step: (s: string) => void) {
  const at = `v${run.version}^{commit}`
  const git = (...a: string[]) => spawnSync('git', a, { cwd: src, encoding: 'utf8' })
  const r = git('push', 'origin', `refs/tags/${at}:refs/heads/main`)
  if (r.status === 0) return step(`origin's main is at v${run.version}`)
  git('fetch', '-q', 'origin') // pushed by a try before this one, and moved on since
  if (git('merge-base', '--is-ancestor', at, 'refs/remotes/origin/main').status === 0) return step(`origin's main has v${run.version} already`)
  step(r.stderr.trim())
  run.left = [`origin's main moved since: bring the release commit into it (git fetch --tags && git merge v${run.version}, then git push)`]
}
const filesOf = (out: string) => {
  const sums = new Map(text(join(out, 'SHA256SUMS.txt')).split('\n').map(l => l.split(/\s+/) as [string, string]).map(([h, f]) => [f, h]))
  return existsSync(out) ? readdirSync(out, { withFileTypes: true }).filter(e => e.isFile() && !/^builder-/.test(e.name)).map(e => ({ name: e.name, size: statSync(join(out, e.name)).size, ...(sums.get(e.name) && { sha256: sums.get(e.name) }) })) : []
}

// ---------- the report: report.md in the run's folder, and in the workspace's storage (Laki's Artifacts)
const took = (ms: number) => (s => (s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`))(Math.max(0, Math.round(ms / 1000)))
const MARK: Record<Stage['state'], string> = { todo: '·', run: '▸', done: '✓', skip: '–', fail: '✗' }
const platformsSay = (a: string[]) => (p => `Platforms: ${p.made.join(', ')}${p.left.length ? `. Not in this release: ${p.left.join(', ')} (every tenth minor version has them; --intel, --linux: this one too)` : ''}`)(platformsOf(a))
const nameOf = (r: Run) => `${r.mode === 'dry' ? 'Dry run' : 'Release'}${r.version ? ` ${r.version}` : ''}`
const SAYS: Record<Run['status'], string> = { running: 'running', failed: 'failed', stopped: 'stopped', built: 'built, not uploaded', drafted: 'a draft, not live yet', published: 'published' }
export function reportText(dir: string, r: Run) {
  const log = plain(text(join(dir, 'release.log')))
  const dry = r.mode === 'dry'
  return [
    `# ${nameOf(r)}: ${SAYS[r.status]}`, '',
    ...(dry ? ['**A dry run.** GitHub, the Homebrew tap and origin are folders on this Mac, the app is ad-hoc signed; nothing was notarized, uploaded or published.', ''] : []),
    ...(r.error ? [`**${r.error}**`, ''] : []),
    `- Commit: \`${r.sha}\``,
    ...(p => [`- Platforms: ${p.made.join(', ')}`, ...(p.left.length ? [`- Not in this release: ${p.left.join(', ')} (${r.args.find(a => a.startsWith('--skip='))}); the newest one with them stays`] : [])])(platformsOf(r.args)),
    ...(k => (k.length ? [`- Checks left out: ${k.join(', ')}`] : []))((r.skips ?? []).filter(k => k.startsWith('LAKI_SKIP_'))),
    ...(r.checked !== undefined ? [`- Read back signed out: ${r.checked || 'the page, each download’s size, the dmg’s checksum'}`] : []),
    `- Started: ${new Date(r.startedAt).toISOString()}, took ${took((r.endedAt ?? Date.now()) - r.startedAt)}${r.tries > 1 ? `, ${r.tries} tries` : ''}`,
    ...(r.draft ? [`- Draft: ${r.draft}`] : []), ...(r.live ? [`- Live: ${r.live}`] : []),
    ...(r.args.length ? [`- Options: \`${r.args.join(' ')}\``] : []),
    ...[...new Set(log.match(/^memory since .*$/gm) ?? [])].map(l => `- M${l.slice(1)}`), // E45: mem.ts'
    `- Log: \`${join(dir, 'release.log')}\``, '',
    '| | stage | took |', '|---|---|---|',
    ...r.stages.filter(s => s.state !== 'todo').map(s => `| ${MARK[s.state]} | ${STAGES.find(x => x.id === s.id)!.label}${s.state === 'skip' ? ' (skipped)' : ''} | ${s.at && s.end ? took(s.end - s.at) : ''} |`), '',
    ...(r.retried ? ['Test files run again:', '', ...againSays(r).map(x => `- ${x}`), ''] : []),
    ...(r.files?.length ? [`Files, in \`${r.out}\`:`, '', '| file | size | sha256 |', '|---|---|---|', ...r.files.map(f => `| ${f.name} | ${(f.size / 1048576).toFixed(1)} MB | ${f.sha256 ? `\`${f.sha256}\`` : ''} |`), ''] : []),
    ...((l => (l.length ? ['Left for you:', '', ...l.map(x => `- ${x}`), ''] : []))(leftOf(r))),
    ...(r.status === 'failed' || r.status === 'stopped' ? ['The end of its log:', '', '```', log.trimEnd().split('\n').slice(-30).join('\n').replaceAll('```', "'''"), '```', ''] : []),
  ].join('\n')
}
const again = (r: Run) => `npm run release:laki --${r.mode === 'dry' ? ' --dry-run' : ''}`
const leftOf = (r: Run) => [
  ...(r.left ?? []),
  ...(r.status === 'drafted' ? [`Read the draft and open a download of it, then publish: Run ▾ › Deploy… again, or \`${again(r)} publish\``] : []),
  ...(r.status === 'failed' || r.status === 'stopped' ? [`Go on from where it stopped (\`${again(r)} resume\`) or from the start (\`${again(r)} fresh\`)`] : []),
]
function report(dir: string, r: Run) {
  const md = reportText(dir, r)
  write(join(dir, 'report.md'), md)
  if (r.storage && existsSync(r.storage))
    try {
      mkdirSync(join(r.storage, 'reports'), { recursive: true })
      writeFileSync(join(r.storage, 'reports', `laki-${r.mode === 'dry' ? 'dry-run' : `release-${r.version ?? r.id}`}.md`), md)
    } catch (e) {
      console.log(`The report isn't in the workspace's storage: ${(e as Error).message}`)
    }
}

// ---------- E43: where it stands (release-state.ts), from what git, the runs, GitHub, the tap and the daemon say
const releases = join(homedir(), '.laki-release')
// a dry run's folder is in the temp folder, gone in a few days: a small summary of the last good one of a tree is kept
const rehearsals = () => join(process.env.LAKI_RELEASE_DIR ?? releases, 'rehearsals')
function keepRehearsal(run: Run) {
  if (run.mode !== 'dry' || run.job !== 'release' || run.status !== 'drafted' || !run.tree) return
  try {
    mkdirSync(rehearsals(), { recursive: true, mode: 0o700 })
    const { mode, job, status, sha, tree, args, skips, stages, version, endedAt } = run
    write(join(rehearsals(), `${run.tree}.json`), JSON.stringify({ mode, job, status, sha, tree, args, skips, stages, version, endedAt }))
  } catch (e) {
    console.log(`The rehearsal isn't kept: ${(e as Error).message}`)
  }
}
const publishedAt = () => (p => `${p.owner}/${p.repo}`)([JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')).build?.publish ?? {}].flat()[0]) // owner/repo of the releases
// what anyone without a sign-in gets: the page, each file at its size, the Apple silicon dmg's checksum
export async function readBack(run: Pick<Run, 'version' | 'files'>, repo = publishedAt(), get: typeof fetch = fetch): Promise<string> {
  const url = (f: string) => `https://github.com/${repo}/releases/${f}`
  if (!(await get(url(`tag/v${run.version}`), { method: 'HEAD', signal: AbortSignal.timeout(30_000) })).ok) return 'its page doesn’t open'
  const wrong: string[] = []
  for (const f of run.files ?? []) {
    const r = await get(url(`download/v${run.version}/${f.name}`), { method: 'HEAD', signal: AbortSignal.timeout(30_000) })
    const size = Number(r.headers.get('content-length'))
    if (!r.ok || size !== f.size) wrong.push(`${f.name} ${r.ok ? `is ${size} bytes, not ${f.size}` : `isn’t there (${r.status})`}`)
  }
  const dmg = run.files?.find(f => f.name.endsWith('-arm64.dmg') && f.sha256)
  if (dmg && !wrong.length) {
    const r = await get(url(`download/v${run.version}/${dmg.name}`), { signal: AbortSignal.timeout(10 * 60_000) })
    const h = createHash('sha256')
    if (r.body) for await (const b of r.body) h.update(b)
    if (h.digest('hex') !== dmg.sha256) wrong.push(`${dmg.name}’s checksum isn’t the one that was built`)
  }
  return wrong.join('; ')
}
const json = <T>(cmd: string, a: string[]): T | undefined => {
  try {
    const r = spawnSync(cmd, a, { cwd: here, encoding: 'utf8', timeout: 20_000 })
    return r.status === 0 ? (JSON.parse(r.stdout) as T) : undefined
  } catch {
    return undefined
  }
}
async function factsNow(base: string): Promise<Facts> {
  const git = (...a: string[]) => sh('git', a, { cwd: here, ok: true })
  spawnSync('git', ['fetch', '-q', '--tags', 'origin', 'main'], { cwd: here, timeout: 30_000 })
  const sha = git('rev-parse', '-q', '--verify', 'refs/remotes/origin/main')
  const tag = sha && git('describe', '--tags', '--abbrev=0', '--match=v*', sha)
  const l = readLock(base)
  const facts = (x?: { run: Run }): RunFacts | undefined => x && { ...x.run, crashed: x.run.status === 'running' && !(alive(l) && l!.run === x.run.id) }
  const mine = current(base)
  const main = sha ? { sha, tree: git('rev-parse', `${sha}^{tree}`) } : undefined
  const kept = main && (() => { try { return JSON.parse(readFileSync(join(rehearsals(), `${main.tree}.json`), 'utf8')) as RunFacts } catch { return undefined } })()
  const v = json<{ daemon?: string; daemonApi?: number; daemonBuild?: Build; daemonFrom?: string }>('laki', ['version', '--json'])
  const r = dry ? undefined : mine?.run
  const seen = r?.version && (r.draft || r.live) ? spawnSync('gh', ['release', 'view', `v${r.version}`, '-R', publishedAt(), '--json', 'isDraft,url'], { encoding: 'utf8', timeout: 20_000 }) : undefined
  const got = seen?.status === 0 ? (JSON.parse(seen.stdout) as { isDraft: boolean; url: string }) : undefined
  const cask = r?.status === 'published' ? await fetch(`https://raw.githubusercontent.com/${publishedAt().split('/')[0]}/homebrew-laki/HEAD/Casks/laki.rb`, { signal: AbortSignal.timeout(15_000) }).then(x => (x.ok ? x.text() : ''), () => undefined) : undefined
  return {
    ...(main && { main }),
    ...(tag && { prs: git('log', '--merges', '--format=%s%x09%b', `${tag}..${sha}`).split('\n').flatMap(x => (m => (m ? [`#${m[1]} ${m[2] ?? ''}`.trim()] : []))(/^Merge pull request #(\d+) from \S+\t?(.*)/.exec(x))) }),
    ...((b => b && { build: b })(builtHere())),
    ...(dry ? { dry: facts(mine) } : { real: facts(mine), dry: kept }),
    ...(seen && { page: got ? { state: got.isDraft ? ('draft' as const) : ('live' as const), url: got.url, ...(r!.checked !== undefined && { checked: r!.checked }) } : { state: `${seen.stderr}`.includes('not found') ? ('none' as const) : ('away' as const) } }),
    ...(r?.status === 'published' && { tap: cask === undefined ? ('away' as const) : { version: /version "([^"]+)"/.exec(cask)?.[1] } }),
    ...(v?.daemon && { now: { version: v.daemon, api: v.daemonApi, ...v.daemonBuild, from: v.daemonFrom } }),
  }
}
// this checkout's packed app, by what it says of itself: read from its files, never started
export function builtHere(app = join(here, `dist/mac${process.arch === 'arm64' ? '-arm64' : ''}/Laki.app`)): Build | undefined {
  const main = join(app, 'Contents/Resources/app/out/main')
  if (!existsSync(main)) return
  const STAMP = /"?sha"?:\s*"([0-9a-f]{40})",\s*"?tree"?:\s*"([0-9a-f]{40})",\s*"?dirty"?:\s*(true|false|!0|!1),\s*"?at"?:\s*"([^"]+)"/ // version.ts BUILD, as the bundler writes it
  const said = readdirSync(main, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.js')).flatMap(f => STAMP.exec(text(join(main, f))) ?? [])
  return { from: app, ...(said.length && { sha: said[1], tree: said[2], dirty: said[3] === 'true' || said[3] === '!0', at: said[4] }) }
}
// what needs you, once each: its version, stage and try, written before it's said, so a tab opened again or a Laki
// started again says nothing twice; a card in Laki's window whose Open is this tab
export function tellOnce(dir: string, key: string): boolean {
  const f = join(dir, 'told.json')
  const had = (t => (t ? (JSON.parse(t) as string[]) : []))(text(f))
  return !had.includes(key) && (write(f, JSON.stringify([...had, key])), true)
}
const needsYou = (dir: string, r: Run, what: string, key: string) => {
  if (!process.env.LAKI_TAB || !tty || !tellOnce(dir, `${r.version ?? r.sha.slice(0, 8)}:${key}:${r.tries}`)) return
  spawn('laki', ['notice', what, '--title', nameOf(r)], { stdio: 'ignore', detached: true }).on('error', () => {}).unref() // no laki on PATH: the tab says it anyway
}

// ---------- the tab's side
const args = process.argv.slice(2)
const dry = args.includes('--dry-run')
const tty = !!process.stdin.isTTY && !!process.stdout.isTTY
const say = (s = '') => console.log(s)
const fail = (why: string): never => (console.error(`\x1b[31m${why}\x1b[0m`), process.exit(1))
function baseOf() {
  const base = process.env.LAKI_RELEASE_DIR ?? (dry ? join(tmpdir(), 'laki-release-dry') : join(homedir(), '.laki-release'))
  mkdirSync(join(base, 'runs'), { recursive: true, mode: 0o700 })
  const s = lstatSync(base)
  if (!s.isDirectory() || s.uid !== process.getuid!()) fail(`${base} isn't a folder of yours`)
  return realpathSync(base)
}
// a draft that waits, its clone (tag, commit, builds) still here
export const waits = ({ dir, run }: { dir: string; run: Run }) => (run.status === 'drafted' || (run.job === 'publish' && run.status !== 'published')) && existsSync(join(dir, 'cloned'))
// the run under way, else the last one (which: the last of those)
export function current(base: string, which: (x: { dir: string; run: Run }) => boolean = () => true): { dir: string; run: Run } | undefined {
  const l = readLock(base)
  const all = readdirSync(join(base, 'runs')).flatMap(id => (dir => (run => (run ? [{ dir, run }] : []))(readRun(dir)))(join(base, 'runs', id)))
  all.sort((a, b) => b.run.startedAt - a.run.startedAt) // not by id: that's this Mac's clock, back an hour on a DST night
  return (alive(l) && all.find(x => x.run.id === l!.run)) || all.find(which)
}
// a real one is yours: from a terminal, never an agent's shell (Claude Code's, or no terminal at all)
function yoursOnly(what: string) {
  if (dry) return
  if (process.env.CLAUDECODE) fail(`${what} is the user's: Run ▾ › Deploy… (an agent has --dry-run)`)
  if (!tty) fail(`${what} needs your terminal: Run ▾ › Deploy… in Laki, or npm run release:laki in a terminal`)
}
async function prompt(q: string) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  rl.on('SIGINT', () => (say(), process.exit(130)))
  try {
    await sleep(50) // a line typed as the log went by, before the question was there, is no answer to it: dropped
    return (await rl.question(`\x1b[1m${q}\x1b[0m `)).trim()
  } finally {
    rl.close()
  }
}
// E83: a release starts and goes live on a strict capital Y (Latin), nothing else: ⏎ is a no here, as the question says.
// Anything else is asked again; words: answers of the question's own. No terminal: no
async function yes(q: string, ...words: string[]): Promise<string> {
  for (;;) {
    const a = tty ? await prompt(`${q} [Y/n]`) : 'n'
    if (a === 'Y' || words.includes(a)) return a
    if (a === '' || a === 'n' || a === 'N') return 'n'
    say(`A capital Y (Latin) says yes, n or ⏎ no${words.length ? `, ${words.join(' or ')} a new release` : ''}: nothing done yet.`)
  }
}
// what release.sh gets of this environment: these, and nothing of the tab's (as env -i). A dry run: a HOME of its own,
// the fake gh first on PATH, no key, token or ssh agent
const KEEP = /^(USER|LOGNAME|SHELL|LANG|LC_ALL|DOCKER_HOST|DOCKER_CONTEXT|https?_proxy|no_proxy|HTTPS?_PROXY|NO_PROXY|LAKI_SKIP_(UI|MEM|AUDIT|EVAL)|LAKI_WITH_SHEET|LAKI_TEST_(CONCURRENCY|SLOW))$/
const KEEP_REAL = /^(GH_CONFIG_DIR|XDG_CONFIG_HOME|DOCKER_CONFIG|SSH_AUTH_SOCK|GH_TOKEN|GITHUB_TOKEN|OPENROUTER_API_KEY|LAKI_SIGN_ID|APPLE_KEYCHAIN_PROFILE)$/ // the last two: who signs and notarizes, when it isn't .env that says
export function releaseEnv(env: NodeJS.ProcessEnv, dir: string, mode: Run['mode'], tmp: string): Record<string, string> {
  const off = [...yours(), ...(env.LAKI_HOME ? [real(env.LAKI_HOME)] : [])]
  const path = [...new Set((env.PATH ?? '').split(':'))].filter(p => isAbsolute(p) && !/\/node_modules\/|\/\.claude\//.test(p) && !off.some(d => under(real(p), d)))
  return {
    ...Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined && (KEEP.test(e[0]) || (mode === 'real' && KEEP_REAL.test(e[0]))))),
    HOME: mode === 'dry' ? join(dir, 'home') : homedir(),
    PATH: [...(mode === 'dry' ? [join(dir, 'bin')] : []), dirname(process.execPath), ...path].join(':'),
    TERM: 'xterm-256color',
    TMPDIR: tmp,
    LAKI_HOME: join(tmp, 'laki-home'),
    LAKI_RELEASE_RUN: dir,
    ...(env.LAKI_HOME && { LAKI_RELEASE_LIVE: env.LAKI_HOME }), // your Laki's data folder, wherever it is: isolated.ts keeps it out
    ...(mode === 'dry' && { LAKI_DRY_RUN: '1' }),
  }
}
async function launch(dir: string, run: Run) {
  const env = releaseEnv(process.env, dir, run.mode, realpathSync(mkdtempSync('/tmp/laki-rel-')))
  if (run.mode === 'dry') {
    mkdirSync(join(dir, 'bin'), { recursive: true })
    if (!existsSync(join(dir, 'bin/gh'))) writeFileSync(join(dir, 'bin/gh'), `#!/bin/sh\nexec '${process.execPath}' --experimental-strip-types --no-warnings '${join(dir, 'src/scripts/release-gh.ts')}' "$@"\n`, { mode: 0o755 })
    // Electron's downloads, copied (APFS: at once, no room taken): the run's HOME is empty
    for (const c of ['electron', 'electron-builder']) (from => existsSync(from) && !existsSync(join(dir, 'home/Library/Caches', c)) && cpSync(from, join(dir, 'home/Library/Caches', c), { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE }))(join(homedir(), 'Library/Caches', c))
    mkdirSync(join(dir, 'home'), { recursive: true })
    // docker's plugins (buildx, which builds the other CPU's image), and nothing else of its folder: no sign-in
    const [plugins, to] = [homedir(), join(dir, 'home')].map(h => join(h, '.docker/cli-plugins'))
    if (existsSync(plugins) && !existsSync(to)) mkdirSync(dirname(to), { recursive: true }), symlinkSync(plugins, to)
  }
  write(join(dir, 'next.json'), JSON.stringify(run))
  const log = openSync(join(dir, 'release.log'), 'a', 0o600)
  const w = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', self, '_work', dir], { cwd: dir, env, detached: true, stdio: ['ignore', log, log, 'ipc'] })
  closeSync(log)
  const said = await new Promise<{ held?: Lock; ok?: true }>(ok => (w.once('message', m => ok(m as { ok: true })), w.once('exit', () => ok({})), w.once('error', () => ok({}))))
  if (!said.ok) {
    rmSync(env.TMPDIR, { recursive: true, force: true })
    if (said.held) return said.held
    fail(`it didn't start: ${plain(text(join(dir, 'release.log'))).trim().split('\n').slice(-3).join('\n')}`)
  }
  w.unref()
}

// what can stop a start before anything is made: the checkout isn't main as origin has it, or its version is out
function mayStart(o: string[]) {
  const git = (...a: string[]) => sh('git', a, { cwd: here, ok: true })
  if (o.some(a => a.startsWith('--from') || a === '--any-branch') && !dry) fail("--from and --any-branch are npm run release's: a release from Laki is a new clone of origin/main, every check run")
  if (git('status', '--porcelain')) fail(`${here} has changes that aren't committed: a release is what's on ${dry ? 'its HEAD' : 'origin/main'}`)
  const sha = git('rev-parse', 'HEAD')
  if (!dry) {
    sh('git', ['fetch', '-q', 'origin', 'main'], { cwd: here })
    const main = git('rev-parse', 'refs/remotes/origin/main')
    const at = mainCheckout(here)
    if (sha !== main) fail(`This workspace is at ${sha.slice(0, 8)}, origin/main at ${main.slice(0, 8)}: a release is origin/main, nothing else. Start it in a workspace at main as origin has it (git pull --ff-only)`)
    if (git('rev-parse', '-q', '--verify', 'refs/heads/main') !== main) fail(`Your main isn't origin/main (${main.slice(0, 8)}): push or pull it first${at ? ` (${at})` : ''}`)
    if (at && sh('git', ['status', '--porcelain'], { cwd: at, ok: true })) fail(`${at} (main) has changes that aren't committed`)
  }
  const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'))
  const v = nextVersion(pkg.version, bumpOf(o))
  if (v && !dry) {
    const repo = (p => `${p.owner}/${p.repo}`)([pkg.build.publish].flat()[0])
    if (git('rev-parse', '-q', '--verify', `refs/tags/v${v}`) || sh('git', ['ls-remote', 'origin', `refs/tags/v${v}`], { cwd: here })) fail(`The tag v${v} is there already: that version was released, or a release of it stopped halfway (docs/manual-release.md › When something fails)`)
    const r = spawnSync('gh', ['release', 'view', `v${v}`, '-R', repo, '--json', 'isDraft', '-q', '.isDraft'], { encoding: 'utf8' })
    if (r.status === 0) fail(`v${v} is on ${repo} already (${r.stdout.trim() === 'true' ? 'a draft' : 'published'}): nothing made twice`)
    if (!`${r.stderr}`.includes('not found')) fail(`gh can't look at ${repo}: ${r.stderr?.trim() || r.error?.message}`) // no gh here: no stderr either
  }
  return { sha, v }
}
async function start(base: string, o: string[]): Promise<number> {
  yoursOnly('A release')
  const l = readLock(base)
  if (alive(l)) return busy(base, l!)
  const { sha, v = bumpOf(o) } = mayStart(o)
  const platforms = withPlatforms(o, v)
  say(platformsSay(platforms))
  // your Y: an agent's `laki run <ws> deploy` opens this same tab, a terminal with no CLAUDECODE
  if (!dry && (await yes(`Release ${v} from origin/main at ${sha.slice(0, 8)} to a draft? (n or ⏎: no)`)) !== 'Y') return say('Not started.'), 1
  const d = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  const id = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}-${randomBytes(2).toString('hex')}`
  const dir = join(base, 'runs', id)
  const inRepo = sh('git', ['worktree', 'list', '--porcelain'], { cwd: here, ok: true }).split('\n').flatMap(x => (x.startsWith('worktree ') ? [real(x.slice(9))] : [])).find(w => under(dir, w))
  if (inRepo) fail(`${dir} is inside the worktree ${inRepo}: a release builds outside of them`)
  mkdirSync(dir, { mode: 0o700 })
  const run: Run = { v: 1, id, mode: dry ? 'dry' : 'real', job: 'release', status: 'running', given: o, args: [...platforms, ...(dry && !o.includes('--adhoc') ? ['--adhoc'] : [])], repo: here, sha, tries: 1, tree: sh('git', ['rev-parse', `${sha}^{tree}`], { cwd: here, ok: true }), skips: withSkips(undefined), startedAt: Date.now(), updatedAt: Date.now(), stages: newStages(), storage: process.env.LAKI_STORAGE_FOLDER }
  const held = await launch(dir, run)
  if (held) return rmSync(dir, { recursive: true, force: true }), busy(base, held)
  return watch(base, dir)
}
// followed to its end; a draft then: publish it now, or later
async function watch(base: string, dir: string): Promise<number> {
  const code = await follow(base, dir)
  const run = readRun(dir)!
  return code || !tty || run.status !== 'drafted' ? code : publish(base, dir, run)
}
// a second one: refused, the running one shown
async function busy(base: string, l: Lock): Promise<number> {
  say(`\x1b[33mA release is running already, no second one is started: ${l.what}, pid ${l.pid}, since ${l.started} UTC\x1b[0m`)
  if (!l.run) return say('It runs in a terminal (npm run release): its log is there.'), 1
  if (tty) return watch(base, join(base, 'runs', l.run))
  return show(join(base, 'runs', l.run)), 1
}
const line = (r: Run) => r.stages.filter(s => s.state !== 'todo').map(s => `${MARK[s.state]} ${STAGES.find(x => x.id === s.id)!.label}${s.at ? ` ${took((s.end ?? Date.now()) - s.at)}` : ''}`).join('  ')
function show(dir: string, run = readRun(dir)!) {
  const l = readLock(dirname(dirname(dir)))
  const crashed = run.status === 'running' && !(alive(l) && l!.run === run.id)
  say(`\x1b[1m${nameOf(run)}\x1b[0m (${run.id}): ${crashed ? 'stopped without a word (its process is gone)' : run.ask ? `waits for you: ${run.ask}` : SAYS[run.status]}${run.error ? `: ${run.error}` : ''}`)
  say(line(run))
  for (const [k, v] of [['Draft', run.draft], ['Live', run.live], ['Files', run.out], ['Report', run.status === 'running' ? undefined : join(dir, 'report.md')], ['Log', join(dir, 'release.log')]]) if (v) say(`${k}: ${v}`)
  for (const x of againSays(run)) say(`\x1b[33m${x}\x1b[0m`)
  for (const x of run.left ?? []) say(`\x1b[33mLeft for you: ${x}\x1b[0m`)
  return crashed
}
// the log as it comes, a line of the stages as they change, its questions; ⌃C leaves it running
async function follow(base: string, dir: string): Promise<number> {
  const log = join(dir, 'release.log')
  let at = Math.max(0, (statSync(log, { throwIfNoEntry: false })?.size ?? 0) - 4000)
  let last = ''
  process.once('SIGINT', () => (say(`\n\x1b[33mIt goes on without this tab. Run ▾ › Deploy… shows it again; ${dry ? 'npm run release:laki -- --dry-run' : 'npm run release:laki --'} stop ends it.\x1b[0m`), process.exit(130)))
  const more = () => {
    const size = statSync(log, { throwIfNoEntry: false })?.size ?? 0
    if (size <= at) return
    const fd = openSync(log, 'r')
    const buf = Buffer.alloc(size - at)
    at += readSync(fd, buf, 0, buf.length, at)
    closeSync(fd)
    process.stdout.write(buf)
  }
  for (;;) {
    const run = readRun(dir)
    if (!run) fail(`${dir} has no run.json`)
    more()
    const now = JSON.stringify(run!.stages.map(s => s.state))
    if (now !== last) say(`\x1b[36m[${nameOf(run!)}] ${line(run!)}\x1b[0m`)
    last = now
    const l = readLock(base)
    if (run!.status !== 'running' || !(alive(l) && l!.run === run!.id)) {
      await sleep(200)
      if (JSON.stringify(readRun(dir)?.status) !== JSON.stringify(run!.status)) continue // it ended between the two looks
      more()
      say()
      show(dir)
      if (run!.status === 'drafted' || run!.status === 'failed') needsYou(dir, readRun(dir)!, run!.status === 'drafted' ? 'The draft is up: read it and publish it' : `It failed: ${run!.error}. Go on from there, or start again`, run!.status === 'drafted' ? 'publish' : (run!.stages.find(s => s.state === 'fail')?.id ?? 'failed'))
      return ['built', 'drafted', 'published'].includes(run!.status) ? 0 : 1
    }
    if (run!.ask && existsSync(join(dir, 'ask'))) { // a run of 0.114 or older: its release.sh asked about the contact sheet (E113)
      needsYou(dir, run!, run!.ask, run!.stages.find(s => s.state === 'run')?.id ?? 'ask')
      if (tty) write(join(dir, 'answer'), (await prompt(`${run!.ask} [y/N]`)).toLowerCase())
      else say(`It waits for you: ${run!.ask} (${again(run!)} answer y)`)
      while (existsSync(join(dir, 'ask')) && alive(readLock(base))) await sleep(200)
    }
    await sleep(300)
  }
}
async function resume(base: string, dir: string, run: Run): Promise<number> {
  yoursOnly('Going on with a release')
  const l = readLock(base) // this tab may have asked for an hour: another one went on with it meanwhile
  if (alive(l)) return busy(base, l!)
  if (readRun(dir)?.updatedAt !== run.updatedAt) return say('It went on from another tab meanwhile:'), show(dir), 1
  run.job === 'release' && run.tries++
  run.skips = withSkips(run.skips) // this try's too: release.sh gets them from this environment
  const held = await launch(dir, run)
  return held ? busy(base, held) : watch(base, dir)
}
// live: your capital Y (yes()). It can run again after it stopped halfway (release.sh publish goes on)
async function publish(base: string, dir: string, run: Run): Promise<number> {
  yoursOnly('Publishing')
  if (run.status === 'published') return say(`${nameOf(run)} is published already: ${run.live}`), 0
  if (!run.version || !(run.status === 'drafted' || run.job === 'publish')) fail(`${nameOf(run)} is ${SAYS[run.status]}: there's no draft to publish`)
  say(`Publishing ${run.version}${dry ? ' (a dry run: folders on this Mac)' : ''} pushes the tag v${run.version}, makes the draft live for everyone, updates the Homebrew tap, and pushes the release commit to main.\nDraft: ${run.draft}`)
  const given = dry && args.find(a => a.startsWith('--confirm='))?.slice(10)
  if (given && given !== 'Y') fail(`--confirm=${given}: it takes a capital Y now, not the version`)
  const said = given || (await yes(`Publish ${run.version}? (n or ⏎ leaves it a draft; fresh: a new release, for a draft you deleted)`, 'fresh', 'new'))
  if (said === 'fresh' || said === 'new') return start(base, own(run))
  if (said !== 'Y') return say('Left as a draft.'), tty && !given ? 0 : 1 // ⏎: as you wanted
  return resume(base, dir, { ...run, job: 'publish' })
}
const own = (r: Run) => (r.given ?? r.args).filter(x => x !== '--adhoc' || !dry) // its options as they were given
async function next(base: string, o: string[]): Promise<number> {
  const l = readLock(base)
  if (alive(l)) return busy(base, l!)
  const last = current(base)
  // the last one goes on, or is published, with no options or its very own (a Deploy script that has some); others: a new one
  if (!last || (o.length && o.filter(x => x !== '--adhoc' || !dry).join(' ') !== own(last.run).join(' ')) || last.run.status === 'published' || last.run.status === 'built') return start(base, o)
  const { dir, run } = last
  show(dir)
  if (run.status === 'drafted' || run.job === 'publish') return publish(base, dir, run)
  if (!tty) return say(`Go on with it: ${again(run)} resume. From the start: ${again(run)} fresh`), 1
  const a = await prompt('⏎ goes on from where it stopped, n starts a new one, q leaves it:')
  return a === '' || a === 'r' ? resume(base, dir, run) : a === 'n' ? start(base, own(run)) : 1
}
const VERBS = ['state', 'status', 'follow', 'resume', 'fresh', 'publish', 'answer', 'stop']
async function main() {
  if (args[0] === '_work') return work(args[1])
  if (args.includes('--help') || args.includes('-h')) return say(readFileSync(self, 'utf8').split('\n').slice(0, 9).map(l => l.replace(/^\/\/ ?/, '')).join('\n'))
  const base = baseOf()
  if (args[0] === '_skip') return say(withPlatforms(args.slice(1), nextVersion(JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')).version, bumpOf(args.slice(1))) ?? '').find(a => a.startsWith('--skip='))?.slice(7) ?? '') // release.sh's: the platforms it leaves out
  if (args[0] === '_lock') { // a terminal's npm run release (release.sh): its shell's pid; gone with it, the lock is nobody's
    const held = await takeLock(base, { pid: Number(args[1]), what: 'npm run release in a terminal' })
    if (held) fail(`A release is running already, no second one is started: ${held.what}, pid ${held.pid}, since ${held.started} UTC`)
    // one from Laki whose worker died while its release.sh went on: that ends first (its clone stays, to go on with)
    for (const id of readdirSync(join(base, 'runs'))) {
      const run = readRun(join(base, 'runs', id))
      if (run?.status === 'running') await endLeftovers(join(base, 'runs', id), run.pid)
    }
    return
  }
  if (!dry && process.env.npm_config_dry_run === 'true') fail('npm took that --dry-run for itself, and this would be a real one. A dry run: npm run release:laki -- --dry-run')
  const rest = args.filter(a => a !== '--dry-run' && a !== '--json' && !a.startsWith('--confirm='))
  const verb = VERBS.includes(rest[0]) ? rest.shift()! : ''
  const code = await (async () => {
    if (!verb) return next(base, rest)
    if (verb === 'fresh') return start(base, rest)
    if (verb === 'state') return (f => (say(args.includes('--json') ? JSON.stringify({ ...releaseState(f), ...f }) : stateText(f)), 0))(await factsNow(base))
    const c = (verb === 'publish' && current(base, waits)) || current(base) // a later run, failed or out already, doesn't hide a draft
    if (!c) return say('No release from Laki yet.'), 1
    const { dir, run } = c
    const l = readLock(base)
    const on = alive(l) && l!.run === run.id
    if (verb === 'status') return args.includes('--json') ? (say(JSON.stringify({ ...run, crashed: run.status === 'running' && !on, dir })), 0) : (show(dir), 0)
    if (verb === 'follow') return watch(base, dir)
    if (verb === 'publish') return on ? busy(base, l!) : publish(base, dir, run)
    if (verb === 'answer') return run.ask && on ? (yoursOnly('The answer'), write(join(dir, 'answer'), rest[0] ?? 'n'), 0) : (say('It asks nothing now.'), 1)
    if (verb === 'stop') {
      if (!on && run.status !== 'running') return say('No release from Laki is running.'), 1
      yoursOnly('Stopping it')
      if (!on) return await endLeftovers(dir, run.pid), show(dir), 0 // its worker died: release.sh may go on without it, to a draft
      process.kill(-l!.pid, 'SIGTERM')
      for (let i = 0; i < 150 && alive(l); i++) await sleep(200)
      return alive(l) ? (say(`It's still ending (pid ${l!.pid}).`), 1) : (show(dir), 0)
    }
    if (on) return busy(base, l!)
    if (run.status !== 'running' && run.status !== 'failed' && run.status !== 'stopped') return say(`${nameOf(run)} is ${SAYS[run.status]}: nothing to go on with.`), 1
    return run.job === 'publish' ? publish(base, dir, run) : resume(base, dir, run)
  })()
  process.exit(code)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main().catch(e => fail((e as Error).message))
