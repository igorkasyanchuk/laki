// F6: a project that is some folders of a monorepo (project.paths). Its new worktrees check out only those, the repo's
// root files and the ones on the way to them (git sparse-checkout's cone mode), and their tabs, setup, Run, checks and
// teardown start in the first one. A workspace keeps the folders it was made with (ws.paths), so its agents' chats
// resume where they ran; Changes and Review show the project's as they are now. No paths: everything as before.
// ponytail: projects on this Mac only (an SSH host's and a codespace's check out whole)

import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { inCone, PATHS_MAX, pathsOf } from '../shared/paths.ts'
import type { Project, Workspace } from '../shared/types.ts'
import { git, SAFE_GIT, within, worktreeAdd, worktreeDo } from './core.ts'

// a project's paths as projectSet gets them: plain folders of its repo, in the order given (the first is where agents
// start), else refused in words; none: undefined. Never a link (git checks out none through one, and a cwd would leave the worktree)
// One it has already isn't looked for again: the checkout may be on a branch without it
export function pathsCheck(p: Pick<Project, 'name' | 'path' | 'host' | 'kind' | 'git' | 'paths'>, v: unknown) {
  const paths = pathsOf(v)
  if (!paths) throw new Error(`paths: a list of up to ${PATHS_MAX} folders of the repo (apps/web, packages/ui): no .., no absolute path, not .git`)
  if (!paths.length) return
  if (p.host || p.kind || p.git === false) throw new Error(`${p.name}: folders of a monorepo go with a git project on this Mac only`)
  // by its name as its folder lists it: a Mac's disk finds Apps/Web too, which no file's path in git starts with
  const folder = (up: string, name: string) => {
    try {
      return readdirSync(up, { withFileTypes: true }).some(d => d.name === name && d.isDirectory())
    } catch {}
  }
  for (const rel of paths.filter(x => !p.paths?.includes(x))) {
    const parts = rel.split('/')
    if (!parts.every((name, i) => folder(join(p.path, ...parts.slice(0, i)), name))) throw new Error(`${rel} isn't a folder in ${p.name}`)
  }
  return paths
}

const sparseSet = (path: string, paths: string[]) => git({ path }, ...SAFE_GIT, 'sparse-checkout', 'set', '--cone', '--', ...paths)

// git worktree add with only paths checked out; none: worktreeAdd as it is. One that fails half way is taken back, its
// branch too when this made it (-b: the next try would find it there)
export async function sparseAdd(proj: Project, paths: string[] | undefined, path: string, ...args: string[]) {
  if (!paths?.length || proj.host) return worktreeAdd(proj, path, ...args)
  await worktreeAdd(proj, '--no-checkout', path, ...args)
  try {
    await worktreeDo(proj, () => sparseSet(path, paths)) // the repo's shared config gets extensions.worktreeConfig: one at a time
    await git({ path }, ...SAFE_GIT, 'checkout', '-q') // no repo hook (post-checkout) nor fsmonitor
  } catch (e) {
    await worktreeDo(proj, () => git(proj, ...SAFE_GIT, 'worktree', 'remove', '--force', path)).catch(() => {})
    const made = args.indexOf('-b')
    if (made >= 0) await git(proj, ...SAFE_GIT, 'branch', '-D', args[made + 1]).catch(() => {})
    throw e
  }
}

// a spare worktree (worktreeOps.ts) checks out what its project's paths say now: the same, or changed to it
export async function sparseAs(proj: Project, path: string, paths: string[] | undefined) {
  const on = (await git({ path }, ...SAFE_GIT, 'config', '--type=bool', '--get', 'core.sparseCheckout').catch(() => '')) === 'true'
  const has = on ? (await git({ path }, ...SAFE_GIT, '-c', 'core.quotePath=false', 'sparse-checkout', 'list')).split('\n').filter(Boolean).sort().join('\n') : ''
  if (has === (paths ?? []).filter((p, _, all) => !all.some(q => p.startsWith(`${q}/`))).sort().join('\n')) return // git lists apps, not apps/web in it
  await worktreeDo(proj, () => (paths?.length ? sparseSet(path, paths) : git({ path }, ...SAFE_GIT, 'sparse-checkout', 'disable'))) // both lock the repo's shared config (R40)
}

// where a workspace's tabs and scripts start: the first of its folders, while that's a real one inside it (a branch
// without it, a link an agent left there: the worktree itself, as ever)
export function wsDir(ws: Pick<Workspace, 'path' | 'paths' | 'host'>) {
  const first = ws.paths?.[0]
  return (first && !ws.host && dirIn(ws.path, first)) || ws.path
}
const dirIn = (root: string, rel: string) => {
  const at = join(root, rel)
  try {
    if (statSync(at).isDirectory() && within(realpathSync(root), realpathSync(at))) return at
  } catch {}
}

// not checked out in this worktree: outside the folders it was made with
type At = { path: string } & Partial<Pick<Workspace, 'kind' | 'paths' | 'host'>>
const sparse = (ws: At) => ws.kind === 'worktree' && !ws.host && !!ws.paths?.length
export const outOfCone = (ws: At, rel: string) => sparse(ws) && !inCone(ws.paths!, rel)
// the Files list without those: git lists every tracked file, there or not. A folder that is there after all (the
// agent's git sparse-checkout add) is listed
export function onlyHere(ws: At, files: string[]) {
  if (!sparse(ws)) return files
  const there = new Map<string, boolean>()
  return files.filter(f => {
    if (!outOfCone(ws, f)) return true
    const d = dirname(f)
    if (!there.has(d)) there.set(d, existsSync(join(ws.path, d)))
    return there.get(d)
  })
}
// whether a file copied in from the checkout (.env and the like) goes in a tracked folder that isn't checked out here
// (apps/api/.env): that one stays away; a root node_modules, which git tracks nothing of, comes
export async function awayFrom(ws: Workspace): Promise<(rel: string) => boolean> {
  if (!sparse(ws)) return () => false
  const away = new Set<string>()
  const ups = (f: string) => f.split('/').slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join('/'))
  for (const l of (await git(ws, 'ls-files', '-t', '-z')).split('\0')) if (l.startsWith('S ')) for (const d of ups(l.slice(2))) if (outOfCone(ws, `${d}/x`)) away.add(d)
  return rel => ups(`${rel}/`).some(d => away.has(d))
}

// the folders an agent that starts in the first one works in too, for its --add-dir: the whole worktree; sandboxed, only
// the project's others (the worktree's .git file stays guarded), never one that leads out of it. ponytail: a sandboxed
// agent's root files (a lockfile) are read-only to its shell: it asks, or the wrapper sandbox, which has the worktree
export const besideDirs = (ws: Pick<Workspace, 'path' | 'paths' | 'host'>, sandbox: boolean) =>
  wsDir(ws) === ws.path ? [] : sandbox ? ws.paths!.slice(1).map(p => dirIn(ws.path, p)).filter(d => d !== undefined) : [ws.path]

// what such an agent is told at its start: where it is, and that what it doesn't see wasn't deleted
export const partNote = (ws: Pick<Workspace, 'path' | 'paths' | 'host'> & Partial<Pick<Workspace, 'kind'>>) =>
  wsDir(ws) !== ws.path &&
  `You start in ${ws.paths![0]}, a folder of your workspace; its root is ${ws.path}. Paths the user and Laki give you (${ws.paths![0]}/…) are from that root, and so are the ones you write in answers.${
    ws.kind === 'worktree' ? ` Only these folders of the repo are checked out, and the files at its root: ${ws.paths!.join(', ')}. The rest isn't deleted: \`git sparse-checkout add <folder>\`, run at the root, brings one.` : ''
  }`
