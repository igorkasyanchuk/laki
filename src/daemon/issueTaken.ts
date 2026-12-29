// A195: a bot starts no second workspace for an issue somebody is on already: a live workspace started from it (or whose
// prompt's first link it was), else an open PR that closes it. Refused in one sentence that says where, who and the PR, and
// the way out: the same again with why, which goes in its Activity. Two at once: the ref is claimed from here till the
// workspace is saved. Only a bot's own wsNew (main.ts call): never yours, nor a race's (wsFan), which makes several on purpose
import { forgeRefsIn, parseForgeUrl, type Project, type Workspace, wsShown } from '../shared/types.ts'
import { botAct } from './botActs.ts'
import { findProject, prOf, state } from './core.ts'
import { hidden } from './phone.ts'
import { ghRepos, issueList } from './pr.ts'

type Want = { number: number; repo?: string /* a link's */; project: Project }
const WHY_MIN = 20
const low = (s?: string) => s?.toLowerCase()

// the issue it's for: its issue (a number or a link), else a prompt whose first link is an issue of that project
async function wantOf(p: { project?: unknown; issue?: unknown; prompt?: unknown }): Promise<Want | undefined> {
  const said = typeof p.issue === 'string' || typeof p.issue === 'number' ? String(p.issue).trim() : ''
  const project = findProject(String(p.project ?? ''))
  if (/^#?\d+$/.test(said)) return { number: Number(said.replace('#', '')), project }
  const r = said ? parseForgeUrl(said) : forgeRefsIn(typeof p.prompt === 'string' ? p.prompt : '')[0]
  if (r?.kind !== 'issue' || (!said && r.forge === 'github' && !(await ghRepos(project)).some(x => low(x.repo) === low(r.repo)))) return
  return { number: r.number, repo: r.repo, project }
}
const refOf = (w: Workspace) => (w.issue ? parseForgeUrl(w.issue.url) : (r => (r?.kind === 'issue' ? r : undefined))(parseForgeUrl(w.related?.[0])))
const same = (w: Workspace, x: Want) => (r => r?.number === x.number && (x.repo ? low(r.repo) === low(x.repo) : w.project === x.project.id))(refOf(w))
const openPr = (w: Workspace) => (pr => (pr?.state === 'OPEN' ? pr.number : undefined))(prOf(w.id))

const claims = new Map<string, string>() // project, number → the bot starting it
const NONE = () => {}
export async function issueClaim(bot: string, p: Record<string, unknown>): Promise<{ params: Record<string, unknown>; free: () => void }> {
  const { why: said, ...params } = p
  const why = typeof said === 'string' ? said.replace(/\s+/g, ' ').trim() : ''
  const x = await wantOf(params).catch(() => undefined) // no such project: wsNew's own error
  if (!x) return { params, free: NONE }
  const key = `${x.project.id} ${low(x.repo) ?? ''}#${x.number}` // ponytail: one by its number and one by its link at the same moment aren't seen as one
  const again = `: write to its agent (laki_send), or start another with why (${WHY_MIN} characters or more)`
  const b = state.bots?.find(y => y.id === bot)
  const nameOf = (id: string) => (id === bot ? 'yours' : `${state.bots?.find(y => y.id === id)?.name ?? 'a bot'}'s`)
  const busy = claims.get(key)
  if (busy) throw new Error(`#${x.number} is being started now, ${nameOf(busy)}: look at laki_state in a moment`)
  claims.set(key, bot)
  const free = () => void claims.delete(key)
  try {
    const w = state.workspaces.find(y => !y.archived && same(y, x))
    // GitHub's word on the PRs that close it; not answering: only what's here counts
    const pr = w ? openPr(w) : (await issueList({ project: x.project.id, q: String(x.number) }).then(l => (Array.isArray(l) ? l : l.list), () => [])).find(i => i.number === x.number && (!x.repo || !i.repo || low(i.repo) === low(x.repo)))?.prs.find(q => q.state === 'open' || q.state === 'draft')?.number
    const its = w ?? (pr !== undefined ? state.workspaces.find(y => !y.archived && y.project === x.project.id && prOf(y.id)?.number === pr) : undefined)
    if (!its && pr === undefined) return { params, free }
    const veiled = its && (hidden(its) || (b?.projects?.length && !b.projects.includes(its.project)))
    const by = its?.fromBot ? nameOf(its.fromBot.id) : "the user's"
    const at = !its ? `has an open pull request already, #${pr}` : veiled ? 'is worked on already' : `is worked on already in “${wsShown(its)}” (${its.id}, ${by}${pr === undefined ? '' : `, PR #${pr} open`})`
    if (why.length < WHY_MIN) throw new Error(`#${x.number} ${at}${veiled || !its ? `. Start another only with why (${WHY_MIN} characters or more)` : again}`)
    botAct(bot, { kind: 'task', label: `#${x.number} again, though it ${at.replace(/ \(.*$/, '')}: ${why}`, origin: 'on its own' })
    return { params, free }
  } catch (e) {
    free()
    throw e
  }
}
