// C14: a full-screen agent's turn as Laki keeps it (session.ts turnSnap: the rows it scrolled off), bounded: its first
// HEAD bytes and its newest up to TURN_MAX, one line between them saying how much was skipped and where the whole turn
// is. Past TURN_MAX the rows that drop out are written (secrets masked: share.ts redact) to its storage folder, and the
// copy's lines() writes the whole turn there, turns/<tab>.txt, anew each turn. A short turn stays exactly as it was
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { redact } from './share.ts'

export const TURN_MAX = 512 << 10
export const TURN_HEAD = 64 << 10
export class TurnKeep {
  private head: string[] = []
  private size = 0 // the head's and the tail's bytes (a row's length and its newline)
  private tail: string[] = []
  private cut = 0 // the bytes dropped from between them
  private file?: string
  // file: where the whole turn goes (none: no storage folder; nothing written); its .part, the dropped rows meanwhile
  constructor(file?: string) {
    this.file = file
    this.write(() => file && rmSync(`${file}.part`, { force: true }))
  }
  // a write that fails (a full disk, a folder gone or read only): none more this turn, the marker says only what was skipped
  private write(f: () => unknown) {
    try {
      f()
    } catch {
      this.file = undefined
    }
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
      if (!this.cut && file) this.write(() => (mkdirSync(dirname(file), { recursive: true, mode: 0o700 }), writeFileSync(`${file}.part`, redact(this.head.join('\n')) + '\n', { mode: 0o600 })))
      this.cut += y.length + 1
      if (this.file) this.write(() => appendFileSync(`${file}.part`, redact(y) + '\n', { mode: 0o600 }))
    }
  }
  // the turn's rows with now (its screen's), the whole of it written once some were skipped
  lines(now: string[] = []): string[] {
    if (!this.cut) return [...this.head, ...this.tail, ...now]
    let where = ''
    if (this.file)
      try {
        writeFileSync(this.file, readFileSync(`${this.file}.part`, 'utf8') + redact([...this.tail, ...now].join('\n')) + '\n', { mode: 0o600 })
        where = `, full text: ${this.file}`
      } catch {} // its folder gone meanwhile: the marker says only what was skipped
    return [...this.head, `… skipped ${Math.round(this.cut / 1024)} KB${where}`, ...this.tail, ...now]
  }
}
