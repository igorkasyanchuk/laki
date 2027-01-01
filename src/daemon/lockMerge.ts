// F176: a merge of the base that conflicts only in lock files, finished by Laki (pr.ts: Update's merge, and Fix merge
// conflicts before its agent is asked): the base's lock file, made again from the merged manifest by its own tool, then the
// commit. Any doubt or failure: everything put back as it was, and the agent gets it as ever, with why.
// What's in a manifest may be an agent's or the repo's: no install script, no .pnpmfile, no build of a package to read it
// (uv), ever; in the wrapper sandbox when its agent is in one; never in a workspace whose agent has a sandbox of its own, nor
// for a fork's PR. ponytail: no yarn (its two versions' commands differ), no Gemfile, go.sum or composer: those go to the agent
import { lstatSync, rmSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fenced, untrusted } from '../shared/fence.ts'
import type { PR, Workspace } from '../shared/types.ts'
import { exec, git, plainEnv, projectConfig, rtOf, sandboxed, shell, state } from './core.ts'
import { mergeCheck, treeOf } from './files.ts'
import { gitGuard, SAFE_GIT } from './gitFence.ts'
import { run } from './toolStop.ts'
import { wrapCmd, wrapped } from './wrapBox.ts'

const TOOLS: Record<string, string> = {
  'package-lock.json': 'npm install --package-lock-only --ignore-scripts --no-audit --no-fund',
  'pnpm-lock.yaml': 'pnpm install --lockfile-only --ignore-scripts --ignore-pnpmfile',
  'Cargo.lock': 'cargo metadata --format-version 1 >/dev/null',
  'uv.lock': 'uv lock --no-build',
}
const TOOL_MS = 3 * 60_000
// the conflicts are lock files alone, each content against content: what makes each again, in its folder. Its manifest isn't
// among them, so it merges clean
export function canRebuild(conflicts: readonly { path: string; kind: string }[]): { path: string; cmd: string }[] | undefined {
  const all = conflicts.map(c => ({ path: c.path, cmd: c.kind === 'content' ? TOOLS[basename(c.path)] : undefined }))
  return all.length && all.every((x): x is { path: string; cmd: string } => !!x.cmd) ? all : undefined
}

const made = new Map<string, { was: string; at: string; files: string[] }>() // a workspace's last one: its Undo's (till Laki restarts)
const names = (out: string) => out.split('\0').filter(Boolean)
const first = (e: unknown) => String((e as { stderr?: string }).stderr || (e as Error).message).trim().split('\n').find(l => l.trim()) ?? 'it failed'

// files: merged and committed, these made again; why: tried, failed, all put back; neither: not one for Laki. busy, open: each
// throws when the folder isn't Laki's to change now: an agent at work, another merge paused
export type Free = { busy: () => void; open: () => void }
export async function lockMerge(ws: Workspace, free: Free, fork = false): Promise<{ files?: string[]; why?: string }> {
  if (ws.host || fork || ws.paths?.length /* some folders only: its manifests may not be here */) return {}
  const m = await mergeCheck(ws)
  const todo = m.clean === false && !m.more ? canRebuild(m.conflicts ?? []) : undefined
  // every agent of it, asleep or not: one in a sandbox means what's in this folder isn't to run outside one
  const agents = () => state.tabs.filter(t => t.workspace === ws.id && t.kind === 'agent')
  const box = agents().find(wrapped)
  if (!todo || (!box && agents().some(sandboxed))) return {}
  for (const tool of new Set(todo.map(x => x.cmd.split(' ')[0]))) if (!(await run(shell, ['-lc', `command -v ${tool}`], { cwd: ws.path, env: plainEnv(), timeout: 20_000 }).then(() => true, () => false))) return { why: `${tool} isn't on your PATH` }
  try {
    free.busy(), free.open()
  } catch {
    return {} // its agent works, or a merge is paused: as ever
  }
  const dirty = () => git(ws, ...SAFE_GIT, '--no-optional-locks', 'status', '--porcelain', '-z')
  if (await dirty()) return { why: 'files in it are not committed' }
  const was = await git(ws, 'rev-parse', 'HEAD')
  const locks = new Set(todo.map(x => x.path))
  const began = Date.now()
  let begun = false
  // what the tool changed beside the lock files: tracked ones against the merge, and new ones (the folder was clean)
  const strays = async () => ({
    changed: names(await git(ws, ...SAFE_GIT, 'diff', '--name-only', '-z')).filter(f => !locks.has(f)),
    fresh: names(await git(ws, ...SAFE_GIT, 'ls-files', '--others', '--exclude-standard', '-z')),
  })
  try {
    const stop = await exec(ws, 'git', [...SAFE_GIT, 'merge', '--no-commit', '--no-ff', ws.base!], { timeout: 120_000 }).then(() => undefined, e => e as { code?: unknown })
    begun = stop?.code !== 128 // as putBack: it never started. One stopped at its time limit did
    if (stop && stop.code !== 1) throw stop
    const open = names(await git(ws, ...SAFE_GIT, 'diff', '--name-only', '--diff-filter=U', '-z'))
    if (open.length !== locks.size || open.some(f => !locks.has(f))) throw new Error('it conflicts in more than its lock files')
    for (const x of todo) {
      await git(ws, ...SAFE_GIT, 'checkout', '--theirs', '--', x.path)
      const file = join(ws.path, x.path)
      if (!lstatSync(file).isFile()) throw new Error(`${x.path} is a link`)
      const env = { ...plainEnv(), ...state.settings?.env, ...projectConfig(ws).env }
      const c = box ? wrapCmd(box, x.cmd, env) : { cmd: x.cmd, env }
      await run(shell, ['-lc', c.cmd], { cwd: dirname(file), env: c.env, timeout: TOOL_MS, maxBuffer: 32 << 20 }).catch(e => {
        throw new Error(`${x.cmd.split(' ').slice(0, 2).join(' ')}: ${(e as { killed?: boolean }).killed ? 'not done in 3 minutes' : first(e)}`)
      })
      if (!lstatSync(file).isFile()) throw new Error(`${x.path} is a link`)
    }
    const s = await strays()
    if (s.changed.length || s.fresh.length) throw new Error(`its tool changed ${[...s.changed, ...s.fresh].slice(0, 3).join(', ')} too`)
    free.busy() // three minutes may have passed
    await git(ws, ...SAFE_GIT, 'add', '--', ...locks)
    await git(ws, ...SAFE_GIT, 'commit', '--no-edit')
    const files = [...locks]
    made.set(ws.id, { was, at: await git(ws, 'rev-parse', 'HEAD'), files })
    return { files }
  } catch (e) {
    if (begun) {
      // the tool's own leavings first, each by name: an abort stops at a changed file, and leaves a new one. But minutes may
      // have passed: an agent that worked there meanwhile keeps its files, and any other's (yours, in an editor) go only once
      // they're in a commit no branch has (git's gc takes it after two weeks), which the why names
      const s = await strays().catch(() => ({ changed: [], fresh: [] }))
      const any = s.changed.length + s.fresh.length > 0
      let kept = ''
      try {
        free.busy() // and no turn ended since
        if (any && !agents().some(t => (rtOf(t.id).idleAt ?? 0) > began)) kept = await keep(ws, was)
      } catch {} // at work, or not kept: theirs stay
      if (kept) {
        if (s.changed.length) await git(ws, ...SAFE_GIT, 'checkout', '--', ...s.changed).catch(() => {})
        for (const f of s.fresh) rmSync(join(ws.path, f), { force: true })
      }
      await git(ws, ...SAFE_GIT, 'merge', '--abort').catch(() => {})
      if (any) return { why: `${first(e)} (${kept ? `put back; as it was: git show ${kept.slice(0, 12)}` : 'what changed there meanwhile is left as it is'})` }
    }
    return { why: first(e) }
  }
}

// the folder as it is now as a commit on was, no ref moved
const keep = async (ws: Workspace, was: string) => git(ws, '-c', 'user.name=Laki', '-c', 'user.email=laki@localhost', 'commit-tree', '--no-gpg-sign', '-p', was, '-m', 'Laki: the folder before a lock file merge was put back', await treeOf(ws, true))

// Fix merge conflicts' (pr.ts autoPR), as its agent is told to do it: the base fetched, merged in, the merge pushed to the
// PR's branch, no force. Only when what's here is the PR's own head; done: pushed
export async function lockPush(ws: Workspace, pr: PR, free: Free): Promise<{ done?: string[]; why?: string }> {
  if (ws.host || pr.cross || !pr.base || ws.base !== `origin/${pr.base}` || !ws.branch) return {}
  gitGuard(ws, 'merged') // what a sandboxed agent may have planted there: before any git of ours, as wsUpdate
  await git(ws, ...SAFE_GIT, 'fetch', 'origin', `refs/heads/${pr.base}`)
  if ((await git(ws, 'rev-parse', 'HEAD')) !== pr.head) return {}
  const r = await lockMerge(ws, free)
  if (!r.files) return r
  const no = await exec(ws, 'git', [...SAFE_GIT, 'push', 'origin', `HEAD:refs/heads/${ws.branch}`], { timeout: 120_000 }).then(() => '', first)
  return no ? { why: `the merge is committed here, but not pushed: ${no}` } : { done: r.files }
}
// a failed one's line for the agent: a tool's words, so data
export const lockSaid = (why?: string) => (why ? `\n\nIts lock files alone conflict. Laki tried to make them again itself. ${untrusted('What stopped it')}\n${fenced(why.slice(0, 300))}` : '')

// Undo: back to before it, while that merge is still what the branch is at, nothing changed since and nobody has it yet
export async function lockUndo(ws: Workspace, free: Free): Promise<{ undone: true }> {
  const m = made.get(ws.id)
  gitGuard(ws, 'undone')
  free.busy(), free.open()
  if (!m || (await git(ws, 'rev-parse', 'HEAD')) !== m.at) throw new Error("that merge isn't the last commit there any more: nothing undone")
  if (await git(ws, ...SAFE_GIT, '--no-optional-locks', 'status', '--porcelain')) throw new Error('files changed since: nothing undone')
  if (await git(ws, 'branch', '-r', '--contains', m.at)) throw new Error('that merge is pushed: nothing undone')
  await git(ws, ...SAFE_GIT, 'reset', '--keep', m.was)
  made.delete(ws.id)
  return { undone: true }
}
