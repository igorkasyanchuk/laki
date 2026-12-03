// Settings › Terminal › Smooth cursor (termCursorGlide, off by default): an element over the terminal's screen, a cell
// in size, that glides to the cursor's cell (70 ms ease-out on transform) instead of xterm's own (its theme's cursor
// transparent meanwhile). It snaps when moves come faster than 30 ms apart (output streaming), follows cursorStyle
// (block, bar, underline) and cursorBlink, and hides while the terminal hasn't the focus, the program hid it (DECTCEM,
// CSI ?25l) or it's scrolled out of the view. The cell's size: .xterm-screen's over cols and rows (the fit's, no private
// fields). Off under Motion: None and Reduce motion (Term's glide). ponytail: drawn over the WebGL canvas at the
// screen's CSS pixels; at a fractional device pixel ratio it can sit a hair off the canvas's own grid
import type { IDisposable, ITheme, Terminal } from '@xterm/xterm'

export const glideTheme = (t: ITheme): ITheme => ({ ...t, cursor: 'transparent', cursorAccent: t.foreground }) // the cell's text stays readable under it
export function glideCursor(term: Terminal, color: string): () => void {
  const screen = term.element?.querySelector<HTMLElement>('.xterm-screen')
  if (!screen) return () => {}
  const c = document.createElement('div')
  c.className = 'term-cursor'
  c.setAttribute('aria-hidden', '')
  c.style.setProperty('--tc', color)
  screen.append(c)
  let hidden = false // DECTCEM
  let at = 0 // the last move's time
  let was = '' // where it is: a render that leaves it there touches no transition (one going on keeps going)
  let cw = 0
  let ch = 0
  let wasHidden: boolean | undefined
  let wasStyle = ''
  let wasBlink: boolean | undefined
  let wasW = -1
  let wasH = -1
  const measure = () => {
    cw = screen.clientWidth / term.cols
    ch = screen.clientHeight / term.rows
  }
  const place = () => {
    if (!cw || !ch) measure()
    const b = term.buffer.active
    const y = b.baseY + b.cursorY - b.viewportY
    const w = cw
    const h = ch
    const focused = !!term.textarea && document.activeElement === term.textarea // its keys go there (xterm's own focus class waits for the window to be the key one)
    const nextHidden = hidden || !focused || y < 0 || y >= term.rows || !w || !h
    if (nextHidden !== wasHidden) c.hidden = wasHidden = nextHidden
    if (nextHidden) return
    const style = term.options.cursorStyle ?? 'block'
    if (style !== wasStyle) c.dataset.style = wasStyle = style
    const blink = !!term.options.cursorBlink
    if (blink !== wasBlink) c.classList.toggle('blink', (wasBlink = blink))
    if (w !== wasW) ((wasW = w), (c.style.width = `${w}px`))
    if (h !== wasH) ((wasH = h), (c.style.height = `${h}px`))
    const to = `translate(${b.cursorX * w}px, ${y * h}px)`
    if (to === was) return
    const now = performance.now()
    c.classList.toggle('snap', now - at < 30) // moves faster than 30 ms apart (output streaming): no glide
    at = now
    was = to
    c.style.transform = to
  }
  const resized = () => (measure(), place())
  const subs: IDisposable[] = [
    term.onCursorMove(place),
    term.onRender(place),
    term.onScroll(place),
    term.onResize(resized),
    // CSI ?25 h / l: the program shows or hides it (not swallowed: xterm acts on it too)
    term.parser.registerCsiHandler({ prefix: '?', final: 'h' }, p => ((p as number[]).includes(25) && ((hidden = false), queueMicrotask(place)), false)),
    term.parser.registerCsiHandler({ prefix: '?', final: 'l' }, p => ((p as number[]).includes(25) && ((hidden = true), queueMicrotask(place)), false)),
  ]
  const ro = new ResizeObserver(resized)
  ro.observe(screen)
  const ta = term.textarea
  ta?.addEventListener('focus', place)
  ta?.addEventListener('blur', place)
  resized()
  return () => {
    ro.disconnect()
    for (const s of subs) s.dispose()
    ta?.removeEventListener('focus', place)
    ta?.removeEventListener('blur', place)
    c.remove()
  }
}
