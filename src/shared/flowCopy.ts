// U306: blocks of a workflow copied and put back, in it or in another (the editor's ⌘C, ⌘V, ⌘D and Duplicate). Pure:
// test/workflow-blocks.test.ts
import { type Block, MAX_BLOCKS, renameBlock, type Workflow } from './workflow.ts'

const idsOf = (blocks: Block[]) => blocks.flatMap(b => [b.id, ...(b.children ?? []).map(c => c.id)]) // a parallel's, a for-each's too
// an id none of these: the base's, else with a number (agent2)
export function freeIn(ids: Set<string>, base: string) {
  let id = base
  for (let n = 2; ids.has(id); n++) id = `${base.slice(0, 38)}${n}` // ID's 41 at most
  return id
}
// the picked ones as they are, where the canvas draws them (at); the start is never one
export const copyBlocks = (wf: Workflow, ids: string[], at: Map<string, [number, number]>): Block[] =>
  wf.blocks.filter(b => ids.includes(b.id) && b.kind !== 'start').map(b => structuredClone({ ...b, ...(at.has(b.id) && { at: at.get(b.id) }) }))

// into wf: ids no block there has, the ways, sessions and {{steps.<id>…}} between them following; a way to one not among
// them goes. shift: how far to the side they go, past what's there (Workflows.tsx, which knows a block's size). Their new ids
export function pasteBlocks(wf: Workflow, blocks: Block[], shift: (b: Block[]) => number = () => 0): string[] {
  if (wf.blocks.length + blocks.length > MAX_BLOCKS) throw new Error(`${MAX_BLOCKS} blocks at most: ${wf.blocks.length} here, ${blocks.length} more to add`)
  const put: Workflow = { ...wf, blocks: structuredClone(blocks) }
  const [there, all] = [new Set(idsOf(wf.blocks)), new Set([...idsOf(wf.blocks), ...idsOf(put.blocks)])]
  const kind = new Map(put.blocks.flatMap(b => [b, ...(b.children ?? [])]).map(b => [b.id, b.kind]))
  for (const id of idsOf(put.blocks)) {
    if (!there.has(id)) continue
    const to = freeIn(all, id.replace(/\d+$/, '') || kind.get(id)!)
    renameBlock(put, id, to)
    all.add(to)
  }
  const mine = new Set(idsOf(put.blocks))
  const names = new Set(wf.blocks.map(b => b.name))
  const dx = shift(put.blocks)
  for (const b of put.blocks) {
    for (const [k, v] of Object.entries(b.to ?? {})) if (!mine.has(v)) delete b.to![k]
    for (const o of b.options ?? []) if (o.to && !mine.has(o.to)) delete o.to
    if (b.max?.to && !mine.has(b.max.to)) delete b.max.to
    if (b.session && !['run', 'new'].includes(b.session) && !mine.has(b.session)) delete b.session // its tab: the run's again
    if (b.name && names.has(b.name)) b.name = `${b.name} (copy)`
    if (b.at) b.at = [b.at[0] + dx, b.at[1]]
  }
  wf.blocks.push(...put.blocks)
  return put.blocks.map(b => b.id)
}
