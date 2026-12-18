// U68: Broadcast mode (broadcast.ts) over a terminal, which draws on a canvas the page's highlight never reaches: each
// private span (shared/secrets.ts privateSpans) on the rows in view gets an xterm decoration on the top layer, an opaque
// bar over its cells (broadcast.css .bc-term). Only as drawn: a selection and Copy keep the real text. Read at most
// every 120 ms as the terminal renders; a row's lines joined where xterm wrapped them, cells counted by their widths (a
// wide character is two). A span's bar stays while its row says the same; one whose row changed goes as that row is
// read again, xterm disposes one whose row left the scrollback, and every one goes as Broadcast mode goes off
import type { IBufferCell, IDecoration, IMarker, Terminal } from '@xterm/xterm'
import { privateSpans } from '../../shared/secrets'
import { broadcastOn, onBroadcast } from './broadcast'

type Bar = { d: IDecoration; m: IMarker; x: number; w: number; text: string }
type Want = { y: number; x: number; w: number; text: string }

// a logical line from row s on (its wrapped rows with it): its text, and each code unit's row, cell and cell width
export function lineCells(rowAt: (y: number) => { isWrapped: boolean; length: number; getCell(x: number, c?: IBufferCell): IBufferCell | undefined } | undefined, s: number) {
  let text = ''
  const at: { y: number; x: number; w: number }[] = []
  for (let y = s; ; y++) {
    const line = rowAt(y)
    if (!line || (y > s && !line.isWrapped)) break
    for (let x = 0; x < line.length; x++) {
      const c = line.getCell(x)
      const w = c?.getWidth() ?? 1
      if (!c || w === 0) continue // a wide character's second cell
      const ch = c.getChars() || ' '
      for (let i = 0; i < ch.length; i++) at.push({ y, x, w })
      text += ch
    }
  }
  return { text, at }
}
// a span's cells, a piece per row it's on
export function spanBars(at: { y: number; x: number; w: number }[], start: number, end: number, text: string): Want[] {
  const out: Want[] = []
  for (let i = start; i < end; i++) {
    const c = at[i]
    if (!c) break
    const last = out.at(-1)
    if (last && last.y === c.y) {
      if (c.x >= last.x + last.w) last.w = c.x + c.w - last.x
    } else out.push({ y: c.y, x: c.x, w: c.w, text: '' })
  }
  for (const b of out) b.text = text
  return out
}

export function termBroadcast(term: Terminal) {
  let bars: Bar[] = []
  let due = 0
  let last = 0
  const drop = (b: Bar) => (b.d.dispose(), b.m.dispose()) // its marker too: a decoration's dispose leaves it in the buffer
  const clear = () => (bars.forEach(drop), (bars = []))
  const paint = () => {
    due = 0
    last = performance.now()
    if (!broadcastOn()) return clear()
    const buf = term.buffer.active
    const top = buf.viewportY, end = top + term.rows
    const row = (y: number) => buf.getLine(y)
    const want: Want[] = []
    let s = top
    while (s > 0 && row(s)?.isWrapped) s-- // the line the first row in view is part of
    for (let y = s; y < end; ) {
      const { text, at } = lineCells(row, y)
      const rows = Math.max(1, new Set(at.map(c => c.y)).size)
      if (text.trim().length >= 5) for (const p of privateSpans(text)) want.push(...spanBars(at, p.start, p.end, text.slice(p.start, p.end)).filter(b => b.y >= top && b.y < end))
      y += rows
    }
    const kept: Bar[] = []
    for (const b of bars) {
      if (b.m.isDisposed) continue
      if (b.m.line < top || b.m.line >= end) kept.push(b) // out of view: as it was till it's read again
      else {
        const i = want.findIndex(w => w.y === b.m.line && w.x === b.x && w.w === b.w && w.text === b.text)
        if (i >= 0) want.splice(i, 1), kept.push(b)
        else drop(b)
      }
    }
    bars = kept
    const cur = buf.baseY + buf.cursorY
    for (const w of want) {
      const m = term.registerMarker(w.y - cur) as IMarker | undefined
      const d = m && term.registerDecoration({ marker: m, x: w.x, width: w.w, height: 1, layer: 'top' })
      if (!m || !d) {
        m?.dispose()
        continue
      }
      d.onRender(el => el.classList.add('bc-term'))
      bars.push({ d, m, x: w.x, w: w.w, text: w.text })
    }
  }
  const soon = () => {
    if (due) return
    due = window.setTimeout(paint, Math.max(0, 120 - (performance.now() - last)))
  }
  const subs = [term.onRender(() => broadcastOn() && soon()), term.onScroll(() => broadcastOn() && soon())]
  const off = onBroadcast(soon)
  soon()
  return {
    dispose() {
      clearTimeout(due)
      subs.forEach(s => s.dispose())
      off()
      clear()
    },
  }
}
