// U128: a list whose page previews run by themselves as they come in sight (pageAuto.ts says which): a bot's chat
// (BotPage.tsx), the Artifacts strip and Larger, a PR's artifacts. A phone, or reduced data: none by itself, a tap runs one
import { createContext, type ReactNode, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { AUTO, autoLive } from './pageAuto'
import { useVisible } from './ui'

type Card = { el: Element; seen: boolean; touched?: number; stopped?: boolean }
let touches = 0 // each touch's count: which is the newest (autoLive)
type Ctx = { live: readonly string[]; set: (k: string, o: Partial<Card> | null) => void }
const Auto = createContext<Ctx>({ live: [], set: () => {} })
export const autoPages = () => !matchMedia('(pointer: coarse)').matches && !matchMedia('(prefers-reduced-data: reduce)').matches && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData

export function AutoPages({ max = AUTO, children }: { max?: number; children: ReactNode }) {
  const cards = useRef(new Map<string, Card>())
  const [live, setLive] = useState<readonly string[]>([])
  const ctx = useMemo(() => {
    const pick = () => {
      const mid = innerHeight / 2
      const at = document.activeElement
      const next = autoLive([...cards.current].map(([k, c]) => {
        if (at?.tagName === 'IFRAME' && c.el.contains(at)) c.touched = ++touches
        const r = c.el.getBoundingClientRect()
        return { k, seen: c.seen, touched: c.touched, stopped: c.stopped, far: Math.abs(r.top + r.height / 2 - mid) }
      }), max)
      setLive(was => (was.length === next.length && next.every(k => was.includes(k)) ? was : next))
    }
    const set: Ctx['set'] = (k, o) => {
      const was = cards.current.get(k)
      if (!o) cards.current.delete(k)
      else if (was) Object.assign(was, o)
      else if (o.el) cards.current.set(k, { el: o.el, seen: false, ...o })
      pick()
    }
    return { pick, set }
  }, [max])
  // a frame that took the keyboard is one you use: the window loses focus to it, or the pointer leaves it (from one
  // frame to the next there's no blur)
  useEffect(() => {
    const f = () => document.activeElement?.tagName === 'IFRAME' && ctx.pick()
    window.addEventListener('blur', f)
    document.addEventListener('pointerover', f, true)
    return () => (window.removeEventListener('blur', f), document.removeEventListener('pointerover', f, true))
  }, [ctx])
  return <Auto.Provider value={useMemo(() => ({ live, set: ctx.set }), [live, ctx])}>{children}</Auto.Provider>
}
// a card of it: el, its box; on: whether it's looked at at all; none: it has no page to run, only when it's seen counts
export function useAutoPage(el: Element | null, on = true, none = false) {
  const { live, set } = useContext(Auto)
  const k = useId()
  const seen = useVisible(el, on)
  useEffect(() => {
    if (!el || !on || none) return
    set(k, { el })
    return () => set(k, null)
  }, [el, on, none, set, k])
  useEffect(() => void (el && on && !none && set(k, { seen })), [seen, el, on, none, set, k])
  const [stopped, setStopped] = useState(false)
  return {
    live: live.includes(k),
    seen,
    stopped,
    run: () => (setStopped(false), set(k, { stopped: false, touched: ++touches })), // yours: it stays
    stop: () => (setStopped(true), set(k, { stopped: true, touched: 0 })),
  }
}
// a card's preview by what's in sight: page, whether it's one that may run; onSeen: as it comes in view (its text
// read) and goes out of it
export function AutoThumb({ page, onSeen, children }: { page: boolean; onSeen: (on: boolean) => void; children: (live: boolean) => ReactNode }) {
  const [el, setEl] = useState<Element | null>(null)
  const a = useAutoPage(el, true, !page)
  useEffect(() => {
    if (!a.seen) return
    onSeen(true)
    return () => onSeen(false)
  }, [a.seen])
  return <span className="art-thumb" ref={setEl}>{children(a.live)}</span>
}
