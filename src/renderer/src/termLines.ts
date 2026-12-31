// Term.tsx' links over a wrapped line: a path the terminal broke over two or more rows is one link on each of them, not
// only its last row's piece. The rows of the line row y is in (isWrapped: a row that goes on from the one above), as one
// string, and where a match in it sits on the screen (xterm's range: 1-based x and y, end inclusive).
// ponytail: one character a cell (a wide CJK one is two cells: the links after it are off by one, as a single row's were);
// at most WRAP_ROWS rows each way (a minified file's one line, thousands of rows, isn't read on every hover)
// Pure: test/layout.test.ts
export const WRAP_ROWS = 20
type Row = { isWrapped: boolean; translateToString: (trimRight?: boolean) => string } | undefined
// y: the row's 0-based index in the buffer; the line's first row's index and its text
export function wrappedLine(row: (i: number) => Row, y: number): { top: number; text: string } {
  let top = y
  while (top > 0 && y - top < WRAP_ROWS && row(top)?.isWrapped) top--
  let end = y
  while (end - y < WRAP_ROWS && row(end + 1)?.isWrapped) end++
  let text = ''
  for (let i = top; i <= end; i++) text += row(i)?.translateToString(i === end) ?? '' // a row the next goes on from: all its cells, its spaces kept
  return { top, text }
}
// a match at index i, n long, in the line that starts on 0-based row top, cols wide
export function cellRange(i: number, n: number, cols: number, top: number) {
  const last = i + n - 1
  return { start: { x: (i % cols) + 1, y: top + 1 + Math.floor(i / cols) }, end: { x: (last % cols) + 1, y: top + 1 + Math.floor(last / cols) } }
}

// U43: ⌘↑ ⌘↓ over a shell's commands (termCmds.ts): which of them, by their prompts' rows. sel: the one jumped to last (-1:
// none, or scrolled since); top: the first row in view; base: the view's lowest. lines.length: past the last one, the
// end; undefined: at the end already, nothing after it
export { osc133 } from '../../shared/osc133.ts'
export function stepCmd(lines: number[], sel: number, top: number, base: number, by: -1 | 1): number | undefined {
  if (sel >= 0) return Math.max(0, sel + by)
  if (by < 0) return top >= base ? lines.length - 1 : Math.max(0, lines.findLastIndex(l => l < top))
  if (top >= base) return
  const i = lines.findIndex(l => l > top)
  return i < 0 ? lines.length : i
}
// U221: the command whose output the screen's first row is in, its own rows above it (-1: none): the prompts' rows, each
// output's first and the row after its last (unset: at work). cursor: its row; the first in view (⌃L in an ssh, a REPL):
// none, you type there
export const stickyAt = (cmds: { at: number; out?: number; end?: number }[], top: number, cursor = -1): number => {
  if (cursor === top) return -1
  const i = cmds.findLastIndex(c => c.at <= top)
  const c = cmds[i]
  return c?.out !== undefined && c.at < top && c.out <= top && (c.end === undefined || top < c.end) ? i : -1
}
// a command's bar, on its xterm decoration's own element (never the canvas): how it ended, its tip, picked or not, and
// V55's frame's width (--cmd-w: the screen's, as the frame reaches over the block's text: components.css .cmd-bar::after)
type BarEl = { classList: { add(c: string): void; toggle(c: string, on: boolean): void }; dataset: Record<string, string | undefined>; style: { setProperty(k: string, v: string): void } }
export function barPaint(el: BarEl, exit: number | undefined, tip: string, on: boolean, width: number) {
  el.classList.add('cmd-bar')
  el.dataset.exit = exit === undefined ? '' : exit ? 'bad' : 'ok'
  el.dataset.tip = tip
  el.classList.toggle('on', on)
  el.style.setProperty('--cmd-w', `${width}px`)
}
