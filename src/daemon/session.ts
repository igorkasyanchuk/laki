// A Session is one PTY plus a headless xterm that mirrors it, so any client can (re)attach and get the
// exact screen back (snapshot) followed by the live stream.
//
// Terminal queries (DA, DSR, CPR, OSC color…) are answered exactly once: by the newest attached client's
// xterm.js (the "responder"; the renderer mutes its own replies when it isn't one), otherwise by the
// headless terminal. A client becomes attached at the snapshot point, i.e. after the headless terminal has
// parsed everything written before it, so every query is seen by exactly one answering emulator.
import pty from '@lydell/node-pty'
import headless from '@xterm/headless'
import type { IMarker } from '@xterm/headless'
import serializeAddon from '@xterm/addon-serialize'
import { askOf, STEPS, stepAt } from '../shared/ask.ts'
import { shellAsk } from '../shared/shellAsk.ts'
import { type Cmd, CmdMarks, cmdText, type CmdSent, osc133 } from '../shared/osc133.ts'
import { type Ask, SCROLLBACK, scrollbackOf } from '../shared/types.ts'
import { PROGRAM_REPLY, ProgramRecords } from './program.ts'
import { join } from 'node:path'
import { TurnKeep } from './turnKeep.ts' // A1, C14: a full-screen agent's turn, the rows it scrolled off: head and tail kept

export type Client = { id: number; send(msg: unknown): void }

// what a Session needs of its terminal: node-pty's, or the pty host's (ptyHost.ts' HostPty, whose group signals the
// whole job there: this process isn't its parent's)
export type Pty = { pid: number; write(d: string): void | boolean /* false: dropped (R118) */; resize(cols: number, rows: number): void; kill(signal?: string): void; onData(f: (d: string) => void): unknown; onExit(f: (e: { exitCode: number; signal?: number }) => void): unknown; group?(signal: string): void }
export type PtyOpts = { file: string; args: string[]; cwd: string; env: Record<string, string>; cols: number; rows: number }

// C18: Settings' history (core sets it at its load and as it changes; a live terminal's too)
export const termOpts = { scrollback: SCROLLBACK }
export function scrollbackSet(n: unknown, live: Iterable<Session> = []) {
  termOpts.scrollback = scrollbackOf(n)
  for (const s of live) if (!s.exited) s.term.options.scrollback = termOpts.scrollback // xterm keeps what fits: the oldest lines go
}
// a size given before its program's first output is applied at that output (begin): a shell still starting reads the
// size and writes it back as its line editor sets up (bash's readline: get, then set, before its first prompt), and a
// size set in between was lost (1 run in 200 of api.test's resize under load); what's typed meanwhile is held too (E6). One that prints nothing gets it this long after it starts
const START_WAIT = 1000
const MARKS = /\x1b\]133;[^\x07\x1b]*(?:\x07|\x1b\\)/g // F118: bash prints its marks before its line editor reads the size: not its first output yet
const PROGRAM_SETTLE = 2000 // a report has stood this long before it's compared: a hook and a report of one change never come at once
// R26: a program still there this long after its SIGHUP (it traps it) gets SIGKILL; LAKI_KILL_MS in the rig
const killMs = () => Number(process.env.LAKI_KILL_MS) || 5000
const freezeMs = () => Number(process.env.LAKI_FREEZE_MS) || 60_000
const TAIL = 60 // the last lines a frozen one still says without a terminal: what the daemon's own looks read

// The serialize addon drops OSC 8 links (claude's [#12](url), with FORCE_HYPERLINK): a reattached terminal would show
// #12 and lose the URL. Its row writer gets a buffer whose cells carry the link's open and close in their text: a
// link's first character opens it, the next character outside it closes it. The writer reads the cells in order, and
// peeks around a soft wrap (a row's last cells, the next row's first) and back (the cursor style's): only a cell past
// the furthest one read moves the link on. ponytail: the addon's private _serializeBufferByRange and xterm's cell
// internals (extended.urlId, the link service); test/snapshot.test.ts fails when either moves
const CLOSE = '\x1b]8;;\x1b\\'
// xterm's internals read here (in no .d.ts): a cell, a row, a buffer, the terminal's core, the serialize addon's writer
type XCell = { getWidth(): number; getChars(): string; hasExtendedAttrs(): number | boolean; extended?: { urlId?: number } }
type XLine = { getCell(x: number, c?: unknown): XCell | undefined }
type XBuf = { getLine(y: number): XLine | undefined }
type XCore = { _oscLinkService?: { getLinkData(id: number): { id?: string; uri?: string } | undefined }; coreMouseService?: { activeEncoding?: string }; coreService?: { isCursorHidden?: boolean; decPrivateModes?: { cursorStyle?: string; cursorBlink?: boolean } }; buffer?: { scrollTop: number; scrollBottom: number; x: number; y: number } }
const coreOf = (t: unknown) => (t as { _core?: XCore })._core
function keepLinks(ser: { _serializeBufferByRange?: unknown }, core: XCore | undefined) {
  const byRange = ser._serializeBufferByRange
  if (typeof byRange !== 'function') return
  ser._serializeBufferByRange = (term: unknown, buf: XBuf, range: unknown, excl: unknown) => {
    let open = 0 // the link the text written so far is in
    let at = -1 // the furthest cell read (row * 65536 + column), and what its text starts with
    let seq = ''
    const mark = (cell: XCell | undefined, y: number, x: number) => {
      const pos = y * 65536 + x
      if (pos > at) {
        at = pos
        seq = ''
        if (cell && cell.getWidth() > 0 && cell.getChars() !== '') {
          // blanks are cursor moves: no text to carry it
          const id = cell.hasExtendedAttrs() ? cell.extended?.urlId || 0 : 0
          if (id !== open) {
            const data = id ? core?._oscLinkService?.getLinkData(id) : undefined
            seq = (open ? CLOSE : '') + (data?.uri ? `\x1b]8;${data.id ? `id=${data.id}` : ''};${data.uri}\x1b\\` : '')
            open = data?.uri ? id : 0
          }
        }
      }
      if (pos < at || !seq) return cell
      const chars = seq + cell!.getChars()
      return Object.create(cell!, { getChars: { value: () => chars } }) as XCell // the cell as it is, its text with the link's
    }
    let last: { y: number; line: XLine | undefined } | undefined // the writer asks for a row again at each style change
    const getLine = (y: number) => {
      if (last?.y === y) return last.line
      const line = buf.getLine(y)
      last = { y, line: line && Object.create(line, { getCell: { value: (x: number, c?: unknown) => mark(line.getCell(x, c), y, x) } }) }
      return last.line
    }
    return (byRange as (...a: unknown[]) => string).call(ser, term, Object.create(buf, { getLine: { value: getLine } }), range, excl) + (open ? CLOSE : '')
  }
}

export class Session {
  readonly tab: string
  readonly pty: Pty
  private muted = false // R6: an adopted terminal's earlier output drawn again (replay): its old queries get no answer, its old hooks and reports aren't heard twice
  // R196: a program that ended leaves its screen as text: freezeMs() after its end and the last look at its terminal, the
  // mirror (12 bytes a cell: 5,000 lines are up to 9.6 MB) goes and its snapshot stays, which an attach gets as it is.
  // Whatever else reads the terminal (a search, Copy contents, a resize, a line Laki adds) has it made again from the
  // snapshot, for another freezeMs(). ponytail: a shell that marks its commands keeps its mirror (the marks are its lines')
  private _term?: InstanceType<typeof headless.Terminal>
  private frozen?: { snap: string; cols: number; rows: number; tail: string[]; turn?: string[] }
  private readAt = 0
  private freezeT?: ReturnType<typeof setTimeout>
  get term(): InstanceType<typeof headless.Terminal> {
    if (this.exited) this.readAt = Date.now()
    if (this._term) return this._term
    const f = this.frozen!
    this.frozen = undefined
    const t = this.makeTerm(f.cols, f.rows)
    const alt = this.altAt
    ;(t as unknown as { _core: { writeSync: (d: string) => void } })._core.writeSync(f.snap)
    this.altAt = alt
    this.turnWas = f.turn
    this.freezeSoon()
    return t
  }
  private turnWas?: string[] // turnLines' as it froze: its marker went with the terminal
  get isFrozen() {
    return !!this.frozen
  }
  private freezeSoon(ms = freezeMs()) {
    clearTimeout(this.freezeT)
    if (!this.killed) this.freezeT = setTimeout(() => this.freeze(), ms).unref()
  }
  private freeze() {
    const t = this._term
    if (!t || !this.exited || this.killed || this.disposed) return
    const left = this.readAt + freezeMs() - Date.now()
    if (left > 0) return this.freezeSoon(left)
    t.write('', () => {
      if (t !== this._term || this.killed || this.disposed || this.cmds.live().length) return
      const turn = this.turnLines()
      this.frozen = { snap: this.snapshot(), cols: t.cols, rows: t.rows, tail: this.screenText(TAIL).split('\n'), turn }
      this.turn = undefined
      this._term = undefined
      this.ser = new serializeAddon.SerializeAddon()
      t.dispose()
    })
  }
  private ser = new serializeAddon.SerializeAddon()
  private clients = new Map<Client, { ready: boolean; ro?: boolean; pending: string[]; size?: [number, number] }>() // size: the client's own
  responder: Client | null = null
  exited = false
  killed = false // R26: kill() ran: its clients told, nothing more drawn
  private disposed = false // its mirror let go: never written to again
  private killT?: ReturnType<typeof setTimeout>
  private started = false // its program printed (begin): a resize goes to the pty at once; before, it's held
  private held?: [number, number]
  // E6: what was typed before its program first printed, held too (sent after the size): the terminal's own echo of it
  // is output, and taken for the program's start it let a size land midway through bash's readline setup, then lost
  private typed?: string[]
  private printed = false // its first output came (begin's out)
  private early = false // begun by START_WAIT before it printed: its size sent once more at its first output
  private startT?: ReturnType<typeof setTimeout>
  exitCode = 0
  note = '' // what end() said: printed instead of the exit line
  readonly born = Date.now()
  lastOutput = this.born // when the program last printed (born until it does: whenPrompt waits for a change)
  lookedAt = 0 // when a client last stopped looking (detach): a sleep counts from then too
  title = '' // the window title it set (OSC 0/2): grok's says whether it works or asks
  onExit: (code: number) => void = () => {}
  onOutput: (data: string) => void = () => {}
  onHook: (data: string) => void = () => {} // OSC 7717: a hook on an SSH host reports through the tab's own terminal (core.ts)
  agent = false // an agent's tab: only there is OSC 7501 answered or kept (core.ts spawnTab)
  private programAsked = false
  readonly program = new ProgramRecords() // what it says through OSC 7501 (program.ts): this start's only
  onProgram: () => void = () => {} // its root record, once it has stood PROGRAM_SETTLE
  private settle?: ReturnType<typeof setTimeout>
  tabToken = '' // S12: this start's token, LAKI_TAB_TOKEN in its env: a call with it is this tab's (core.ts tabOfToken)
  hookKey = '' // this start's key, LAKI_HOOK in its env: what its hooks carry (core.ts spawnTab, hookOk)
  private storage?: string // C14: its workspace's storage folder ($LAKI_STORAGE_FOLDER): a long turn's whole text goes there (turnKeep.ts)
  // F117: a shell's command that ended, by its marks: its line, its exit code when they say it, how long it ran; none that
  // drew over the whole screen (a pager, an editor)
  onCmd: (cmd: string, code: number | undefined, ms: number) => void = () => {}
  marks = false // its shell marks its commands
  altAt = 0 // when a program last took the whole screen
  private cmdFrom = 0
  // A356: its newest command, by its marks: at work or not, its exit code (unset: the shell didn't say). At work by
  // cmdFrom alone: one that printed past the scrollback has lost its rows, and live() leaves it out
  get lastCmd(): { running: boolean; exit?: number } | undefined {
    if (this.cmdFrom) return { running: true }
    const c = this.cmds.live().at(-1)
    return c && { running: false, exit: c.exit }
  }
  private ran(c?: Cmd<IMarker>) {
    if (!c) return
    if (!c.end) return void (this.cmdFrom = Date.now())
    const from = this.cmdFrom
    this.cmdFrom = 0
    if (from && !this.muted && this.altAt < from) this.onCmd(this.lastRun?.cmd ?? '', c.exit, Date.now() - from)
  }
  private cmds = new CmdMarks<IMarker>() // U43: its shell's commands, by their OSC 133 marks (an agent's tab: none)
  // C1: the last one that ended: its line and what it printed. ponytail: 64 KB of it, the scrollback's lines only
  get lastRun(): { cmd: string; out: string } | undefined {
    const c = this.cmds.live().findLast(x => x.end)
    const r = c && cmdText(this.term.buffer.normal, c, 0)
    return r?.cmd ? r : undefined
  }

  constructor(tab: string, file: string, args: string[], opts: { cwd: string; env: Record<string, string>; cols?: number; rows?: number; pty?: (o: PtyOpts) => Pty }) {
    this.tab = tab
    this.storage = opts.env.LAKI_STORAGE_FOLDER || undefined
    const cols = opts.cols || 120
    const rows = opts.rows || 32
    this.makeTerm(cols, rows)
    this.pty = opts.pty ? opts.pty({ file, args, cwd: opts.cwd, env: opts.env, cols, rows }) : pty.spawn(file, args, { name: 'xterm-256color', cols, rows, cwd: opts.cwd, env: opts.env })
    this.pty.onData(d => (this.printed || !d.replace(MARKS, '') || ((this.printed = true), this.begin(true)), this.output(d)))
    this.startT = setTimeout(() => this.begin(), START_WAIT)
    this.pty.onExit(({ exitCode: code, signal }) => {
      const exitCode = signal ? 128 + signal : code // killed: not a clean exit
      this.exited = true
      this.exitCode = exitCode
      clearTimeout(this.killT)
      clearTimeout(this.startT)
      this.program.clear()
      clearTimeout(this.settle)
      this.output(this.note || `\r\n\x1b[90m[process exited${exitCode ? ` with code ${exitCode}` : ''}]\x1b[0m\r\n`)
      for (const c of this.clients.keys()) c.send({ ev: 'exit', tab: this.tab, code: exitCode })
      this.onExit(exitCode)
      this.freezeSoon()
      if (this.killed) this.term.write('', () => this.disposeTerm()) // after what onExit queued (a setup tab's log reads it)
    })
  }
  private makeTerm(cols: number, rows: number) {
    this._term = new headless.Terminal({ cols, rows, scrollback: termOpts.scrollback, allowProposedApi: true })
    this.term.loadAddon(this.ser as unknown as Parameters<headless.Terminal['loadAddon']>[0]) // the serialize addon's types are xterm's, not headless'
    keepLinks(this.ser as unknown as { _serializeBufferByRange?: unknown }, coreOf(this.term))
    this.term.onTitleChange(t => (this.title = t))
    this.term.parser.registerOscHandler(7717, d => (this.muted || this.onHook(d), true))
    this.term.parser.registerOscHandler(7501, d => (this.programReport(d), true))
    this.term.parser.registerOscHandler(133, d => {
      const o = osc133(d)
      if (o?.k === 'A') this.program.prompt() // a new prompt
      if (o) this.marks = true
      if (o && !this.agent && this.term.buffer.active.type === 'normal') this.ran(this.cmds.take(o, n => this.term.registerMarker(n), this.term.buffer.active.cursorX, this.term.buffer.active))
      return false
    })
    this.term.buffer.onBufferChange(b => b.type === 'alternate' && (this.altAt = Date.now()))
    this.term.parser.registerEscHandler({ final: 'c' }, () => (this.program.clear(), this.cmds.wiped(), false)) // RIS
    this.term.onWriteParsed(() => this.turn?.alt && this.term.buffer.active.type === 'alternate' && this.turnSnap())
    // headless replies go to the PTY only while no client answers instead
    this.term.onData(d => {
      if (!this.responder && !this.exited && !this.muted) this.pty.write(d)
    })
    return this._term
  }

  private programReport(d: string) {
    if (!this.agent || this.exited || this.muted) return
    if (d.trim() === '?') return void (this.programAsked || ((this.programAsked = true), this.pty.write(PROGRAM_REPLY))) // only here: xterm.js has no OSC 7501, so never twice; S11: once a start (a loop of queries would be a loop of writes)
    if (!this.program.report(d)) return
    clearTimeout(this.settle) // one timer however many reports
    this.settle = setTimeout(() => this.onProgram(), PROGRAM_SETTLE)
  }

  // #S1: a shell tab's last screen from before a restart (screens.ts), dimmed, ahead of its new shell's: the mirror's
  // (what a window attaches to), its old queries unanswered
  prelude(d: string) {
    this.muted = true
    this.term.write(d, () => (this.muted = false))
  }
  // #S1: its screen to keep (screens.ts): the text, its colors and the scrollback, no modes (a mouse mode would stay on
  // in the next shell); none while an app holds the alternate screen (vim's: not a shell's screen)
  saved(): string | undefined {
    if (this.term.buffer.active.type === 'alternate') return undefined
    return this.ser.serialize({ scrollback: termOpts.scrollback, excludeModes: true, excludeAltBuffer: true })
  }

  // R6: what a terminal that outlived the daemon printed before (the pty host's buffer), into the mirror only. redraw:
  // the buffer was cut (the host keeps 2 MB), so a full-screen agent's screen is partly gone: once it's drawn, a size a
  // column narrower and back (two SIGWINCHes) has it paint itself again; once per replay, never on a loop. One that comes
  // late (R42: the pty host was slow to answer): who looks at it already gets a snapshot, then what follows
  replay(d: string, redraw = false) {
    this.begin() // it runs already
    this.muted = true
    const seen = [...this.clients]
    for (const [, st] of seen) st.ready = false
    this.term.write(d, () => {
      this.muted = false
      for (const [c, st] of seen) {
        if (this.clients.get(c) !== st) continue
        c.send({ ev: 'data', tab: this.tab, d: `\x1bc${this.snapshot()}${st.pending.join('')}` })
        st.ready = true
        st.pending = []
      }
      if (!redraw || this.exited) return
      const [cols, rows] = [this.term.cols, this.term.rows]
      this.pty.resize(Math.max(2, cols - 1), rows)
      setTimeout(() => this.exited || this.pty.resize(this.term.cols, this.term.rows), 50).unref()
    })
  }

  output(d: string) {
    if (this.killed || this.disposed) return // R26: a killed one's last words go nowhere: its mirror may be gone
    this.lastOutput = Date.now()
    this.term.write(d)
    for (const [c, st] of this.clients) {
      if (st.ready) c.send({ ev: 'data', tab: this.tab, d })
      else st.pending.push(d)
    }
    this.onOutput(d)
  }

  // attach hands the snapshot to reply; live data for this client follows it, in order, on the same channel.
  // reply gets null when a newer attach (or a detach) of the same client came first. ro: one that only shows it (an
  // extension's terminal in a cell): it can't answer queries, so it never becomes the responder
  attach(c: Client, cols: number | undefined, rows: number | undefined, reply: (r: { snapshot: string; cols: number; rows: number; cmds?: CmdSent[] } | null) => void, ro = false, lines?: number) {
    if (cols && rows) this.resize(cols, rows)
    const st = { ready: false, ro, pending: [] as string[], size: cols && rows ? ([cols, rows] as [number, number]) : undefined }
    this.clients.set(c, st)
    // the callback runs once the headless terminal parsed everything written so far
    const f = lines === undefined ? this.frozen : undefined
    const parsed = (cb: () => void) => (f ? queueMicrotask(cb) : this.term.write('', cb))
    parsed(() => {
      if (this.clients.get(c) !== st) return reply(null)
      const b = f ? undefined : this.term.buffer.normal
      const cmds = b ? this.cmds.send(b.baseY + b.cursorY) : []
      reply({ snapshot: f?.snap ?? this.snapshot(lines), cols: (f ?? this.term).cols, rows: (f ?? this.term).rows, ...(cmds.length > 0 && { cmds }) })
      if (st.pending.length) c.send({ ev: 'data', tab: this.tab, d: st.pending.join('') })
      st.ready = true
      st.pending = []
      if (!ro) this.setResponder(c)
      else if (this.responder === c) this.setResponder(null) // the window's live view went: the mirror answers
    })
  }

  detach(c: Client) {
    if (!this.clients.delete(c)) return
    this.lookedAt = Date.now()
    if (this.responder === c) {
      const ready = [...this.clients].filter(([, s]) => s.ready && !s.ro).map(([k]) => k)
      this.setResponder(ready.at(-1) ?? null)
    }
  }

  attachedClients() {
    return [...this.clients.keys()]
  }

  private setResponder(c: Client | null) {
    const old = this.responder
    this.responder = c
    if (old && old !== c && this.clients.has(old)) old.send({ ev: 'responder', tab: this.tab, on: false })
    if (c) c.send({ ev: 'responder', tab: this.tab, on: true })
  }

  // false: not written (it has ended, or its terminal refused it)
  write(data: string): boolean {
    if (this.exited) return false
    if (!this.started) return (this.typed ??= []).push(data) > 0
    try {
      return this.pty.write(data) !== false
    } catch {
      return false // closing under it (R25): its exit says so itself
    }
  }

  // one PTY, clients of different sizes (a phone, a Mac): it takes the size of the one that typed or resized last
  resizeFor(c: Client, cols: number, rows: number) {
    const st = this.clients.get(c)
    if (st) st.size = [cols, rows]
    this.resize(cols, rows)
  }
  follow(c: Client) {
    const z = this.clients.get(c)?.size
    if (z) this.resize(z[0], z[1])
  }

  resize(cols: number, rows: number) {
    cols = Math.max(2, Math.min(1000, cols | 0))
    rows = Math.max(1, Math.min(500, rows | 0))
    const now = this.frozen ?? this.term
    if (cols === now.cols && rows === now.rows) return
    this.term.resize(cols, rows)
    if (this.exited) return
    if (this.started) this.pty.resize(cols, rows)
    else this.held = [cols, rows] // the last one, as it starts
  }
  private begin(out = false) {
    if (this.started) {
      if (out && this.early && !this.exited) (this.early = false), this.pty.resize(this.term.cols, this.term.rows) // the same size again: no SIGWINCH
      return
    }
    this.started = true
    this.early = !out
    clearTimeout(this.startT)
    if (this.held && !this.exited) this.pty.resize(...this.held)
    this.held = undefined
    const typed = this.typed
    this.typed = undefined
    for (const d of typed ?? []) if (!this.write(d)) break
  }

  // snapshot is the serialize addon's output plus the state it leaves out: cursor visibility and style,
  // mouse encoding, scroll region.
  // lines: this much of the scrollback at most, the newest (E33: a phone's)
  snapshot(lines = termOpts.scrollback): string {
    let s = this.ser.serialize({ scrollback: Math.min(lines, termOpts.scrollback) })
    const core = coreOf(this.term)
    const enc = core?.coreMouseService?.activeEncoding
    if (enc === 'SGR') s += '\x1b[?1006h'
    else if (enc === 'SGR_PIXELS') s += '\x1b[?1016h'
    else if (enc === 'URXVT') s += '\x1b[?1015h'
    else if (enc === 'UTF8') s += '\x1b[?1005h'
    const dec = core?.coreService?.decPrivateModes
    if (dec?.cursorStyle) {
      const n = { block: 1, underline: 3, bar: 5 }[dec.cursorStyle as string] ?? 1
      s += `\x1b[${n + (dec.cursorBlink === false ? 1 : 0)} q`
    }
    const buf = core?.buffer
    if (buf && (buf.scrollTop !== 0 || buf.scrollBottom !== this.term.rows - 1)) {
      // DECSTBM homes the cursor: put it back
      s += `\x1b[${buf.scrollTop + 1};${buf.scrollBottom + 1}r\x1b[${buf.y + 1};${buf.x + 1}H`
    }
    if (core?.coreService?.isCursorHidden) s += '\x1b[?25l'
    return s
  }

  // screenText is the bottom of the active screen: its last `lines` lines with text, from line `from` on.
  screenText(lines = 20, from = 0): string {
    if (this.frozen && lines <= TAIL && !from) return this.frozen.tail.slice(-lines).join('\n')
    const b = this.term.buffer.active
    let end = b.length
    while (end > from && !b.getLine(end - 1)?.translateToString(true).trim()) end-- // from the bottom: sweepRunning reads every claude's, the scrollback is 5,000 lines unless Settings says more
    const out: string[] = []
    for (let i = Math.max(from, end - lines); i < end; i++) out.push(b.getLine(i)?.translateToString(true) ?? '')
    return out.join('\n')
  }

  // R184: the same lines without what's drawn dim or under the cursor block (an agent's hint in its empty box: core's
  // boxEmpty), its prompt mark and borders kept
  litText(lines: number): string {
    const b = this.term.buffer.active
    let end = b.length
    while (end > 0 && !b.getLine(end - 1)?.translateToString(true).trim()) end--
    const row = (i: number) => {
      const l = b.getLine(i)
      return Array.from({ length: l?.length ?? 0 }, (_, x) => (c => (!c || !c.getWidth() ? '' : (c.isDim() || c.isInverse()) && !/[>❯›│|╰└─━]/.test(c.getChars()) ? ' ' : c.getChars() || ' '))(l!.getCell(x))).join('').trimEnd()
    }
    return Array.from({ length: Math.min(lines, end) }, (_, i) => row(Math.max(0, end - lines) + i)).join('\n')
  }

  // A1 (laki screen --reply): the turn of an agent whose chat Laki doesn't read (agy, grok; opencode's while it works),
  // from the Enter that began it (turnMark): on the normal screen the mirror's own lines below that line (a marker, kept
  // in place as the scrollback is trimmed); on the alternate screen (a full-screen TUI keeps only what fits) the rows it
  // scrolls off, found by comparing each screen it draws with the one before (its rows moved up by d), then the new rows
  // still on it. What was on the screen when it began (an earlier answer, its frame) is left out by its text.
  // ponytail: a heuristic: a TUI that redraws a view scrolled by more than a screen at once loses what's between
  private turn?: { alt: boolean; at?: IMarker; left: Map<string, number>; prev: string[]; keep: TurnKeep }
  turnMark() {
    if (!this.agent) return
    this.turnWas = undefined
    this.turn?.at?.dispose()
    const alt = this.term.buffer.active.type === 'alternate'
    const rows = this.rows()
    const left = new Map<string, number>()
    for (const x of rows) if (x.trim()) left.set(x, (left.get(x) ?? 0) + 1)
    this.turn = { alt, at: alt ? undefined : this.term.registerMarker(0), left, prev: rows, keep: new TurnKeep(alt && this.storage ? join(this.storage, 'turns', `${this.tab}.txt`) : undefined) }
  }
  private rows(): string[] {
    const b = this.term.buffer.active
    return Array.from({ length: this.term.rows }, (_, i) => b.getLine(b.baseY + i)?.translateToString(true) ?? '')
  }
  private turnSnap() {
    const t = this.turn!
    const cur = this.rows()
    const prev = t.prev
    t.prev = cur
    const n = Math.min(prev.length, cur.length)
    let best = 0
    let d = 0
    let top = 0
    for (let k = 1; k < n; k++) {
      let m = 0
      let tp = -1
      for (let i = 0; i + k < n; i++) if (cur[i].trim() && cur[i] === prev[i + k] && cur[i] !== prev[i]) (m++, tp < 0 && (tp = i)) // moved up by k, not a row that stood still (its frame)
      if (m > best) (best = m), (d = k), (top = tp)
    }
    if (best < 2) return
    for (const x of prev.slice(top, top + d)) {
      const was = t.left.get(x)
      if (was) t.left.set(x, was - 1) // there when it began: an earlier turn's
      else t.keep.push(x)
    }
  }
  // the turn's lines (turnMark's), undefined when none was marked or its screen changed kind since
  turnLines(): string[] | undefined {
    if (this.frozen || this.turnWas) return this.frozen?.turn ?? this.turnWas
    const t = this.turn
    const b = this.term.buffer.active
    if (!t || t.alt !== (b.type === 'alternate')) return
    if (t.alt) {
      const left = new Map(t.left)
      const now = this.rows().filter(x => {
        const was = left.get(x)
        return !was || (left.set(x, was - 1), false)
      })
      return t.keep.lines(now)
    }
    const out: string[] = []
    for (let i = t.at && !t.at.isDisposed ? t.at.line + 1 : 0, end = this.lineCount(); i < end; i++) {
      const l = b.getLine(i)
      const x = l?.translateToString(!b.getLine(i + 1)?.isWrapped) ?? ''
      if (l?.isWrapped && out.length) out[out.length - 1] += x
      else out.push(x)
    }
    return out
  }

  // the line the cursor is on, counted as screenText(lines) counts them; none while it's hidden
  cursorLine(lines = 20): number | undefined {
    if (coreOf(this.term)?.coreService?.isCursorHidden) return
    const b = this.term.buffer.active
    let end = b.length
    while (end > 0 && !b.getLine(end - 1)?.translateToString(true).trim()) end--
    return b.baseY + b.cursorY - Math.max(0, end - lines)
  }

  // a waiting agent's menu on screen (askOf); typing: one under the shown cursor is a prompt being typed, not a menu
  // (a shell tab's agent, whose status is read off its screen; a hooked one's wait is its hook's)
  ask(typing = false): Ask | undefined {
    if (this.plain !== undefined) return this.plainAsk()
    if (typing) return askOf(this.screenText(16), this.cursorLine(16))
    const rows = this.logical(16) // a line the terminal wrapped (claude's question tabs on a narrow tab) is one again
    const a = askOf(rows.map(r => r.text).join('\n'))
    const cur = a?.qs && stepAt(this.stepsLit(rows), a.qs)
    if (cur !== undefined) a!.cur = cur
    return a
  }
  // U378: what a plain terminal's program asks now (shared/shellAsk.ts): the last line with words, the cursor right after it;
  // never a full-screen program's. plain: that line while the tab waits at it (shellWaits.ts)
  plain?: string
  plainAsk(): Ask | undefined {
    const line = this.plainLine()
    return line === undefined ? undefined : shellAsk(line)
  }
  plainLine(): string | undefined {
    const b = this.term.buffer.active
    if (b.type === 'alternate' || coreOf(this.term)?.coreService?.isCursorHidden) return
    const last = this.logical(8).at(-1)
    const row = last?.rows.at(-1)
    return row === b.baseY + b.cursorY && b.cursorX >= b.getLine(row)!.translateToString(true).trimEnd().length ? last!.text : undefined
  }
  // the bottom `lines` rows as lines, a row the terminal wrapped joined to the one before it: each line's text and rows
  private logical(lines: number): { text: string; rows: number[] }[] {
    const b = this.term.buffer.active
    let end = b.length
    while (end > 0 && !b.getLine(end - 1)?.translateToString(true).trim()) end--
    const out: { text: string; rows: number[] }[] = []
    for (let i = Math.max(0, end - lines); i < end; i++) {
      const l = b.getLine(i)
      const last = out.at(-1)
      if (l?.isWrapped && last) (last.text += l.translateToString(true)), last.rows.push(i)
      else out.push({ text: l?.translateToString(true) ?? '', rows: [i] })
    }
    return out
  }
  // claude's question tabs line (the lowest on screen): the text it highlights (inverse or a background color), the
  // current tab's; none: ''
  private stepsLit(lines: { text: string; rows: number[] }[]): string {
    const b = this.term.buffer.active
    const cell = b.getNullCell()
    const tabs = lines.filter(l => STEPS.test(l.text)).at(-1)
    let lit = ''
    for (const r of tabs?.rows ?? []) {
      const line = b.getLine(r)
      for (let x = 0; line && x < line.length; x++) if (line.getCell(x, cell) && (cell.isInverse() || cell.getBgColorMode() !== 0)) lit += cell.getChars() || ' '
    }
    return lit
  }

  // all of it, the scrollback too, each wrapped line joined again: a tab's Copy contents
  allText(): string {
    const b = this.term.buffer.active
    const out: string[] = []
    for (let i = 0; i < b.length; i++) {
      const l = b.getLine(i)
      const t = l?.translateToString(!b.getLine(i + 1)?.isWrapped) ?? '' // a line that goes on keeps its last spaces
      if (l?.isWrapped && out.length) out[out.length - 1] += t
      else out.push(t)
    }
    while (out.length && !out.at(-1)!.trim()) out.pop()
    return out.join('\n')
  }

  // the keys arrows send now (a TUI may have asked for application cursor keys)
  get appCursor(): boolean {
    return !!this.term.modes.applicationCursorKeysMode
  }

  // lineCount: the line after the last one with text (scrollback included)
  lineCount(): number {
    const b = this.term.buffer.active
    let n = b.length
    while (n > 0 && !b.getLine(n - 1)?.translateToString(true).trim()) n--
    return n
  }

  // flushed resolves once the headless terminal parsed everything written so far.
  flushed(): Promise<void> {
    return this.disposed || this.frozen ? Promise.resolve() : new Promise(r => this.term.write('', r))
  }

  // end ends the program and keeps its screen and clients (an agent put to sleep): note is the line it leaves
  end(note: string) {
    this.note = note
    this.hup()
    this.escalate() // freeing its memory is the point
  }
  // one still there killMs() after its SIGHUP (it traps it) gets SIGKILL
  private escalate() {
    clearTimeout(this.killT)
    if (!this.exited) this.killT = setTimeout(() => this.exited || this.signal('SIGKILL'), killMs()).unref()
  }
  private disposeTerm() {
    if (this.disposed) return
    this.disposed = true
    clearTimeout(this.freezeT)
    this._term?.dispose()
  }

  private hup() {
    if (this.exited) return
    this.signal('SIGHUP')
    if (this.pty.group) return
    try {
      this.pty.kill('SIGHUP')
    } catch {}
  }
  // the whole job: node-pty makes the child a session leader
  private signal(sig: 'SIGHUP' | 'SIGKILL') {
    try {
      if (this.pty.group) this.pty.group(sig)
      else process.kill(-this.pty.pid, sig)
    } catch {}
  }

  kill() {
    this.killed = true
    clearTimeout(this.startT)
    clearTimeout(this.settle)
    this.hup()
    this.escalate() // R26: one that traps SIGHUP would otherwise keep its pty, its process and the mirror
    for (const c of this.clients.keys()) c.send({ ev: 'exit', tab: this.tab, code: -1 })
    this.clients.clear()
    setTimeout(() => this.disposeTerm(), 1000).unref()
  }
}
