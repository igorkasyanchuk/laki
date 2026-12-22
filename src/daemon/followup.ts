// #3: Continue on a fresh branch. A worktree whose PR was merged or closed goes on, for its next message, on a new
// branch off its base's newest (fetched from origin, else the base as it is), not on top of the merged one: commits
// made after a merged PR's head (a closed one's: all of its own) come along (cherry-picked), the old PR stays a related link, and the next Ship opens a new
// PR. Never while an agent works, never over uncommitted files; a commit that doesn't apply leaves it all as it was.
// R106: an agent at work or waiting for you holds it; looked at again after the fetches (which may take a minute): the
// same branch, the same commit, nothing uncommitted, no agent busy, else nothing is switched; one at a time a workspace;
// a rollback git refuses says where the workspace really is
// R105: a merge isn't picked, so one that changes something of its own (a conflict's resolution, an edit in it) stops it all
// before any switch: never left behind unsaid
// In core's cycle: nothing here reads another module's binding as it loads
import { changed, exec, findProject, findWs, firstLine, git, hasRef, prs, rtOf, SAFE_GIT, save, tabsOf, tracked, wsLog } from './core.ts'
import { moveBranch, relate, switching as going } from './pr.ts'
import { followupOf, type Workspace } from '../shared/types.ts'

export async function wsFollowup(p: { ws: string }) {
  const w = findWs(String(p.ws ?? ''))
  if (going.has(w.id)) throw new Error(`${w.name ?? w.id} is being continued already`)
  going.add(w.id)
  try {
    return await followup(w)
  } finally {
    going.delete(w.id)
  }
}
async function followup(w: Workspace) {
  const proj = findProject(w.project)
  const pr = prs.get(w.id)
  const name = w.name ?? w.id
  if (w.kind !== 'worktree' || w.archived || w.host || proj.git === false) throw new Error(`${name}: a worktree on this Mac only`)
  if (!pr || (pr.state !== 'MERGED' && pr.state !== 'CLOSED')) throw new Error(`${name}'s PR isn't merged or closed`)
  const was = w.branch
  const busy = () => {
    const at = tabsOf(w.id).filter(tracked).map(t => rtOf(t.id).status)
    if (at.includes('running')) throw new Error(`an agent is at work in ${name}: continue once its turn ends`)
    if (at.includes('waiting')) throw new Error(`an agent waits for your answer in ${name}: answer it, then continue once its turn ends`)
  }
  const onBranch = () => git(w, 'symbolic-ref', '-q', '--short', 'HEAD').then(s => s.trim(), () => '')
  const tip = async () => (await git(w, 'rev-parse', 'HEAD')).trim()
  const still = async (at?: string) => {
    busy()
    if ((await git(w, 'status', '--porcelain')).trim()) throw new Error(`${name} has uncommitted files: commit or stash them first`)
    const [on, sha] = [await onBranch(), await tip()]
    if (on !== was) throw new Error(`${name} is on ${on || 'no branch'} now, not ${was}: try again in a moment`)
    if (at && sha !== at) throw new Error(`${name} has a new commit since you asked: still on ${was}, try again`)
    busy() // git took a moment: a turn may have started
    return sha
  }
  const at = await still()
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
  const range = async (...how: string[]) =>
    (
      await git(w, 'rev-list', ...how, at, `^${base}`, ...(head ? [`^${head}`] : [])).catch(e => {
        throw new Error(`couldn't tell which commits came after PR #${pr.number} (${firstLine(e)}): still on ${was}`) // never a branch without them
      })
    )
      .split('\n')
      .filter(Boolean)
  const after = await range('--reverse', '--no-merges')
  for (const line of await range('--merges', '--parents')) {
    // git makes the merge again (a conflict, or a git before 2.38: an error): another tree than its own, it was edited
    const [c, ...ps] = line.split(' ')
    const again = ps.length === 2 ? await git(w, ...SAFE_GIT, 'merge-tree', '--write-tree', ps[0], ps[1]).then(s => s.trim(), () => '') : ''
    if (!again || again !== (await git(w, 'rev-parse', `${c}^{tree}`)).trim()) throw new Error(`merge ${c.slice(0, 7)} has changes of its own, or Laki can't tell: they wouldn't come along. Still on ${was}: put them in a commit after it, or start the new branch by hand`)
  }
  await still(at)
  await git(w, ...SAFE_GIT, 'checkout', '-q', '--no-track', '-b', b, base, '--').catch(e => {
    throw new Error(`git checkout -b ${b} ${base}: ${firstLine(e)}`)
  })
  for (const c of after)
    await git(w, ...SAFE_GIT, 'cherry-pick', c).catch(async e => {
      const no: string[] = []
      await git(w, ...SAFE_GIT, 'cherry-pick', '--abort').catch(x => no.push(`git cherry-pick --abort: ${firstLine(x)}`))
      await git(w, ...SAFE_GIT, 'checkout', '-q', was, '--').catch(x => no.push(`git checkout ${was}: ${firstLine(x)}`))
      // where git says it is, not where it should be
      const [on, paused] = [await onBranch(), await git(w, 'rev-parse', '-q', '--verify', 'CHERRY_PICK_HEAD').then(s => !!s.trim(), () => false)]
      if (on === was) await git(w, 'branch', '-D', b).catch(() => {})
      const why = `commit ${c.slice(0, 7)} doesn't apply on ${base} (${firstLine(e)})`
      if (on === was && !paused) throw new Error(`${why}: still on ${was}`)
      wsLog(w, `follow-up: ${why}; not taken back: ${no.join('; ')}`)
      throw new Error(`${why}, and it couldn't be taken back (${no.join('; ')}): ${name} is on ${on || 'no branch'} now${paused ? ', a cherry-pick paused there: continue or abort it, then' : ':'} git checkout ${was} goes back`)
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
