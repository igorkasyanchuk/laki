// C14: a full-screen agent's turn as Laki keeps it (session.ts turnSnap: the rows it scrolled off), bounded: its first
// HEAD bytes and its newest up to TURN_MAX, one line between them saying how much was skipped and where the whole turn
// is. Past TURN_MAX the rows that drop out are written (secrets masked: share.ts redact) to its storage folder, and the
// copy's lines() writes the whole turn there, turns/<tab>.txt, anew each turn. A short turn stays exactly as it was
import { closeSync, constants, fstatSync, ftruncateSync, mkdirSync, openSync, readSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, sep } from 'node:path'
import { redact } from './share.ts'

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
function openNoFollow(root: string, path: string, append = false) {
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
const plain = (fd: number, path: string) => (st => { if (!st.isFile() || st.nlink > 1) throw new Error(`${path}: not a plain file`) })(fstatSync(fd))

export const TURN_MAX = 512 << 10
export const TURN_HEAD = 64 << 10
// R85: the whole turn's copy is TURN_FILE_MAX at most: past it one CUT_LINE and no more this turn; the dropped rows go
// CHUNK at a time; a private key's PEM block masked whole, its BEGIN line to its END line, though its rows come one by one
export const TURN_FILE_MAX = 20 << 20
export const CUT_LINE = '[cut at 20 MB]'
const CHUNK = 64 << 10
const PEM_BEGIN = /-----BEGIN [A-Z ]*PRIVATE KEY-----/
const PEM_END = /-----END [A-Z ]*PRIVATE KEY-----/
// a row for the file, masked (share.ts redact); st.pem: inside a PEM block, its rows each ••••
function masked(x: string, st: { pem: boolean }) {
  if (st.pem) return (PEM_END.test(x) && (st.pem = false), '••••')
  const at = x.search(PEM_BEGIN)
  if (at >= 0) st.pem = !PEM_END.test(x.slice(at)) // redact masks its BEGIN row from there on
  return redact(x)
}
const bytes = (x: string) => Buffer.byteLength(x) + 1 // its newline
export class TurnKeep {
  private head: string[] = []
  private size = 0 // the head's and the tail's bytes (a row's length and its newline)
  private tail: string[] = []
  private cut = 0 // the bytes dropped from between them
  private file?: string
  private root = ''
  private buf: string[] = [] // dropped rows, masked, not written yet
  private bufBytes = 0
  private wrote = 0 // the .part's bytes
  private full = false // past TURN_FILE_MAX: its cut line written, nothing more
  private pem = { pem: false } // the masking's state after the last row that went to the .part
  // file: where the whole turn goes, <storage>/turns/<tab>.txt (none: no storage folder; nothing written); its .part,
  // the dropped rows meanwhile
  constructor(file?: string) {
    this.file = file
    if (file) this.root = dirname(dirname(file))
    this.write(() => file && rmSync(`${file}.part`, { force: true }))
  }
  // a write that fails (a full disk, a folder gone or read only, a link put there: S65): none more this turn, the marker
  // says only what was skipped, and the log says why once
  private write(f: () => unknown) {
    try {
      f()
    } catch (e) {
      if (this.file) console.log(new Date().toISOString(), `turn copy ${this.file}: not written (${(e as Error).message})`)
      this.file = undefined
    }
  }
  // what's buffered onto the .part; past TURN_FILE_MAX: what fits, then the cut line, and nothing more
  private flush() {
    const file = this.file
    if (!file || !this.buf.length) return
    const text = this.buf.join('\n') + '\n'
    ;[this.buf, this.bufBytes] = [[], 0]
    this.write(() => writeNoFollow(this.root, `${file}.part`, text, { append: true }))
    this.wrote += Buffer.byteLength(text)
  }
  private add(row: string) {
    if (this.full || !this.file) return
    const n = bytes(row)
    if (this.wrote + this.bufBytes + n + bytes(CUT_LINE) > TURN_FILE_MAX) {
      this.full = true
      this.buf.push(CUT_LINE)
      return this.flush()
    }
    this.buf.push(masked(row, this.pem))
    this.bufBytes += n
    if (this.bufBytes >= CHUNK) this.flush()
  }
  push(x: string) {
    const n = x.length + 1
    if (!this.tail.length && this.size + n <= TURN_HEAD) return void (this.head.push(x), (this.size += n))
    this.tail.push(x)
    this.size += n
    while (this.size > TURN_MAX && this.tail.length) {
      const y = this.tail.shift()!
      this.size -= y.length + 1
      const file = this.file
      if (!this.cut && file) {
        this.write(() => (mkdirSync(dirname(file), { recursive: true, mode: 0o700 }), writeNoFollow(this.root, `${file}.part`, '')))
        for (const h of this.head) this.add(h)
      }
      this.cut += y.length + 1
      this.add(y)
    }
  }
  // the turn's rows with now (its screen's), the whole of it written once some were skipped
  lines(now: string[] = []): string[] {
    if (!this.cut) return [...this.head, ...this.tail, ...now]
    this.flush()
    let where = ''
    const file = this.file
    if (file) {
      const st = { ...this.pem } // the tail goes again on the next call: masked from where the .part stopped, that left as it was
      const rest = this.full ? '' : [...this.tail, ...now].map(x => masked(x, st)).join('\n') + '\n'
      const fits = this.full || this.wrote + Buffer.byteLength(rest) <= TURN_FILE_MAX
      this.write(() => (this.whole(file, fits ? rest : `${CUT_LINE}\n`), (where = `, full text: ${file}`)))
    }
    return [...this.head, `… skipped ${Math.round(this.cut / 1024)} KB${where}`, ...this.tail, ...now]
  }
  // the .part (what was cut so far; it stays for the next call, as the turn goes on), then rest, into the turn's file: a
  // chunk at a time, never the whole of it in memory, through a .tmp renamed over it (a rename replaces a link there,
  // never writes through it); a .part swapped for a link or a hard link: refused, nothing of it copied
  private whole(file: string, rest: string) {
    const src = openSync(`${file}.part`, constants.O_RDONLY | constants.O_NOFOLLOW)
    let out: number | undefined
    try {
      plain(src, `${file}.part`)
      out = openNoFollow(this.root, `${file}.tmp`)
      const buf = Buffer.alloc(64 << 10)
      for (let n; (n = readSync(src, buf)) > 0; ) writeFileSync(out, buf.subarray(0, n))
      writeFileSync(out, rest)
    } finally {
      closeSync(src)
      if (out !== undefined) closeSync(out)
    }
    renameSync(`${file}.tmp`, file)
  }
}
