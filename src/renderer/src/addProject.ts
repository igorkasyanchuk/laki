// a folder added as a project; one a cloud service syncs (R381) asks first: null when you'd rather not
import { SYNC_RISK } from '../../shared/cloudFolder'
import type { Project } from '../../shared/types'
import { ask } from './ui'

type Call = <T>(method: 'projectAdd', p: { path: string; ask?: true }) => Promise<T>
export async function addProject(call: Call, path: string): Promise<Project | null> {
  const r = await call<Partial<Project> & { syncedBy?: string }>('projectAdd', { path, ask: true })
  if (r.id || !r.syncedBy) return r as Project
  return (await ask(`This folder is synced by ${r.syncedBy}`, { text: SYNC_RISK, ok: 'Add anyway' })) ? call<Project>('projectAdd', { path }) : null
}
