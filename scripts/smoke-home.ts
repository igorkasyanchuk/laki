// pack-smoke.sh's own folder (macOS). claim, before a run: one killed halfway (kill -9, a crash) leaves its window, daemon
// and pty host running in the folder the next one empties, the old daemon still writing its state there: they are ended
// first; a smoke test still at it there: said, and nothing touched. end, after a run: whatever is still up
//   node --experimental-strip-types scripts/smoke-home.ts claim|end <folder>
// Only that folder's: a window on its userdata, a daemon or a pty host of a packaged Laki with a file in it open and none
// of your Laki's (isolated.ts). ponytail: a daemon whose folder is already deleted isn't found (lsof has no path for it)
import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundleOf, files, out, type Proc, procs, real, root, trespass, under, yours } from './isolated.ts'

const HOST = /\/Laki\.app\/Contents\/Resources\/app\/out\/main\/(?:daemon|ptyhost)\.js(?: |$)/
// the processes among all that a smoke test in home (each way it's written) left; open: their open files; off: your Laki's folders
export const leftIn = (home: string[], all: Proc[], open: { pid: number; path: string }[], off: string[]) =>
  all.filter(p => {
    const app = bundleOf(p.cmd)
    if (!app) return false
    if (home.some(h => `${p.cmd} `.includes(` --user-data-dir=${h}/userdata `))) return true
    const its = open.filter(f => f.pid === p.pid)
    return HOST.test(p.cmd) && its.some(f => home.some(h => under(f.path, h))) && !trespass(its, off, [root, real(app)]).length // its own program's files, in a worktree of yours too
  })
// the smoke test at work in home, by the pid it wrote there: that pid may be another program's by now
export const busy = (home: string, all: Proc[], me: number) => {
  const pid = existsSync(join(home, 'smoke.pid')) ? Number(readFileSync(join(home, 'smoke.pid'), 'utf8')) : 0
  return all.find(p => p.pid === pid && pid !== me && /\bpack-smoke\.sh\b/.test(p.cmd))
}

// not the folder it runs in: that's its starter's, and a Laki of yours with a data folder of its own may be started in here
function left(home: string) {
  const all = procs()
  const pids = all.filter(p => HOST.test(p.cmd)).map(p => p.pid)
  return leftIn([home, real(home)], all, pids.length ? files(out('/usr/sbin/lsof', ['-nP', '-a', '-p', pids.join(','), '-d', '^cwd', '-Fpn'])) : [], yours())
}
const signal = (l: Proc[], sig: NodeJS.Signals) => {
  for (const p of l)
    try {
      process.kill(p.pid, sig)
    } catch {} // gone meanwhile
}
// asked, then made to 10 s on (a daemon busy under Rosetta takes a signal late); looked up again each time: never a pid that's another's now
export async function endLeft(home: string, ms = 10_000) {
  const was = left(home)
  signal(was, 'SIGTERM')
  let now = was
  await new Promise(r => setTimeout(r, 1000))
  signal((now = left(home)), 'SIGTERM') // R176: a pty host with terminals takes the second one
  for (const till = Date.now() + ms; now.length && Date.now() < till; now = left(home)) await new Promise(r => setTimeout(r, 250))
  signal(now, 'SIGKILL')
  for (let i = 0; now.length && i < 20; i++, now = left(home)) await new Promise(r => setTimeout(r, 250))
  if (now.length) throw new Error(`still running in ${home} after SIGKILL: ${now.map(p => p.pid).join(', ')}`)
  return was
}

async function main() {
  const [what, dir] = process.argv.slice(2)
  if (!dir || !['claim', 'end'].includes(what)) throw new Error('smoke-home.ts claim|end <folder>')
  const home = real(dir)
  // pack-smoke.sh empties it: a folder in the temp folder only, never that one itself, nor one it's in (a run from Laki has its TMPDIR in /tmp)
  const temps = [tmpdir(), '/tmp'].map(real)
  if (temps.some(t => under(t, home)) || !temps.some(t => under(home, t))) throw new Error(`${home} isn't in the temp folder: a smoke test empties its folder`)
  const by = what === 'claim' && busy(home, procs(), process.ppid)
  if (by) throw new Error(`another smoke test runs in ${home} (pid ${by.pid}): wait for it, or give this one a folder of its own`)
  const was = await endLeft(home)
  if (was.length && what === 'claim') console.log(`ended what a smoke test that never finished left running in ${home}: ${was.map(p => `${p.pid} ${/(daemon|ptyhost)\.js/.exec(p.cmd)?.[1] ?? 'window'}`).join(', ')}`)
}
if (process.argv[1] && real(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => (console.error((e as Error).message), process.exit(1)))
