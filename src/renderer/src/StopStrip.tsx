// LIMITS: over the box of a tab whose turn Laki stopped (daemon/stopWhy.ts): who and why, for a spend cap how much of it
// was spent; Continue, Remove limit (then it goes on), Change. Stopped to be sent a message: only the words, that turn long
import { useState } from 'react'
import type { StopCap, TabView } from '../../shared/types'
import { api } from './api'
import { clock, said } from './text'
import { Icon, IconButton } from './ui'

export const stopShown = (t: TabView) => !!t.stopped && (t.stopped.sent || (t.status !== 'running' && t.status !== 'waiting'))
// A354: a spend cap holds the tab: its turn ends first, what you send waits; Raise the limit lets it go
function HoldStrip({ tab, may, onChange }: { tab: TabView; may: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  const { why, cap } = tab.capHold!
  const up = () => (setBusy(true), void said(api.call('stopGo', { tab: tab.id, go: true }), 'Not raised').finally(() => setBusy(false)))
  const by = cap.of === '10min' ? ', or as the 10 minutes pass' : cap.of === 'day' ? ', or till tomorrow' : ''
  return (
    <div className="queue-strip show-strip stop-strip" data-dock="bottom" role="status" aria-label={`A spend cap holds ${tab.name}`}>
      <div className="queue-head">
        <Icon name="hourglass" size={13} />
        <span className="queue-what">
          Over {why}{cap.max && <>: <b>{cap.spent}</b> of {cap.max} spent</>}. {tab.status === 'running' ? 'This turn ends first; what you send next waits' : 'What you sent waits'} till it's raised{by}.
        </span>
        {may && cap.of !== 'botMonth' && <button type="button" className="primary" disabled={busy} data-tip={cap.of === '10min' ? "Forgets these 10 minutes' spend: what waits goes now" : 'Adds as much again to this limit: what waits goes now'} onClick={up}>Raise the limit</button>}
        {may && <button type="button" disabled={busy} onClick={onChange}>Change</button>}
      </div>
    </div>
  )
}
export function StopStrip({ tab, may, onChange }: { tab: TabView; may: boolean /* not a phone that only answers */; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  if (!stopShown(tab) && tab.offline) // R373
    return (
      <div className="queue-strip show-strip stop-strip" data-dock="bottom" role="status">
        <div className="queue-head">
          <Icon name="wifiOff" size={13} />
          <span className="queue-what" data-tip={`Since ${clock(tab.offline)}`}>This Mac is offline. {tab.queue?.length ? 'What you sent goes' : 'Its turn goes on'} by itself as the network is back.</span>
        </div>
      </div>
    )
  if (!stopShown(tab)) return tab.capHold ? <HoldStrip tab={tab} may={may} onChange={onChange} /> : null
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
