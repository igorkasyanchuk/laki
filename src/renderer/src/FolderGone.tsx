// A project whose folder moved or was renamed (the view's gone, daemon/folderMove.ts): what's gone and where it was,
// Change folder (where the same repo is now: its worktrees and chats kept), Check again and Remove project
import type { Project } from '../../shared/types'
import { api, bridge } from './api'
import { ask, Icon } from './ui'

// toast and fail: the window's (Settings has none: the card goes as it's fixed, a failure in a dialog)
export function FolderGone({ p, toast = () => {}, fail = e => void ask("That didn't work", { text: (e as Error).message, ok: 'OK' }) }: { p: Pick<Project, 'id' | 'name' | 'path'>; toast?: (t: string) => void; fail?: (e: unknown) => void }) {
  const change = async () => {
    const path = bridge ? await bridge.pickFolder() : prompt('Where the folder is now, its full path') // a browser has no folder picker
    if (path) await api.call<{ unlinked?: string[] }>('folderMove', { project: p.id, path }).then(r => toast(r.unlinked?.length ? `Moved. ${r.unlinked.length} worktree${r.unlinked.length === 1 ? '' : 's'} still unlinked: Relink on each` : `${p.name} is at ${path} now`), fail)
  }
  const again = () => void api.call<{ gone: boolean }>('folderMove', { project: p.id }).then(r => toast(r.gone ? `Still nothing at ${p.path}` : `${p.name}'s folder is back`), fail)
  const remove = () =>
    void ask(`Remove project ${p.name}?`, { text: 'Its workspaces leave Laki; its files, wherever they are now, stay.', ok: 'Remove', danger: true }).then(y => void (y && api.call('projectRm', { id: p.id }).then(() => toast(`Removed project ${p.name}`), fail)))
  return (
    <div className="stale-bar" role="alert">
      <Icon name="alertCircle" size={16} />
      <span>
        <b>{p.name}'s folder is gone.</b> Nothing is at {p.path}: moved or renamed? Change folder points the project where it is now; its worktrees and chats stay.
      </span>
      <button onClick={() => void change()}>Change folder</button>
      <button className="ghost" onClick={again}>
        Check again
      </button>
      <button className="ghost" onClick={remove}>
        Remove project
      </button>
    </div>
  )
}
