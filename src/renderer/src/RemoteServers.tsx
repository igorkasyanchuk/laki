// X10 (a spike): Servers: other Lakis read through their remote access (daemon/servers.ts), read only. Settings ›
// Remote access › Servers adds one (its link and PIN) or removes it; the sidebar shows each one's projects and
// workspaces with their agents' state, and its asks with Open (its remote page in a Browsers tab). Its own state,
// none of the window's store: the view's `servers` only
import { useState } from 'react'
import type { Call } from '../../shared/api'
import type { ServerView } from '../../shared/types'
import { Group } from './SettingsKit'
import { Icon, IconButton } from './ui'

const browse = (url: string) => window.dispatchEvent(new CustomEvent('laki-browse', { detail: url })) // App's: a Browsers tab
const words = (s: ServerView) => (s.state === 'up' ? '' : s.state === 'connecting' ? 'connecting…' : (s.why ?? s.state))

export function ServersSide({ servers }: { servers: ServerView[] }) {
  return (
    <>
      {servers.map(s => (
        <div key={s.id} className="project srv" role="group" aria-label={`${s.name}, another Laki (read only)`}>
          <div className="project-head">
            <span className="project-icon">
              <Icon name="server" size={12} />
            </span>
            <span className="project-name">{s.name}</span>
            <span className="muted small grow">{words(s)}</span>
            <IconButton icon="externalLink" title={`Open ${s.name}'s page`} onClick={() => browse(s.url)} />
          </div>
          {(s.asks ?? []).map(a => (
            <div key={a.tab} className="srv-ask">
              <span className="srv-dot" data-s="waiting" />
              <span className="grow small">
                <b>{s.workspaces?.find(w => w.id === a.ws)?.name ?? a.ws}</b> · {a.agent}: {a.question}
              </span>
              <button type="button" className="small" onClick={() => browse(s.url)}>
                Open
              </button>
            </div>
          ))}
          {(s.projects ?? []).map(p => (
            <div key={p.id} className="srv-proj">
              <span className="muted small">{p.name}</span>
              {(s.workspaces ?? [])
                .filter(w => w.project === p.id)
                .map(w => (
                  <div key={w.id} className="srv-ws small" data-tip={`${w.name}: ${w.status} (read only)`}>
                    <span className="srv-dot" data-s={w.status} />
                    {w.name}
                  </div>
                ))}
            </div>
          ))}
        </div>
      ))}
    </>
  )
}

// Settings › Remote access › Servers
export function ServersSection({ servers, call }: { servers: ServerView[]; call: Call }) {
  const [link, setLink] = useState('')
  const [pin, setPin] = useState('')
  const [name, setName] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const run = (f: () => Promise<unknown>, ok = '') => (setBusy(true), setSaid(''), f().then(() => setSaid(ok), (e: Error) => setSaid(e.message)).finally(() => setBusy(false)))
  return (
    <Group title="Servers" hint="Another Laki's workspaces and asks in your sidebar, read only, through its remote access">
      {servers.map(s => (
        <div key={s.id} className="tg-row">
          <span className={s.state === 'up' ? 'tg-ok' : 'muted'}>{s.state === 'up' ? `✓ ${s.name}` : s.name}</span>
          <span className="muted small">{words(s) || `${s.workspaces?.length ?? 0} workspaces`}</span>
          <button type="button" disabled={busy} onClick={() => run(() => call('serverRm', { id: s.id }), 'Removed')}>
            Remove
          </button>
        </div>
      ))}
      <div className="tg-row">
        <input className="mono" type="password" value={link} placeholder="https://…/#t=…&k=…" aria-label="Its remote access link" spellCheck={false} autoComplete="off" onChange={e => setLink(e.target.value)} />
        <input value={pin} placeholder="PIN" aria-label="Its PIN" inputMode="numeric" autoComplete="off" onChange={e => setPin(e.target.value)} />
        <input value={name} placeholder="Name (Build box)" aria-label="Name" onChange={e => setName(e.target.value)} />
        <button type="button" className="primary" disabled={busy || !link.trim()} onClick={() => run(() => call('serverAdd', { link: link.trim(), pin: pin.trim(), name: name.trim() }).then(() => (setLink(''), setPin(''), setName(''))), 'Added')}>
          Add
        </button>
      </div>
      {said && <p className="muted small">{said}</p>}
    </Group>
  )
}
