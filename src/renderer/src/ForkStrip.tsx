// S111: over the box of a workspace on someone else's pull request (daemon/forkHeld.ts): what wasn't brought in, and Run
// setup…, which first shows the command, your files it would copy and what the pull request changed of what it runs
import { useState } from 'react'
import type { ForkLook, WorkspaceView } from '../../shared/types'
import { said } from './text'
import { Icon } from './ui'

const list = (l: string[], more = 0) => `${l.slice(0, 12).join(', ')}${l.length + more > 12 ? ` and ${l.length + more - 12} more` : ''}`

export function ForkStrip({ ws, call, onDiff }: { ws: WorkspaceView; call: (o: { look?: boolean; head?: string }) => Promise<unknown>; onDiff: () => void }) {
  const [look, setLook] = useState<ForkLook>()
  const [busy, setBusy] = useState(false)
  if (!ws.forkHeld) return null
  const n = /\/pull\/(\d+)/.exec(ws.prUrl ?? '')?.[1]
  const go = (o: { look?: boolean; head?: string }) => {
    setBusy(true)
    void said(call(o).then(r => setLook(o.look ? (r as ForkLook) : undefined), e => { setLook(undefined); throw e }), o.look ? "Can't look" : 'Not run').finally(() => setBusy(false))
  }
  return (
    <div className="queue-strip show-strip fork-strip" data-dock="bottom" role="region" aria-label="A fork's pull request">
      <div className="queue-head">
        <Icon name="alertCircle" size={13} />
        <span className="queue-what" data-tip="Its code would run as you, and could read what you copy in">{n ? `PR #${n}` : 'This branch'} is from a fork ({ws.forkHeld}): setup and your ignored files were not brought in</span>
        <button type="button" onClick={onDiff}>Read the diff</button>
        {look ? <button type="button" onClick={() => setLook(undefined)}>Not now</button> : <button type="button" disabled={busy} onClick={() => go({ look: true })}>Run setup…</button>}
      </div>
      {look && (
        <>
        <div className="show-text">
          <div>{look.cmd ? <code>{look.cmd}</code> : look.untrusted ? "The project's .laki.json waits for your trust: its setup runs once you trust it" : 'The project has no setup script'}</div>
          <div>Copies: {look.files.length ? list(look.files, look.more) : 'nothing'}{look.subs && '. Checks out its submodules'}</div>
          <div>Changed in this PR: {!look.moved ? "unknown, git couldn't compare it with its base" : look.moved.length ? <b>{list(look.moved)}</b> : `none of what it runs, ${look.all} file${look.all === 1 ? '' : 's'} in all`}</div>
        </div>
        <div className="show-open"><button type="button" className="primary" disabled={busy} onClick={() => go({ head: look.head })}>{look.cmd ? 'Run setup' : look.files.length || look.subs ? 'Bring them in' : 'Trust this fork'}</button></div>
        </>
      )}
    </div>
  )
}
