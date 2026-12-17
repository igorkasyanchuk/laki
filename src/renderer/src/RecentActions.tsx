// U41: ⌘K › Recent actions: the last half hour's Undo, and the errors shown, after their toast went (recent.ts)
import { useEffect, useReducer, useState, useSyncExternalStore } from 'react'
import { ago } from './Info'
import { Modal } from './panels'
import { recent, recentOf, recentShown, type RecentShow } from './recent'
import { said } from './text'
import { Icon } from './ui'
import './drafts.css'

export function RecentActions({ onClose }: { onClose: () => void }) {
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const t = setInterval(tick, 30_000) // its times, and what's past the half hour
    return () => clearInterval(t)
  }, [])
  const all = recentOf(useSyncExternalStore(recent.sub, recent.get))
  const [show, setShow] = useState<RecentShow>('all')
  const list = recentShown(all, show).reverse()
  return (
    <Modal title="Recent actions" onClose={onClose}>
      <div className="drafts">
        <p className="muted small">What you can still undo, and errors you may have missed: the last 30 minutes of this window. Reloading the window keeps the errors alone.</p>
        {all.length > 0 && (
          <div className="row">
            <span className="seg" role="group" aria-label="What to show">
              {([['all', 'All'], ['err', 'Errors'], ['undo', 'Undo']] as const).map(([k, words]) => (
                <button type="button" key={k} className={show === k ? 'on' : ''} aria-pressed={show === k} onClick={() => setShow(k)}>
                  {words}
                </button>
              ))}
            </span>
            <span className="grow" />
            <button type="button" className="link small" onClick={recent.clear}>
              Clear
            </button>
          </div>
        )}
        {!list.length && <p className="muted">{all.length ? 'None of these.' : 'Nothing yet.'}</p>}
        {list.map(x => (
          <div key={x.id} className="draft-row">
            <Icon name={x.err ? 'alertCircle' : x.undone ? 'check' : 'undo'} size={14} />
            <div className="grow">
              <div className="small recent-text">{x.text}</div>
              <div className="muted small">{ago(x.at)}</div>
              {x.why && <div className="err small">Not undone: {x.why}</div>}
            </div>
            {x.err && (
              <button type="button" onClick={() => void said(navigator.clipboard.writeText(x.text), "Couldn't copy it")}>
                Copy
              </button>
            )}
            {x.undo && (
              <button type="button" disabled={x.undone || x.busy} onClick={() => void recent.undo(x.id) /* refused: said in its row */}>
                {x.undone ? 'Undone' : 'Undo'}
              </button>
            )}
          </div>
        ))}
      </div>
    </Modal>
  )
}
