// Branches of workspaces that are gone. A worktree workspace removed for good (wsRm with nothing kept in the trash; its
// trash record gone, past its days or deleted there) takes its branch with it when Laki made it and it's merged: its
// base has it, or its PR merged. Always `git branch -d` (never -D: a refusal, work git calls unmerged, is logged and the
// branch left), never one checked out in any worktree. Archived workspaces and the trash's keep theirs.
// Settings › Resources › Disk: Laki's merged branches with no workspace (branchTidy: dry, the list; then the same
// names deleted). Never a branch Laki didn't make: a workspace made it (ws.madeBranch, wsNew's -b), or for the list
// and workspaces from before, its name starts with Laki's branch prefix (Settings', or the project's own): each
// listed with its rule. Not on an SSH host or a codespace (ponytail: the list is this Mac's projects only)
import type { MergedBranch, Project, Workspace } from '../shared/types.ts'
import { prefixOk } from '../shared/types.ts'
import { git, hasRef, log, ownPrefix, prs, state, worktreeDo } from './core.ts'
import { SAFE_GIT } from './gitFence.ts'

const local = (p?: Project): p is Project => !!p && !p.host && !p.kind && p.git !== false
// the prefix rule: Settings' prefix (laki/ unset), and the project's own when it has one
export function prefixRule(p: Project, branch: string) {
  const own = ownPrefix(p)
  if (own && branch.startsWith(own) && branch.length > own.length) return `starts with ${own} (its project's prefix)`
  const all = prefixOk(state.settings?.branchPrefix) || 'laki/'
  if (branch.startsWith(all) && branch.length > all.length) return `starts with ${all} (Settings' prefix)`
}
// the branches checked out in any of the repo's worktrees (its main checkout's too), each with its folder; gone: only the
// ones whose folder isn't there (deleted by hand, a volume unplugged), which git lists till a prune
const checkedOut = async (p: Project, gone = false) =>
  new Map(
    (await git(p, 'worktree', 'list', '--porcelain').catch(() => ''))
      .split('\n\n')
      .filter(b => /^prunable\b/m.test(b) === gone)
      .flatMap(b => (m => (m ? [[m[2], m[1]] as const] : []))(/^worktree (.+)\n(?:.+\n)*?branch refs\/heads\/(.+)$/m.exec(b))),
  )
// where each is, for the new-workspace page: its folder, and the workspace that has it (a worktree's, or the folder's own)
export type BranchOut = { path: string; ws?: string }
export async function branchesOut(p: Project): Promise<Record<string, BranchOut>> {
  const mine = state.workspaces.filter(w => w.project === p.id && !w.archived && w.codespace === undefined)
  return Object.fromEntries([...(await checkedOut(p))].map(([b, path]) => (ws => [b, { path, ...(ws && { ws }) }])((mine.find(w => w.path === path) ?? mine.find(w => w.kind === 'worktree' && w.branch === b))?.id)))
}
// wsNew's branch: a local one there already, for a worktree on it as it is (no -b: its commits and upstream stay). Else why not
export async function branchFree(p: Project, asked: string) {
  const b = asked.trim()
  // its name as git lists it: a Mac's disk finds feature/Login under feature/login too
  if (!b || !(await git(p, 'for-each-ref', '--format=%(refname)', `refs/heads/${b}`)).split('\n').includes(`refs/heads/${b}`)) throw new Error(`no local branch ${b || '(empty)'} in ${p.name}`)
  const at = (await branchesOut(p))[b]
  if (at) throw new Error(at.ws ? `branch ${b} is already checked out in workspace ${at.ws}` : `branch ${b} is checked out in ${at.path}: switch that folder to another branch first`)
  // R123: one whose folder is gone still holds its branch: a live workspace's is its own (its volume unplugged), any other's
  // record goes, it alone (never a prune: that takes every such workspace's)
  const held = (await checkedOut(p, true)).get(b)
  const its = held && state.workspaces.find(w => w.project === p.id && !w.archived && w.kind === 'worktree' && (w.path === held || w.branch === b))
  if (its) throw new Error(`branch ${b} is checked out in workspace ${its.name ?? its.id}, whose folder isn't there now (${its.path})`)
  if (held) await worktreeDo(p, () => git(p, ...SAFE_GIT, 'worktree', 'remove', '--force', held)).catch(() => {})
  return b
}

// R124: the branches a workspace (an archived one too) or a trash record comes back on, each with who needs it
const taken = (p: Project) => new Map([...(state.wsTrash ?? []).filter(r => r.project === p.id).map(r => [r.branch, `${r.name ?? r.id} in Deleted workspaces`] as const), ...state.workspaces.filter(w => w.project === p.id).map(w => [w.branch, `${w.archived ? 'archived workspace' : 'workspace'} ${w.name ?? w.id}`] as const)])

// wsRm's, once its worktree is gone: its branch, when Laki made it and it's merged. Logged either way, never thrown
export async function branchGone(ws: Pick<Workspace, 'id' | 'project' | 'branch' | 'base' | 'kind' | 'madeBranch' | 'imported' | 'codespace' | 'merged' | 'mergedAt'>, o: { prMerged?: boolean } = {}) {
  const p = state.projects.find(x => x.id === ws.project)
  if (!local(p) || ws.kind !== 'worktree' || ws.codespace !== undefined || !ws.branch) return
  const rule = ws.madeBranch ? 'made by its workspace' : !ws.imported && prefixRule(p, ws.branch)
  if (!rule) return
  try {
    if (!(await hasRef(p, `refs/heads/${ws.branch}`))) return
    const by = taken(p).get(ws.branch)
    if (by) return log(`${ws.id}: its branch ${ws.branch} kept: ${by} needs it`)
    if ((await checkedOut(p)).has(ws.branch)) return log(`${ws.id}: its branch ${ws.branch} is checked out in another worktree: kept`)
    const prMerged = o.prMerged || !!ws.merged || !!ws.mergedAt || prs.get(ws.id)?.state === 'MERGED'
    const inBase = await git(p, 'merge-base', '--is-ancestor', `refs/heads/${ws.branch}`, ws.base).then(() => true, () => false)
    if (!inBase && !prMerged) return // work of its own: kept, quietly (Settings › Resources lists only merged ones)
    await git(p, ...SAFE_GIT, 'branch', '-d', ws.branch).then(
      () => log(`${ws.id}: its branch ${ws.branch} deleted (${inBase ? `merged into ${ws.base}` : 'its PR merged'}; ${rule})`),
      e => log(`${ws.id}: git branch -d ${ws.branch} refused, kept: ${String(e?.stderr || e?.message || e).trim().split('\n')[0]}`),
    )
  } catch (e) {
    log(`${ws.id}: its branch ${ws.branch}: ${(e as Error).message}`)
  }
}

// Laki's local branches with no workspace (live, archived or in the trash) and checked out nowhere, merged into the
// project's checkout's HEAD or origin's default branch (git branch --merged): what git branch -d takes
async function mergedOf(p: Project): Promise<MergedBranch[]> {
  const bases = ['HEAD', ...((await hasRef(p, 'refs/remotes/origin/HEAD')) ? ['refs/remotes/origin/HEAD'] : [])]
  const merged = new Set((await Promise.all(bases.map(b => git(p, 'branch', '--merged', b, '--format=%(refname:short)').catch(() => '')))).flatMap(o => o.split('\n')).filter(Boolean))
  const its = taken(p)
  const out = await checkedOut(p)
  return [...merged].filter(b => !its.has(b) && !out.has(b)).flatMap(b => (rule => (rule ? [{ project: p.id, branch: b, rule }] : []))(prefixRule(p, b))).sort((a, b) => a.branch.localeCompare(b.branch))
}
// Settings › Resources' Clean up merged…: dry, the list; else each of the names given (or all) that is still on it,
// deleted with git branch -d. The user's only (gates.ts)
export async function branchTidy(o: { dry?: boolean; only?: { project: string; branch: string }[] } = {}) {
  const list = (await Promise.all(state.projects.filter(local).map(p => mergedOf(p).catch(() => [])))).flat()
  if (o.dry !== false) return { list }
  const want = Array.isArray(o.only) ? new Set(o.only.map(x => `${x.project}\0${x.branch}`)) : undefined
  const gone: MergedBranch[] = []
  const kept: (MergedBranch & { why: string })[] = []
  for (const b of list.filter(x => !want || want.has(`${x.project}\0${x.branch}`))) {
    const p = state.projects.find(x => x.id === b.project)!
    await git(p, ...SAFE_GIT, 'branch', '-d', b.branch).then(
      () => gone.push(b),
      e => kept.push({ ...b, why: String(e?.stderr || e?.message || e).trim().split('\n')[0] }),
    )
  }
  if (gone.length) log(`branches: deleted ${gone.length} merged (${gone.map(b => b.branch).join(', ')})`)
  for (const k of kept) log(`branches: git branch -d ${k.branch} refused, kept: ${k.why}`)
  return { list, gone, kept }
}
