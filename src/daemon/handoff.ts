// X40: you open a second agent tab where another agent's work isn't committed: the new tab's box gets a draft of what
// the one before believed (shared/fence.ts handoffDraft: who, the diff in a line, its last answer's first sentence, what
// it waits on), never sent on its own; the Reader's Clear empties it. Yours only (main.ts tabNew: not an agent's, a
// bot's, one with a prompt), this Mac's workspaces only
import { handoffDraft, statLine } from '../shared/fence.ts'
import type { Tab, Workspace } from '../shared/types.ts'
import { addTab, findTab, git, log, presets, rtOf, sessions, state, tabDraft } from './core.ts'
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

// X49: a tab at its plan limit goes on with the paired agent (claude and codex, each the other's) in a tab of its own in
// the same workspace and its dirty tree, never a new workspace: the profile on for that agent, asked for every action
// (perm '': its agent's own, which asks, never its profile's mode that may not) until you say otherwise; the X40 draft above says what was done,
// nothing is sent. Opt-in: Needs you's and the phone's button (the user's alone: gates.ts)
export const LIMIT_PAIR: Record<string, string> = { claude: 'codex', codex: 'claude' }
export const limitPair = (t: Pick<Tab, 'preset'>) => (other => (other ? presets().find(p => p.agent === other && !p.off) : undefined))(LIMIT_PAIR[t.preset ?? ''])
export async function limitGoOn(p: { tab?: unknown }) {
  const t = findTab(String(p.tab ?? ''))
  if (!rtOf(t.id).limit) throw new Error(`${t.name} isn't at its plan limit`)
  const went = state.tabs.find(x => x.id === rtOf(t.id).wentOn)
  if (went) throw new Error(`${t.name}'s work goes on in ${went.name} already`) // a second click, a tap after it: one tab
  const other = limitPair(t)
  if (!other) throw new Error(`no ${LIMIT_PAIR[t.preset ?? ''] ?? 'other'} profile to go on with: add one in Settings › Agents & profiles`)
  const ws = state.workspaces.find(w => w.id === t.workspace)!
  const nt = addTab(ws.id, { preset: other.name, perm: '' }) // '': the agent's own mode, which asks, over its profile's
  rtOf(t.id).wentOn = nt.id
  await handoff(ws, nt)
  return { tab: nt.id, preset: other.name }
}
