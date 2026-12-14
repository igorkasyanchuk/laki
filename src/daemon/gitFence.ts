// A sandboxed agent's git folders, out of core.ts as they were (test/docs.test.ts CORE_MAX): what git commit writes
// (gitWrites: claude's --add-dir, codex's writable_roots, the wrapper's profile) and what an agent may have left there
// that Laki's git would run as you (gitTampered, gitGuard: Ship, Update, a restack refuse). core re-exports them. Out of
// core's import cycle: node and a type only.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import type { Workspace } from '../shared/types.ts'

// git Laki runs as you in a repo an agent wrote to: its hooks (a repo's own .git/hooks, core.hooksPath: husky's in its tree)
// and fsmonitor (a program core.fsmonitor names) off. Remotes and their credentials as they are (fetch, push still work)
export const SAFE_GIT = ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null']
// SAFE_GIT for a git another program runs (gh pr checkout's): the same two through GIT_CONFIG_COUNT (as -c, over the
// repo's config), after any the env has already. As `K=V` words for `env` on an SSH host (exec's env is this Mac's only)
export function safeGitEnv(env: NodeJS.ProcessEnv = {}): Record<string, string> {
  const n = Number(env.GIT_CONFIG_COUNT) || 0
  return { ...(env as Record<string, string>), GIT_CONFIG_COUNT: String(n + 2), [`GIT_CONFIG_KEY_${n}`]: 'core.fsmonitor', [`GIT_CONFIG_VALUE_${n}`]: 'false', [`GIT_CONFIG_KEY_${n + 1}`]: 'core.hooksPath', [`GIT_CONFIG_VALUE_${n + 1}`]: '/dev/null' }
}
// a worktree's own folder: what git add, commit, switch, reset and merge write (each file and its lock), its reflog and
// refs; not a rebase's or a cherry-pick's sequence (rebase-merge, sequencer: a todo's exec lines), which asks
// ponytail: a git op writing elsewhere there fails in the sandbox and asks: git stash and git commit <paths> (a temp index
// named by its pid: index.stash.<pid>, next-index-<pid>.lock), bisect, sparse-checkout
const OWN_WRITES = [...['index', 'HEAD', 'ORIG_HEAD', 'AUTO_MERGE', 'FETCH_HEAD', 'COMMIT_EDITMSG', 'MERGE_HEAD', 'MERGE_MSG', 'MERGE_MODE', 'SQUASH_MSG', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'].flatMap(f => [f, `${f}.lock`]), 'logs', 'refs']
// what git commit writes in a sandboxed agent's checkout, as the sandbox sees the paths (/tmp is /private/tmp), read
// from the files: a worktree's .git file names its own folder (the index, HEAD), whose commondir names the shared one
// (objects, refs, logs). Not the shared one's hooks or config, which run outside the sandbox (git there, Laki's own).
// The repo itself (a local workspace): its objects, refs and logs only, as a worktree's shared folder; its index, HEAD,
// hooks and config sit in .git itself, so they stay read-only and git commit there runs outside the sandbox. None: not a repo.
// files (codex's writable_roots take files; the wrapper's profile, which fences .git itself: shared/wrap.ts): the worktree's own folder as OWN_WRITES, never the folder, whose commondir,
// gitdir and config.worktree say where git finds the repo and its config (one the agent wrote: core.fsmonitor or
// core.hooksPath, a program run as you by Laki's scans and your git); codex keeps the folder read-only itself. claude's
// --add-dir takes folders: it gets the folder, and its sandbox guards .git, commondir and config.worktree (2.1.319, checked
// with claude -p). ponytail: an older claude's isn't checked, and claude's leaves that folder's rebase-merge, sequencer and
// modules/ writable (a todo's exec line runs as you when you continue that rebase): Laki's Ship and Update refuse
// such a folder (gitGuard), your own git in a terminal doesn't
// a checkout's git folders: its own (a worktree's .git file names it) and the shared one (its commondir); undefined:
// not a repo here
function gitDirs(path: string) {
  const dotGit = join(path, '.git')
  const st = statSync(dotGit, { throwIfNoEntry: false })
  if (!st?.isDirectory() && !st?.isFile()) return
  const own = realpathSync(st.isDirectory() ? dotGit : resolve(path, /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, 'utf8'))![1].trim()))
  const common = existsSync(join(own, 'commondir')) ? realpathSync(resolve(own, readFileSync(join(own, 'commondir'), 'utf8').trim())) : own
  return { own, common }
}
// what a sandboxed claude can leave in a worktree's own git folder (gitWrites' ponytail: its rebase-merge and sequencer,
// its submodules' modules/) that git Laki runs there would act on as you: a rebase's or cherry-pick's todo with an exec
// line, a submodule's config naming a program (core.fsmonitor, core.hooksPath, core.sshCommand) or another config
// (include). Ship and Update refuse while there's one, its file named; a worktree's only (a repo's own .git is yours,
// read-only to an agent), on this Mac. ponytail: modules/ eight folders deep
export function gitTampered(path: string): string | undefined {
  let d: ReturnType<typeof gitDirs>
  try {
    d = gitDirs(path)
  } catch {
    return
  }
  if (!d || d.own === d.common) return
  const read = (f: string) => {
    try {
      return readFileSync(join(d!.own, f), 'utf8')
    } catch {
      return ''
    }
  }
  for (const f of ['rebase-merge/git-rebase-todo', 'sequencer/todo']) if (/^\s*(x|exec)\s/m.test(read(f))) return `${f} has an exec line (a command git would run as you)`
  // a submodule's git folder is modules/<its name> (a name with a slash a folder per part, one named config too; one
  // nested in another's), its own submodules in its modules/: every config file under modules/, objects/ left out; a
  // link followed (git follows it), depth-bound
  const configs = (rel: string, depth: number): string[] => {
    if (depth < 0) return []
    let es: string[] = []
    try {
      es = readdirSync(join(d!.own, rel))
    } catch {}
    return es.flatMap(e => (st => (st?.isDirectory() ? (e === 'objects' ? [] : configs(`${rel}/${e}`, depth - 1)) : e === 'config' && st?.isFile() ? [`${rel}/${e}`] : []))(statSync(join(d!.own, rel, e), { throwIfNoEntry: false })))
  }
  for (const f of configs('modules', 8)) {
    const k = /^\s*(fsmonitor|hookspath|sshcommand)\s*=|^\s*\[\s*include/im.exec(read(f))
    if (k) return `${f} sets ${k[1] ? `core.${k[1]}` : 'an include'} (a program git would run as you)`
  }
}
// S8: the hooks Ship's git runs as you (pre-commit, commit-msg, pre-push: SAFE_GIT leaves them on there) from the branch's
// own files: core.hooksPath when it's inside the worktree, and .husky. Each such path the candidate tree (treeOf's)
// changes against where the branch left its base, and each file on disk there git doesn't track (husky's ignored .husky/_)
// that isn't the same as in the project's own checkout: an agent's edit there would run outside its sandbox at the next
// Ship. g: core's git in the worktree (out of core's cycle); checkout: the project's folder. S15: while a hook Ship runs
// is there, the hook runners' config too (runnerChanges). ponytail: a hook's script may run more of the branch's files
// (a script file a package.json script names): those aren't checked
export async function hookChanges(ws: Workspace, tree: string, g: (...args: string[]) => Promise<string>, checkout?: string): Promise<string[]> {
  const dirs = new Set(['.husky'])
  const hp = (await g('config', '--get', 'core.hooksPath').catch(() => '')).trim()
  const rel = hp && relative(ws.path, resolve(ws.path, hp))
  if (rel && !rel.startsWith('..') && !isAbsolute(rel)) dirs.add(rel)
  const from = (await g('merge-base', ws.base, 'HEAD').catch(() => '')).trim() || ws.base
  const specs = [...dirs].map(d => `:(literal)${d}`) // a hooksPath's own :(exclude) or * is a name, never pathspec magic
  const out = (await g('diff-tree', '-r', '-z', '--name-only', '--no-renames', from, tree, '--', ...specs)).split('\0').filter(Boolean)
  if (!ws.host) out.push(...(await runnerChanges(ws.path, from, tree, g).catch(() => [])))
  if (ws.host || !checkout) return out
  const loose = (await g('ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--', ...specs).catch(() => '')).split('\0').filter(Boolean)
  const same = (f: string) => {
    try {
      return readFileSync(join(ws.path, f)).equals(readFileSync(join(checkout, f)))
    } catch {
      return false
    }
  }
  return [...out, ...loose.filter(f => !same(f))]
}
// S15: what the hooks Ship runs (SHIP_HOOKS, each executable in git's hooks folder, core.hooksPath's) run in turn from
// the branch: lint-staged's, lefthook's, pre-commit's and commitlint's config (a commit-msg hook's: its .js runs), and
// package.json's lint-staged, husky, simple-git-hooks and commitlint, or a script the hook text (husky's .husky/<name>
// too) names, through npm, pnpm, yarn or bun, and the scripts those name. Only while such a hook is there: none,
// nothing runs them
export const SHIP_HOOKS = ['pre-commit', 'prepare-commit-msg', 'commit-msg', 'post-commit', 'pre-push']
export const RUNNER_SPECS = [':(glob)**/.lintstagedrc', ':(glob)**/.lintstagedrc.*', ':(glob)**/lint-staged.config.*', ':(glob)**/lefthook.yml', ':(glob)**/.lefthook.yml', ':(glob)**/lefthook-local.yml', ':(literal).pre-commit-config.yaml', ':(glob)**/commitlint.config.*', ':(glob)**/.commitlintrc', ':(glob)**/.commitlintrc.*', ':(glob)**/package.json']
const RUNNER_KEYS = ['lint-staged', 'husky', 'simple-git-hooks', 'commitlint']
// the package.json scripts a text runs: npm run x, npm test, yarn x, pnpm x, bun run x
export function scriptsRun(text: string): string[] {
  return [...text.matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:run(?:-script)?\s+|run\s+-s\s+)?(?:--?[\w-]+\s+)*([\w:.@/-]+)/g)].map(m => (m[1] === 't' ? 'test' : m[1]))
}
// what of package.json's two sides the hooks would run differently: its runner keys, the scripts the hooks name (and
// those name, their pre- and post-). Unparseable: changed
export function packageRunsChanged(was: string, now: string, hookText: string): boolean {
  let a: Record<string, unknown>, b: Record<string, unknown>
  try {
    a = was ? JSON.parse(was) : {}
    b = JSON.parse(now)
  } catch {
    return true
  }
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)
  if (RUNNER_KEYS.some(k => !same(a[k], b[k]))) return true
  const sa = (a.scripts ?? {}) as Record<string, unknown>
  const sb = (b.scripts ?? {}) as Record<string, unknown>
  const seen = new Set<string>()
  const todo = scriptsRun(hookText)
  while (todo.length) {
    const s = todo.pop()!
    if (seen.has(s)) continue
    seen.add(s)
    for (const x of [s, `pre${s}`, `post${s}`]) {
      if (!same(sa[x], sb[x])) return true
      if (typeof sb[x] === 'string') todo.push(...scriptsRun(sb[x] as string))
    }
  }
  return false
}
async function runnerChanges(path: string, from: string, tree: string, g: (...args: string[]) => Promise<string>): Promise<string[]> {
  const dir = resolve(path, (await g('rev-parse', '--git-path', 'hooks')).trim())
  const read = (f: string) => {
    try {
      const st = statSync(f)
      return st.isFile() ? readFileSync(f, 'utf8') : undefined
    } catch {
      return undefined
    }
  }
  const live = SHIP_HOOKS.filter(h => (statSync(join(dir, h), { throwIfNoEntry: false })?.mode ?? 0) & 0o111)
  if (!live.length) return []
  const text = live.flatMap(h => [read(join(dir, h)), read(join(path, '.husky', h))]).filter(Boolean).join('\n')
  const changed = (await g('diff-tree', '-r', '-z', '--name-only', '--no-renames', from, tree, '--', ...RUNNER_SPECS)).split('\0').filter(Boolean)
  const out: string[] = []
  for (const f of changed) {
    if (!f.endsWith('package.json')) out.push(f)
    else if (packageRunsChanged(await g('show', `${from}:${f}`).catch(() => ''), await g('show', `${tree}:${f}`).catch(() => '{}'), text)) out.push(f)
  }
  return out
}
// R5: a checkout's own repo (its .git a folder, not a bare repo's) whose config says core.bare=true: git then refuses
// every worktree ("must be run in a work tree"), each of Laki's too. Read from the file, no git run; true or yes, on, 1
export function bareSet(path: string): boolean {
  try {
    if (!statSync(join(path, '.git')).isDirectory()) return false
    const core = /^\s*\[core\]([^[]*)/im.exec(readFileSync(join(path, '.git', 'config'), 'utf8'))?.[1] ?? ''
    return /^\s*bare\s*=\s*(true|yes|on|1)\s*$/im.test(core)
  } catch {
    return false
  }
}
const BARE_SAYS = "its git says core.bare=true, so git there says it isn't a work tree: laki doctor --fix (or Repair on its project's card) sets it back to false"
// a git that failed for it in a checkout on this Mac: that said instead of git's "must be run in a work tree"
export function bareWhy(at: { path: string; host?: string }, e: { stderr?: string; message?: string }) {
  if (at.host || !/must be run in a work tree/.test(String(e.stderr ?? e.message)) || !bareSet(at.path)) return e
  return Object.assign(e, { stderr: `${at.path}: ${BARE_SAYS}`, message: `${at.path}: ${BARE_SAYS}` })
}
// a worktree's git worktree lock: its reason ('' when none given), undefined when it isn't locked (or isn't a worktree)
export function worktreeLock(path: string): string | undefined {
  try {
    const d = gitDirs(path)
    return d && d.own !== d.common && existsSync(join(d.own, 'locked')) ? readFileSync(join(d.own, 'locked'), 'utf8').trim() : undefined
  } catch {
    return
  }
}
// what in a worktree's git folder an agent left that Ship or Update would run: refused, said where
export function gitGuard(ws: Workspace, what: string) {
  const bad = ws.host ? undefined : gitTampered(ws.path)
  if (bad) throw new Error(`not ${what}: ${ws.name || ws.id}'s git folder ${bad}. Look at it and remove it (git rebase --abort, or the file), then try again`)
}
export function gitWrites(path?: string, files = false): string[] {
  if (!path) return []
  try {
    const d = gitDirs(path)
    if (!d) return []
    const { own, common } = d
    const packed = files ? ['packed-refs', 'packed-refs.lock', 'packed-refs.new'].map(f => join(common, f)) : [] // ref data as refs/ is: without it, each commit says "Unable to create packed-refs.lock"; .new: a rewrite (a packed branch deleted, fetch --prune)
    return [...['objects', 'refs', 'logs'].map(d => join(common, d)).filter(d => existsSync(d)), ...packed, ...(common === own ? [] : files ? OWN_WRITES.map(f => join(own, f)) : [own])]
  } catch {
    return []
  }
}
