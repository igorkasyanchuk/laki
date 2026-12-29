// A project's folder moved or renamed under Laki (in Finder): the view's gone (core's projectView), and folderMove's
// repairs from the card that says so. Change folder: the project pointed at where its repo is now, only the same repo
// (its first commit, as projectRoots recorded it; never recorded: a worktree of its that the repo there names), its
// workspaces' paths after it and its worktrees' links (git worktree repair). A workspace's worktree folder gone: pointed
// at where that worktree is now (its .git and the repo's record of it name each other). No path: Check again
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import type { Project, Workspace } from '../shared/types.ts'
import { changed, findProject, findWs, git, log, save, state, worktreeDo, wsLog } from './core.ts'
import { freshDrop } from './viewFacts.ts'
import { brokenOf } from './files.ts'
import { bareSet, SAFE_GIT } from './gitFence.ts'
import { broken } from './hosts.ts'

const realOr = (p: string) => {
  try {
    return realpathSync(p)
  } catch {
    return resolve(p)
  }
}
const gone = (p: string) => join(realOr(dirname(p)), basename(p)) // a path that isn't there, its folder's real path (/tmp: /private/tmp)
const readOr = (f: string) => {
  try {
    return readFileSync(f, 'utf8').trim()
  } catch {
    return ''
  }
}
export const folderGone = (p: Project) => !p.host && !p.kind && !existsSync(p.path)

// laki doctor --fix: each project on this Mac's worktrees whose link went stale (its folder there, its .git or the
// repo's record of it naming another place: a move) relinked by git worktree repair, a line each; a gone one is the
// workspace's own card (Locate…), never touched here
export async function repairWorktrees() {
  const did: string[] = []
  for (const p of state.projects.filter(p => !p.host && !p.kind && existsSync(p.path))) {
    const wts = state.workspaces.filter(w => w.project === p.id && existsSync(w.path) && brokenOf(w))
    if (!wts.length) continue
    await worktreeDo(p, () => git(p, ...SAFE_GIT, 'worktree', 'repair', ...wts.map(w => w.path))).catch(() => {}) // exits 1 as it says what it did
    for (const w of wts) {
      const still = brokenOf(w)
      if (!still) broken.delete(w.id)
      did.push(still ? `${p.name}/${w.name ?? w.id}: its worktree is still not linked (${still.detail})` : `relinked ${p.name}/${w.name ?? w.id}'s worktree`)
    }
    if (wts.some(w => !brokenOf(w))) changed()
  }
  return did
}

// R5, laki doctor --fix and the card's Repair: a project's repo whose config says core.bare=true (a checkout, its .git a
// folder) set back to false, a line each
export async function repairBare(only?: Project) {
  const did: string[] = []
  for (const p of only ? [only] : state.projects.filter(p => !p.host && !p.kind && !p.archived && bareSet(p.path))) {
    await git(p, ...SAFE_GIT, 'config', '--file', join(p.path, '.git', 'config'), 'core.bare', 'false')
    freshDrop(`${p.path}|`)
    log(`project ${p.name}: core.bare was true, set to false`)
    did.push(`${p.name}: set core.bare back to false (it broke every worktree)`)
  }
  if (did.length) changed()
  return did
}

// each local git project's first commit, recorded once (brokenScan's: a minute apart), for Change folder's same-repo check
const rooting = new Set<string>()
export async function projectRoots() {
  for (const p of state.projects) {
    if (p.root || p.host || p.kind || p.git === false || rooting.has(p.id) || !existsSync(join(p.path, '.git'))) continue
    rooting.add(p.id)
    const r = await git(p, 'rev-list', '--max-parents=0', 'HEAD').catch(() => '') // none yet (an empty repo): next time
    rooting.delete(p.id)
    if (r) (p.root = r.split('\n').sort()[0]), save()
  }
}

function folderOk(path: unknown) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('path? a folder on this Mac, its full path')
  if (!existsSync(path) || !statSync(path).isDirectory()) throw new Error(`${path} isn't a folder`)
  return path.replace(/\/+$/, '') || '/'
}
// what the repo at `at` names as its worktrees (.git/worktrees/<id>/gitdir: each one's .git), real paths
const namedWorktrees = (at: string) => {
  const d = join(at, '.git', 'worktrees')
  return new Set((existsSync(d) ? readdirSync(d) : []).map(x => readOr(join(d, x, 'gitdir'))).filter(Boolean).map(realOr))
}
// why the repo at `at` isn't p's, or '' when it is
async function notSame(p: Project, at: string) {
  if (!existsSync(join(at, '.git')) || !statSync(join(at, '.git')).isDirectory()) return `${at} has no .git folder: not a repo's own folder`
  if (p.root) return (await git({ path: at }, 'rev-list', '--max-parents=0', 'HEAD').catch(() => '')).split('\n').includes(p.root) ? '' : `${at} is another repo: its first commit isn't ${p.name}'s`
  const wts = state.workspaces.filter(w => w.project === p.id && w.kind === 'worktree' && !w.host && !w.archived && existsSync(join(w.path, '.git')))
  if (!wts.length) return '' // ponytail: its first commit never recorded and no worktree to tell it by: taken as it is
  const named = namedWorktrees(at)
  return wts.some(w => named.has(realOr(join(w.path, '.git')))) ? '' : `${at} names none of ${p.name}'s worktrees: another repo?`
}

export async function folderMove(o: { project?: unknown; ws?: unknown; path?: unknown; fixBare?: unknown }) {
  if (typeof o.ws === 'string') return wsMove(findWs(o.ws), o.path)
  const p = findProject(String(o.project ?? ''))
  if (p.host || p.kind) throw new Error(`${p.name}'s folder isn't one on this Mac`)
  if (o.fixBare === true) return bareSet(p.path) ? (await repairBare(p), { gone: false }) : { gone: folderGone(p) } // R5: the card's Repair
  if (o.path === undefined) return freshDrop(`${p.path}|`), changed(), { gone: folderGone(p) } // Check again: the view as it is now
  const to = folderOk(o.path)
  if (!folderGone(p)) throw new Error(`${p.name}'s folder is still at ${p.path}`)
  const why = await notSame(p, to)
  if (why) throw new Error(why)
  const from = p.path
  const under = (x: string) => (x === from ? to : x.startsWith(`${from}/`) ? to + x.slice(from.length) : x) // a worktree inside it moved with it
  p.path = to
  if (p.plans) p.plans = under(p.plans)
  for (const w of state.workspaces) if (w.project === p.id && !w.host) w.path = under(w.path)
  const wts = state.workspaces.filter(w => w.project === p.id && w.kind === 'worktree' && !w.host && !w.archived && existsSync(w.path))
  // it exits 1 as it says what it repaired: each one's link, read again, says whether it worked
  if (wts.length) await worktreeDo(p, () => git(p, ...SAFE_GIT, 'worktree', 'repair', ...wts.map(w => w.path))).catch(() => {})
  const still = wts.filter(w => brokenOf(w))
  for (const w of wts) if (!still.includes(w)) broken.delete(w.id)
  log(`project ${p.name}: its folder moved from ${from} to ${to}${wts.length ? `; ${wts.length - still.length} of ${wts.length} worktrees relinked` : ''}`)
  save()
  changed()
  return { gone: false, ...(still.length && { unlinked: still.map(w => w.id) }) }
}

// one worktree's folder gone: where it is now, the same worktree (its .git names the repo's record of it, which names the
// worktree's old place), then git worktree repair there
async function wsMove(w: Workspace, path: unknown) {
  if (w.kind !== 'worktree' || w.host) throw new Error("only a worktree's folder on this Mac")
  if (existsSync(w.path)) throw new Error(`its folder is still at ${w.path}`)
  const to = folderOk(path)
  const p = findProject(w.project)
  const link = /^gitdir:\s*(.+)$/m.exec(readOr(join(to, '.git')))?.[1]?.trim()
  const gd = link && resolve(to, link)
  // the record names its old place; or this one already (git worktree move): then its branch is this workspace's, no other has it
  const named = gd ? gone(dirname(resolve(gd, readOr(join(gd, 'gitdir'))))) : ''
  const moved = named === gone(to) && readOr(join(gd || '', 'HEAD')) === `ref: refs/heads/${w.branch}` && !state.workspaces.some(x => x.id !== w.id && !x.host && gone(x.path) === named)
  if (!gd || realOr(dirname(gd)) !== realOr(join(p.path, '.git', 'worktrees')) || (named !== gone(w.path) && !moved)) throw new Error(`${to} isn't this workspace's worktree (its .git names another)`)
  const from = w.path
  w.path = to
  await worktreeDo(p, () => git(p, ...SAFE_GIT, 'worktree', 'repair', to)).catch(() => {})
  const b = brokenOf(w)
  if (b) {
    w.path = from
    throw new Error(`git worktree repair didn't relink it: ${b.detail}`)
  }
  broken.delete(w.id)
  wsLog(w, `its worktree moved from ${from} to ${to}: relinked`)
  save()
  changed()
  return { gone: false }
}
