// U194: the Reader's big picture goes through all of its chat's: those drawn in it as one opens (a message's, a step's),
// in the chat's order, the ones that come meanwhile at the end; the same viewer as Laki AI's (ChatMedia.tsx MediaBig).
// ponytail: only what's drawn: earlier messages not loaded yet have no pictures here
import { lazy, type ReactNode, type RefObject, Suspense, useEffect, useState } from 'react'
import { picsMore } from './mediaStep'
import { closeTo, openFrom } from './ui'

const MediaBig = lazy(() => import('./ChatMedia').then(m => ({ default: m.MediaBig })))
type Shown = { src: string; name: string; path?: string; el: HTMLImageElement }
const nameOf = (i: HTMLImageElement) => i.alt || (/^data:/.test(i.currentSrc) ? 'Image' : decodeURI(i.currentSrc.split(/[?#]/)[0].split('/').pop() ?? '')) || 'Image'
const picsOf = (col: HTMLElement | null): Shown[] =>
  [...(col?.querySelectorAll<HTMLImageElement>('.md img, .rd-tool-pic img') ?? [])]
    .filter(i => !i.closest('a') && i.currentSrc && i.complete && i.naturalWidth > 0)
    .map(el => ({ src: el.currentSrc, name: nameOf(el), el, ...(el.dataset.path?.startsWith('/') && { path: el.dataset.path }) }))

export function useReaderPics(scroll: RefObject<HTMLElement | null>, onClosed: () => void): [open: (img: HTMLImageElement) => void, view: ReactNode] {
  const [big, setBig] = useState<{ items: Shown[]; at: number } | null>(null)
  const on = !!big
  useEffect(() => {
    const col = scroll.current
    if (!on || !col) return
    const look = () => setBig(b => b && (items => (items === b.items ? b : { ...b, items }))(picsMore(b.items, picsOf(col))))
    const seen = new MutationObserver(look)
    seen.observe(col, { childList: true, subtree: true })
    col.addEventListener('load', look, true) // a picture's own: it doesn't bubble
    return () => (seen.disconnect(), col.removeEventListener('load', look, true))
  }, [on])
  const open = (img: HTMLImageElement) => {
    const items = picsOf(scroll.current)
    const at = items.findIndex(x => x.el === img)
    openFrom(img, () => setBig(at < 0 ? { items: [{ src: img.currentSrc || img.src, name: nameOf(img), el: img }], at: 0 } : { items, at }))
  }
  const close = () => (closeTo(() => setBig(null)), onClosed())
  return [open, big && <Suspense fallback={null}><MediaBig items={big.items} at={big.at} onClose={close} /></Suspense>]
}
