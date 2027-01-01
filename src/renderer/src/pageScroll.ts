// U159: a page's boxes that scroll (its .page-body, and the ones sel names in it), kept as they move (places.ts
// pagePlaces) and put back when the page came by Back or Forward. What it holds may still be on its way (Bird view's
// screens), so a place not there yet is tried for a moment, until you scroll yourself
import { type RefObject, useLayoutEffect } from 'react'
import { came, pagePlaces, placeKeep } from './places'

const TRIES = 120 // frames: 2 s
export function usePageScroll(page: string, inside: RefObject<HTMLElement | null>, sel = '') {
  useLayoutEffect(() => {
    const body = inside.current?.closest<HTMLElement>('.page-body')
    if (!body) return
    const boxes = () => [body, ...(sel ? body.querySelectorAll<HTMLElement>(sel) : [])]
    const want = came.back ? pagePlaces.get(page)?.at : undefined
    let left = want?.some(([t, l]) => t || l) ? TRIES : 0
    let raf = 0
    const back = () => {
      const all = boxes()
      const there = want!.every(([t, l], i) => !all[i] || ((all[i].scrollTop = t), (all[i].scrollLeft = l), Math.abs(all[i].scrollTop - t) < 2 && Math.abs(all[i].scrollLeft - l) < 2))
      left = there ? 0 : left - 1
      if (left > 0) raf = requestAnimationFrame(back)
    }
    if (left) back()
    const yours = () => (left = 0)
    const moved = () => left || placeKeep(page, { at: boxes().map(b => [b.scrollTop, b.scrollLeft]) })
    for (const e of ['wheel', 'pointerdown', 'keydown'] as const) body.addEventListener(e, yours, { passive: true })
    body.addEventListener('scroll', moved, { capture: true, passive: true })
    return () => {
      cancelAnimationFrame(raf)
      for (const e of ['wheel', 'pointerdown', 'keydown'] as const) body.removeEventListener(e, yours)
      body.removeEventListener('scroll', moved, { capture: true })
    }
  }, [])
}
