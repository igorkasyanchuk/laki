// C59: a box's shelf of drafts put aside (daemon/stash.ts), over it: nothing till one is there or its key is pressed, then
// StashChip (its own chunk). App's Stash draft key and a send menu's item reach the box by laki-stash
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { StashRow } from '../../shared/types'
import type { Img } from './PromptInput'

const StashChip = lazy(() => import('./StashChip'))
export const stashBox = (box: Element | null) => void dispatchEvent(new CustomEvent('laki-stash', { detail: box }))
// k: the shelf's (a workspace, bot:<id>); text, images: what the box holds; put: the box with other words
export type StashAt = { k: string; rows?: StashRow[]; text: string; images: Img[]; put: (text: string, images: Img[]) => void }
export function Stash(p: StashAt) {
  const at = useRef<HTMLSpanElement>(null)
  const [asked, setAsked] = useState(0)
  const up = useRef(false) // shown once: it stays, for the last one's Undo and a draft on its way back
  up.current ||= asked > 0 || !!p.rows?.length
  useEffect(() => {
    const on = (e: Event) => at.current?.parentElement?.contains((e as CustomEvent<Element | null>).detail) && setAsked(n => n + 1)
    addEventListener('laki-stash', on)
    return () => removeEventListener('laki-stash', on)
  }, [])
  return (
    <>
      <span ref={at} hidden />
      {up.current && (
        <Suspense fallback={null}>
          <StashChip {...p} asked={asked} />
        </Suspense>
      )}
    </>
  )
}
