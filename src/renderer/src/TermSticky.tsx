// U221: a shell tab's command whose output fills the screen, held as one line over the terminal's top: what was typed, how
// it ended and how long it took (at work: how long so far). A click scrolls to it, a right click is its bar's menu. Drawn
// over the canvas, never in xterm's buffer: the rows under it are as they were
import { useEffect, useState } from 'react'
import type { Terminal } from '@xterm/xterm'
import type { Sticky, TermCmds } from './termCmds'
import { Elapsed } from './ui'

export function TermSticky({ term, cmds, onMenu }: { term: Terminal; cmds: TermCmds; onMenu?: (e: React.MouseEvent, run: { cmd: string; out: string }) => void }) {
  const [on, setOn] = useState<Sticky>()
  useEffect(() => {
    let frame = 0
    const look = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        setOn(was => cmds.sticky(was)) // the same one: the same object, nothing drawn
      })
    }
    look()
    const subs = [term.onScroll(look), term.onRender(look), term.buffer.onBufferChange(look)]
    return () => (cancelAnimationFrame(frame), subs.forEach(s => s.dispose()))
  }, [term, cmds])
  if (!on) return null
  return (
    <button
      type="button"
      className="term-sticky"
      data-exit={on.exit === undefined ? '' : on.exit ? 'bad' : 'ok'}
      data-tip="Back to this command"
      onMouseDown={e => e.preventDefault() /* the terminal keeps the keys */}
      onClick={() => cmds.show(on)}
      onContextMenu={e => {
        const run = cmds.text(0)
        if (run?.out.trim() && onMenu) e.preventDefault(), onMenu(e, run)
      }}
    >
      <span className="term-sticky-cmd">{on.cmd}</span>
      <span className="muted">{on.ended ? on.said : on.from ? <Elapsed since={on.from} /> : 'At work'}</span>
    </button>
  )
}
