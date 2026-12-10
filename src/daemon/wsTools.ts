// #6: a workspace's MCP servers and skills (ws.mcp: a server's name → on or off over the default; ws.skillsOff), set
// on the new-workspace page, its ⋯ › Tools… or laki new --mcp/--no-mcp/--no-skill; each agent gets them at its next
// start (core.ts mcpOf, and shared/mcp.ts skillsOffArgs on its argv). A worker an agent starts (laki new from its
// tab) takes its workspace's choice unless it names its own
import { MCP_NAME } from '../shared/mcp.ts'
import type { Project, SkillProfile, Workspace } from '../shared/types.ts'
import { changed, findProject, findWs, save, state, trustedCfg } from './core.ts'

const SKILL = /^[\w.:-]{1,80}$/
const mcpOk = (x: unknown): Record<string, boolean> | undefined => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return
  const e = Object.entries(x).filter((p): p is [string, boolean] => MCP_NAME.test(p[0]) && typeof p[1] === 'boolean').slice(0, 100)
  return e.length ? Object.fromEntries(e) : undefined
}
const skillsOk = (x: unknown) => (l => (l.length ? l : undefined))(Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string' && SKILL.test(s)))].slice(0, 200) : [])

// a new workspace's: what laki new said, else the calling agent's workspace's
// An agent's (fromTab: byCaller's, its tab called) only switches servers off: turning one on past its profiles is the
// user's (Tools…, or laki new --from in a shell)
export function toolsNew(ws: Workspace, o: { mcp?: unknown; skillsOff?: unknown; from?: string; fromTab?: string }) {
  const lead = o.from ? state.workspaces.find(w => w.id === o.from) : undefined
  const asked = mcpOk(o.mcp)
  const own = asked && o.fromTab ? (l => (l.length ? Object.fromEntries(l) : undefined))(Object.entries(asked).filter(([, on]) => !on)) : asked
  ws.mcp = own && o.from ? { ...lead?.mcp, ...own } : (own ?? (lead?.mcp && { ...lead.mcp }))
  ws.skillsOff = skillsOk(o.skillsOff) ?? (lead ? lead.skillsOff && [...lead.skillsOff] : projectSkillsOff(state.projects.find(p => p.id === ws.project)))
}
// a project's skills off for its new workspaces: its Settings' and its trusted .laki.json's deny, less either's allow
// (allow wins); none: undefined
export function projectSkillsOff(p?: Project): string[] | undefined {
  if (!p) return
  const c = trustedCfg(p).skills
  const of = (k: keyof SkillProfile) => [...(skillsOk(p.skills?.[k]) ?? []), ...(skillsOk(c?.[k]) ?? [])]
  const allow = new Set(of('allow'))
  return skillsOk(of('deny').filter(n => !allow.has(n)))
}
// the project's Settings › Skills: the whole profile (a list empty or null: none)
export function projectSkills(p: { id: string; allow?: unknown; deny?: unknown }) {
  const pr = findProject(p.id)
  const allow = skillsOk(p.allow)
  const deny = skillsOk(p.deny)
  pr.skills = allow || deny ? { ...(allow && { allow }), ...(deny && { deny }) } : undefined
  save()
  changed()
  return { skills: pr.skills ?? {}, off: projectSkillsOff(pr) ?? [] }
}
// Tools…: the whole choice (null: back to the defaults, its project's skills)
export function wsTools(p: { id: string; mcp?: unknown; skillsOff?: unknown }) {
  const w = findWs(p.id)
  if (p.mcp !== undefined) w.mcp = mcpOk(p.mcp)
  if (p.skillsOff !== undefined) w.skillsOff = p.skillsOff === null ? projectSkillsOff(state.projects.find(x => x.id === w.project)) : skillsOk(p.skillsOff)
  save()
  changed()
  return { mcp: w.mcp ?? {}, skillsOff: w.skillsOff ?? [] }
}
