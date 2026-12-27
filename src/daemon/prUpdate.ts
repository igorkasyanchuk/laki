// R302: a PR on Merge when green that is only behind its base: GitHub is asked to update its branch (gh pr update-branch, a
// merge of the base there: nothing is pushed from this Mac), once a head, LAND_UPDATES times a PR; its checks then run
// again and the next scans see them. Past that, or refused: over to you. Not while a commit here isn't pushed: the branch
// there would go on without it (its worktree is behind its own branch after: prAhead.ts says so, and pulls it in)
import { LAND_UPDATES } from '../shared/landWhy.ts'
import type { PR, PRFix, Workspace } from '../shared/types.ts'
import { exec, ghSays, git, wsLog } from './core.ts'

export async function updateBehind(ws: Workspace, pr: PR, repo: string, f: PRFix, over: (text: string) => void) {
  const base = pr.base ?? 'its base'
  if (!pr.head || f.updated === pr.head) return wsLog(ws, `merge when green: ${pr.head && f.updateNo === pr.head ? `behind ${base}, over to you` : `its update from ${base} is under way on GitHub`}`)
  if ((await git(ws, 'rev-list', '--count', 'HEAD', '--not', '--remotes').catch(() => '?')).trim() !== '0') return wsLog(ws, "merge when green: behind, not updated: commits here aren't pushed")
  const n = (f.updates ?? 0) + 1
  f.updated = pr.head
  if (n > LAND_UPDATES) {
    if (n === LAND_UPDATES + 1) over(`#${pr.number} is green, but ${base} moved ${LAND_UPDATES} times while its checks ran. Turn Merge when green off and on to update it again, or use a merge queue`)
    f.updates = n
    f.updateNo = pr.head
    return
  }
  await exec(ws, 'gh', ['pr', 'update-branch', '-R', repo, '--', pr.url], { timeout: 60_000 }).then(
    () => ((f.updates = n), wsLog(ws, `merge when green: GitHub updates its branch from ${base} (${n} of ${LAND_UPDATES})`)),
    e => ((f.updateNo = pr.head), over(`#${pr.number} is behind ${base}, and GitHub didn't update it: ${ghSays(e, 'update-branch')}`)),
  )
}
