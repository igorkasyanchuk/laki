// R306: where a new worktree starts: its base settled (synced with origin's, or origin's when only origin has it), and a
// race's: settled once before the first racer, then every racer cut at that commit (wsFan's tip), so their diffs compare.
// raceFrom: what Compare says of it
import type { Project, Workspace } from '../shared/types.ts'
import { exec, firstLine, git, hasRef, log, type NewWs, SAFE_GIT, state } from './core.ts'
import { hidden } from './phone.ts'

type Step = (text: string) => void
// Settings › Git & worktrees' Sync the base branch (syncBase): its origin copy fetched before a worktree starts off it.
// origin: off origin/<base> (the local branch untouched); ff: the local branch fast-forwarded to it (git fetch refuses
// one checked out somewhere or gone its own way: then origin's). What it starts off; a failed fetch (offline, no such
// branch there): the base as it was, never a failed workspace
async function synced(proj: Project, base: string, step: Step): Promise<string> {
  const how = state.settings?.syncBase
  if (!how || proj.git === false) return base
  const name = base.replace(/^origin\//, '')
  if (!name || name === 'HEAD' || name.startsWith('-') || /^[0-9a-f]{40}$/.test(name)) return base // -…: git would read it as an option; a commit by its full name (turnFork's): nothing of origin's to fetch
  const ok = (args: string[]) => exec(proj, 'git', [...SAFE_GIT, ...args], { timeout: 60000 }).then(() => true, e => (step(`git ${args.join(' ')}: ${firstLine(e)}`), false)) // a minute at most: a slow remote never holds the workspace up long
  if (how === 'ff' && name === base && (await ok(['fetch', '--quiet', 'origin', `${name}:${name}`]))) return step(`${name} fast-forwarded to origin's`), base
  if (!(await ok(['fetch', '--quiet', 'origin', name]))) return base
  if (!(await hasRef(proj, `refs/remotes/origin/${name}`))) return base
  // a local branch with commits origin hasn't: it stays the base (origin's would leave them out)
  if (name === base && (await hasRef(proj, `refs/heads/${name}`)) && !(await git(proj, 'merge-base', '--is-ancestor', name, `origin/${name}`).then(() => true, () => false)))
    return step(`${name} has commits origin/${name} hasn't: off it, as it is`), base
  step(`off origin/${name}, just fetched`)
  return `origin/${name}`
}
// asked: a base asked for (the page's, laki new --base, a scheduled task's) that isn't here: origin's when it has one,
// else refused in words (git's are "invalid reference"), never off another branch
export async function settle(proj: Project, base: string, asked: string | undefined, step: Step): Promise<string> {
  base = await synced(proj, base, step)
  if (!asked || (await hasRef(proj, `${base}^{commit}`))) return base
  if (!(await hasRef(proj, `origin/${base}^{commit}`))) throw new Error(`base ${asked} not found in ${proj.name}`)
  return `origin/${base}`
}
// a race's base and the commit it is now; none (a repo with no commit): each as before
export async function raceTip(proj: Project, asked: string | undefined): Promise<Pick<NewWs, 'base' | 'tip'>> {
  if (asked?.trim().startsWith('-')) throw new Error(`base ${asked.trim()}? a branch, not an option`)
  const base = await settle(proj, asked || (await git(proj, 'rev-parse', '--abbrev-ref', 'HEAD')), asked, s => log(`race: ${s}`))
  const tip = await git(proj, 'rev-parse', '--verify', '--quiet', `${base}^{commit}`).then(s => s.trim(), () => '')
  return tip ? { base, tip } : {}
}
export type RaceFrom = { ref?: string; sha?: string; ahead?: number; each?: { ws: string; sha: string }[] }
// Compare's line: the commit all of a race started from and how far its base has gone since (as last fetched); an older
// race's by where each branch left its base: each, when they differ
export async function raceFrom(p: { race: string }): Promise<RaceFrom> {
  const all = state.workspaces.filter(w => w.race === String(p.race) && !w.archived && !hidden(w)) // Recording mode's private ones: the page has none of them, nor their names
  const each = (await Promise.all(all.map(async (w: Workspace) => ({ ws: w.id, sha: w.raceBase?.sha ?? (await git(w, 'merge-base', w.base, 'HEAD').then(s => s.trim(), () => '')) })))).filter(x => x.sha)
  const ref = all[0]?.raceBase?.ref ?? all[0]?.base
  const [sha] = each.map(x => x.sha)
  if (!sha) return {}
  if (each.some(x => x.sha !== sha)) return { ref, each }
  return { ref, sha, ahead: Number(await git(all[0], 'rev-list', '--count', `${sha}..${ref}`).catch(() => 0)) || 0 }
}
