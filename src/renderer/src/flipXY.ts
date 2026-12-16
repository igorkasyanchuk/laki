// V24: cards that change column on the Board and tiles that make room on My Desk glide there, both ways (useFlip's, in
// ui.tsx, is for a list). The [data-flip="<id>"] elements under ref, each placed in ref's own box and scroll; read again
// only as key changes (who is where). One that changed its list (data-flip-in: a column scrolls, and would cut it at its
// edge) flies as a copy over the page; else it's moved itself. Skipped as moving() says (Motion: None, Reduce motion,
// the window away), a drag in it, the box itself resized since. held: the one under the pointer, never moved. ponytail: a
// column scrolled since its last change starts its cards from where they were then, as useFlip does
import { useEffect, useLayoutEffect, useRef } from 'react'
import { type Spot, flipMovesXY } from './flip'
import { moving } from './motion'
import { liftCopy } from './ui'

const LIFT = 'var(--lift-2)'
export function useFlipXY(ref: { current: HTMLElement | null }, key: string, held?: string) {
  const last = useRef<{ key: string; w: number; at: Map<string, Spot> }>({ key: '', w: 0, at: new Map() })
  const run = useRef(new Map<string, { a: Animation; end: () => void }>())
  // V34: gone in the middle of one (the Board left): its copy is on the page itself, so it goes too, and no end comes later
  useEffect(() => () => {
    for (const { a, end } of [...run.current.values()]) {
      a.onfinish = null
      a.cancel()
      end()
    }
  }, [])
  useLayoutEffect(() => {
    const box = ref.current
    if (!box || last.current.key === key) return
    const b = box.getBoundingClientRect()
    const els = [...box.querySelectorAll<HTMLElement>('[data-flip]')]
    const was = last.current
    const at = new Map<string, Spot>()
    for (const el of els) {
      const id = el.dataset.flip!
      const going = run.current.get(id) // on its way still: it goes on from where it's drawn
      if (going) {
        const [x = 0, y = 0] = (getComputedStyle(el).translate.match(/-?[\d.]+(?=px)/g) ?? []).map(Number)
        const s = was.at.get(id)
        if (s) was.at.set(id, { ...s, x: s.x + x, y: s.y + y })
        going.a.onfinish = null
        going.a.cancel()
        going.end()
      }
      const r = el.getBoundingClientRect()
      at.set(id, { x: r.left - b.left + box.scrollLeft, y: r.top - b.top + box.scrollTop, in: el.dataset.flipIn })
    }
    last.current = { key, w: box.clientWidth, at }
    if (!was.at.size || was.w !== box.clientWidth || !moving() || box.querySelector('[data-lifted]')) return
    const cs = getComputedStyle(document.documentElement)
    const how = { duration: parseFloat(cs.getPropertyValue('--t-spring')) || 600, easing: cs.getPropertyValue('--spring').trim() || 'ease-out' }
    // done, or moved again meanwhile: its copy gone, itself shown
    const go = (id: string, a: Animation, done: () => void) => {
      const end = () => (run.current.delete(id), done())
      a.onfinish = end
      run.current.set(id, { a, end })
    }
    for (const { id, dx, dy, left } of flipMovesXY(was.at, at) ?? []) {
      const el = els.find(x => x.dataset.flip === id)!
      if (id === held) continue
      const from = [{ translate: `${dx}px ${dy}px`, boxShadow: LIFT }, { translate: '0 0', boxShadow: LIFT }]
      if (!left) {
        go(id, el.animate(from, how), () => {})
        continue
      }
      const copy = liftCopy(el)
      copy.classList.remove('lift')
      Object.assign(copy.style, { pointerEvents: 'none', zIndex: 'var(--z-sticky)' })
      document.body.append(copy)
      el.style.visibility = 'hidden'
      go(id, copy.animate(from, how), () => (copy.remove(), el.style.removeProperty('visibility')))
    }
  })
}
