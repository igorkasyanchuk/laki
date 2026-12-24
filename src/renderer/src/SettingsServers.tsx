import { useState } from 'react'
import type { Call } from '../../shared/api'
import type { ServerView } from '../../shared/types'
import { words } from './RemoteServers'
import { Group } from './SettingsKit'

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
