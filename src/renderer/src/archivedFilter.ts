// U362: the Archived workspaces list: which archived ones a search and the filters leave, the newest first
import type { Project, WorkspaceView } from '../../shared/types'
import { wsShown as wsName } from './text.ts'

// its PR: the scan's while it's known, else what Laki kept of it (an archived one isn't scanned)
export const archivedPr = (w: WorkspaceView) => w.pr?.number ?? w.autoArchived ?? w.fix?.pr ?? w.prBody?.pr ?? (Number(/\/(?:pull|merge_requests)\/(\d+)/.exec(w.prUrl ?? '')?.[1]) || undefined)
export type ArchivedKind = 'all' | 'merged' | 'soon'
// soon: Laki, or GitHub (a cloud workspace), deletes it within days
export const archivedIs = (w: WorkspaceView, kind: ArchivedKind) => (kind === 'merged' ? !!w.merged || w.pr?.state === 'MERGED' : kind === 'soon' ? !!w.soon || !!w.csSoon : true)
export function filterArchived(list: WorkspaceView[], projects: Pick<Project, 'id' | 'name'>[], q: string, filter: { project?: string; kind?: ArchivedKind } = {}): WorkspaceView[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const names = new Map(projects.map(p => [p.id, p.name]))
  const said = (w: WorkspaceView) => [wsName(w), w.branch, names.get(w.project), (n => n && `#${n}`)(archivedPr(w))].filter(Boolean).join('\n').toLowerCase()
  return list
    .filter(w => w.archived && !w.term && (!filter.project || w.project === filter.project) && archivedIs(w, filter.kind ?? 'all') && (t => words.every(x => t.includes(x)))(said(w)))
    .sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0) || wsName(a).localeCompare(wsName(b)))
}
