// #5: a base branch with commits only here (your local main ahead of origin/main): every worktree off it carries them
// (synced() keeps it as the base). strays(): how many, from the refs as they are (no fetch: New workspace asks as it
// opens). baseSync: those commits onto a new branch <branch>-backup (-2, -3… when taken), the branch moved to origin's,
// each ref changed only from the commit it was counted at (git update-ref's old value: a branch that moved since is
// refused). Checked out in the project's own folder: only while it's clean, moved there with git reset --keep (its
// files follow, as a pull's would); in any other worktree, or a shallow clone: refused. Undo: the branch back where it
// was, only while it's still where Sync left it. The backup branch is never deleted
import { realpathSync } from 'node:fs'
import type { Project } from '../shared/types.ts'
import { findProject, git, hasRef, log } from './core.ts'

const SHA = /^[0-9a-f]{40}$/
// a folder by its real path: git lists worktrees by theirs (a project under a symlink, /tmp's, is still its own folder)
const real = (p: string) => {
  try {
    return realpathSync(p)
  } catch {
    return p
  }
}
const okName = (b: string) => /^[\w][\w./-]*$/.test(b) && !b.startsWith('origin/') && !b.includes('..') && !b.endsWith('.lock')

export async function strays(proj: Project, branch: string) {
  if (proj.git === false || !okName(branch)) return undefined
  if (!(await hasRef(proj, `refs/heads/${branch}`)) || !(await hasRef(proj, `refs/remotes/origin/${branch}`))) return undefined
  const [n, at] = await Promise.all([git(proj, 'rev-list', '--count', `refs/remotes/origin/${branch}..refs/heads/${branch}`), git(proj, 'rev-parse', `refs/heads/${branch}`)])
  return Number(n) > 0 ? { branch, n: Number(n), at } : undefined
}

// the folder it's checked out in (git worktree list), if any
async function checkedOut(proj: Project, branch: string) {
  for (const block of (await git(proj, 'worktree', 'list', '--porcelain')).split('\n\n')) {
    const path = /^worktree (.+)$/m.exec(block)?.[1]
    if (path && block.split('\n').includes(`branch refs/heads/${branch}`)) return path
  }
}

// the branch from one commit to another: its ref by compare-and-swap, or, checked out in the project's own clean
// folder, a reset --keep there (HEAD read again just before)
async function move(proj: Project, branch: string, from: string, to: string) {
  const dir = await checkedOut(proj, branch)
  if (!dir) return void (await git(proj, 'update-ref', '-m', 'laki: sync the base branch', `refs/heads/${branch}`, to, from))
  if (real(dir) !== real(proj.path)) throw new Error(`${branch} is checked out in ${dir}: switch that worktree to another branch first`)
  const here = { ...proj, path: dir }
  if (await git(here, 'status', '--porcelain', '--untracked-files=no')) throw new Error(`${branch} is checked out in ${dir} with uncommitted changes: commit or stash them there first`)
  if ((await git(here, 'rev-parse', 'HEAD')) !== from) throw new Error(`${branch} moved since it was counted: look again`)
  await git(here, 'reset', '--keep', to)
}

export async function baseSync(p: { project?: unknown; branch?: unknown; at?: unknown; undo?: { backup?: unknown; was?: unknown; to?: unknown } }) {
  const proj = findProject(String(p.project ?? ''))
  const branch = String(p.branch ?? '')
  if (proj.git === false || !okName(branch)) throw new Error('which branch?')
  if (p.undo) {
    const [was, to] = [String(p.undo.was ?? ''), String(p.undo.to ?? '')]
    if (!SHA.test(was) || !SHA.test(to)) throw new Error('undo what?')
    if ((await git(proj, 'rev-parse', `refs/heads/${branch}`)) !== to) throw new Error(`${branch} moved since it was synced: Undo would lose that. Its old commits are on ${String(p.undo.backup ?? 'the backup branch')}`)
    await move(proj, branch, to, was)
    log(`${proj.name}: ${branch} back at ${was.slice(0, 8)} (Undo of a sync)`)
    return { undone: true }
  }
  const at = String(p.at ?? '')
  if (!SHA.test(at)) throw new Error('at which commit?')
  if ((await git(proj, 'rev-parse', '--is-shallow-repository')) === 'true') throw new Error(`${proj.name} is a shallow clone: part of its history isn't here, so Laki won't move ${branch}`)
  const s = await strays(proj, branch)
  if (!s || s.at !== at) throw new Error(`${branch} moved since it was counted: look again`)
  const to = await git(proj, 'rev-parse', `refs/remotes/origin/${branch}`)
  let backup = `${branch}-backup`
  for (let i = 2; await hasRef(proj, `refs/heads/${backup}`); i++) backup = `${branch}-backup-${i}`
  await git(proj, 'update-ref', '-m', 'laki: sync the base branch', `refs/heads/${backup}`, at, '') // '': only if it doesn't exist yet
  try {
    await move(proj, branch, at, to)
  } catch (e) {
    await git(proj, 'update-ref', '-d', `refs/heads/${backup}`, at).catch(() => {}) // nothing moved: the backup made a moment ago goes, still at that commit only
    throw e
  }
  log(`${proj.name}: ${s.n} commit${s.n === 1 ? '' : 's'} only on ${branch} moved to ${backup}; ${branch} now at origin/${branch}`)
  return { branch, backup, n: s.n, was: at, to }
}
