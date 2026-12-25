// U168: leftovers (shared/leftover.ts) in the view, and their Remove: the user's alone, one at a time, its record in
// state.json and nothing else: no git, no teardown script, no branch, folder, artifact or chat. No sweep, on purpose:
// nothing here runs at load, on a tick, on an archive or on a delete
import { leftoversOf } from '../shared/leftover.ts'
import type { Tab, Workspace } from '../shared/types.ts'
import { changed, closeTab, log, sessions, state } from './core.ts'
import { save } from './stateSave.ts'

type Kept = { kind: 'tab' | 'workspace'; id: string; tabs: Tab[]; ws?: Workspace }
const kept: Kept[] = [] // Undo's, in memory
const KEPT = 10
const running = (id: string) => (s => !!s && !s.exited)(sessions.get(id))

export function leftoversView() {
  const l = leftoversOf(state)
  // Recording mode: neither names nor ids made from them
  return !l.length ? undefined : state.settings?.recording ? l.map(x => ({ ...x, name: x.kind === 'tab' ? 'A tab' : 'A workspace', why: `Its ${x.kind === 'tab' ? 'workspace' : 'project'} is gone` })) : l
}
export function leftoverRm(p: { kind?: string; id?: string }) {
  const l = leftoversOf(state).find(x => x.kind === p.kind && x.id === p.id)
  if (!l) {
    const there = p.kind === 'tab' ? state.tabs.some(t => t.id === p.id) : state.workspaces.some(w => w.id === p.id)
    throw new Error(there ? `not removed: its ${p.kind === 'tab' ? 'workspace' : 'project'} is there` : 'it’s gone already')
  }
  const ws = l.kind === 'workspace' ? state.workspaces.find(w => w.id === l.id) : undefined
  const tabs = state.tabs.filter(t => (ws ? t.workspace === ws.id : t.id === l.id))
  if (tabs.some(t => running(t.id))) throw new Error('still running: stop it first')
  kept.push({ kind: l.kind, id: l.id, tabs: structuredClone(tabs), ...(ws && { ws: structuredClone(ws) }) })
  if (kept.length > KEPT) kept.shift()
  for (const t of tabs) closeTab(t.id)
  if (ws) state.workspaces = state.workspaces.filter(w => w !== ws)
  log(`leftover ${l.kind} ${l.id} removed from the list (${l.why})${ws?.storage ? `; its storage folder stays: ${ws.storage}` : ''}`)
  save()
  changed()
  return { removed: l.name }
}
export function leftoverBack(p: { kind?: string; id?: string }) {
  const i = kept.findLastIndex(x => x.kind === p.kind && x.id === p.id)
  if (i < 0) throw new Error('can’t be brought back: Laki restarted since, or it was long ago')
  const [k] = kept.splice(i, 1)
  if (k.ws && !state.workspaces.some(w => w.id === k.id)) state.workspaces = [...state.workspaces, k.ws]
  state.tabs = [...state.tabs, ...k.tabs.filter(t => !state.tabs.some(x => x.id === t.id))]
  save()
  changed()
}
export const leftoverApi = { leftoverRm: (p: Parameters<typeof leftoverRm>[0]) => leftoverRm(p), leftoverBack: (p: Parameters<typeof leftoverBack>[0]) => leftoverBack(p) }
