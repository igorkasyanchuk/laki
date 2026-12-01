// Save as a workflow (a finished workspace's menu): its facts for shared/flowDraft.ts' builder, the draft back as text,
// never saved here (the Workflows editor opens it; your Save writes it, through flowSave). An agent's: its own
// workspace's only (main.ts' OWN_READS)
import { flowDraft } from '../shared/flowDraft.ts'
import { findWs, prs, projectConfig, slug, state } from './core.ts'
import { chatRead } from './meters.ts'
import { checkOf } from './verify.ts'

export function wsFlowDraft(o: { ws: string }) {
  const ws = findWs(String(o.ws ?? ''))
  const tab = state.tabs.find(t => t.workspace === ws.id && t.kind === 'agent' && t.resumeId) ?? state.tabs.find(t => t.workspace === ws.id && t.kind === 'agent')
  const said = tab?.resumeId ? ((() => { try { return chatRead({ tab: tab.id }).said ?? [] } catch { return [] } })()) : []
  const cfg = projectConfig(ws)
  const checks = (checkOf(ws)?.steps ?? []).map(name => ({ name, cmd: String(cfg[name] ?? '') }))
  const pr = prs.get(ws.id)
  const name = ws.name ?? ws.id
  const text = flowDraft({ name, prompt: said.find(x => x.who === 'you')?.text, agent: tab?.profile ?? tab?.preset, perm: tab?.perm, checks, shipped: !!(pr || ws.prUrl), ci: !!pr?.checks })
  return { id: slug(name).slice(0, 41) || 'workflow', name, text }
}
