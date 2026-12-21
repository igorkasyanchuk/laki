// C14: a full-screen agent's turn as Laki keeps it (session.ts turnSnap: the rows it scrolled off), bounded: its first
// HEAD bytes and its newest up to TURN_MAX, one line between them saying how much was skipped and where the whole turn
// is. Past TURN_MAX the rows that drop out are written (secrets masked: share.ts redact) to its storage folder, and the
// copy's lines() writes the whole turn there, turns/<tab>.txt, anew each turn. A short turn stays exactly as it was
import { closeSync, constants, fstatSync, ftruncateSync, mkdirSync, openSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { redact } from './share.ts'
import { inRoot, openNoFollow, plain, writeNoFollow } from './storageIO.ts'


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
  private done?: { wrote: number; rest: string } // R92: what the turn's file holds now: the .part's first bytes, then rest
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
      const end = fits ? rest : `${CUT_LINE}\n`
      // R92: nothing new since the last call: the file as it is; else only what the .part gained, then the new rest
      const same = this.done?.wrote === this.wrote && this.done.rest === end
      if (!same) this.write(() => (this.more(file, end) || this.whole(file, end), (this.done = { wrote: this.wrote, rest: end })))
      if (this.file) where = `, full text: ${file}`
    }
    return [...this.head, `… skipped ${Math.round(this.cut / 1024)} KB${where}`, ...this.tail, ...now]
  }
  // R92: the file as the last call left it (the .part's first done.wrote bytes, then its old rest): that rest cut off,
  // the .part's new bytes and the new rest added, never the whole of it again. False (whole's turn): none written yet, or
  // the file isn't ours as left (a link, a hard link, shorter than that: refused or rewritten)
  private more(file: string, rest: string) {
    const from = this.done?.wrote
    if (from === undefined || from > this.wrote) return false
    let out: number
    try {
      out = openNoFollow(this.root, file, true)
    } catch {
      return false
    }
    try {
      if (fstatSync(out).size < from) return false
      ftruncateSync(out, from)
      const src = openSync(`${file}.part`, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      try {
        plain(src, `${file}.part`)
        const buf = Buffer.alloc(64 << 10)
        for (let at = from, n; (n = readSync(src, buf, 0, buf.length, at)) > 0; at += n) writeFileSync(out, buf.subarray(0, n))
      } finally {
        closeSync(src)
      }
      writeFileSync(out, rest)
      return true
    } finally {
      closeSync(out)
    }
  }
  // the .part (what was cut so far; it stays for the next call, as the turn goes on), then rest, into the turn's file: a
  // chunk at a time, never the whole of it in memory, through a .tmp renamed over it (a rename replaces a link there,
  // never writes through it); a .part swapped for a link or a hard link: refused, nothing of it copied
  private whole(file: string, rest: string) {
    const src = openSync(`${file}.part`, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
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
// R93: a tab's long-turn files (<storage>/turns/<tab>.txt, its .part and .tmp) gone once the tab is for good (past
// ⇧⌘T's list, not reopenable, its workspace removed): each name unlinked (a link there: the link goes, never what it
// points at), none when turns/ is a link out of the storage folder
export function turnDrop(storage: string | undefined, tab: string | undefined) {
  if (!storage || !tab || !/^[\w.-]+$/.test(tab)) return
  const at = join(storage, 'turns')
  try {
    inRoot(storage, at)
    for (const x of ['', '.part', '.tmp']) rmSync(join(at, `${tab}.txt${x}`), { force: true })
  } catch (e) {
    console.log(new Date().toISOString(), `turn copy ${tab}: not removed (${(e as Error).message})`)
  }
}
