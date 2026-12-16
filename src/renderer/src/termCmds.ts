// U43: a shell tab's commands, as its shell marks them (shared/osc133.ts): a bar at the left of each prompt (green it
// went well, red it didn't, grey at work or not said), ⌘↑ ⌘↓ from one to the next (keydown.ts), and what one printed, to
// copy or send (menus.ts). The normal screen only: xterm gives an app's own (vim's) no markers
import type { IDecoration, IMarker, Terminal } from '@xterm/xterm'
import { type Cmd, CmdMarks, cmdText, type CmdSent, osc133 } from '../../shared/osc133'
import { stepCmd } from './termLines'

export type TermCmds = ReturnType<typeof termCmds>
export const cmdsIn = new Map<string, TermCmds>() // by tab

export function termCmds(term: Terminal) {
  const marks = new CmdMarks<IMarker>()
  const bars = new Map<Cmd<IMarker>, IDecoration>()
  const mark = (n?: number) => term.registerMarker(n) as IMarker | undefined // none on the alternate screen, whatever its type says
  const b = () => term.buffer.normal
  const now = () => b().baseY + b().cursorY
  let sel: { c: Cmd<IMarker>; y: number } | undefined // the one jumped to, and where that scrolled
  const paint = (c: Cmd<IMarker>, el?: HTMLElement) => el && (el.classList.add('cmd-bar'), (el.dataset.exit = c.exit === undefined ? '' : c.exit ? 'bad' : 'ok'), el.classList.toggle('on', sel?.c === c))
  const draw = (c: Cmd<IMarker>) => {
    if (bars.has(c)) return void paint(c, bars.get(c)!.element)
    const d = term.registerDecoration({ marker: c.at, x: 0, width: 1, height: Math.max(1, (c.out?.line ?? c.at.line) - c.at.line) })
    if (!d) return
    bars.set(c, d)
    d.onRender(el => paint(c, el))
    d.onDispose(() => bars.delete(c))
  }
  const pick = (c?: Cmd<IMarker>) => {
    const was = sel?.c
    sel = c && { c, y: term.buffer.active.viewportY }
    for (const x of [was, c]) if (x) paint(x, bars.get(x)?.element)
  }
  const hook = term.parser.registerOscHandler(133, d => {
    const o = term.buffer.active.type === 'normal' ? osc133(d) : undefined
    const c = o && marks.take(o, mark, b().cursorX)
    if (c) draw(c)
    return false
  })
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
      const { viewportY: top, baseY } = term.buffer.active
      const i = stepCmd(list.map(c => c.at.line), sel?.y === top ? list.indexOf(sel.c) : -1, top, baseY, by)
      if (i === undefined) return false
      if (i === list.length) term.scrollToBottom(), pick()
      else term.scrollToLine(list[i].at.line), pick(list[i])
      return true
    },
    // a command and what it printed: the one that row y of the screen is in (a right click), else the one jumped to, else the last
    text(y?: number) {
      if (term.buffer.active.type !== 'normal') return
      const list = marks.live()
      const row = y === undefined ? undefined : term.buffer.active.viewportY + y
      const c = row !== undefined ? list.findLast(x => x.at.line <= row) : sel && list.includes(sel.c) ? sel.c : list.at(-1)
      return c && cmdText(b(), c, now() + 1)
    },
    dispose: () => hook.dispose(), // its markers and bars go with the terminal
  }
}
