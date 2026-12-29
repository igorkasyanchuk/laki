// S111: someone else's pull request (a fork's, or one of a repository the project has no remote of) is made to be read:
// its workspace starts with none of your ignored files (copyIncludes), no submodules and no setup, as they'd run or read
// its files as you. ws.forkHeld (whose code it is) stops all three where they are done, so every door meets it: a trust of
// .laki.json, a restore, the trash, an Update, Run ▾'s setup. Only you let it go, for that workspace, once (forkSetup:
// gates.ts, never an agent, a bot, a client or a phone below Full), after a look at what would run and what the PR
// changed of it; a commit since the look asks for another.
// ponytail: a branch of your own cut from a fork's by hand isn't known as one: its commits' origin isn't looked up
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { ForkLook, Project, Workspace } from '../shared/types.ts'
import { repoOf } from './codespace.ts'
import { cfgWait, changed, findProject, findWs, git, projectConfig, runSetup, save, state, wsLog } from './core.ts'
import { namedIn } from './namedIn.ts'
import { subsInit } from './submodules.ts'
import { copyIncludes, includesOf } from './worktreeOps.ts'

const said = (u: string) => repoOf(u)?.toLowerCase()
// the repository of a PR's page, host/owner/repo, as said() has a remote's
const prRepo = (url: string) => (m => m && `${m[1]}/${m[2]}`.toLowerCase())(/^https?:\/\/(?:www\.)?([^/:]+)(?::\d+)?\/([^/]+\/[^/]+)\/pull\/\d+/.exec(url))
async function ours(proj: Project, repo: string) {
  const urls = (await git(proj, 'remote', '-v').catch(() => '')).split('\n').flatMap(l => (x => (x[2] === '(fetch)' && said(x[1])) || [])(l.split(/\s+/)))
  const [host, ...path] = repo.split('/')
  // an ssh alias of your config (work:o/r) has no dot in it: its path alone counts, as it does for github.com-work (no
  // real host ends so). ssh.github.com is GitHub's too
  return urls.some(u => (([h, ...p]) => p.join('/') === path.join('/') && (h === host || h === `ssh.${host}` || h === `www.${host}` || h.startsWith(`${host}-`) || !h.includes('.')))(u.split('/')))
}
// whose code a PR brings, when it isn't your repository's own; what gh didn't say counts as a fork's. asked: as it was
// named: a number is gh's own pick among the project's remotes (one renamed on GitHub since has another name in its URL)
export async function prForeign(proj: Project, pr: { url: string; isCrossRepository?: boolean; headRepositoryOwner?: { login?: string } | null }, asked: string) {
  const repo = prRepo(pr.url)
  if (pr.isCrossRepository === false && (/^#?\d+$/.test(asked.trim()) || (repo && (await ours(proj, repo))))) return
  return pr.headRepositoryOwner?.login || repo?.split('/').slice(1).join('/') || 'an unknown repository'
}
// …or an existing branch's (a new workspace on it, or off it): a held workspace's or a deleted one's, or one gh pr checkout
// made of a fork's PR (its remote an address none of yours has, or its merge a pull request's own ref)
export async function branchForeign(proj: Project, branch: string | undefined): Promise<string | undefined> {
  const b = branch?.replace(/^refs\/heads\//, '')
  if (!b) return
  const of = [...state.workspaces, ...(state.wsTrash ?? [])].filter(w => w.project === proj.id && w.branch === b)
  const held = of.find(w => w.forkHeld)?.forkHeld
  if (held || of.some(w => 'kind' in w && w.kind === 'worktree')) return held // one you let go, or made before S111
  const get = (k: string) => git(proj, 'config', '--get', `branch.${b}.${k}`).then(x => x.trim(), () => '')
  const [remote, merge] = [await get('remote'), await get('merge')]
  const repo = said(remote)
  if (/^refs\/(?:pull|merge-requests)\//.test(merge) || (repo && !(await ours(proj, repo)))) return b.includes('/') ? b.split('/')[0] : 'a fork'
}

export const subsOn = (proj: Project, ws: Workspace) => ws.kind === 'worktree' && !ws.host && ws.codespace === undefined && proj.config?.submodules !== false && existsSync(join(ws.path, '.gitmodules'))

// what says how packages install, and so what runs as they do
const MANIFEST = /^(?:package(?:-lock)?\.json|npm-shrinkwrap\.json|\.npmrc|\.yarnrc(?:\.yml)?|yarn\.lock|\.pnpmfile\.c?js|pnpm-(?:lock|workspace)\.yaml|bun\.lockb?|bunfig\.toml|(?:GNU)?[mM]akefile|\.?[jJ]ustfile|Gemfile(?:\.lock)?|Rakefile|\.gemspec|pyproject\.toml|(?:poetry|uv|Pipfile)\.lock|Pipfile|setup\.(?:py|cfg)|requirements[\w.-]*\.txt|Cargo\.(?:toml|lock)|build\.rs|go\.(?:mod|sum)|composer\.(?:json|lock)|Podfile(?:\.lock)?|build\.gradle(?:\.kts)?|\.gitmodules|\.envrc|\.?mise\.toml|\.tool-versions)$/
const SHOWN = 200

async function look(proj: Project, ws: Workspace): Promise<ForkLook> {
  const head = (await git(ws, 'rev-parse', 'HEAD')).trim()
  const cmd = projectConfig(ws).setup?.trim() || undefined
  const files = proj.host || ws.host ? [] : await includesOf(proj, ws)
  const base = await git(ws, 'merge-base', ws.base, 'HEAD').then(x => x.trim(), () => '')
  const diff = base ? (await git(ws, 'diff', '--no-ext-diff', '--no-renames', '--name-only', '-z', base, 'HEAD').catch(() => undefined))?.split('\0').filter(Boolean) : undefined
  const named = new Set(cmd && !ws.host ? [ws.path, proj.path].flatMap(path => { try { return Object.keys(namedIn({ path }, cmd)) } catch { return [] } }) : [])
  const moved = diff?.filter(f => named.has(f) || MANIFEST.test(basename(f)))
  return { head, by: ws.forkHeld!, ...(cmd && { cmd }), ...(cfgWait(proj) && { untrusted: true as const }), files: files.slice(0, SHOWN), ...(files.length > SHOWN && { more: files.length - SHOWN }), subs: subsOn(proj, ws), ...(moved && { moved: moved.slice(0, SHOWN), all: diff!.length }) }
}

// yours alone. look: what it would do, nothing done. Else, with the head the look said: the files, the submodules, the
// setup, once and in that order
export async function forkSetup(o: { ws: string; look?: boolean; head?: string }) {
  const ws = findWs(String(o.ws ?? ''))
  if (!ws.forkHeld || ws.archived) throw new Error(`nothing of ${ws.id} waits for you`)
  const proj = findProject(ws.project)
  if (o.look) return look(proj, ws)
  const head = (await git(ws, 'rev-parse', 'HEAD')).trim()
  if (!o.head || o.head !== head) throw new Error('its commits changed since you looked: look again')
  if (!ws.forkHeld) throw new Error('it runs already') // two clicks: the other one's, while git was asked
  const by = ws.forkHeld
  delete ws.forkHeld
  if (projectConfig(ws).setup) ws.noSetup = true // cut here by a restart: Run ▾ says it was made without it
  save(), changed()
  wsLog(ws, `a fork's (${by}): you let its setup run at ${head.slice(0, 10)}`)
  if (!proj.host) await copyIncludes(proj, ws)
  if (subsOn(proj, ws)) await subsInit(proj, ws, () => {})
  delete ws.noSetup
  const cmd = projectConfig(ws).setup
  if (cmd) runSetup(ws, cmd)
  else if (cfgWait(proj)) ws.setupWait = true // your trust of its .laki.json runs it
  save(), changed()
  return { ran: !!cmd }
}
