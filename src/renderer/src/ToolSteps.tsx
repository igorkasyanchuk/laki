// C31: a run of tool calls in the Reader, each line opening to what it returned (the daemon's chatStep, asked for then
// and kept while the run is there); a run with a failed step opens at the first one. A line with no call id (an older
// chat's, an ACP agent's): as it was, text alone. V99: no box in it scrolls: an output shows its first lines (a failed
// one's last), a run its first steps, the rest where they are with a click (stepLines.ts)
import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { linkify } from './MarkdownView'
import { outLines, runSteps } from './stepLines'
import { Fold, Icon } from './ui'

export type StepOut = { text: string; cut?: number; failed?: true; gone?: true }
type Got = StepOut | { err: string }

const UNDER_BAR = 56 // the bar over the chat (readerBar.css)
// an output, or an older chat's steps as text; Show less keeps its step in sight (it may have scrolled off above)
export function StepText({ text, failed, cut }: { text: string; failed?: boolean; cut?: number }) {
  const [all, setAll] = useState(false)
  const o = outLines(text, { failed, cut, all })
  const less = (e: MouseEvent<HTMLElement>) => {
    const step = e.currentTarget.closest<HTMLElement>('.rd-step, .rd-tool')
    const box = step?.closest<HTMLElement>('.reader-scroll')
    const off = step && box ? step.getBoundingClientRect().top - box.getBoundingClientRect().top : 0
    flushSync(() => setAll(false))
    if (step && box && off < UNDER_BAR) box.scrollTop += step.getBoundingClientRect().top - box.getBoundingClientRect().top - UNDER_BAR // else it's where it was
  }
  return (
    <>
      <pre className={o.fade && `rd-fade-${o.fade}`}>{linkify(o.text)}</pre>
      {o.left && !o.more && <div className="muted small">{o.left}</div>}
      {o.more ? (
        <button type="button" className="link small" aria-expanded={false} onClick={() => setAll(true)}>
          {o.more}
        </button>
      ) : (
        all && (
          <button type="button" className="link small" aria-expanded onClick={less}>
            Show less
          </button>
        )
      )}
    </>
  )
}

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
  // "Reading…" only for a read that takes a while: most come within a frame or two
  const [slow, setSlow] = useState(false)
  const reading = wants.length > 0
  useEffect(() => {
    if (!reading) return setSlow(false)
    const t = setTimeout(() => setSlow(true), 200)
    return () => clearTimeout(t)
  }, [reading])
  const [every, setEvery] = useState(false) // its steps past the first ones
  const drawn = runSteps(lines.length, bad, every)
  // one still running (nothing for it yet), or a failed read: asked again as it's opened again
  const toggle = (i: number) => {
    const on = !shown.has(i)
    const g = got[ids[i]]
    if (on && g && ('err' in g || g.gone)) asked.current.delete(ids[i]), setGot(({ [ids[i]]: _, ...rest }) => rest)
    setOpen(new Set(on ? [...shown, i] : [...shown].filter(j => j !== i)))
  }
  return (
    <div className="rd-steps" ref={box}>
      {drawn.map(i => {
        const l = lines[i]
        const id = ids[i]
        if (!id) return <div key={i} className="rd-step">{linkify(l)}</div>
        const on = shown.has(i)
        const g = got[id]
        return (
          <div key={i} className={bad.includes(i) ? 'rd-step bad' : 'rd-step'}>
            <div className="rd-step-line">
              <button type="button" aria-expanded={on} data-tip={on ? undefined : 'What it returned'} onClick={() => toggle(i)}>
                <span className={`fold-chev${on ? '' : ' shut'}`}><Icon name="chevron" size={11} /></span>
                <span>{l}</span>
              </button>
              {bad.includes(i) && <span className="rd-tool-fail">failed</span>}
              {(u => u && <span>{linkify(u)}</span>)(/https?:\/\/[^\s"'<>]+/.exec(l)?.[0]) /* a page it read: its link, beside the button */}
            </div>
            <Fold open={on && (!!g || slow)}>
              {shown =>
                shown && (
                  <div className="rd-step-out">
                    {!g ? <div className="muted small">Reading…</div> : 'err' in g ? <div className="warn small">{g.err}</div> : g.gone ? <div className="muted small">Nothing in its chat's file: still running, or the chat was compacted or replaced since</div> : g.text ? <StepText text={g.text} failed={bad.includes(i)} cut={g.cut} /> : <pre><span className="muted">No output</span></pre>}
                  </div>
                )
              }
            </Fold>
          </div>
        )
      })}
      {drawn.length < lines.length && (
        <button type="button" className="link small" onClick={() => setEvery(true)}>
          Show all {lines.length} steps
        </button>
      )}
    </div>
  )
}
