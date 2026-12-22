// C31: a run of tool calls in the Reader, each line opening to what it returned (the daemon's chatStep, asked for then
// and kept while the run is there); a run with a failed step opens at the first one. A line with no call id (an older
// chat's, an ACP agent's): as it was, text alone
import { useEffect, useRef, useState } from 'react'
import { linkify } from './MarkdownView'
import { Icon } from './ui'

export type StepOut = { text: string; cut?: number; failed?: true; gone?: true }
type Got = StepOut | { err: string }

export function ToolSteps({ text, ids = [], bad = [], load }: { text: string; ids?: string[]; bad?: number[]; load: (id: string) => Promise<StepOut> }) {
  const lines = text.split('\n')
  const box = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false) // its run is open: nothing asked for before
  const [open, setOpen] = useState<Set<number>>() // none yet: the first failed one
  const [got, setGot] = useState<Record<string, Got>>({})
  useEffect(() => {
    const d = box.current?.closest('details')
    const on = () => setSeen(!!d?.open)
    on()
    d?.addEventListener('toggle', on)
    return () => d?.removeEventListener('toggle', on)
  }, [])
  const shown = open ?? new Set(bad.slice(0, 1))
  const asked = useRef(new Set<string>())
  const wants = seen ? [...shown].map(i => ids[i]).filter(id => id && !got[id]) : []
  useEffect(() => {
    for (const id of wants) {
      if (asked.current.has(id)) continue
      asked.current.add(id)
      load(id).then(
        r => setGot(g => ({ ...g, [id]: r })),
        (e: Error) => setGot(g => ({ ...g, [id]: { err: e.message } })),
      )
    }
  }, [wants.join()])
  // one still running (nothing for it yet), or a failed read: asked again as it's opened again
  const toggle = (i: number) => {
    const on = !shown.has(i)
    const g = got[ids[i]]
    if (on && g && ('err' in g || g.gone)) asked.current.delete(ids[i]), setGot(({ [ids[i]]: _, ...rest }) => rest)
    setOpen(new Set(on ? [...shown, i] : [...shown].filter(j => j !== i)))
  }
  return (
    <div className="rd-steps" ref={box}>
      {lines.map((l, i) => {
        const id = ids[i]
        if (!id) return <div key={i} className="rd-step">{linkify(l)}</div>
        const on = shown.has(i)
        const g = got[id]
        return (
          <div key={i} className={bad.includes(i) ? 'rd-step bad' : 'rd-step'}>
            {/* the whole line opens it, a link in it its page: the button inside is the keyboard's and a screen reader's */}
            <div className="rd-step-line" onClick={e => (e.target as Element).closest('a, button') || String(getSelection()) || toggle(i)}>
              <button type="button" aria-expanded={on} aria-label={`What it returned: ${l}`} data-tip={on ? undefined : 'What it returned'} onClick={() => toggle(i)}>
                <Icon name={on ? 'chevron' : 'chevronRight'} size={11} />
              </button>
              <span>{linkify(l)}</span>
              {bad.includes(i) && <span className="rd-tool-fail">failed</span>}
            </div>
            {on && (!g ? <div className="muted small">Reading…</div> : 'err' in g ? <div className="warn small">{g.err}</div> : g.gone ? <div className="muted small">Nothing in its chat's file: still running, or the chat was compacted or replaced since</div> : <pre>{g.text ? linkify(g.text) : <span className="muted">No output</span>}</pre>)}
          </div>
        )
      })}
    </div>
  )
}
