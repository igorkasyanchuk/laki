// X40: you open a second agent tab where another agent's work isn't committed: the new tab's box gets a draft of what
// the one before believed (shared/fence.ts handoffDraft: who, the diff in a line, its last answer's first sentence, what
// it waits on), never sent on its own; the Reader's Clear empties it. Yours only (main.ts tabNew: not an agent's, a
// bot's, one with a prompt), this Mac's workspaces only
import { handoffDraft, statLine } from '../shared/fence.ts'
import type { Tab, Workspace } from '../shared/types.ts'
import { git, log, rtOf, sessions, state, tabDraft } from './core.ts'
import { sentTo } from './queue.ts'

export async function handoff(ws: Workspace, t: Tab) {
  if (ws.host || t.kind !== 'agent') return
  const prev = state.tabs.filter(x => x.workspace === ws.id && x.kind === 'agent' && x.id !== t.id && rtOf(x.id).status !== 'exited').sort((a, b) => (rtOf(b.id).since ?? 0) - (rtOf(a.id).since ?? 0))[0]
  if (!prev) return
  try {
    const [num, others] = await Promise.all([git(ws, 'diff', 'HEAD', '--numstat'), git(ws, 'ls-files', '--others', '--exclude-standard')])
    const stat = statLine(num, others.split('\n').slice(0, 50))
    if (!stat || !state.tabs.includes(t) || t.draft || t.queue?.length || sentTo(t.id) || rtOf(t.id).status === 'running') return // clean, closed, typed in, or given its task meanwhile (a brief's, a send)
    const r = rtOf(prev.id)
    const ask = r.status === 'waiting' ? sessions.get(prev.id)?.ask() : undefined
    tabDraft({ tab: t.id, text: handoffDraft({ agent: `${prev.name} (${prev.preset ?? 'agent'})`, stat, last: r.last, ask: ask?.question ?? ask?.what }) })
  } catch (e) {
    log(`handoff ${t.id}: ${(e as Error).message}`)
  }
}
