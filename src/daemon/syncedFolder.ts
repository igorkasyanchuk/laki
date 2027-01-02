// R381: a project in a folder a cloud service syncs (shared/cloudFolder.ts): said as it's added (the window asks first, the
// CLI and an agent's call have it in the answer) and by laki doctor. Nothing is refused or moved
import { realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { syncedBy } from '../shared/cloudFolder.ts'
import { state } from './core.ts'

export function folderSynced(path: string) {
  try {
    return syncedBy(realpathSync(resolve(path)), realpathSync(homedir()))
  } catch {
    return // no such folder (adding it says so), or host:path
  }
}
// ask (the window's): a folder not added yet that's synced comes back as who syncs it alone, nothing added. One in a synced
// project of yours was asked about then; in Terminals' or Browsers' (your home folder) it wasn't
export async function syncedAdd<T extends object>(p: { path: string; ask?: unknown }, add: () => Promise<T>): Promise<T & { syncedBy?: string }> {
  const by = folderSynced(p.path)
  if (by && p.ask === true && !state.projects.some(x => !x.host && !x.archived && `${realpathSync(resolve(p.path))}/`.startsWith(`${x.path}/`) && folderSynced(x.path))) return { syncedBy: by } as T & { syncedBy: string }
  const made = await add()
  return by ? { ...made, syncedBy: by } : made
}
export const syncedProjects = () => state.projects.flatMap(p => (by => (by ? [{ project: p.name, by }] : []))(p.host || p.kind || p.archived ? undefined : folderSynced(p.path)))
