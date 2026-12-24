// X10 (a spike): Servers: other Lakis read through their remote access (daemon/servers.ts), read only. Settings ›
// Remote access › Servers (SettingsServers.tsx) adds one (its link and PIN) or removes it; the sidebar shows each one's projects and
// workspaces with their agents' state, and its asks with Open (its remote page in a Browsers tab). Its own state,
// none of the window's store: the view's `servers` only
import type { ServerView } from '../../shared/types'
import { Icon, IconButton } from './ui'

const browse = (url: string) => window.dispatchEvent(new CustomEvent('laki-browse', { detail: url })) // App's: a Browsers tab
export const words = (s: ServerView) => (s.state === 'up' ? '' : s.state === 'connecting' ? 'connecting…' : (s.why ?? s.state))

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
