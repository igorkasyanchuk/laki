// A new worktree's submodules, checked out as it's made (core.ts wsNew). In core's cycle: nothing here reads another
// module's binding as it loads (test/load-order.test.ts).
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Project, Workspace } from '../shared/types.ts'
import { alertShow } from './alerts.ts'
import { exec, firstLine, git, log, SAFE_GIT, wsLog } from './core.ts'
import { ranOf, scriptLog } from './scriptLogs.ts'
import { outOfCone } from './sparse.ts'

// a new worktree's submodules (git worktree add leaves their folders empty), before its setup and agent: each cloned
// into the worktree's own git folder (worktrees don't share the checkout's modules/: each has worktrees/<id>/modules),
// its objects from the checkout's modules/<name> when it has one (--reference, then --dissociate: copied, no link left
// to them; git still asks its URL what's new), then theirs (--recursive). Your hooks and fsmonitor off (SAFE_GIT, which
// git passes on to the submodules' own git). A failure: a notice on the workspace, its agent starts anyway. Project
// settings' switch (config.submodules false: off). ponytail: not on an SSH host or a codespace (their setup can)
const SUBS_MS = () => Number(process.env.LAKI_SUBS_MS) || 10 * 60_000
export async function subsInit(proj: Project, ws: Workspace, step: (t: string) => void) {
  if (ws.forkHeld) return // S111
  const at = Date.now()
  const sub = (args: string[]) => exec(ws, 'git', [...SAFE_GIT, 'submodule', ...args], { timeout: Math.max(1000, at + SUBS_MS() - Date.now()) })
  const secs = () => ((Date.now() - at) / 1000).toFixed(1)
  try {
    const list = await git(ws, 'config', '-f', '.gitmodules', '--get-regexp', '^submodule\\..*\\.path$').catch(() => '')
    const common = resolve(proj.path, (await git(proj, 'rev-parse', '--git-common-dir')).trim())
    const mods = list.split('\n').flatMap(l => (m => (m ? [m] : []))(/^submodule\.(.+)\.path (.+)$/.exec(l)))
    const here = mods.filter(m => !outOfCone(ws, m[2])) // F6: the ones a monorepo project's worktree checks out
    if (!here.length && mods.length) return
    for (const [, name, path] of here) {
      const ref = join(common, 'modules', name)
      await sub(['update', '--init', ...(existsSync(join(ref, 'objects')) ? ['--reference', ref, '--dissociate'] : []), '--', path])
    }
    await sub(['update', '--init', '--recursive', ...(here.length < mods.length ? ['--', ...here.map(m => m[2])] : [])])
    const t = `submodules: checked out in ${secs()} s`
    step(t)
    wsLog(ws, t)
  } catch (e) {
    const why = firstLine(e)
    const t = `submodules: not checked out after ${secs()} s (${why})`
    step(t)
    wsLog(ws, t)
    log(`${ws.id}: ${t}`)
    scriptLog(ws, 'setup', 'git submodule update --init --recursive', at, typeof (e as { code?: unknown }).code === 'number' ? (e as { code: number }).code : null, ranOf(e as object))
    try {
      void Promise.resolve(alertShow({ title: 'Submodules not checked out', text: `${ws.name ?? ws.id}: ${why}. Its agent starts anyway: git submodule update --init --recursive there checks them out`, to: ws.id }, 'notice', 'Laki')).catch(() => {})
    } catch {}
  }
}
