// V21: what a diagram node's ref (specmd.ts DiagramNode.ref: a laki://ws/<id> link, a PR's https URL, or "step: <a line
// of the spec's checklist>") points at, and its state now, from the window's view: nothing stored. Pure (test/units:
// nodeState); diagram.tsx draws the mark and its words under a node, the page hands it DiagramLinks
export type NodeMark = 'working' | 'asks' | 'idle' | 'merged' | 'open' | 'failed' | 'done'
export type NodeState = { mark: NodeMark; words: string }
export type Step = { text: string; done: boolean }
type ViewLike = {
  workspaces: { id: string; name?: string; archived?: boolean; pr?: { number: number; url: string; state: string; checks: string } }[]
  tabs: { workspace: string; kind: string; status?: string; failed?: unknown }[]
}
// what a diagram's page gives its nodes: their state, a click's open, the Link field's picks
export type DiagramLinks = { stateOf: (ref: string) => NodeState | undefined; open: (ref: string) => void; options: { value: string; label: string }[] }

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase()
const prState = (pr: { number: number; state: string; checks: string }): NodeState =>
  pr.state === 'MERGED' ? { mark: 'merged', words: `#${pr.number} merged` } : pr.state === 'CLOSED' ? { mark: 'failed', words: `#${pr.number} closed` } : pr.checks === 'fail' ? { mark: 'failed', words: `#${pr.number} checks failed` } : { mark: 'open', words: `#${pr.number} open${pr.checks === 'pass' ? ' · checks pass' : ''}` }

// undefined: no ref, or what it points at is gone
export function nodeState(ref: string | undefined, view: ViewLike | undefined, steps: Step[] = []): NodeState | undefined {
  if (!ref || !view) return undefined
  const step = /^step:\s*(.+)$/is.exec(ref)
  if (step) return (s => (s ? (s.done ? { mark: 'done', words: 'done' } : { mark: 'open', words: 'to do' }) : undefined))(steps.find(s => same(s.text, step[1])))
  const ws = /^laki:\/\/ws\/([^/?#]+)/i.exec(ref)
  if (ws) {
    const id = (() => { try { return decodeURIComponent(ws[1]) } catch { return ws[1] } })()
    const w = view.workspaces.find(x => x.id === id)
    if (!w) return undefined
    if (w.archived) return { mark: 'done', words: 'archived' }
    // V23: an agent still at it comes before its merged PR: not done yet (doneOf), both said
    const merged = w.pr?.state === 'MERGED' ? prState(w.pr) : undefined
    const now = (mark: NodeMark, words: string): NodeState => ({ mark, words: merged ? `${merged.words} · ${words}` : words })
    const agents = view.tabs.filter(t => t.workspace === w.id && t.kind === 'agent')
    if (agents.some(t => t.status === 'waiting')) return now('asks', 'asks you')
    if (agents.some(t => t.failed)) return now('failed', 'failed')
    if (agents.some(t => t.status === 'running')) return now('working', 'working')
    return merged ?? { mark: 'idle', words: 'idle' }
  }
  const pr = /^https:\/\//i.test(ref) ? view.workspaces.find(x => x.pr?.url === ref)?.pr : undefined
  return pr ? prState(pr) : undefined
}
// a spec's checklist (its Markdown's "- [ ]" and "- [x]" lines)
export const stepsOf = (md: string | undefined): Step[] => [...(md ?? '').matchAll(/^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/gm)].map(m => ({ text: m[2].trim(), done: m[1] !== ' ' }))
// the block's head: "2 of 6 done" (of the nodes with a ref; merged counts as done), when any has one
export function doneOf(nodes: { ref?: string }[], stateOf?: (ref: string) => NodeState | undefined) {
  const linked = nodes.filter(n => n.ref)
  if (!linked.length || !stateOf) return undefined
  return `${linked.filter(n => (m => m === 'done' || m === 'merged')(stateOf(n.ref!)?.mark)).length} of ${linked.length} done`
}
// the Link field's picks: the live workspaces, their PRs, the spec's steps
export const linkOptions = (view: ViewLike, steps: Step[] = []) => [
  ...view.workspaces.filter(w => !w.archived).map(w => ({ value: `laki://ws/${encodeURIComponent(w.id)}`, label: `Workspace: ${w.name || w.id}` })),
  ...view.workspaces.flatMap(w => (w.pr ? [{ value: w.pr.url, label: `PR #${w.pr.number}: ${w.name || w.id}` }] : [])),
  ...steps.map(s => ({ value: `step: ${s.text}`, label: `Step: ${s.text}` })),
]

// U25: what @ offers in a spec (SpecEditor): the live workspaces, their PRs, the bots (with Bots on); the Specs page adds
// its specs. Each a link: a laki:// one only selects, never starts anything
export type SpecMention = { group: 'Workspaces' | 'PRs' | 'Specs' | 'Bots'; name: string; href: string; sub?: string }
export const specMentions = (view: ViewLike & { bots?: { id: string; name: string }[] }, bots = false): SpecMention[] => [
  ...view.workspaces.filter(w => !w.archived).map(w => ({ group: 'Workspaces' as const, name: w.name || w.id, href: `laki://ws/${encodeURIComponent(w.id)}` })),
  ...view.workspaces.flatMap(w => (w.pr ? [{ group: 'PRs' as const, name: `#${w.pr.number}`, href: w.pr.url, sub: w.name || w.id }] : [])),
  ...(bots ? (view.bots ?? []) : []).map(b => ({ group: 'Bots' as const, name: b.name, href: `laki://bots/${encodeURIComponent(b.id)}` })),
]
