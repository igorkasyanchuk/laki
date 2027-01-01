// A project whose folder moved or was renamed (the view's gone, daemon/folderMove.ts): what's gone and where it was,
// Change folder (where the same repo is now: its worktrees and chats kept), Check again and Remove project
import { useState } from 'react'
import type { Project } from '../../shared/types'
import { api, bridge } from './api'
import { ghOutWords } from './text'
import { ask, Icon, IconButton, keep, load } from './ui'

// R136: gh isn't signed in where its PR scans run (host '': this Mac; project: one there, for a terminal on that host).
// ×: until it's signed in and out again (at: since when, the daemon's)
export function GhOut({ host, at, project, termType, toast, fail }: { host: string; at: number; project?: string; termType: (cmd: string, project?: string) => Promise<void>; toast: (t: string) => void; fail: (e: unknown) => void }) {
  const key = `laki.ghOut.${host}`
  const [seen, setSeen] = useState(() => load(key, 0))
  const [asking, setAsking] = useState(false)
  if (seen === at) return null
  const again = () => (setAsking(true), api.call('prRefresh').then(() => toast('Checked'), fail).finally(() => setAsking(false)))
  return (
    <div className="stale-bar soft" role="alert">
      <Icon name="alertCircle" size={16} />
      <span>
        <b>{ghOutWords(host)}.</b> PRs, checks and Ship wait for it: what they show may be old.
      </span>
      {bridge ? <button onClick={() => void termType('gh auth login', host ? project : undefined)}>Sign in</button> : <span className="muted small">Sign in from Laki on your Mac.</span>}
      <button className="ghost" disabled={asking} onClick={() => void again()}>{asking ? 'Checking…' : 'Check again'}</button>
      <IconButton icon="x" title="Dismiss" onClick={() => (keep(key, at), setSeen(at))} />
    </div>
  )
}

// R5: a project whose repo's config says core.bare=true (the view's bare): every worktree breaks; Repair sets it back
export function BareRepo({ p, toast, fail }: { p: Pick<Project, 'id' | 'name'>; toast: (t: string) => void; fail: (e: unknown) => void }) {
  return (
    <div className="stale-bar" role="alert">
      <Icon name="alertCircle" size={16} />
      <span>
        <b>{p.name}'s git says core.bare=true.</b> That breaks every worktree of it (git: "must be run in a work tree"). Repair sets it back to false.
      </span>
      {bridge ? <button onClick={() => void api.call('folderMove', { project: p.id, fixBare: true }).then(() => toast(`${p.name}: core.bare set back to false`), fail)}>Repair</button> : <span className="muted small">Repair it from Laki on your Mac.</span>}
    </div>
  )
}

// toast and fail: the window's (Settings has none: the card goes as it's fixed, a failure in a dialog)
export function FolderGone({ p, toast = () => {}, fail = e => void ask("That didn't work", { text: (e as Error).message, ok: 'OK' }) }: { p: Pick<Project, 'id' | 'name' | 'path' | 'slow'>; toast?: (t: string) => void; fail?: (e: unknown) => void }) {
  const change = async () => {
    const path = await bridge!.pickFolder()
    if (path) await api.call<{ unlinked?: string[] }>('folderMove', { project: p.id, path }).then(r => toast(r.unlinked?.length ? `Moved. ${r.unlinked.length} worktree${r.unlinked.length === 1 ? '' : 's'} still unlinked: Relink on each` : `${p.name} is at ${path} now`), fail)
  }
  const again = () => void api.call<{ gone: boolean }>('folderMove', { project: p.id }).then(r => toast(r.gone ? `Still nothing at ${p.path}` : `${p.name}'s folder is back`), fail)
  const remove = () =>
    void ask(`Remove project ${p.name}?`, { text: 'Its workspaces leave Laki; its files, wherever they are now, stay.', ok: 'Remove', danger: true }).then(y => void (y && api.call('projectRm', { id: p.id }).then(() => toast(`Removed project ${p.name}`), fail)))
  if (p.slow)
    return (
      <div className="stale-bar" role="status">
        <Icon name="clock" size={16} />
        <span data-tip={p.path}>
          <b>{p.name}'s folder isn't answering</b> since {new Date(p.slow).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: its disk may be offline. What you see of it is from before; Laki asks again every 30 seconds.
        </span>
      </div>
    )
  return (
    <div className="stale-bar" role="alert">
      <Icon name="alertCircle" size={16} />
      <span>
        <b>{p.name}'s folder is gone.</b> Nothing is at {p.path}: moved or renamed? Change folder points the project where it is now; its worktrees and chats stay.
      </span>
      {bridge ? (
        <>
          <button onClick={() => void change()}>Change folder</button>
          <button className="ghost" onClick={again}>
            Check again
          </button>
        </>
      ) : (
        <span className="muted small">Change it from Laki on your Mac.</span>
      )}
      <button className="ghost" onClick={remove}>
        Remove project
      </button>
    </div>
  )
}
