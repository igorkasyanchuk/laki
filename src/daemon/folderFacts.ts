// R363: a project's folder on a disk that stopped answering (a network share gone, a stuck mount) never holds the
// daemon's one thread. A folder on the disk of Laki's own data is read as the view is built: it answers as long as Laki's
// files do. Any other (far) is asked first, off the thread: folderAsk opens it and each file its facts come from
// (touch) with fs/promises, and only when all of that came back within LIMIT are they read (read: core's), into the same
// caches. Until then, and while it's silent, the view and what Laki does by itself go on with what was last read
// (mayRead). No answer: slow since then, asked again every AGAIN. An ask that hangs keeps one of libuv's four threads, so never a
// second one for a folder, and HUNG folders at most.
// ponytail: the facts' own read is still on the thread, right after every file of it answered: a disk that dies between
// the two holds it. A worker of its own if that ever happens
import { readFileSync, statSync } from 'node:fs'
import { open, readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, sep } from 'node:path'
import { dir, inRig } from './dir.ts'
import { freshDrop } from './viewFacts.ts'

const LIMIT = 1000
const AGAIN = 30_000
const HUNG = 2
const FILES = ['.laki.json', '.gitmodules', join('.git', 'config'), join('.laki', 'memory.md'), join('.laki', 'notes.md')]
type Folder = { far?: boolean /* unset: not asked yet */; at: number /* last read */; slow?: number /* since */; next: number; asking?: Promise<boolean>; hung?: true }
const folders = new Map<string, Folder>()
let reading: string | undefined
let hung = 0
const atHome = (path: string) => path.startsWith(homedir() + sep)
const of = (path: string) => folders.get(path) ?? (f => (folders.set(path, f), f))({ at: 0, next: 0 } as Folder)
// the rig's stuck disk: <data>/test-slow-folder names it; an ask never comes back while it does
const stuck = (path: string) => {
  try {
    return inRig() && readFileSync(join(dir, 'test-slow-folder'), 'utf8').split('\n').includes(path)
  } catch {
    return false
  }
}

// may the thread read it now: a near one, one being read after it answered, one never asked (a project just added); not
// while its first ask is out
export function mayRead(path: string) {
  const f = folders.get(path)
  const may = !f || f.far === false || reading === path
  if (may && reading !== path /* it has just answered: the limit said above */ && stuck(path)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000) // the rig's: what a read there costs
  return may
}
export const folderSlow = (path: string) => folders.get(path)?.slow
// Laki wrote one of its facts, or you ask again: read anew. A far one's stand till it's asked, at the next look: dropped,
// the view would say it has none
export const factsOld = (path: string) => void (f => (f && f.far !== false ? (f.at = 0) : freshDrop(`${path}|`)))(folders.get(path))
// a git there would hang the thread as it starts (its child changes folder before it runs): refused instead
export function folderStuck(path: string) {
  for (const [p, f] of folders) if (f.slow && (path === p || path.startsWith(p + sep))) throw new Error(slowSays(p, f.slow))
}
const slowSays = (path: string, since: number) => `${path} isn't answering (since ${new Date(since).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}): its disk may be offline. Laki asks again every ${AGAIN / 1000} s`

// its device; a file that isn't there is an answer, one that fails otherwise isn't
async function touch(path: string): Promise<number | undefined> {
  while (stuck(path)) await new Promise(r => setTimeout(r, 200))
  const none = (e: NodeJS.ErrnoException) => {
    if (!['ENOENT', 'ENOTDIR', 'EISDIR', 'EACCES', 'EPERM'].includes(e.code ?? '')) throw e
    return undefined
  }
  const dev = await stat(path).then(s => s.dev, none)
  if (dev === undefined || dev === homeDev()) return dev
  await open(path, 'r').then(d => d.close(), none) // an open asks the server, where a stat may be a kept answer
  for (const f of FILES) await readFile(join(path, f)).catch(none)
  await readdir(join(path, '.laki', 'prompts')).catch(none)
  return dev
}
let home: number | undefined
const homeDev = () => (inRig() && process.env.LAKI_TEST_FAR ? -1 /* the rig's: every folder a far one */ : (home ??= statSync(dir, { throwIfNoEntry: false })?.dev))

// asks it and reads its facts (read, which says whether any changed); said: the view has news. False: no answer yet
export async function folderAsk(path: string, read: () => boolean, said: () => void): Promise<boolean> {
  const f = of(path)
  if (f.asking) return f.asking
  if (f.hung || (f.slow && Date.now() < f.next)) return false
  // none may be asked till one of those is back: taken for silent too, or a git there would hold the thread. ponytail: a new
  // project under home is asked all the same (this disk's, most likely); one elsewhere on this disk waits with them
  if (hung >= HUNG && !(f.far === undefined && atHome(path))) {
    f.next = Date.now() + AGAIN, f.far ??= true
    if (!f.slow) (f.slow = Date.now()), said()
    return false
  }
  const go = async () => {
    const got = touch(path).then(dev => ({ dev }), (e: Error) => ({ no: e.message }))
    const r = await Promise.race([got, new Promise<undefined>(ok => void setTimeout(() => ok(undefined), LIMIT).unref())])
    if (!r || 'no' in r) {
      f.next = Date.now() + AGAIN
      if (!r) {
        f.hung = true, hung++
        void got.then(() => {
          delete f.hung, hung--
          for (const x of folders.values()) x.next = 0 // the ones it kept from being asked too
          return folderAsk(path, read, said) // it came back: read at once
        })
      }
      f.far = true
      if (!f.slow) (f.slow = Date.now()), said()
      return false
    }
    const was = f.slow
    f.far = r.dev === undefined ? (f.far ?? true) : r.dev !== homeDev() // gone: as it was; never there yet (a share not mounted): far, so it's asked, not read, once it is
    delete f.slow
    reading = path
    try {
      if (read() || was) said()
    } catch (e) {
      // it answered, and its files can't be read (no permission, gone in between): as silent, never the error of the RPC that asked
      reading = undefined // before the view is built anew
      f.far = true, f.next = Date.now() + AGAIN, f.slow = was ?? Date.now()
      if (!was) console.log(new Date().toISOString(), `${path} can't be read: ${(e as Error).message}`), said()
      return false
    } finally {
      reading = undefined
    }
    f.at = Date.now()
    return true
  }
  return (f.asking = go().finally(() => delete f.asking))
}
// the far ones whose facts are older than ms, and any never asked: as many at once as may still hang; the home
// folder's first, so dead shares don't hide this disk's
export async function foldersAsk(paths: string[], ms: number, read: (path: string) => boolean, said: () => void) {
  const l = paths.filter(p => (f => !f || f.far === undefined || (f.far && Date.now() - f.at >= ms))(folders.get(p))).sort((a, b) => Number(atHome(b)) - Number(atHome(a)))
  while (l.length) await Promise.all(l.splice(0, Math.max(1, HUNG - hung)).map(p => folderAsk(p, () => read(p), said)))
}
// before something is made of it or trusted: as it is now, or why not
export async function folderNow(path: string, read: () => boolean, said: () => void) {
  const f = of(path)
  if (f.far === false) return
  await folderAsk(path, read, said)
  if (f.slow) throw new Error(slowSays(path, f.slow))
}
