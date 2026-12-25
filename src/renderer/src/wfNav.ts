// Where the Workflows page is (the index, a workflow, a run), and as App's dialog keeps it (nav), so Back and Forward go
// through them. Pure: test/wf-nav.test.ts
import type { FlowRun, WorkflowItem, WorkflowSource } from '../../shared/workflow.ts'
import { toFile } from '../../shared/workflow.ts'

export type Sel = { id: string; source: WorkflowSource; project?: string }
// block: that one picked as its editor opens (from a run that stopped there: U160)
export type At = { kind: 'index' } | { kind: 'wf'; sel: Sel; block?: string } | { kind: 'draft' } | { kind: 'run'; id: string }
export const navOf = (a: At) => (a.kind === 'index' ? '' : a.kind === 'draft' ? 'draft' : a.kind === 'run' ? `run:${a.id}` : `wf:${JSON.stringify({ id: a.sel.id, source: a.sel.source, project: a.sel.project, block: a.block })}`)
export const atOf = (nav: string): At => (nav === 'draft' ? { kind: 'draft' } : nav.startsWith('run:') ? { kind: 'run', id: nav.slice(4) } : nav.startsWith('wf:') ? (({ block, ...sel }: Sel & { block?: string }): At => ({ kind: 'wf', sel, ...(block && { block }) }))(JSON.parse(nav.slice(3))) : { kind: 'index' })

// Edit this block, on a run that failed, asks or is paused: the block it stands on (a called workflow's: its call block),
// while the file as it is now still has it; changed: the file isn't what this run had (a run keeps its own copy)
export function editBlock(r: Pick<FlowRun, 'status' | 'cur' | 'flow'>, item?: WorkflowItem): { block: string; changed: boolean } | undefined {
  const block = ['failed', 'waiting', 'paused'].includes(r.status) ? r.cur?.split('/')[0] : undefined
  if (!block || !item?.blocks.some(b => b.id === block)) return
  return { block, changed: toFile(item) !== toFile(r.flow) }
}
