// W71: a workflow's while running: wait: the newest event that came for a workspace while its run was live, one a
// workflow and workspace, till that run ends (workflow.ts waitsLook): in memory whole, in <data>/workflow-waits.json
// (0600) with its secrets out, for a restart meanwhile
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { type Block, type FlowRun, OUTWARD, type WorkflowSource } from '../shared/workflow.ts'
import { log } from './core.ts'
import { dir } from './dir.ts'
import { FIXTURE_MAX } from './flowHeard.ts'
import { redactDeep } from './share.ts'

export type FlowWaiting = { at: number /* its line's in Last events */; name: string; payload: Record<string, unknown>; ws: string; agent?: string; hops: number; wf: { id: string; source: WorkflowSource; project?: string } }
const file = join(dir, 'workflow-waits.json')
const sane = (w: FlowWaiting) => typeof w?.name === 'string' && typeof w.ws === 'string' && typeof w.wf?.id === 'string' && !!w.payload && typeof w.payload === 'object'
export const flowWaits = new Map<string, FlowWaiting>(Object.entries(readJson<Record<string, FlowWaiting>>(file) ?? {}).filter(([, w]) => sane(w)))
// its place taken by a newer one, or (none given) gone
export function flowWait(k: string, w?: FlowWaiting) {
  if (w) flowWaits.set(k, w)
  else if (!flowWaits.delete(k)) return
  const kept = [...flowWaits].map(([k, w]) => [k, { ...w, payload: redactDeep(w.payload) }] as const).filter(([, w]) => JSON.stringify(w.payload).length <= FIXTURE_MAX) // a bigger one: in memory only
  try {
    writeAtomic(file, JSON.stringify(Object.fromEntries(kept)), 0o600)
  } catch (e) {
    log(`workflow events that wait: not kept: ${(e as Error).message}`)
  }
}
// restart: the block by which a run did something others see already (entered: it may have), so it isn't stopped
const acts = (b: Block) => b.kind === 'call' || b.kind === 'bot' || b.kind === 'extension' || (b.kind === 'webhook' && b.method !== 'GET') || (b.kind === 'action' && OUTWARD.includes(b.action ?? ''))
// a parallel's children have no visit of their own: they run as it's entered
export const acted = (r: FlowRun) => r.flow.blocks.flatMap(b => [b, ...(b.children ?? [])].map(x => ({ x, at: b.kind === 'parallel' ? b.id : x.id }))).find(({ x, at }) => acts(x) && Object.keys(r.visits).some(k => k.split('/').includes(at)))?.x
