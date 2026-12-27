// F110: an agent finds words in its own project's past chats (laki_history, laki history): only with the project's switch on
// (Settings: off unless you turn it on, the user's alone), the project its tab's, never one it names. chatSearch and
// omniSearch stay refused to agents. Each hit is an old chat's words, so the tool fences them as data (shared/tools.ts)
import type { ChatHit } from '../shared/types.ts'
import { agentTab, prOf, state } from './core.ts'
import { chatSearch } from './meters.ts'

export const HISTORY_NOTE = '`laki history "<words>"` (MCP: laki_history) finds them in this project\'s past chats: what was tried, why something is as it is.'
const MOST = 5
const WIDE = 600
export type PastHit = { at?: number; ws: string; branch?: string; pr?: number; who: ChatHit['who']; agent: string; text: string }

export const historyOn = (project: string | undefined) => state.projects.find(p => p.id === project)?.chatHistory === true
export async function historyFind(p: { q?: unknown; from?: unknown }): Promise<{ hits: PastHit[]; more?: true }> {
  const tab = agentTab(p.from)
  const ws = state.workspaces.find(w => w.id === tab?.workspace)
  if (!tab || !ws) throw new Error("laki history: in an agent's tab")
  if (!historyOn(ws.project)) throw new Error("past chats are off for agents here: the user can turn them on in Settings › the project › Agents may search its past chats")
  const r = await chatSearch({ q: String(p.q ?? '').slice(0, 200), limit: MOST }, { project: ws.project, tab, wide: WIDE })
  const hits = r.hits.map(h => {
    const w = state.workspaces.find(x => x.id === h.ws)
    return { ...(h.at && { at: h.at }), ws: w?.name ?? h.ws, ...(w?.branch && { branch: w.branch }), ...((n => n && { pr: n })(prOf(h.ws)?.number)), who: h.who, agent: h.agent, text: h.text }
  })
  return { hits, ...(r.more && { more: true as const }) }
}
