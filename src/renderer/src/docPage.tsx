// V95: a Markdown or Word artifact shown big: a centered page (children: .art-md, its notes over it) with its headings in
// a list at its left, the one you're in marked. Where there's no room for the list (docPage.css' container query) it goes
// and the footer's Outline button shows; fewer than MIN headings: no list. Loaded with the big view (Artifacts.tsx)
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type Heading, headingsOf } from './headings'
import { still } from './motion'
import './docPage.css'

const MIN = 3
export function DocPage({ children }: { children: ReactNode }) {
  const page = useRef<HTMLElement>(null)
  const [list, setList] = useState<Heading[]>([])
  const [at, setAt] = useState(0)
  useEffect(() => {
    // read again as what's in it comes (Word's view is a chunk of its own) or changes
    const el = page.current!
    const read = () => setList(was => (now => (now.length === was.length && now.every((h, i) => h.el === was[i].el && h.text === was[i].text) ? was : now))(headingsOf(el)))
    read()
    const mo = new MutationObserver(read)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    return () => mo.disconnect()
  }, [])
  const shown = list.length >= MIN
  useEffect(() => {
    const box = page.current?.closest<HTMLElement>('.art-big')
    if (!shown || !box) return
    // the one whose text is at the view's top quarter, looked at as a heading crosses that line; at its very top the first,
    // at its very end the last in sight (there's no more to scroll it up by)
    const look = () => {
      const r = box.getBoundingClientRect()
      const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4
      setAt(box.scrollTop < 4 ? 0 : Math.max(0, list.findLastIndex(h => h.el.getBoundingClientRect().top <= (end ? r.bottom : r.top + r.height / 4))))
    }
    const io = new IntersectionObserver(look, { root: box, rootMargin: '0px 0px -75% 0px' })
    list.forEach(h => io.observe(h.el))
    box.addEventListener('scrollend', look) // the end reached with no heading crossing it
    return () => (io.disconnect(), box.removeEventListener('scrollend', look))
  }, [list, shown])
  return (
    <div className="doc-page">
      {shown && (
        <nav className="doc-toc" aria-label="Its headings">
          {list.map((h, i) => (
            <button key={i} type="button" aria-current={i === at || undefined} style={{ paddingInlineStart: `calc(var(--sp-3) + ${Math.min(h.level, 4)} * var(--sp-4))` }} onClick={() => h.el.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' })}>
              {h.text}
            </button>
          ))}
        </nav>
      )}
      <article className="doc-sheet" ref={page}>
        {children}
      </article>
    </div>
  )
}
