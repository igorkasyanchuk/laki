// F280: a lock file git left behind (a command killed halfway: sleep, no memory, a restart), which then fails every Ship,
// Update and commit in that workspace. lockLook: whether it's left over: a minute old at least, and no git at work in that
// repository. gitUnlock takes it away, on your click alone (gates.ts: never an agent's), looked at again first; never one
// a live git holds, a link, or a file that isn't in the workspace's own git folder. Local workspaces only.
// ponytail: git's own processes, by name; a tool that writes .git itself (libgit2) and hangs isn't seen, so the minute
import { existsSync, lstatSync, readFileSync, readlinkSync, realpathSync, statSync, unlinkSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { type GitLock, lockIn } from '../shared/gitLocked.ts'
import { run } from './toolStop.ts'

const YOUNG = 60_000
const real = (p: string) => {
  try {
    return realpathSync(p)
  } catch {
    return p
  }
}
const within = (p: string, d: string) => p === d || p.startsWith(d + sep)
// a folder's git folder and its repository's (a worktree's are two), as .git says; none: undefined
export function gitDirs(at: string): { own: string; common: string } | undefined {
  for (let d = at; ; d = dirname(d)) {
    const g = join(d, '.git')
    if (existsSync(g)) {
      try {
        if (statSync(g).isDirectory()) return { own: real(g), common: real(g) }
        const to = /^gitdir: (.+)$/m.exec(readFileSync(g, 'utf8'))![1].trim()
        const own = real(isAbsolute(to) ? to : resolve(d, to))
        const c = join(own, 'commondir')
        return { own, common: existsSync(c) ? real(resolve(own, readFileSync(c, 'utf8').trim())) : own }
      } catch {
        return undefined
      }
    }
    if (dirname(d) === d) return undefined
  }
}
// Git 2.47's merge reports only the index write failure. Name the lock only if this worktree has it.
export function mergeError(said: string, at: string) {
  if (said !== 'fatal: Unable to write index.') return said
  const dirs = gitDirs(at)
  if (!dirs) return said
  const detail = `${said} Unable to create '${join(dirs.own, 'index.lock')}': File exists`
  return lockOf(detail, at) ? detail : said
}
// the lock git named, when it's a file of its own (no link) in this workspace's git folder or its repository's
export function lockOf(said: string, at: string): string | undefined {
  const p = lockIn(said)
  const dirs = gitDirs(at)
  if (!p || !dirs) return undefined
  const full = join(real(dirname(isAbsolute(p) ? p : resolve(at, p))), basename(p))
  if (!within(full, dirs.own) && !within(full, dirs.common)) return undefined
  try {
    return lstatSync(full).isFile() ? full : undefined
  } catch {
    return undefined // gone meanwhile
  }
}
type Proc = { pid: number; cmd: string; cwd?: string }
const alive = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM' // another user's
  }
}
// every git at work on this Mac, and where; its own daemons (fsmonitor, credentials) hold no lock. By its process's own name
// (ucomm), not the command's first word: a path may have a space (GitHub Desktop.app/…/git)
async function gits(): Promise<Proc[]> {
  // A zombie still answers kill(pid, 0) but has released its files and cwd.
  const { stdout } = await run('ps', ['-axo', 'pid=,stat=,ucomm=,command='], { timeout: 10_000, maxBuffer: 32 << 20 })
  const l = stdout.split('\n').flatMap(x => (m => (m && !/fsmonitor--daemon|credential-cache--daemon/.test(m[2]) ? [{ pid: Number(m[1]), cmd: m[2] }] : []))(/^\s*(\d+)\s+(?!Z)\S+\s+git(?:-\S*)?\s+(.+)$/.exec(x)))
  if (!l.length) return l
  if (process.platform === 'linux') return l.map(p => ({ ...p, cwd: ((): string | undefined => { try { return readlinkSync(`/proc/${p.pid}/cwd`) } catch { return undefined } })() }))
  const out = await run('lsof', ['-a', '-d', 'cwd', '-Fpn', '-p', l.map(p => p.pid).join(',')], { timeout: 10_000 }).then(r => r.stdout, (e: { stdout?: string }) => e.stdout ?? '') // one that ended meanwhile: exit 1, the rest printed
  const cwds = new Map<number, string>()
  let pid = 0
  for (const x of out.split('\n')) x[0] === 'p' ? (pid = Number(x.slice(1))) : x[0] === 'n' && cwds.set(pid, x.slice(1))
  return l.map(p => ({ ...p, cwd: cwds.get(p.pid) }))
}
// may a git whose folders these are hold it? One in its own folder (its index; a submodule's is its own, under modules/), or
// one its repository's worktrees share (packed-refs, a branch's); never another worktree's or submodule's
const holds = (d: { own: string; common: string }, path: string) => [d.own, d.common].some(g => within(path, g) && !/^(worktrees|modules)\//.test(path.slice(g.length + 1)))
export async function lockLook(path: string, at: string): Promise<GitLock> {
  const dirs = gitDirs(at)!
  const its = (p: Proc) => {
    if (!p.cwd) return alive(p.pid) // where it works can't be told (lsof failed, another user's): it may be this one's
    const d = gitDirs(p.cwd)
    return (!!d && holds(d, path)) || within(real(p.cwd), dirs.common) || [real(at), dirname(path)].some(x => p.cmd.includes(x))
  }
  const holder = (await gits()).find(its) // couldn't look (ps failed): throws, so it's never called left over
  const made = lstatSync(path).mtimeMs
  return { path, at: made, stale: !holder && Date.now() - made >= YOUNG, ...(holder && { holder: { pid: holder.pid, cmd: holder.cmd.slice(0, 200) } }) }
}
export async function lockRemove(said: string, at: string): Promise<string> {
  const path = lockOf(said, at)
  if (!path) throw new Error('that lock is gone, or not one of this workspace’s: try again')
  const l = await lockLook(path, at)
  if (l.holder) throw new Error(`git is at work (${l.holder.cmd.slice(0, 80)}, pid ${l.holder.pid}): its lock stays`)
  if (!l.stale) throw new Error('that lock is under a minute old: git may be at work, wait a moment')
  if (lockOf(said, at) !== path) throw new Error('that lock is gone: try again')
  unlinkSync(path)
  return path
}
