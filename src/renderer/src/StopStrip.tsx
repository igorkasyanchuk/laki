// LIMITS: over the box of a tab whose turn Laki stopped (daemon/stopWhy.ts): who and why, for a spend cap how much of it
// was spent; Continue, Remove limit (then it goes on), Change. Stopped to be sent a message: only the words, that turn long
import { useState } from 'react'
import type { StopCap, TabView } from '../../shared/types'
import { api } from './api'
import { clock, said } from './text'
import { Icon, IconButton } from './ui'

export const stopShown = (t: TabView) => !!t.stopped && (t.stopped.sent || (t.status !== 'running' && t.status !== 'waiting'))
export function StopStrip({ tab, may, onChange }: { tab: TabView; may: boolean /* not a phone that only answers */; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  if (!stopShown(tab)) return null
  const { why, at, sent, cap } = tab.stopped!
  const run = (p: Promise<unknown>, bad: string) => (setBusy(true), void said(p, bad).finally(() => setBusy(false)))
  const go = () => api.call('stopGo', { tab: tab.id, go: true })
  // the setting it came from, by the same calls Settings makes
  const off = (c: StopCap): Promise<unknown> => {
    const [kind, id] = (c.of === '10min' && c.id?.split(/:(.*)/)) || []
    if (c.of === 'ws') return api.call('wsSet', { id: tab.workspace, cap: null })
    if (c.of === 'day') return api.call('settingsSet', { dayCap: null })
    if (c.of !== '10min') return api.call('botSet', { id: c.id!, ...(c.of === 'bot' ? { cap: null } : { capMonth: null }) })
    return kind === 'bot' ? api.call('botSet', { id: id!, burnCap: null }) : kind === 'project' ? api.call('projectSet', { id: id!, burnCap: null }) : api.call('settingsSet', { burnCap: null })
  }
  return (
    <div className="queue-strip show-strip stop-strip" data-dock="bottom" role="status" aria-label={`${tab.name}'s turn was stopped`}>
      <div className="queue-head">
        <Icon name="alertCircle" size={13} />
        <span className="queue-what" data-tip={`At ${clock(at)}`}>
          Stopped by {why}{cap?.max && <>: <b>{cap.spent}</b> of {cap.max} spent</>}
        </span>
        {may && !sent && cap?.of !== 'botMonth' && (
          <button type="button" className="primary" disabled={busy} data-tip={cap ? 'Adds as much again to this limit, then it goes on' : 'Tells it to go on'} onClick={() => run(go(), 'Not continued')}>
            Continue
          </button>
        )}
        {may && cap && (
          <>
            <button type="button" disabled={busy} data-tip="Takes this limit away, then it goes on" onClick={() => run(off(cap).then(go), 'Not removed')}>
              Remove limit
            </button>
            <button type="button" disabled={busy} onClick={onChange}>
              Change
            </button>
          </>
        )}
        {may && <IconButton icon="x" title="Dismiss" onClick={() => run(api.call('stopGo', { tab: tab.id }), 'Not dismissed')} />}
      </div>
    </div>
  )
}
