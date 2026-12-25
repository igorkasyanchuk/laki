// U170: the window's frame never stays scrolled. styles.css clips it, so nothing should scroll it; this puts it back if
// anything does all the same (a box with hidden alone still scrolls when a focus or a scrollIntoView asks, and stays so till
// a reload): the document, or a box of the frame with no scrollbar. In that scroll's own event, before it's painted:
// what's typed, its caret and what's focused stay. Not where a touch keyboard scrolls the page to its box by right
export function holdFrame() {
  if (matchMedia('(pointer: coarse)').matches) return
  addEventListener(
    'scroll',
    ev => {
      const doc = document.scrollingElement
      const e = ev.target === document ? doc : ev.target
      if (!(e instanceof HTMLElement) || (!e.scrollTop && !e.scrollLeft)) return
      if (e !== doc) {
        if (!e.matches('body, #root, .app, .app > *, .main > *')) return // a box inside a page scrolls as it likes
        const s = getComputedStyle(e)
        if (/auto|scroll/.test(`${s.overflowX} ${s.overflowY}`)) return
      }
      e.scrollTop = e.scrollLeft = 0
    },
    { capture: true, passive: true },
  )
}
