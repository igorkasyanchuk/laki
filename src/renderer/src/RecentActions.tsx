// U41: ⌘K › Recent actions: the last half hour's Undo, and the errors shown, after their toast went (recent.ts)
import { useEffect, useReducer, useSyncExternalStore } from 'react'
import { ago } from './Info'
import { Modal } from './panels'
import { recent, recentOf } from './recent'
import { Icon } from './ui'
import './drafts.css'

export function RecentActions({ onClose }: { onClose: () => void }) {
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const t = setInterval(tick, 30_000) // its times, and what's past the half hour
    return () => clearInterval(t)
  }, [])
  const list = recentOf(useSyncExternalStore(recent.sub, recent.get)).reverse()
  return (
    <Modal title="Recent actions" onClose={onClose}>
      <div className="drafts">
        <p className="muted small">What you can still undo, and errors you may have missed: the last 30 minutes of this window. Reloading the window empties the list.</p>
        {!list.length && <p className="muted">Nothing yet.</p>}
        {list.map(x => (
          <div key={x.id} className="draft-row">
            <Icon name={x.err ? 'alertCircle' : x.undone ? 'check' : 'undo'} size={14} />
            <div className="grow">
              <div className="small recent-text">{x.text}</div>
              <div className="muted small">{ago(x.at)}</div>
              {x.why && <div className="err small">Not undone: {x.why}</div>}
            </div>
            {x.undo && (
              <button type="button" disabled={x.undone || x.busy} onClick={() => void recent.undo(x.id).catch(() => {}) /* said in its row */}>
                {x.undone ? 'Undone' : 'Undo'}
              </button>
            )}
          </div>
        ))}
      </div>
    </Modal>
  )
}
