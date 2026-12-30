// C61: # in a bot's box: the issues and PRs of the projects it works in (none picked: every one), the one with the newest
// workspace first, five at most, each marked with its repository when there are several
import type { View } from '../../shared/types.ts'
import type { Ref } from './text.ts'

type Finds = { refs?: () => Promise<Ref[]>; older?: (q: string) => Promise<Ref[]> }
const REPOS = 5
const repoOf = (url: string) => /^https?:\/\/[^/]+\/(.+?)\/(?:-\/)?(?:issues|pull|merge_requests)\/\d+/.exec(url)?.[1]
// of: PromptInput's completeOf, a project's own refs
export function botRefs(view: Pick<View, 'projects' | 'workspaces'>, b: { projects?: string[] }, of: (project: string) => Finds | undefined): Finds {
  const newest = (id: string) => Math.max(0, ...view.workspaces.filter(w => w.project === id).map(w => w.created))
  const its = view.projects.filter(p => !p.kind && p.git !== false && (!b.projects?.length || b.projects.includes(p.id))).map(p => ({ id: p.id, at: newest(p.id) })).sort((x, y) => y.at - x.at)
  const ps = its.slice(0, REPOS).flatMap(p => (c => (c?.refs ? [c] : []))(of(p.id)))
  if (!ps.length) return {}
  // one from each in turn; a repository gh can't read is left out, unless none can
  const all = async (f: (c: Finds) => Promise<Ref[]>) => {
    const got = await Promise.allSettled(ps.map(f))
    const bad = got.find(r => r.status === 'rejected')
    if (bad && got.every(r => r.status === 'rejected')) throw bad.reason
    const rows = got.flatMap((r, i) => (r.status === 'fulfilled' ? r.value.map((x, n) => ({ x, n, i })) : [])).sort((a, c) => a.n - c.n || a.i - c.i).map(r => r.x)
    return rows.filter((x, i) => rows.findIndex(y => y.url === x.url) === i).map(x => (ps.length > 1 && !x.repo ? { ...x, repo: repoOf(x.url) } : x))
  }
  return { refs: () => all(c => c.refs!()), ...(ps.some(c => c.older) && { older: q => all(c => c.older?.(q) ?? Promise.resolve([])) }) }
}
