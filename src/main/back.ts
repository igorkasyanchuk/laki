// #G1: Go back (Settings › General › Updates): the version before an update, kept by keepNow as its download finishes
// (an APFS clone, else ditto, to userData/previous.noindex/Laki.app: shared/update.ts copyApp; one only, under 1 GB free
// none) and installing waits for it 20 seconds at most (keepWait: a copy not done by then is stopped, none kept, said in
// app.log). goBack checks it (shared/update.ts backRefused:
// its Info.plist's version, codesign --verify --deep --strict, the same Developer ID's Team ID as this copy), swaps it
// in for this bundle (Laki's daemon stopped first, keep: its terminals go on) and relaunches; the old bundle goes once
// nothing runs from it (backTidy); the version it leaves is skipped (update.json's pass: Offer it again undoes it).
// The packaged Mac app only. Checked by hand on a packaged app (scripts/pack-smoke.sh's build, docs/release.md)
import { app } from 'electron'
import { type ChildProcess, execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statfsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { daemonInfo, dataDir, logLine, pidRunning, rpc, stopBackMark, stopDaemon } from '../shared/conn.ts'
import { backRefused, backSteps, copyApp, goneFree, type Kept, keepWhy, keptSwap, STATE_V } from '../shared/update.ts'

const mac = process.platform === 'darwin'
const bundle = () => join(app.getPath('exe'), '..', '..', '..') // Laki.app/Contents/MacOS/Laki
const folder = () => join(app.getPath('userData'), 'previous.noindex') // .noindex: Spotlight leaves it out (no second Laki to open by mistake, from another path)
const keptApp = () => join(folder(), 'Laki.app')
const keptFile = () => join(folder(), 'previous.json')
const sh = (cmd: string, args: string[]) => new Promise<{ ok: boolean; err: string }>(r => execFile(cmd, args, { timeout: 120_000 }, (e, _o, err) => r({ ok: !e, err: String(err) })))
export const kept = (): Kept | undefined => {
  try {
    const k = JSON.parse(readFileSync(keptFile(), 'utf8'))
    return typeof k?.version === 'string' ? k : undefined
  } catch {
    return undefined
  }
}
const plistOf = (p: string) => {
  try {
    return /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]*)<\/string>/.exec(readFileSync(join(p, 'Contents', 'Info.plist'), 'utf8'))?.[1]
  } catch {
    return undefined
  }
}
// a Developer ID signature's Team ID (none: ad-hoc, unsigned)
const teamOf = async (p: string) => (r => (/Authority=Developer ID Application:/.test(r.err) ? /TeamIdentifier=(\w+)/.exec(r.err)?.[1] : undefined))(await sh('/usr/bin/codesign', ['-dv', '--verbose=2', p]))
// why the copy at p may not replace this one (undefined: it may)
export async function refused(p = keptApp(), k = kept()): Promise<string | undefined> {
  const base = { mac, packaged: app.isPackaged, version: app.getVersion(), kept: k, plist: plistOf(p) }
  const early = backRefused({ ...base, verified: true, team: '-', ownTeam: '-' }) // the cheap ones, before codesign
  if (early) return early
  const [v, team, ownTeam] = await Promise.all([sh('/usr/bin/codesign', ['--verify', '--deep', '--strict', p]), teamOf(p), teamOf(bundle())])
  return backRefused({ ...base, verified: v.ok, team, ownTeam })
}

let copying: Promise<void> | undefined
let child: ChildProcess | undefined
let stopped = false
const step = (cmd: string, args: string[]) => new Promise<boolean>(r => (child = execFile(cmd, args, { timeout: 600_000 }, e => ((child = undefined), r(!e)))))
export function keepNow(): Promise<void> {
  if (copying) return copying
  let free = 0
  try {
    const s = statfsSync(app.getPath('userData'))
    free = s.bavail * s.bsize
  } catch {}
  const why = keepWhy({ mac, packaged: app.isPackaged, free })
  if (why) return Promise.resolve()
  const next = join(folder(), 'next')
  stopped = false
  copying = (async () => {
    try {
      rmSync(next, { recursive: true, force: true })
      mkdirSync(next, { recursive: true })
    } catch {
      return
    }
    const to = join(next, 'Laki.app')
    try {
      if (await copyApp(bundle(), to, step, () => rmSync(to, { recursive: true, force: true }), () => stopped))
        keptSwap({ rm: f => rmSync(f, { recursive: true, force: true }), move: renameSync, write: (f, t) => writeFileSync(f, t) }, { record: keptFile(), app: keptApp(), next: to }, { version: app.getVersion(), stateV: STATE_V })
    } catch {}
    rmSync(next, { recursive: true, force: true })
  })()
  return copying
}
// installing: the copy's end, ms at most; one still going is stopped (its half copy removed), said in app.log
export async function keepWait(ms = 20_000) {
  if (!copying) return
  let late = false
  await Promise.race([copying, new Promise(r => setTimeout(() => r((late = true)), ms))])
  if (late && child) {
    stopped = true
    child.kill()
    logLine(join(dataDir(), 'app.log'), `Go back: this version's copy wasn't done in ${ms / 1000} s; stopped, so none is kept for Go back`)
  }
  await copying
}

// the swap: the kept copy beside this bundle (moved: the same disk; else copied), checked there, then in this one's
// place; this one removed once the new app is starting. Refused or failed: everything as it was
export async function goBack(skip: (version: string) => void): Promise<string | undefined> {
  const k = kept()
  const b = bundle()
  const back = `${b}.back`
  const gone = `${b}.gone`
  const first = await refused(keptApp(), k) // before anything moves
  if (first) return first
  let copied = false // another disk: a copy beside it, the kept one left where it was
  try {
    rmSync(back, { recursive: true, force: true })
    rmSync(gone, { recursive: true, force: true })
    try {
      renameSync(keptApp(), back)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e
      if (!(await copyApp(keptApp(), back, async (cmd, args) => (await sh(cmd, args)).ok, () => rmSync(back, { recursive: true, force: true })))) throw new Error("couldn't copy it beside this one")
      copied = true
    }
  } catch (e) {
    return `Couldn't go back: ${(e as Error).message}`
  }
  const put = () => (copied ? rmSync(back, { recursive: true, force: true }) : existsSync(back) && !existsSync(keptApp()) && renameSync(back, keptApp())) // as it was
  const again = await refused(back, k) // where it runs from: nothing swapped it meanwhile
  if (again) return (put(), again)
  return backSteps({
    stop: stopForBack,
    undo: put,
    swap: () => {
      try {
        renameSync(b, gone)
        renameSync(back, b)
      } catch (e) {
        if (!existsSync(b) && existsSync(gone)) renameSync(gone, b)
        put()
        return `Couldn't go back: ${(e as Error).message}`
      }
      rmSync(keptFile(), { force: true })
      if (copied) rmSync(keptApp(), { recursive: true, force: true }) // in use now: no copy of it kept
      skip(app.getVersion())
    },
    note: () => writeFileSync(goneFile(), JSON.stringify({ gone })),
    relaunch: () => (app.relaunch(), app.exit(0)),
  })
}
// the daemon stopped as an update's restart stops it (keep: the pty host's terminals go on), else as the Restart button
// does (SIGTERM). back (R257): the data you picked goes in as it stops; a swap that fails after has the next daemon put
// today's back (daemon/beforeUpdate.ts backUndo). True once its pid is gone (none running: true)
export async function stopForBack() {
  const pid = daemonInfo()?.pid
  if (!pid || !pidRunning(pid)) return true
  const asked = await rpc('shutdown', { keep: true, back: true }, 10000).then(() => true, () => false)
  for (let i = 0; asked && i < 40 && pidRunning(pid); i++) await new Promise(r => setTimeout(r, 250))
  if (pidRunning(pid)) {
    try {
      stopBackMark(pid) // R384: a signal can't say it's Go back's
    } catch {} // a full disk: it stops all the same, today's data stays
    await stopDaemon(pid)
  }
  return !pidRunning(pid)
}
// the relaunched app, once its own daemon runs (index.ts): the bundle Go back left, removed when nothing runs from it
const goneFile = () => join(app.getPath('userData'), 'back-gone.json')
export function backTidy() {
  let gone: unknown
  try {
    gone = JSON.parse(readFileSync(goneFile(), 'utf8'))?.gone
  } catch {
    return
  }
  if (typeof gone !== 'string' || gone !== `${bundle()}.gone`) return void rmSync(goneFile(), { force: true }) // only this bundle's own
  execFile('/bin/ps', ['-axo', 'command='], { maxBuffer: 16 << 20 }, (e, out) => {
    if (e || !goneFree(gone, String(out))) return // a process still runs from it: the next launch
    rmSync(gone, { recursive: true, force: true })
    rmSync(goneFile(), { force: true })
  })
}
