// U184: rename, duplicate and delete of a file or folder in the Files tab (loaded with the first one): the daemon's
// fileMove, fileCopy, fileRm; a delete's toast has Undo, and where there can't be one it's asked first
import type { TabView } from '../../shared/types'
import type { FileOps } from './SidePanel'
import { ask } from './ui'

type In = {
  call: (method: 'fileMove' | 'fileCopy' | 'fileRm', p: { path: string; to: string; sure?: boolean }) => Promise<{ path?: string; id?: string; ask?: string }> // to: fileMove's
  fail: (e: unknown) => void
  tabs: TabView[] // the workspace's: the one whose last turn changed what goes is named
  done: (text: string, undo?: () => void) => void
  redo: (id: string, then: () => void) => Promise<unknown> // rejects when it's refused: the Undo stays to try again (recent.ts)
  moved?: (from: string, to: string) => void // the open previews follow it
}
export const fileActs = ({ call, fail, tabs, done, redo, moved }: In): FileOps => ({
  move: (path, to) => call('fileMove', { path, to }).then(r => (moved?.(path, r.path!), r.path!)),
  copy: path => call('fileCopy', { path, to: '' }).then(r => r.path, e => (fail(e), undefined)),
  rm: async (path, then) => {
    const name = path.split('/').pop()
    const gone = (sure?: true) => call('fileRm', { path, to: '', sure }).catch(e => (fail(e), undefined))
    let r = await gone()
    if (r?.ask) {
      if (!(await ask(`Delete ${name}?`, { text: `It can't be undone: ${r.ask}.`, ok: 'Delete', danger: true }))) return
      r = await gone(true)
    }
    if (!r) return
    const { id } = r
    then()
    const by = tabs.find(t => t.changes?.files.some(f => f.path === path || f.path.startsWith(`${path}/`)))
    done(`Deleted ${name}${by ? `, which ${by.name} changed in its last turn` : ''}`, id ? () => redo(id, then) : undefined)
  },
})
