// Q1, U187: where the quick bar can send (NewWindow.tsx QuickWindow): a new workspace in each project (the one you last
// made one in first), the agents that wait, then the idle ones, Laki AI last
import { aiOn, type View } from '../../shared/types.ts'

export type Target = { kind: 'new'; project: string; name: string; label: string } | { kind: 'send'; tab: string; name: string; label: string; waiting?: boolean } | { kind: 'ai'; name: string; label: string }
// a target by what it is, not where it is in the list: one picked stays picked as the list changes
export const keyOf = (t: Target) => (t.kind === 'send' ? `send:${t.tab}` : t.kind === 'new' ? `new:${t.project}` : t.kind)
export function quickTargets(view: Pick<View, 'projects' | 'workspaces' | 'tabs' | 'settings'>, last?: string, keep?: string): Target[] {
  const projects = view.projects.filter(p => !p.kind && !p.archived)
  const first = projects.find(p => p.id === last)
  const live = new Map(view.workspaces.filter(w => !w.archived).map(w => [w.id, w]))
  const agents = view.tabs.filter(t => t.kind === 'agent' && live.has(t.workspace) && (t.status === 'waiting' || t.status === 'idle' || keep === `send:${t.id}`)) // the one picked stays while it works (Send queues for it)
  return [
    ...(first ? [first, ...projects.filter(p => p !== first)] : projects).map(p => ({ kind: 'new' as const, project: p.id, name: p.name, label: `New workspace in ${p.name}` })),
    ...[...agents.filter(t => t.status === 'waiting'), ...agents.filter(t => t.status !== 'waiting')].map(t => ({ kind: 'send' as const, tab: t.id, name: t.name, label: `${t.name} · ${(w => w.name || w.id)(live.get(t.workspace)!)}`, ...(t.status === 'waiting' && { waiting: true }) })),
    ...(aiOn(view.settings) ? [{ kind: 'ai' as const, name: 'Laki AI', label: 'Laki AI' }] : []),
  ]
}
// Tab's: one project (the first), the agents, Laki AI: the others are the list's. From d on, one of those: from its start
export function quickTurn(all: Target[], at: Target | undefined, d: number): Target | undefined {
  const some = all.filter((t, i) => t.kind !== 'new' || i === 0)
  const i = Math.max(0, some.findIndex(t => at && keyOf(t) === keyOf(at)))
  return some[(i + d + some.length) % some.length]
}
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '')
// "@word": an agent's name, a project's, then a target Tab goes over with it in its label, then any project with it in its name
export function quickAt(all: Target[], word: string): Target | undefined {
  const w = squash(word)
  if (!w) return
  const is = (t: Target) => squash(t.name) === w
  return all.find(t => t.kind === 'send' && is(t)) ?? all.find(is) ?? all.find((t, i) => (t.kind !== 'new' || i === 0) && squash(t.label).includes(w)) ?? all.find(t => squash(t.name).includes(w))
}
