// Watch (⌘K's Watch, View › Watch, laki://watch): a calm board for the whole window, to read from across the room while
// agents work: a large tile per workspace whose agent asks, failed, works or just finished (watchTiles.ts),
// asks first. A click opens that tab and leaves; Escape leaves. It only reads the view; its CSS is watch.css (lazy)
import { type CSSProperties, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { tookText } from '../../shared/island'
import { type View, wsShown } from '../../shared/types'
import { escapes, IconButton, usePageMark } from './ui'
import { type WatchTile, watchTiles } from './watchTiles'
import './watch.css'

export function WatchPage({ view, onOpen, onClose }: { view: View; onOpen: (tab: string) => void; onClose: () => void }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000) // its times, and a finished one leaving after 10 minutes
    return () => clearInterval(i)
  }, [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => escapes(e) && !document.querySelector('.overlay') && onClose()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onClose])
  const el = usePageMark() // main's tabs stop drawing under it
  const tiles = watchTiles(view, now)
  // the whole window, over the sidebar too: on .app, as a Modal is (in main, a look's chrome hides any page but Page's)
  return (
    <>
      <div ref={el} hidden />
      {createPortal(<WatchBoard tiles={tiles} now={now} onOpen={onOpen} onClose={onClose} />, document.querySelector('.app') ?? document.body)}
    </>
  )
}

// V59: a working tile's ring, read from across the room: its plan's done of total from the top; no plan, a thin ring
// that only says it still goes (never a made-up percent). Asks and errors keep their word and color
function WatchRing({ plan }: { plan?: [number, number] }) {
  const [done, total] = plan ?? [0, 0]
  return total ? (
    <span className="watch-ring" role="img" aria-label={`${done} of ${total} steps done`} style={{ '--plan': (done / total).toFixed(3) } as CSSProperties}>
      {done}/{total}
    </span>
  ) : (
    <span className="watch-ring going" role="img" aria-label="Still going" />
  )
}

function WatchBoard({ tiles, now, onOpen, onClose }: { tiles: WatchTile[]; now: number; onOpen: (tab: string) => void; onClose: () => void }) {
  return (
    <div className="watch" role="dialog" aria-label="Watch">
      <header className="watch-head">
        <b>Watch</b>
        <span className="grow" />
        <IconButton icon="x" title="Close (Esc)" onClick={onClose} />
      </header>
      {tiles.length ? (
        <ul className="watch-grid" role="list">
          {tiles.map(t => {
            const name = wsShown(t.w)
            return (
              <li key={t.w.id} role="listitem">
                <button type="button" className="watch-tile" data-state={t.state} aria-label={`${name}, ${t.state}${t.ask ? `: ${t.ask}` : ''}`} onClick={() => onOpen(t.tab.id)}>
                  <span className="watch-name">{name}</span>
                  <span className="watch-state">{t.state}</span>
                  <span className="watch-meta">
                    {tookText(now - t.since) || 'now'}
                    {t.cost !== undefined && ` · $${t.cost.toFixed(2)}`}
                  </span>
                  {t.ask && <span className="watch-ask">{t.ask}</span>}
                  {t.state === 'working' && <WatchRing plan={t.plan} />}
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="watch-empty">No agent at work</p>
      )}
    </div>
  )
}
