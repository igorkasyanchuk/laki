// U168: what a row in the lists stands for. ended: its process is over and the tab stayed on purpose (Enter goes on with
// its chat); archived: its workspace is in the archive, Restore brings it back; leftover: its workspace (or a workspace's
// project) is in no list at all, so nothing in Laki can open it. A tab you closed is none of these: it isn't in the list
// (⇧⌘T has it). A workspace whose folder is gone isn't a leftover either: it may be on a disk that isn't mounted, and its
// branch may hold work (Recreate, Choose folder, Archive). Pure: test/leftover.test.ts
import type { Project, Tab, Workspace } from './types.ts'

export type TabLife = 'live' | 'ended' | 'archived' | 'leftover'
export function tabLife(t: { workspace: string; status?: string }, workspaces: Pick<Workspace, 'id' | 'archived'>[]): TabLife {
  const w = workspaces.find(x => x.id === t.workspace)
  return !w ? 'leftover' : w.archived ? 'archived' : t.status === 'exited' ? 'ended' : 'live'
}
export type Leftover = { kind: 'tab' | 'workspace'; id: string; name: string; why: string }
// from the whole state, never from a view that leaves hidden or archived projects out
export function leftoversOf(s: { projects: Pick<Project, 'id'>[]; workspaces: Pick<Workspace, 'id' | 'name' | 'project' | 'archived'>[]; tabs: Pick<Tab, 'id' | 'name' | 'workspace'>[] }): Leftover[] {
  const projects = new Set(s.projects.map(p => p.id))
  return [
    ...s.workspaces.filter(w => !projects.has(w.project)).map(w => ({ kind: 'workspace' as const, id: w.id, name: w.name || w.id, why: `Its project ${w.project} is gone` })),
    ...s.tabs.filter(t => tabLife(t, s.workspaces) === 'leftover').map(t => ({ kind: 'tab' as const, id: t.id, name: t.name, why: `Its workspace ${t.workspace} is gone` })),
  ]
}
