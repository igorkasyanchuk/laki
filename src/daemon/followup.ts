// #3: Continue on a fresh branch. A worktree whose PR was merged or closed goes on, for its next message, on a new
// branch off its base's newest (fetched from origin, else the base as it is), not on top of the merged one: commits
// made after a merged PR's head (a closed one's: all of its own) come along (cherry-picked), the old PR stays a related link, and the next Ship opens a new
// PR. Never while an agent works, never over uncommitted files; a commit that doesn't apply leaves it all as it was.
// In core's cycle: nothing here reads another module's binding as it loads
import { changed, exec, findProject, findWs, firstLine, git, hasRef, prs, rtOf, SAFE_GIT, save, tabsOf, tracked, wsLog } from './core.ts'
import { moveBranch, relate } from './pr.ts'
import { followupOf } from '../shared/types.ts'

export async function wsFollowup(p: { ws: string }) {
  const w = findWs(String(p.ws ?? ''))
  const proj = findProject(w.project)
  const pr = prs.get(w.id)
  const name = w.name ?? w.id
  if (w.kind !== 'worktree' || w.archived || w.host || proj.git === false) throw new Error(`${name}: a worktree on this Mac only`)
  if (!pr || (pr.state !== 'MERGED' && pr.state !== 'CLOSED')) throw new Error(`${name}'s PR isn't merged or closed`)
  if (tabsOf(w.id).some(t => tracked(t) && rtOf(t.id).status === 'running')) throw new Error(`an agent is at work in ${name}: continue once its turn ends`)
  if ((await git(w, 'status', '--porcelain')).trim()) throw new Error(`${name} has uncommitted files: commit or stash them first`)
  const was = w.branch
  const stem = followupOf(was)
  let b = stem
  for (let n = 2; await hasRef(proj, `refs/heads/${b}`); n++) b = `${stem}-${n}`
  const from = w.base.replace(/^origin\//, '')
  if (from && !from.startsWith('-')) await exec(w, 'git', [...SAFE_GIT, 'fetch', '--quiet', 'origin', from], { timeout: 60000 }).catch(e => wsLog(w, `follow-up: git fetch origin ${from}: ${firstLine(e)}`)) // offline: the base as this clone has it
  const base = from && (await hasRef(proj, `refs/remotes/origin/${from}`)) ? `origin/${from}` : w.base
  // what isn't in the new base: no merges, nor the base's own; a merged PR's own commits are in it (a squash's too:
  // past its head only), a closed one's come along
  // the PR's head not here (pushed from elsewhere: Update branch, a suggestion, a squash merge's): GitHub keeps it
  const head = pr.state === 'MERGED' && pr.head
  if (head && !(await git(w, 'cat-file', '-e', `${head}^{commit}`).then(() => true, () => false))) await exec(w, 'git', [...SAFE_GIT, 'fetch', '--quiet', 'origin', `refs/pull/${pr.number}/head`], { timeout: 60000 }).catch(e => wsLog(w, `follow-up: git fetch the PR's head: ${firstLine(e)}`))
  const after = (
    await git(w, 'rev-list', '--reverse', '--no-merges', 'HEAD', `^${base}`, ...(head ? [`^${head}`] : [])).catch(e => {
      throw new Error(`couldn't tell which commits came after PR #${pr.number} (${firstLine(e)}): still on ${was}`) // never a branch without them
    })
  )
    .split('\n')
    .filter(Boolean)
  await git(w, ...SAFE_GIT, 'checkout', '-q', '--no-track', '-b', b, base, '--').catch(e => {
    throw new Error(`git checkout -b ${b} ${base}: ${firstLine(e)}`)
  })
  for (const c of after)
    await git(w, ...SAFE_GIT, 'cherry-pick', c).catch(async e => {
      await git(w, ...SAFE_GIT, 'cherry-pick', '--abort').catch(() => {})
      await git(w, ...SAFE_GIT, 'checkout', '-q', was, '--').catch(() => {})
      await git(w, 'branch', '-D', b).catch(() => {})
      throw new Error(`commit ${c.slice(0, 7)} doesn't apply on ${base} (${firstLine(e)}): still on ${was}`)
    })
  w.prLinked = undefined // its PR goes with the old branch (moveBranch), then stays a related link
  moveBranch(w, b)
  relate(w, pr.url)
  if (w.turnBranch) w.turnBranch = b // no Branch changed card: you asked for this one
  w.base = base // its diff from where it now starts (origin's, newer than a local base), as synced's origin/<base>
  Object.assign(w, { madeBranch: true, mergedAt: undefined, autoArchived: undefined }) // the next PR's merge counts, and archives, as the first's did
  wsLog(w, `PR #${pr.number} ${pr.state === 'MERGED' ? 'merged' : 'closed'}: on ${b} now, off ${base}${after.length ? `, ${after.length} commit${after.length === 1 ? '' : 's'} after it brought along` : ''}`)
  save()
  changed()
  return { branch: b, base, carried: after.length }
}
