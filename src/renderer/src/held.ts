// R53: what you just changed, shown before the daemon has saved it, and when it goes: the save failed (the daemon's is
// back at once), or it's saved and the settings moved on since, whoever moved them (another window's edit wins, it needn't
// be what was sent). n: the change's number, so an older save's end says nothing about a newer one; key: the settings as
// they were then. Pure but for useHeld: test/desk.test.ts
import { useEffect, useRef, useState } from 'react'

export type Held<T> = { v: T; n: number; key: string; saved?: true }
type Is<T> = Held<T> | null
export const heldSeen = <T>(h: Is<T>, key: string): Is<T> => (h?.saved && h.key !== key ? null : h)
export const heldSaved = <T>(h: Is<T>, n: number, key: string): Is<T> => (h?.n === n ? heldSeen({ ...h, saved: true }, key) : h)
export const heldFailed = <T>(h: Is<T>, n: number): Is<T> => (h?.n === n ? null : h)

const LATE_MS = 1000 // saved and the settings didn't change (it was the same, or the daemon trimmed it back): what they say then
// the settings' value, or the one held over it; hold: show v until save ends
export function useHeld<T>(saved: T): [T, (v: T, save: Promise<unknown>) => void] {
  const key = JSON.stringify(saved) // every view is a new array: by what it holds
  const now = useRef(key)
  now.current = key
  const count = useRef(0)
  const [held, setHeld] = useState<Is<T>>(null)
  useEffect(() => setHeld(h => heldSeen(h, key)), [key])
  const hold = (v: T, save: Promise<unknown>) => {
    const n = ++count.current
    setHeld({ v, n, key: now.current })
    save.then(
      () => (setHeld(h => heldSaved(h, n, now.current)), setTimeout(() => setHeld(h => heldFailed(h, n)), LATE_MS)),
      () => setHeld(h => heldFailed(h, n)),
    )
  }
  return [held ? held.v : saved, hold]
}
