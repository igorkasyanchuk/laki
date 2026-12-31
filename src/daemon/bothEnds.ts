// C56: a long output for a bot: its start, its end and what's left out between them, with where the rest is. A failure
// is often said at the start and counted at the end
const nl = (s: string) => { let n = 0; for (let i = s.indexOf('\n'); i >= 0; i = s.indexOf('\n', i + 1)) n++; return n }
const bytes = (s: string) => Buffer.byteLength(s)
// at a line's end when that keeps at least half of it, else between two characters (never inside a surrogate pair)
const headOf = (s: string, max: number) => (h => (at => (at >= max / 2 ? h.slice(0, at) : h.replace(/[\ud800-\udbff]$/, '')))(h.lastIndexOf('\n') + 1))(s.slice(0, Math.max(0, max)))
const tailOf = (s: string, max: number) => (t => (at => (at > 0 && t.length - at >= max / 2 ? t.slice(at) : t.replace(/^[\udc00-\udfff]/, '')))(t.indexOf('\n') + 1))(max > 0 ? s.slice(-max) : '')

type Ends = { first: string; last: string; lines: number; bytes: number } // of the whole: its newlines and bytes
function ends(x: Ends, max: number, path?: string) {
  const room = max - 60 - (path?.length ?? 0)
  const [h, t] = [headOf(x.first, Math.floor(room * 0.4)), tailOf(x.last, Math.ceil(room * 0.6))]
  const [lines, left] = [x.lines - nl(h) - nl(t), x.bytes - bytes(h) - bytes(t)]
  return `${h}${h && !h.endsWith('\n') ? '\n' : ''}… ${lines > 0 ? `${lines.toLocaleString('en-US')} line${lines === 1 ? '' : 's'} (${Math.ceil(left / 1024)} KB)` : `${Math.ceil(left / 1024)} KB`} left out${path ? `: ${path}` : ''} …\n${t}`
}
// text whole when it fits in max characters, else both its ends (path: where all of it is)
export const cutMiddle = (text: string, max: number, path?: string) => (text.length <= max ? text : ends({ first: text, last: text, lines: nl(text), bytes: bytes(text) }, max, path))

// an output kept as it comes: its first and last characters, however long it gets
export class Kept {
  private head: number
  private tail: number
  private first = ''
  private rest = ''
  private lines = 0
  private bytes = 0
  private chars = 0
  constructor(head: number, tail: number) {
    ;(this.head = head), (this.tail = tail)
  }
  add(d: string) {
    ;(this.lines += nl(d)), (this.bytes += bytes(d)), (this.chars += d.length)
    const n = Math.max(0, this.head - this.first.length)
    if (n) this.first += d.slice(0, n)
    if ((this.rest += d.slice(n)).length > this.tail * 2) this.rest = this.rest.slice(-this.tail) // now and then, not at each piece
  }
  get size() { return this.chars }
  // all of it when it's all here and fits in max; mask: before anything is cut, so no half of a secret slips past it
  text(max = Infinity, mask = (s: string) => s, path?: string) {
    const [first, last] = [this.first, this.rest.slice(-this.tail)]
    if (this.chars === first.length + last.length) return cutMiddle(mask(first + last), max, path)
    return ends({ first: mask(first), last: mask(last), lines: this.lines, bytes: this.bytes }, Math.min(max, this.head + this.tail), path)
  }
}
