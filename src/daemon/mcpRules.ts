// C16: a project's MCP rules at a PermissionRequest (core.ts' hook): an ask one holds the ask (core's held: never a
// rule's or a streak's, its card says why); a deny one answers its no as your click would, no card, told in the log
// and the workspace's; set only from the Mac (projectSet, rpcGates' MAC_ONLY), each checked by mcpRuleOk
import { denyOf, type McpRule, mcpRuleOf, mcpRuleOk, type Perm } from '../shared/ask.ts'
import type { Project, Tab } from '../shared/types.ts'
import { answer, changed, log, rtOf, save, sessions, state, wsLog } from './core.ts'
import { redact } from './share.ts'

const rulesOf = (tab: Tab) => state.projects.find(p => p.id === state.workspaces.find(w => w.id === tab.workspace)?.project)?.mcpRules
export const mcpHeld = (tab: Tab, pl: { tool_name?: unknown; tool_input?: unknown }) => (r => (r?.act === 'ask' ? `the project's rule ${r.rule}` : undefined))(mcpRuleOf(rulesOf(tab), pl.tool_name, pl.tool_input))
export function mcpDeny(tab: Tab, pl: { tool_name?: unknown; tool_input?: unknown }, perm: Perm, tell: () => void): boolean {
  const rule = mcpRuleOf(rulesOf(tab), pl.tool_name, pl.tool_input)
  if (rule?.act !== 'deny') return false
  void (async () => {
    const r = rtOf(tab.id)
    for (let i = 0; i < 15; i++) {
      await new Promise(res => setTimeout(res, 200))
      if (r.status !== 'waiting' || r.perm !== perm) return // answered meanwhile, or another ask now
      const s = sessions.get(tab.id)
      const no = (a => a && denyOf(a))(s && !s.exited ? s.ask() : undefined)
      if (!no) continue
      try {
        await answer({ tab: tab.id, n: no.n, label: no.label })
      } catch {
        continue
      }
      const line = `${tab.name}: denied ${perm.tool} ${redact(perm.what)} by the project's rule (${rule.rule})`
      wsLog({ id: tab.workspace }, line)
      log(`auto-answer ${tab.workspace} ${line}`)
      save()
      return changed()
    }
    if (r.status === 'waiting' && r.perm === perm) tell() // no menu to answer: yours, as every other
  })()
  return true
}
// projectSet's mcpRules (main.ts): a list of { act: deny | ask, rule }, 50 at most; one Laki doesn't take refused, named
export function mcpRulesSet(p: Project, v: unknown) {
  if (v === null) return void delete p.mcpRules
  if (!Array.isArray(v) || v.length > 50) throw new Error('mcpRules: a list of up to 50 { act, rule }')
  const list: McpRule[] = v.map(x => {
    const act = (x as { act?: unknown })?.act
    const rule = mcpRuleOk((x as { rule?: unknown })?.rule)
    if ((act !== 'deny' && act !== 'ask') || !rule) throw new Error(`${String((x as { rule?: unknown })?.rule ?? '?')}: not a rule Laki takes (server__tool(arg:glob), deny or ask; never a bare *, a chained or risky value)`)
    return { act, rule }
  })
  p.mcpRules = list.length ? list : undefined
}
