// U150: the Ship sheet's PR description: Write (its field, as tall as its text up to 40vh) or Preview (as GitHub draws it, by
// the chat's own Markdown: raw HTML stays text), kept while the window is open. added: a check box put something at its
// end: scrolled to, and in Preview tinted for a moment (no tint with motion off)
import { useEffect, useRef, useState } from 'react'
import { Markdown } from './MarkdownView'
import { still } from './motion'

let last: 'write' | 'preview' = 'write'
export function ShipBody({ body, onBody, added }: { body: string; onBody: (s: string) => void; added: number }) {
  const [as, setAs] = useState(last)
  const field = useRef<HTMLTextAreaElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const had = useRef(0) // the blocks drawn before the last change
  useEffect(() => {
    if (!added) return
    if (field.current) field.current.scrollTop = field.current.scrollHeight
    const blocks = [...(page.current?.querySelector('.md')?.children ?? [])]
    const now = blocks.slice(Math.min(had.current, blocks.length - 1))
    now[0]?.scrollIntoView({ block: 'nearest' })
    if (!still()) for (const b of now) b.animate([{ backgroundColor: 'color-mix(in srgb, var(--accent) 24%, transparent)' }, { backgroundColor: 'transparent' }], { duration: 1200, easing: 'ease-out' })
  }, [added])
  useEffect(() => void (had.current = page.current?.querySelector('.md')?.childElementCount ?? 0)) // after the tint's
  return (
    <>
      <div className="ship-body-head">
        <span className="small muted" id="ship-body-label">PR body</span>
        <span className="seg" role="group" aria-label="PR body as">
          {(['write', 'preview'] as const).map(k => (
            <button key={k} type="button" className={as === k ? 'on' : ''} aria-pressed={as === k} onClick={() => setAs((last = k))}>
              {k === 'write' ? 'Write' : 'Preview'}
            </button>
          ))}
        </span>
      </div>
      {as === 'write' ? (
        <textarea ref={field} className="ship-field" aria-labelledby="ship-body-label" value={body} onChange={e => onBody(e.target.value)} />
      ) : (
        <div ref={page} className="ship-preview" role="document" aria-label="PR body as GitHub draws it" tabIndex={0}>
          {body.trim() ? <Markdown src={body} /> : <span className="muted">Laki writes nothing: gh fills it from the commits</span>}
        </div>
      )}
    </>
  )
}
