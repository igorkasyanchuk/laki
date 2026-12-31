// U43: a shell tab's commands, as its shell marks them (shared/osc133.ts): a bar at the left of each, its output too once
// it ends, saying how it ended and how long it took (U53; green it
// went well, red it didn't, grey at work or not said), ⌘↑ ⌘↓ from one to the next (keydown.ts), and what one printed, to
// copy or send (menus.ts). The normal screen only: xterm gives an app's own (vim's) no markers
import type { IDecoration, IMarker, Terminal } from '@xterm/xterm'
import { barRows, barTip, type Cmd, cmdLine, CmdMarks, cmdText, type CmdSent, endSaid, osc133 } from '../../shared/osc133'
import { barPaint, stepCmd, stickyAt } from './termLines'

export type TermCmds = ReturnType<typeof termCmds>
export type Sticky = { of: Cmd<IMarker>; cmd: string; ended: boolean; exit?: number; said: string; from?: number } // U221: TermSticky.tsx's
export const cmdsIn = new Map<string, TermCmds>() // by tab

export function termCmds(term: Terminal) {
  const marks = new CmdMarks<IMarker>()
  const bars = new Map<Cmd<IMarker>, IDecoration>()
  const ran = new WeakMap<Cmd<IMarker>, { from: number; ms?: number }>() // by this window's clock
  const mark = (n?: number) => term.registerMarker(n) as IMarker | undefined // none on the alternate screen, whatever its type says
  const b = () => term.buffer.normal
  const now = () => b().baseY + b().cursorY
  let sel: { c: Cmd<IMarker>; y: number } | undefined // the one jumped to, and the first row in view then
  let going: { y: number; at: number } | undefined // the last jump's, till its scroll (Smooth scrolling's, 125 ms) is over
  const paint = (c: Cmd<IMarker>, el?: HTMLElement) => el && barPaint(el, c.exit, barTip(c, ran.get(c)?.ms), sel?.c === c, term.element?.querySelector<HTMLElement>('.xterm-screen')?.clientWidth ?? 0)
  const draw = (c: Cmd<IMarker>) => {
    if (bars.has(c)) return void paint(c, bars.get(c)!.element)
    const d = term.registerDecoration({ marker: c.at, x: 0, width: 1, height: barRows(c) }) // ponytail: its rows as they were: not counted again as the window narrows; xterm hides it with its prompt off the top
    if (!d) return
    bars.set(c, d)
    d.onRender(el => paint(c, el))
    d.onDispose(() => bars.get(c) === d && bars.delete(c))
  }
  const pick = (c?: Cmd<IMarker>, y = 0) => {
    const was = sel?.c
    sel = c && { c, y }
    for (const x of [was, c]) if (x) paint(x, bars.get(x)?.element)
  }
  const hook = term.parser.registerOscHandler(133, d => {
    const o = term.buffer.active.type === 'normal' ? osc133(d) : undefined
    const c = o && marks.take(o, mark, b().cursorX, b())
    if (c && !c.end) ran.set(c, { from: Date.now() })
    if (c?.end) {
      const r = ran.get(c)
      if (r) r.ms = Date.now() - r.from
      bars.get(c)?.dispose() // drawn again, as tall as what it printed
      bars.delete(c)
    }
    if (c) draw(c)
    return false
  })
  const ris = term.parser.registerEscHandler({ final: 'c' }, () => (pick(), marks.wiped(), false))
  return {
    load(sent: CmdSent[] | undefined) {
      pick()
      if (term.buffer.active.type !== 'normal') return marks.clear() // ponytail: opened on a full-screen app: the marks before it come back with the next look
      marks.load(sent ?? [], now(), mark)
      marks.list.forEach(draw)
    },
    // ⌘↑ ⌘↓: to the command before or after; false: none there, so the keys do what they do elsewhere
    jump(by: -1 | 1): boolean {
      const list = marks.live()
      if (!list.length || term.buffer.active.type !== 'normal') return false
      const { viewportY, baseY } = term.buffer.active
      const top = going && Date.now() - going.at < 400 ? Math.min(going.y, baseY) : viewportY
      const i = stepCmd(list.map(c => c.at.line), sel?.y === top ? list.indexOf(sel.c) : -1, top, baseY, by)
      if (i === undefined) return false
      const y = Math.min(list[i]?.at.line ?? baseY, baseY)
      going = { y, at: Date.now() }
      if (i === list.length) term.scrollToBottom(), pick()
      else term.scrollToLine(y), pick(list[i], y)
      return true
    },
    any: () => marks.live().length > 0,
    // U221: the command whose output fills the screen from its first row, its own row above; was: what was shown (the same: it)
    sticky(was?: Sticky): Sticky | undefined {
      if (term.buffer.active.type !== 'normal' || term.modes.mouseTrackingMode !== 'none') return
      const list = marks.live()
      const c = list[stickyAt(list.map(x => ({ at: x.at.line, out: x.out && !x.out.isDisposed ? x.out.line : undefined, end: x.end && (x.end.isDisposed ? 0 : x.end.line + (x.part ? 1 : 0)) })), term.buffer.active.viewportY, now())]
      if (!c || (was?.of === c && was.ended === !!c.end)) return c && was
      const cmd = cmdLine(b(), c)
      return cmd ? { of: c, cmd: cmd.slice(0, 500), ended: !!c.end, exit: c.exit, said: endSaid(c, ran.get(c)?.ms), from: ran.get(c)?.from } : undefined
    },
    show: (s: Sticky) => !s.of.at.isDisposed && term.scrollToLine(s.of.at.line),
    // a command and what it printed: the one that row y of the screen is in (a right click), else the one jumped to, else the last
    text(y?: number) {
      if (term.buffer.active.type !== 'normal') return
      const list = marks.live()
      const row = y === undefined ? undefined : term.buffer.active.viewportY + y
      const c = row !== undefined ? list.findLast(x => x.at.line <= row) : sel && list.includes(sel.c) ? sel.c : list.at(-1)
      return c && cmdText(b(), c, now() + 1)
    },
    dispose: () => (hook.dispose(), ris.dispose()), // its markers and bars go with the terminal
  }
}
