// A release run from Laki builds and tries Lakis of its own beside the one you work in (docs/dev/release-from-laki.md).
// This says, before each smoke test, that they stay apart, and fails the release when they don't: the run's folders as
// they resolve (its checkout, TMPDIR, its LAKI_HOME, which must be empty, the app about to be tried), none of them in a
// data folder of yours or in a Laki that runs now, no variable of a Laki tab left, and no process of the run (its process group) with a file
// of those open. pack-smoke.sh's --running: the same of the processes of an app it has started, its daemon and pty host
//   node --experimental-strip-types scripts/isolated.ts <what> [--app=<Laki.app>] [--home=<its folder>]
//   node --experimental-strip-types scripts/isolated.ts --running=<Laki.app> [--but=<pids that ran from it before>]
// macOS (lsof, ps); it only reads. ponytail: files open at that moment, not every one opened and closed since: fs_usage
// sees those, as root only
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, realpathSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TAB_ENV } from '../src/shared/env.ts'

export const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)))
// a path as it resolves, one not made yet by the folder that's there
export const real = (p: string): string => (existsSync(p) ? realpathSync(p) : dirname(p) === p ? p : join(real(dirname(p)), basename(p)))
export const under = (p: string, dir: string) => p === dir || p.startsWith(`${dir}/`)
// what a program says, whatever its code; one that didn't run at all (a Mac out of processes) throws: never read as nothing open, nobody there
export function out(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 << 20 })
  if (r.error) throw r.error
  return r.stdout
}

// your Laki's: its data folders (the account's home, whatever HOME says; the one a release was started from, elsewhere
// too: release-run.ts' LAKI_RELEASE_LIVE), the window's, the installed app
export const yours = () => [...['.laki', '.laki-electron', 'Library/Application Support/Laki'].map(d => join(userInfo().homedir, d)), '/Applications/Laki.app', ...(process.env.LAKI_RELEASE_LIVE ? [process.env.LAKI_RELEASE_LIVE] : [])].map(real)

export type Proc = { pid: number; group: number; cmd: string }
export const procs = (): Proc[] => out('/bin/ps', ['-axo', 'pid=,pgid=,command=']).split('\n').flatMap(l => (m => (m ? [{ pid: Number(m[1]), group: Number(m[2]), cmd: m[3] }] : []))(/^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)))
// the Laki.app each process runs from
export const bundleOf = (cmd: string) => /^(\/.*?\/Laki\.app)\/Contents\//.exec(cmd)?.[1]
// the Lakis running now, by their app: none of this checkout's
export const live = (all = procs()) => {
  const by = new Map<string, number[]>()
  for (const p of all) (b => b && !under(real(b), root) && by.set(real(b), [...(by.get(real(b)) ?? []), p.pid]))(bundleOf(p.cmd))
  return by
}
// lsof -Fpn's lines: each file by its process
export function files(text: string) {
  const l: { pid: number; path: string }[] = []
  let pid = 0
  for (const line of text.split('\n')) {
    if (line[0] === 'p') pid = Number(line.slice(1))
    else if (line.startsWith('n/')) l.push({ pid, path: line.slice(1) })
  }
  return l
}
// the open files among them that are yours: in one of off, unless in keep (this checkout, itself in a worktree of yours when it's tried by hand)
export const trespass = (open: { pid: number; path: string }[], off: string[], keep: string[] = []) => open.filter(f => off.some(d => under(f.path, d)) && !keep.some(d => under(f.path, d)))

function main() {
  const args = process.argv.slice(2)
  const opt = (k: string) => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3)
  const running = opt('running')
  const all = procs()
  const lakis = live(all)
  if (running) lakis.delete(real(running)) // a build elsewhere (a dmg you opened) is what's tried, not a Laki to keep out
  const off = [...yours(), ...lakis.keys()]
  const bad: string[] = []
  const say = (k: string, v: string) => console.log(`    ${k.padEnd(10)} ${v}`)
  console.log(`--- apart from your Laki: ${running ? 'what it started' : args.find(a => !a.startsWith('--')) ?? ''}`)
  let pids: number[]
  if (running) {
    const but = [process.pid, ...(opt('but') ?? '').split(',').map(Number)] // yours, when it's the very app you work in
    pids = all.filter(p => under(p.cmd, `${running}/Contents`) || p.cmd.includes(`${running}/Contents/`)).map(p => p.pid).filter(p => !but.includes(p))
    if (!pids.length) bad.push(`nothing runs from ${running}`)
    say('app', real(running))
  } else {
    const data = process.env.LAKI_HOME
    const paths = { checkout: root, temp: tmpdir(), LAKI_HOME: data ?? '', app: opt('app') ?? '', 'its folder': opt('home') ?? '' }
    for (const [k, p] of Object.entries(paths)) {
      if (!p) continue
      say(k, `${real(p)}${k === 'LAKI_HOME' ? (existsSync(p) && readdirSync(p).length ? ' (NOT empty)' : ' (empty)') : ''}`)
      const o = off.find(d => under(real(p), d) || under(d, real(p)))
      if (o) bad.push(`${k} ${real(p)} meets ${o}`)
    }
    if (!data) bad.push('LAKI_HOME is unset: the real one would be used')
    else if (existsSync(data) && readdirSync(data).length) bad.push(`LAKI_HOME ${data} isn't empty`)
    const left = Object.keys(process.env).filter(k => TAB_ENV.test(k))
    if (left.length) bad.push(`a Laki tab's variables are set: ${left.join(', ')}`)
    const group = all.find(p => p.pid === process.pid)?.group
    pids = all.filter(p => p.group === group && p.pid !== process.pid).map(p => p.pid)
  }
  say('kept out', [...new Set(yours())].join(', '))
  for (const [app, p] of lakis) say('runs now', `${app} (${p.length} processes, left as they are)`)
  const open = pids.length ? files(out('/usr/sbin/lsof', ['-nP', '-p', pids.join(','), '-Fpn'])) : []
  const there = trespass(open, off, running ? [root, real(running)] : [root]) // its own files, in /Applications or a worktree too
  if (pids.length && !open.length) bad.push('lsof listed no open file: nothing checked')
  say('open files', `${open.length} in ${pids.length} processes, ${there.length} of them yours`)
  for (const f of there.slice(0, 10)) bad.push(`process ${f.pid} has ${f.path} open`)
  for (const b of bad) console.error(`    NOT APART: ${b}`)
  process.exit(bad.length ? 1 : 0)
}
if (process.argv[1] && real(process.argv[1]) === fileURLToPath(import.meta.url)) main() // as it resolves: through a link in its path too, or it would pass with nothing checked
