// U43: a shell's own marks (OSC 133, "shell integration": zsh, bash and fish with iTerm2's, VS Code's, kitty's or
// starship's): A a new prompt, B the command starts, C it runs (its output starts), D it ended (its exit code). Kept by
// both emulators: the daemon's mirror (session.ts, all the while) and the window's (Term.tsx, which gets the mirror's with
// its snapshot, then follows). Pure but for the marker it's handed (xterm's registerMarker). test/units-more.test.ts
export type Osc133 = { k: 'A' | 'B' | 'C' | 'D'; exit?: number }
export function osc133(data: string): Osc133 | undefined {
  const m = /^([ABCD])(?:;([\s\S]*))?$/.exec(data)
  if (!m) return
  const n = m[1] === 'D' ? /^-?\d{1,10}(?=;|$)/.exec(m[2] ?? '')?.[0] : undefined
  return { k: m[1] as Osc133['k'], ...(n !== undefined && { exit: Number(n) }) }
}

type Marker = { readonly line: number; readonly isDisposed: boolean; dispose(): void }
// a command run: at its prompt's row, b and x where it was typed, out its output's first row, end the row after its last
// (part: the last one has no line break); exit unset: still at work, or the shell didn't say. cmd: what was typed, read as it
// ran: once the terminal is wider or narrower, x is no longer where it starts
export type Cmd<M extends Marker = Marker> = { at: M; b?: M; x?: number; cmd?: string; out?: M; end?: M; part?: boolean; exit?: number }
// the same over the wire (attach): rows from the cursor's; no out: the prompt you're at
export type CmdSent = { at: number; b?: number; x?: number; cmd?: string; out?: number; end?: number; part?: boolean; exit?: number }
export const CMDS_MAX = 300 // ponytail: the last ones; more needs no marker each

export class CmdMarks<M extends Marker> {
  list: Cmd<M>[] = [] // the ones run, the oldest first
  private now?: Cmd<M> // the prompt you're at, or the command at work
  // a mark, the cursor in column x of b; the command it changed (it runs, or it ended), if any
  take(o: Osc133, mark: (offset?: number) => M | undefined, x: number, b?: Rows): Cmd<M> | undefined {
    const was = this.now
    const running = !!was?.out
    if (o.k === 'A' || (o.k === 'B' && !was)) {
      const at = mark()
      if (!running) this.drop(was) // the prompt drawn again
      this.now = at && { at, ...(o.k === 'B' && { b: at, x }) }
      if (running && !was.end) return (was.end = mark()), was // no D: ended, how isn't known
    } else if (o.k === 'B' && was && !running) {
      if (was.b === was.at) this.drop(was), (was.at = mark() ?? was.at), (was.b = was.at) // a shell with no A: its prompt again
      else was.b?.dispose(), (was.b = mark())
      was.x = x
    }
    else if (o.k === 'C' && was && !running) {
      was.out = mark()
      if (!was.out) return
      if (b) was.cmd = cmdLine(b, was)
      this.list.push(was)
      this.trim()
      return was
    } else if (o.k === 'D' && was) {
      this.now = undefined
      if (!running) return void this.drop(was) // ⌃C at the prompt
      was.end = mark()
      was.part = x > 0
      was.exit = o.exit
      return was
    }
  }
  // those still in the scrollback
  live() {
    if (this.list.some(c => c.at.isDisposed || c.at.line < 0)) this.list = this.list.filter(c => !c.at.isDisposed && c.at.line >= 0)
    return this.list
  }
  send(cursor: number): CmdSent[] {
    const rel = (m?: M) => (m && !m.isDisposed && m.line >= 0 ? m.line - cursor : undefined)
    const at = this.now && !this.now.out && rel(this.now.at)
    return [
      ...this.live().flatMap(c => (out => (out === undefined ? [] : [{ at: rel(c.at)!, b: rel(c.b), x: c.x, cmd: c.cmd, out, end: rel(c.end), part: c.part, exit: c.exit }]))(rel(c.out))),
      ...(typeof at === 'number' ? [{ at, b: rel(this.now!.b), x: this.now!.x }] : []),
    ]
  }
  // the mirror's, for a screen just drawn from its snapshot (the cursor where the mirror's is)
  load(sent: CmdSent[], cursor: number, mark: (offset?: number) => M | undefined) {
    this.clear()
    const put = (n?: number) => (typeof n === 'number' && cursor + n >= 0 ? mark(n) : undefined)
    for (const c of sent.slice(-CMDS_MAX - 1)) {
      const at = put(c.at)
      const out = at && put(c.out)
      if (at && c.out === undefined) this.now = { at, b: put(c.b), x: c.x }
      else if (at && out) this.list.push({ at, out, b: put(c.b), x: c.x, cmd: c.cmd, end: put(c.end), part: c.part, exit: c.exit })
      else at?.dispose()
    }
    const last = this.list.at(-1)
    if (!this.now && last && !last.end) this.now = last // at work: its D is on its way
  }
  clear() {
    this.list.forEach(c => this.drop(c))
    if (this.now && !this.now.out) this.drop(this.now)
    this.list = []
    this.now = undefined
  }
  // RIS (`reset`, a watcher's clear): a new buffer, and xterm leaves the old one's markers as they were, on other rows
  // now. The one at work still ends, its rows gone
  wiped() {
    const at = this.now?.out && this.now
    this.clear()
    this.now = at
  }
  private trim() {
    while (this.list.length > CMDS_MAX) this.drop(this.list.shift())
  }
  private drop(c?: Cmd<M>) {
    for (const m of [c?.at, c?.b, c?.out, c?.end]) m?.dispose()
  }
}

// U53: its bar in the window: from its prompt to the last row it printed (BAR_MAX at most), and what it says: how it ended
// and how long it took (ms: unset for one the window didn't see start)
const BAR_MAX = 200
export const barRows = (c: Cmd) => Math.min(BAR_MAX, Math.max(1, c.end && !c.end.isDisposed ? c.end.line + (c.part ? 1 : 0) - c.at.line : (c.out?.line ?? c.at.line) - c.at.line))
export const barTip = (c: Cmd, ms?: number) => (!c.end ? 'At work' : [endSaid(c, ms), 'right-click to copy its output'].join(' · '))
export const endSaid = (c: Pick<Cmd, 'exit'>, ms?: number) => [c.exit === undefined ? 'Ended' : `Exit ${c.exit}`, ms !== undefined && (ms < 1000 ? `${Math.max(0, Math.round(ms))} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`),].filter(Boolean).join(' · ')

type Rows = { length: number; getLine(i: number): { isWrapped: boolean; length?: number; translateToString(trimRight?: boolean, from?: number): string } | undefined }
// rows from..to (not to itself) as text, a wrapped line as one
export function rowsText(b: Rows, from: number, to: number): string[] {
  const out: string[] = []
  for (let i = from; i < Math.min(to, b.length); i++) {
    const l = b.getLine(i)
    if (!l) continue
    const t = l.translateToString(true)
    if (l.isWrapped && out.length) out[out.length - 1] += t
    else out.push(t)
  }
  return out
}
const OUT_MAX = 64 << 10
// what was typed, without the right prompt on its row (zsh's RPROMPT, fish's): words at the terminal's edge past a gap.
// ponytail: a typed line that ends right there with a gap in it loses its last words; its shell doesn't say which is which
export function cmdLine(b: Rows, c: Cmd): string {
  if (c.cmd !== undefined) return c.cmd
  const by = c.b && !c.b.isDisposed ? c.b.line : c.at.line
  const [first = '', ...more] = rowsText(b, by, Math.max(by + 1, c.out?.line ?? 0))
  const l = b.getLine(by)
  const right = l?.length && !b.getLine(by + 1)?.isWrapped && l.translateToString(true, l.length - 2).trim()
  const typed = first.slice(c.b ? c.x : 0)
  return [right ? typed.replace(/ {2,}\S+(?: \S+)*$/, '') : typed, ...more].join(' ').trim()
}
// what was typed and what it printed (C to D; at work: up to now, rows). Gone from the scrollback: unset
export function cmdText(b: Rows, c: Cmd, rows: number): { cmd: string; out: string } | undefined {
  if (!c.out || c.out.isDisposed) return
  const cmd = cmdLine(b, c)
  const end = !c.end ? rows : c.end.isDisposed ? c.out.line : c.end.line + (c.part ? 1 : 0)
  return { cmd, out: rowsText(b, c.out.line, end).join('\n').trimEnd().slice(-OUT_MAX) }
}
