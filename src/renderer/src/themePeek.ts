// C65: the themes' grid in Settings: one under the pointer or in focus is painted on the window, and while ⌥ is held the
// one in use is back, to compare the two. The button by the search does it for the last one looked at. Nothing is saved
import { useEffect, useRef, useState } from 'react'

export type Peek = { seen?: string; last?: string; held: boolean } // seen: painted now; last: the one before you left the grid
// the theme to paint; undefined: the one in use
export const peekOf = (p: Peek) => (p.held ? (p.seen ? undefined : p.last) : p.seen)

export function useThemePeek(paint: (theme?: string) => void) {
  const now = useRef<Peek>({ held: false })
  const go = useRef(paint)
  go.current = paint
  const [held, setHeld] = useState(false)
  const put = (x: Partial<Peek>) => {
    Object.assign(now.current, x)
    go.current(peekOf(now.current))
    setHeld(now.current.held)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const down = e.type === 'keydown'
      if (e.key !== 'Alt' || down === now.current.held || (down && !now.current.seen)) return
      e.preventDefault() // Alt alone opens the menu on Linux
      put({ held: down })
    }
    const off = () => now.current.held && put({ held: false }) // its keyup goes to the other app
    addEventListener('keydown', key)
    addEventListener('keyup', key)
    addEventListener('blur', off)
    return () => (removeEventListener('keydown', key), removeEventListener('keyup', key), removeEventListener('blur', off))
  }, [])
  const on = () => put({ held: true })
  const off = () => now.current.held && put({ held: false })
  return {
    held,
    enter: (id: string) => put({ seen: id, last: id }),
    leave: () => put({ seen: undefined }),
    button: { onPointerDown: on, onPointerUp: off, onPointerLeave: off, onPointerCancel: off, onKeyDown: (e: { key: string; repeat: boolean; preventDefault: () => void }) => e.key === ' ' && (e.preventDefault(), e.repeat || on()), onKeyUp: (e: { key: string }) => e.key === ' ' && off(), onBlur: off },
  }
}
