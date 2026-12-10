// #9 Predict typing on SSH tabs (Settings › Terminal: Off, Auto, Always; Term's predict): what you type shows at once,
// underlined, in an element over the terminal's screen (never xterm's buffer), until the host's echo draws it. Shown
// only once an echo matched the line's first guess (a password prompt echoes nothing: nothing shown), and only for
// printable keys and Backspace at the cursor; Enter, an arrow, a control key or a paste end the guess, and nothing is
// guessed while the program hides the cursor (vim, less, an agent's own caret), on the alternate screen or scrolled
// up. A wrong guess goes as the real echo comes. Auto: once the echo takes over 30 ms (the median of the last 9).
// The cell: .xterm-screen's size over cols and rows, as termCursor.ts. ponytail: a key typed mid-line is drawn as if
// at the end of what's pending; a wide character (CJK, emoji) isn't guessed
import type { IDisposable, Terminal } from '@xterm/xterm'

export type PredictMode = 'off' | 'auto' | 'always'
export const SLOW_MS = 30
const KEY = /^[\x20-\x7e\u00a0-\u024f\u0370-\u052f]{1,8}$/ // one cell each: Latin, Greek, Cyrillic

export function predictTyping(term: Terminal, mode: () => PredictMode | undefined) {
  const screen = term.element?.querySelector<HTMLElement>('.xterm-screen')
  if (!screen) return { input: (_d: string) => {}, output: () => {}, dispose: () => {} }
  const el = document.createElement('div')
  el.className = 'term-predict'
  el.setAttribute('aria-hidden', '')
  el.hidden = true
  screen.append(el)
  let hidden = false // DECTCEM: the program hid the cursor
  let typed = '' // keys the echo hasn't drawn yet, from x0 on row y0 (the buffer's)
  let x0 = 0
  let y0 = 0
  let trust = false // an echo matched a guess on this line
  let sent = 0 // when the first key not echoed yet went
  const lag: number[] = []
  const slow = () => {
    const m = mode()
    if (m === 'always') return true
    if (m !== 'auto' || lag.length < 5) return false
    return [...lag].sort((a, b) => a - b)[lag.length >> 1] > SLOW_MS
  }
  const able = () => (b => !hidden && b.type === 'normal' && b.viewportY === b.baseY)(term.buffer.active)
  const draw = () => {
    if (!typed || !trust || !able() || !slow()) return void (el.hidden = true)
    const cw = screen.clientWidth / term.cols
    const ch = screen.clientHeight / term.rows
    el.style.setProperty('--cw', `${cw}px`)
    el.style.height = `${ch}px`
    el.style.lineHeight = `${ch}px`
    el.style.font = `${term.options.fontSize}px ${term.options.fontFamily}`
    el.style.transform = `translate(${x0 * cw}px, ${(y0 - term.buffer.active.viewportY) * ch}px)`
    el.replaceChildren(...[...typed].map(c => Object.assign(document.createElement('span'), { textContent: c })))
    el.hidden = false
  }
  const end = (keepTrust = false) => ((typed = ''), (sent = 0), (trust = keepTrust && trust), draw())
  const subs: IDisposable[] = [
    term.onScroll(draw),
    term.onResize(() => end()),
    term.parser.registerCsiHandler({ prefix: '?', final: 'h' }, p => ((p as number[]).includes(25) && (hidden = false), false)),
    term.parser.registerCsiHandler({ prefix: '?', final: 'l' }, p => ((p as number[]).includes(25) && ((hidden = true), end()), false)),
  ]
  return {
    // a key as it goes to the host (Term's onData)
    input(d: string) {
      const m = mode()
      if (!m || m === 'off') return
      const b = term.buffer.active
      if (KEY.test(d) && able()) {
        if (!typed) ((x0 = b.cursorX), (y0 = b.baseY + b.cursorY), (sent = performance.now()))
        if (x0 + typed.length + d.length >= term.cols) return end(true) // past the line's end: the host's wrap
        typed += d
        return draw()
      }
      if (d === '\x7f' && typed) return ((typed = typed.slice(0, -1)), draw())
      end(d === '\x7f') // Enter (a password prompt may come next), arrows, control keys, a paste
    },
    // after the host's output is drawn (term.write's callback): what it echoed of the guess, and how long it took
    output() {
      if (sent) (lag.push(performance.now() - sent), lag.length > 9 && lag.shift(), (sent = 0))
      if (!typed) return
      const b = term.buffer.active
      const y = b.baseY + b.cursorY
      if (y !== y0 || b.cursorX < x0) return end()
      const n = b.cursorX - x0
      if (!n) return draw()
      if ((b.getLine(y0)?.translateToString(false, x0, b.cursorX) ?? '') !== typed.slice(0, n)) return end() // a wrong guess: gone
      trust = true
      typed = typed.slice(n)
      x0 = b.cursorX
      if (typed) sent = performance.now()
      draw()
    },
    dispose: () => (subs.forEach(s => s.dispose()), el.remove()),
  }
}
