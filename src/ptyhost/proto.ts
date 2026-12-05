// R6: what the pty host and the daemon say to each other over <data>/pty.sock: frames of a 4-byte length (big endian)
// and that many bytes of JSON. The daemon's ops: hello, list, spawn, attach, write, resize, kill, forget, quit; the
// host's events: hello, list, attached (replies, by `re`), spawned, data (`at`: its offset in the pty's output), exit.
// PTY_PROTO changes only when an older host can't serve a newer daemon: ops are added, never changed. 2: the first frame
// is hello with the host's secret (ptySecret), else the connection is closed before any op runs. attached's trimmed
// (its first output gone past the 2 MB ring): added later, optional (an older host's: its cut instead)
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dataDir } from '../shared/conn.ts'

export const PTY_PROTO = 2
const MAX = 64 << 20

// a unix socket's path holds about 100 bytes: a data folder deeper than that gets one in the temp folder, by its hash
export function ptySock() {
  const p = join(dataDir(), 'pty.sock')
  return Buffer.byteLength(p) < 100 ? p : join(tmpdir(), `laki-pty-${createHash('sha256').update(p).digest('hex').slice(0, 16)}.sock`)
}

// the host's secret: 32 random bytes as hex, 0600, made as it starts listening and removed as it quits. Always in the
// data folder (a wrapped agent can't read it: wrap.ts), even when the socket is in the temp folder
export const ptySecret = () => join(dataDir(), 'pty.secret')

export function frame(m: unknown) {
  const s = JSON.stringify(m)
  const n = Buffer.byteLength(s)
  const out = Buffer.allocUnsafe(4 + n)
  out.writeUInt32BE(n, 0)
  out.write(s, 4, n, 'utf8')
  return out
}

// a socket's bytes as frames; throws on one too long or not JSON (the caller drops the connection)
export function reader(on: (m: any) => void) {
  const chunks: Buffer[] = []
  let total = 0
  const merge = () => {
    if (chunks.length === 1) return chunks[0]
    const buf = Buffer.concat(chunks, total)
    chunks.length = 1
    chunks[0] = buf
    return buf
  }
  return (chunk: Buffer | string) => {
    const d = typeof chunk === 'string' ? Buffer.from(chunk) : chunk // a socket with an encoding set gives strings
    if (!d.length) return
    chunks.push(d)
    total += d.length
    while (total >= 4) {
      const n = chunks[0].length >= 4 ? chunks[0].readUInt32BE(0) : merge().readUInt32BE(0)
      if (n > MAX) throw new Error('frame too long')
      if (total < 4 + n) return
      const buf = merge()
      const m = JSON.parse(buf.subarray(4, 4 + n).toString('utf8'))
      const rest = buf.subarray(4 + n)
      chunks.length = 0
      if (rest.length) chunks.push(rest)
      total = rest.length
      on(m)
    }
  }
}
// the host's attach reply: what it kept from an offset on (d, from at), cut: it began past what was dropped (pre: a
// reset before it); trimmed: the ring dropped the terminal's first output (unset: an older host)
export type Attached = { gone?: boolean; pid: number; d: string; at: number; cut?: boolean; pre?: string; trimmed?: boolean; exit?: number; cols?: number; rows?: number }
