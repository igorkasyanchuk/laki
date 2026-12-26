// Every unsent draft in one list (⌘K's Drafts, laki drafts): the text left in each tab's Reader box (core.ts tabDraft),
// in live workspaces, all or one; sent (a busy agent's queued behind its turn, as the box does) or deleted, one or
// several at a time, each said. The user's alone: no agent reads, sends or deletes them (gates.ts)
import { wsShown } from '../shared/types.ts'
import { findTab, findWs, rtOf, send, state, tabDraft, touched } from './core.ts'

export function draftList(p: { ws?: unknown }) {
  const only = typeof p.ws === 'string' && p.ws ? findWs(p.ws).id : undefined
  return state.tabs.flatMap(t => {
    const w = t.draft?.trim() && (!only || t.workspace === only) ? state.workspaces.find(x => x.id === t.workspace) : undefined
    return w && !w.archived ? [{ tab: t.id, name: t.name, ws: w.id, wsName: wsShown(w), preset: t.preset, status: rtOf(t.id).status, text: t.draft! }] : []
  })
}
const tabsOf = (v: unknown) => {
  const ids = (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && !!x)
  if (!ids.length) throw new Error('tabs: the drafts to act on (laki drafts lists them)')
  return [...new Set(ids)].slice(0, 100)
}
// each tab's draft sent (whenIdle, steer: into a running turn where its agent takes that, else queued), then emptied; one that fails keeps its draft
export function draftSend(p: { tabs?: unknown }) {
  return tabsOf(p.tabs).map(id => {
    try {
      const t = findTab(id)
      if (!t.draft?.trim()) return { tab: t.id, error: 'no draft' }
      const r = send({ target: t.id, text: t.draft, whenIdle: true, steer: true })
      touched(t.id) // A132: yours, as one sent from its box
      tabDraft({ tab: t.id, text: '' })
      return { tab: t.id, sent: true, ...((r as { queued?: unknown })?.queued !== undefined && { queued: true }) }
    } catch (e) {
      return { tab: id, error: (e as Error).message }
    }
  })
}
// text: what it was (U40: the CLI prints it, so it isn't lost)
export function draftRm(p: { tabs?: unknown }) {
  return tabsOf(p.tabs).map(id => {
    try {
      const t = findTab(id)
      const text = t.draft ?? ''
      tabDraft({ tab: t.id, text: '' })
      return { tab: id, deleted: true, text }
    } catch (e) {
      return { tab: id, error: (e as Error).message }
    }
  })
}
