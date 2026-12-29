// E20: every read and write of a workspace's storage folder that Laki makes as its own goes through here. That folder is
// its agent's to write (a sandboxed one's too), so whatever sits at a name may be a link (to a file of yours), a link to
// nothing, a hard link, a FIFO or a device, or a folder that's a link out: each call checks the folder's real path stays
// under the root, opens with O_NOFOLLOW (a link: refused, never followed) and O_NONBLOCK (a FIFO never waits), and takes
// a plain file with one name only. Loads with no daemon (tests): node's fs alone. test/docs.test.ts holds the raw fs
// calls on storage paths elsewhere to test/storage-fs-baseline.txt
import { closeSync, constants, fstatSync, ftruncateSync, lstatSync, lutimesSync, mkdirSync, openSync, readSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'

// S65: a write into a workspace's storage folder (root), which its agent, a sandboxed one too, writes as well: never
// through a link it put there, else the daemon's write lands in any file of yours. The folder's real path under root's,
// the file opened O_NOFOLLOW (a link: ELOOP), a plain file with one name (a hard link to yours: refused before it's
// emptied). Here, not in storage.ts: that one is in core's cycle, and this one loads in a test with no daemon.
// ponytail: a folder swapped for a link between the check and the open still wins (node has no openat)
export function writeNoFollow(root: string, path: string, data: string | Uint8Array, o: { append?: boolean } = {}) {
  const fd = openNoFollow(root, path, o.append)
  try {
    writeFileSync(fd, data)
  } finally {
    closeSync(fd)
  }
}
// S70: a folder of the storage folder (root), its real path under root's: never a link out of it. One not there yet: fine
export function inRoot(root: string, dir: string) {
  const top = realpathSync(root)
  let at: string
  try {
    at = realpathSync(dir)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return
    throw e
  }
  if (at !== top && !at.startsWith(top + sep)) throw new Error(`${dir}: a link out of its storage folder`)
}
// S73: a new file of the storage folder (root): made with wx (a name taken, a link there too, even one to nothing: the
// next, name(2), name(3)…), its folder's real path under root's. The path it got
export function createIn(root: string, name: (n: number) => string, data: string | Uint8Array, mode = 0o600) {
  for (let n = 1; n < 1000; n++) {
    const path = name(n)
    inRoot(root, dirname(path))
    try {
      writeFileSync(path, data, { flag: 'wx', mode })
      return path
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
  throw new Error(`${name(1)}: no free name`)
}
export function openNoFollow(root: string, path: string, append = false) {
  const top = realpathSync(root)
  const at = realpathSync(dirname(path))
  if (at !== top && !at.startsWith(top + sep)) throw new Error(`${path}: outside its storage folder`)
  const fd = (() => {
    try {
      return openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_NOFOLLOW | constants.O_NONBLOCK | (append ? constants.O_APPEND : 0), 0o600) // R89: a FIFO never waits for a reader (ENXIO)
    } catch (e) {
      throw (e as NodeJS.ErrnoException).code === 'ELOOP' ? new Error(`${path}: a link, not a file: not written`) : e
    }
  })()
  try {
    plain(fd, path)
    if (!append) ftruncateSync(fd)
  } catch (e) {
    closeSync(fd)
    throw e
  }
  return fd
}
// S71: a file of the storage folder (root) read as Laki's: never through a link (O_NOFOLLOW: ELOOP), never a FIFO's
// wait (O_NONBLOCK), a plain file with one name (a hard link to yours: refused), max bytes at most, its folder's real
// path under root's
export function readIn(root: string, path: string, max: number): Buffer {
  inRoot(root, dirname(path))
  let fd: number
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  } catch (e) {
    throw (e as NodeJS.ErrnoException).code === 'ELOOP' ? new Error(`${path}: a link, not a file: not read`) : e
  }
  try {
    plain(fd, path)
    const buf = Buffer.alloc(Math.min(fstatSync(fd).size, max) + 1)
    let got = 0
    for (let n; got < buf.length && (n = readSync(fd, buf, got, buf.length - got, got)) > 0; ) got += n
    if (got > max) throw new Error(`${path}: over ${max >> 10} KB: not read`)
    return buf.subarray(0, got)
  } finally {
    closeSync(fd)
  }
}
// R89: one of Laki's own files there, read when it may be anything its agent put in its place (a link, a FIFO, a
// device, a huge file): readIn's checks; none there, undefined; one refused, said once (say) and skipped as none
const saidOnce = new Set<string>()
export function readStorage(root: string, path: string, max: number, say: (why: string) => void): string | undefined {
  try {
    return readIn(root, path, max).toString('utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return
    const why = (e as Error).message
    if (!saidOnce.has(why)) saidOnce.add(why), say(`${why}: skipped`)
  }
}
export const plain = (fd: number, path: string) => (st => { if (!st.isFile() || st.nlink > 1) throw new Error(`${path}: not a plain file`) })(fstatSync(fd))
// U190: a plain file of the storage folder (root) moved within it, from and to its paths there; at: the time it gets (none:
// as it was). Its new folder made a level at a time, each a folder and no link; a name taken is refused. The time it had.
// ponytail: as writeNoFollow: a folder swapped for a link, or a file put at the name, between the check and the rename still wins
export function moveIn(root: string, from: string, to: string, at?: number): number {
  inRoot(root, dirname(join(root, from)))
  const st = lstatSync(join(root, from))
  if (!st.isFile() || st.nlink > 1) throw new Error(`${from}: ${st.isSymbolicLink() ? 'a link' : 'not a plain file'}`)
  let d = root
  for (const x of to.split('/').slice(0, -1)) {
    d = join(d, x)
    if (!lstatSync(d, { throwIfNoEntry: false })) mkdirSync(d, { mode: 0o700 })
    else if (!lstatSync(d).isDirectory()) throw new Error(`${to}: its folder is a link or a file now`)
  }
  inRoot(root, d)
  const dest = join(root, to)
  if (lstatSync(dest, { throwIfNoEntry: false })) throw new Error(`${to}: a new file has that name now`)
  renameSync(join(root, from), dest)
  if (at !== undefined) lutimesSync(dest, at / 1000, at / 1000)
  return st.mtimeMs
}
