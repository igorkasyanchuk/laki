// U136: the files of the Reader's turn card (Reader.tsx TurnCard): a click on one shows its changes under it, 40 lines at
// most, and Open in Changes for the rest; the diff is asked for once a turn, with the first one opened
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import type { TabView } from '../../shared/types'
import { DiffRows, diffByFile, type FileDiff, lineClass } from './Diff'
import { peekSay } from './readerTurns'

type Api = {
  drag?: (tab: TabView, path: string) => void
  turnFiles?: (tab: TabView) => Promise<string>
  turnFile?: (tab: TabView, path: string) => void
}
const NONE = {}
export function TurnFiles({ tab, api }: { tab: TabView; api: Api }) {
  const c = tab.changes!
  const id = useId()
  const [open, setOpen] = useState<string>()
  const [diff, setDiff] = useState<{ at: number; of?: Map<string, FileDiff>; err?: string }>()
  const [slow, setSlow] = useState(false) // Reading… only once it takes a while
  const asked = useRef<number>(undefined)
  const now = diff?.at === c.at ? diff : undefined
  useEffect(() => {
    if (open === undefined || asked.current === c.at || !api.turnFiles) return
    const at = c.at
    asked.current = at
    const got = (d: { of?: Map<string, FileDiff>; err?: string }) => asked.current === at && (d.err && (asked.current = undefined), setDiff({ at, ...d })) // a later turn's asked meanwhile: that one's
    const wait = setTimeout(() => setSlow(true), 200)
    void api
      .turnFiles(tab)
      .then(t => got({ of: diffByFile(t) }), (e: Error) => got({ err: e.message }))
      .finally(() => (clearTimeout(wait), setSlow(false)))
  }, [open, c.at, tab.id])
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    const rows = d ? [...e.currentTarget.querySelectorAll<HTMLElement>('button.rd-turn-file')] : []
    const i = rows.indexOf(document.activeElement as HTMLElement)
    if (i >= 0) e.preventDefault(), rows[i + d]?.focus()
  }
  return (
    <div className="rd-turn-files" onKeyDown={keys}>
      {c.files.map((f, i) => {
        const on = open === f.path
        const drag = api.drag && f.status !== 'D' && { draggable: true, onDragStart: (e: React.DragEvent) => (e.preventDefault(), api.drag!(tab, f.path)) }
        const row = (
          <>
            <span className={`st st-${f.status}`}>{f.status}</span>
            <span className="mono small grow">{f.path}</span>
            <span className="mono small">
              {f.add > 0 && <span className="add">+{f.add}</span>} {f.del > 0 && <span className="del">−{f.del}</span>}
            </span>
          </>
        )
        if (!api.turnFiles) return <div key={f.path} className="rd-turn-file" {...drag} data-tip={drag ? `${f.path} · drag it to Finder or any app` : undefined}>{row}</div>
        const p = on && now?.of ? peekSay(f.status, now.of.get(f.path)?.lines.length) : undefined
        return (
          <div key={f.path} className={on ? 'rd-turn-open' : undefined}>
            <button type="button" className="rd-turn-file" aria-expanded={on} aria-controls={on ? `${id}-${i}` : undefined} onClick={() => setOpen(on ? undefined : f.path)} {...drag} data-tip={`${f.path}${drag ? ' · drag it to Finder or any app' : ''}`}>
              {row}
            </button>
            {on && (
              <div id={`${id}-${i}`} className="rd-turn-peek" role="region" aria-label={`Changes in ${f.path}`}>
                {now?.err ? <div className="warn small">{now.err}</div> : !p ? slow && <div className="muted small">Reading…</div> : p.say ? <div className="muted small">{p.say}</div> : (
                  <div className="sp-diff"><DiffRows fd={(d => ({ ...d, lines: d.lines.slice(0, p.lines) }))(now!.of!.get(f.path)!)} split={false} cls={l => lineClass(l)} row={() => NONE} head={l => l.text} /></div>
                )}
                {(p || now?.err) && api.turnFile && (
                  <div className="muted small rd-turn-more">
                    {!!p?.more && `${p.more} more line${p.more === 1 ? '' : 's'} · `}
                    <button type="button" className="link" onClick={() => api.turnFile!(tab, f.path)}>Open in Changes</button>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
      {c.n > c.files.length && <div className="muted small">and {c.n - c.files.length} more</div>}
    </div>
  )
}
