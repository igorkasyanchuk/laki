// Worktrees made outside Laki (import), what a new worktree gets copied and cloned in, the spare worktree, and what
// deleting one takes with it (wsPeek, unsaved), out of core.ts (test/docs.test.ts
// CORE_MAX); core re-exports what other modules import from it. In core's cycle: nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import { basename, dirname, isAbsolute, join, sep } from 'node:path'
import { chmod, copyFile, lstat, readFile, readdir, readlink, rm, symlink } from 'node:fs/promises'
import { constants as fsConstants, existsSync, lstatSync, mkdirSync, readlinkSync, realpathSync, rmSync, statSync } from 'node:fs'
import type { DetachedKept, GitOp, Project, Workspace } from '../shared/types.ts'
import { allocPort, branches, changed, exec, findProject, findWs, firstLine, git, hasRef, log, placeWs, projectConfig, prs, SAFE_GIT, slug, state, uniqueWsId, worktreeDo, worktreesOf, wsLog } from './core.ts'
import { lockLook, lockOf, lockRemove } from './gitLock.ts'
import { archivedRef, gitWhy, hiddenEdits } from './files.ts'
import { away } from './hosts.ts'
import { copiedKeep } from './copied.ts'
import { branchForeign } from './forkHeld.ts'
import { run } from './toolStop.ts'
import { noTrash } from './wsTrash.ts'
import { save } from './stateSave.ts'
import { opOf, scanPRs } from './pr.ts'
import { awayFrom, sparseAdd, sparseAs } from './sparse.ts'
import { widgetEvent } from './widgets.ts'
// worktrees made outside Laki (git worktree list): the project's ⋯ › Import worktrees… lists them, worktreeImport makes
// each picked one a workspace as it is (no setup, nothing copied: it's set up already; archive and delete remove it as
// any other's). Each on a branch, in a folder that's there, not the project's own nor one of Laki's (archived too)
// ponytail: this Mac's git projects only, branches only (a detached one is left out)
export async function worktreeList(projectRef: string) {
  const p = findProject(projectRef)
  if (p.git === false || p.host || p.kind) return []
  const real = (x: string) => {
    try {
      return realpathSync(x)
    } catch {
      return x
    }
  }
  const have = new Set(state.workspaces.filter(w => w.project === p.id).map(w => real(w.path)))
  const main = real(p.path)
  const out = await git(p, 'worktree', 'list', '--porcelain')
  return out
    .split(/\n\n+/)
    .map(b => Object.fromEntries(b.split('\n').map(l => [l.split(' ')[0], l.slice(l.indexOf(' ') + 1)])) as Record<string, string>)
    .filter(e => e.worktree && e.branch?.startsWith('refs/heads/') && !('bare' in e) && !('prunable' in e) && existsSync(e.worktree))
    .map(e => ({ path: e.worktree, branch: e.branch.slice('refs/heads/'.length) }))
    .filter(e => real(e.path) !== main && !have.has(real(e.path)))
}
export async function worktreeImport(o: { project: string; paths: string[] }) {
  const p = findProject(o.project)
  const list = await worktreeList(p.id)
  const picked = [...new Set(Array.isArray(o.paths) ? o.paths : [])].map(path => list.find(x => x.path === path) ?? path)
  const bad = picked.find(x => typeof x === 'string')
  if (bad !== undefined) throw new Error(`${bad} isn't a worktree of ${p.name} that Laki can import`)
  if (!picked.length) throw new Error('which worktrees? none picked')
  const { main } = await branches(p.id)
  const made: Workspace[] = []
  for (const e of picked as { path: string; branch: string }[]) {
    const held = await branchForeign(p, e.branch) // S111
    const ws: Workspace = { id: await uniqueWsId(slug(basename(e.path)), p), project: p.id, path: e.path, branch: e.branch, base: main || e.branch, kind: 'worktree', port: allocPort(), created: Date.now(), imported: true, ...(held && { fork: true, forkHeld: held }) }
    state.workspaces.push(ws)
    placeWs(ws)
    made.push(ws)
    wsLog(ws, `imported: ${e.path}, branch ${e.branch}`)
  }
  save()
  changed()
  for (const ws of made) widgetEvent('workspace.new', { imported: true }, ws.id)
  void scanPRs() // their PRs now, not at the minute's scan
  return made
}

// a real path (realpathSync's) in a real folder, or the folder itself
export const within = (root: string, p: string) => p === root || p.startsWith(root + sep)

// files git doesn't keep (.env…) that a new worktree needs: what .worktreeinclude (gitignore-style, at the repo's root)
// and .laki.json's copy match in the main checkout (git ls-files does the matching), with their modes, before setup
// and the agent start; with settings.copyIgnored every ignored file, with copyUntracked the untracked ones too. One
// already in the worktree stays; a symlink counts only when it points inside the repo. A failure is a line in
// daemon.log, not a failed workspace. Copied one by one, awaited: node_modules' thousands don't hold the daemon up
// ponytail: file by file (each one's link and place checked); whole folders are the clone's below (F7), and a spare
// worktree is kept ready only with Settings' Keep a spare worktree (spareMake, below)
// F7: whole folders cloned into a new worktree: .laki.json's `clone`, and with Settings' Clone dependency folders the
// ones a package manager fills (CLONE_DIRS), where the repo's root has them. One cp -c -R each (APFS's clonefile; Linux:
// --reflink=auto): no bytes copied until either side writes; on a filesystem without clones cp copies, by itself. A
// folder git has files of is in the worktree already and is left; links inside stay links (cp -R doesn't follow them)
// ponytail: a daemon that dies during a cp leaves the part it had copied: delete that folder yourself
// ponytail: its time in the workspace's log and daemon.log, not its size (a du of node_modules takes as long as the clone)
export const CLONE_DIRS = ['node_modules', '.venv', 'venv', 'vendor/bundle', 'target', 'Pods', '.gradle']
const cloneList = (ws: Workspace, deps = !!state.settings?.cloneDeps) => (own => [...new Set([...(Array.isArray(own) ? own : []).filter((p): p is string => typeof p === 'string'), ...(deps ? CLONE_DIRS : [])].map(p => p.trim().replace(/\/+$/, '')).filter(Boolean))])(projectConfig(ws).clone)
export async function cloneDirs(proj: Project, ws: Workspace, skip: (rel: string) => boolean, deps = !!state.settings?.cloneDeps) {
  for (const rel of cloneList(ws, deps)) {
    const began = Date.now()
    let part = '' // R134: the copy as it's made, nothing of the worktree's own: gone again if cp fails half way
    try {
      if (isAbsolute(rel) || rel.split('/').includes('..') || skip(rel)) continue
      const root = realpathSync(proj.path)
      const to = realpathSync(ws.path)
      const src = join(root, rel)
      const dst = join(to, rel)
      if (!lstatSync(src, { throwIfNoEntry: false })?.isDirectory() || lstatSync(dst, { throwIfNoEntry: false })) continue // no folder of its own there (a link isn't one), or the worktree has it (git's files)
      let up = dirname(dst) // as copyIncludes: nothing through a folder linked out of the repo or the worktree
      while (!existsSync(up)) up = dirname(up)
      if (!within(root, realpathSync(src)) || !within(to, realpathSync(up))) continue
      mkdirSync(dirname(dst), { recursive: true })
      part = dst
      await run('cp', process.platform === 'darwin' ? ['-cR', src, dst] : ['--reflink=auto', '-R', src, dst], { timeout: 10 * 60_000 })
      ws.cloned = [...new Set([...(ws.cloned ?? []), rel])]
      wsLog(ws, `cloned ${rel} in ${Date.now() - began} ms`)
      log(`cloned ${rel} into ${ws.id} in ${Date.now() - began} ms`)
    } catch (e) {
      log(`clone into ${ws.id}: ${rel}: ${firstLine(e)}`)
      if (!part) continue
      const left = await rm(part, { recursive: true, force: true }).then(() => '', () => `; a part of it is left at ${part}: delete it first`)
      wsLog(ws, `${rel} wasn't copied from your checkout (${firstLine(e)}): install it as usual${left}`)
    }
  }
}

// F7: a spare worktree per project (Settings' Keep a spare worktree, off): made in the background, detached at the
// checkout's commit, its ignored files cloned and copied in. The next new workspace takes it (git worktree move, then
// its branch off the base there: a checkout of what differs, not of the whole tree) and another is made. Not for a
// host's project, one with submodules (git can't move those), nor on a battery under 20%. It is `.spare` in the
// project's worktrees folder: a full checkout's space (its clones: none); projectRm and the setting turned off remove it
const sparePath = (proj: Project) => join(worktreesOf(proj), '.spare')
const sparing = new Set<string>()
export const spareBusy = () => sparing.size
const onPower = () => (process.platform !== 'darwin' ? Promise.resolve(true) : run('pmset', ['-g', 'batt']).then(r => !/Battery Power/.test(r.stdout) || Number(/(\d+)%/.exec(r.stdout)?.[1] ?? 100) >= 20, () => true))
export async function spareDrop(proj: Project) {
  if (!proj.host && existsSync(sparePath(proj))) await worktreeDo(proj, () => git(proj, ...SAFE_GIT, 'worktree', 'remove', '--force', sparePath(proj))).catch(() => rmSync(sparePath(proj), { recursive: true, force: true }))
}
export async function spareMake(proj: Project) {
  const path = sparePath(proj)
  if (!state.settings?.spareWorktree || proj.host || proj.kind || proj.git === false || sparing.has(proj.id) || !state.projects.includes(proj) || existsSync(join(proj.path, '.gitmodules'))) return
  sparing.add(proj.id)
  try {
    const head = await git(proj, 'rev-parse', 'HEAD')
    if (existsSync(path)) await sparseAs(proj, path, proj.paths) // F6: its project's folders as they are now
    if (existsSync(path)) return void ((await git({ path }, 'rev-parse', 'HEAD')) === head || (await git({ path }, ...SAFE_GIT, 'checkout', '--detach', head))) // the checkout moved on: there again
    if (!(await onPower())) return
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    await sparseAdd(proj, proj.paths, path, '--detach', head)
    await copyIncludes(proj, { id: `${proj.id}.spare`, path, project: proj.id, kind: 'worktree', paths: proj.paths } as Workspace)
    if (!state.settings?.spareWorktree || !state.projects.includes(proj)) return void (await spareDrop(proj)) // turned off, or its project removed, while it was made: the drop then found none
    log(`spare worktree for ${proj.id}: ready`)
  } catch (e) {
    log(`spare worktree for ${proj.id}: ${firstLine(e)}`)
    await spareDrop(proj)
  } finally {
    sparing.delete(proj.id)
  }
}
export async function spareTake(proj: Project, path: string, branch: string, base: string, noTrack: boolean) {
  const spare = sparePath(proj)
  if (!state.settings?.spareWorktree || proj.host || sparing.has(proj.id) || !existsSync(spare)) return false
  try {
    await sparseAs(proj, spare, proj.paths) // F6: changed since it was made
    await worktreeDo(proj, () => git(proj, ...SAFE_GIT, 'worktree', 'move', spare, path))
    await git({ path }, ...SAFE_GIT, 'switch', '-c', branch, ...(noTrack ? ['--no-track'] : []), base)
    return true
  } catch (e) {
    log(`spare worktree for ${proj.id} not taken: ${firstLine(e)}`)
    await worktreeDo(proj, () => git(proj, ...SAFE_GIT, 'worktree', 'remove', '--force', existsSync(path) ? path : spare)).catch(() => {})
    return false
  }
}
export const spareTick = () => void state.projects.map(p => (state.settings?.spareWorktree ? spareMake(p) : spareDrop(p)).catch(() => {}))

// the files of it to copy (none asked for: undefined)
async function copyRels(proj: Project, ws: Workspace, skip: (rel: string) => boolean) {
  const list = projectConfig(ws).copy
  const pats = (Array.isArray(list) ? list : []).filter((p): p is string => typeof p === 'string' && !!p.trim()).map(p => `--exclude=${p.trim()}`)
  const file = join(proj.path, '.worktreeinclude')
  if (existsSync(file)) pats.push(`--exclude-from=${file}`)
  const { copyIgnored, copyUntracked } = state.settings ?? {}
  if (!pats.length && !copyIgnored && !copyUntracked) return
  const ls = (...a: string[]) => git(proj, 'ls-files', '-z', '--others', ...a).then(o => o.split('\0').filter(Boolean))
  return new Set([
    ...(pats.length ? await ls('--ignored', ...pats) : []), // .worktreeinclude's and copy's, ignored or not
    ...(copyIgnored ? await ls('--ignored', '--exclude-standard') : []),
    ...(copyUntracked ? await ls('--exclude-standard') : []),
  ].filter(rel => !skip(rel)))
}
// S111: what copyIncludes would bring now, nothing done: whole folders (a / at the end), then files not there yet
export async function includesOf(proj: Project, ws: Workspace) {
  const far = await awayFrom(ws).catch(() => () => false)
  const there = (rel: string) => !!lstatSync(join(ws.path, rel), { throwIfNoEntry: false })
  const dirs = cloneList(ws).filter(rel => !isAbsolute(rel) && !rel.split('/').includes('..') && !far(rel) && !there(rel) && lstatSync(join(proj.path, rel), { throwIfNoEntry: false })?.isDirectory())
  const files = [...((await copyRels(proj, ws, far)) ?? [])].filter(rel => !there(rel) && !dirs.some(d => rel.startsWith(`${d}/`)))
  return [...dirs.map(d => `${d}/`), ...files]
}

export async function copyIncludes(proj: Project, ws: Workspace) {
  if (ws.forkHeld) return wsLog(ws, 'your ignored files: not copied, it waits for you to let a fork have them') // S111
  const far = await awayFrom(ws).catch(() => () => false) // F6
  // R130: a Restore whose files didn't come back: none of them (nor a folder with one), or Try again finds them in its way
  const held = new Set<string>()
  if (ws.unrestored) for (const f of (await git(ws, 'ls-tree', '-r', '-z', '--name-only', ws.unrestored.ref).catch(() => '')).split('\0').filter(Boolean)) for (let d = f; d !== '.'; d = dirname(d)) held.add(d)
  const skip = (rel: string) => far(rel) || held.has(rel)
  await cloneDirs(proj, ws, skip)
  const copied: string[] = []
  const began = Date.now()
  try {
    const root = realpathSync(proj.path)
    const to = realpathSync(ws.path)
    const rels = await copyRels(proj, ws, skip)
    if (!rels) return
    for (const rel of rels) {
      const dst = join(ws.path, rel)
      try {
        if (lstatSync(dst, { throwIfNoEntry: false })) continue
        const from = join(proj.path, rel)
        const src = realpathSync(from)
        // a relative link into the repo stays a link (node_modules/.bin's, pnpm's packages): to the worktree's own copy
        const link = lstatSync(from).isSymbolicLink() && !isAbsolute(readlinkSync(from))
        if (!within(root, src) || (!link && !statSync(src).isFile())) {
          log(`copy into ${ws.id}: skipped ${rel} (a link out of the repo, or not a file)`)
          continue
        }
        let up = dirname(dst) // its nearest folder there already: one the worktree links elsewhere gets nothing, not even a folder
        while (!existsSync(up)) up = dirname(up)
        if (!within(to, realpathSync(up))) continue
        mkdirSync(dirname(dst), { recursive: true })
        if (!within(to, realpathSync(dirname(dst)))) continue
        if (link) await symlink(readlinkSync(from), dst)
        else {
          await copyFile(src, dst, fsConstants.COPYFILE_FICLONE) // F7: a clone where the filesystem has them (APFS, btrfs, XFS): no bytes copied, its own file as soon as either is written; else a plain copy, by itself
          await chmod(dst, statSync(src).mode & 0o7777)
        }
        copied.push(rel)
      } catch (e) {
        log(`copy into ${ws.id}: ${rel}: ${(e as Error).message}`)
      }
    }
    copiedKeep(proj, ws, rels) // copied.ts: what it copied, for Update when the checkout's changes
  } catch (e) {
    log(`copy into ${ws.id}: ${(e as Error).message}`)
  }
  if (copied.length) log(`copied into ${ws.id} in ${Date.now() - began} ms: ${copied.length > 50 ? `${copied.length} files` : copied.join(', ')}`)
}

// what deleting a worktree workspace takes with it, for the app's question: its uncommitted paths (the folder goes), its
// commits not in the base and, of those, the ones on no remote (the branch keeps them); a git that fails, or a local one,
// says nothing of it. subs, ignored: unsaved's, only when there are some. unseen (R145): a worktree it couldn't look in (its
// folder gone, a codespace asleep, a count git couldn't make), so what it leaves out isn't known to be nothing. kept (R145):
// an archived one with files Archive kept for Restore (its ref, or a codespace stopped with them in it). noTrash: why
// none of it would go to the trash (wsTrash.ts)
export async function wsPeek(ref: string): Promise<{ dirty?: number; ahead?: number; unpushed?: number; subs?: string[]; ignored?: string[]; merged?: true /* A198: its ignored files are all that's left of a merged branch */; files?: string[]; hidden?: number /* of dirty, the ones git status and Ship say nothing of (R113) */; op?: GitOp['kind'] /* R128: paused in it: its steps left go, whatever is kept */; unseen?: true; kept?: true; noTrash?: ReturnType<typeof noTrash> }> {
  const ws = findWs(ref)
  if (ws.kind !== 'worktree' || ws.codespace === '' /* none made: nothing in it */ || state.projects.find(p => p.id === ws.project)?.git === false) return {}
  const no = noTrash(ws)
  const kept = { kept: true as const, ...(no && { noTrash: no }) }
  const unseen = { unseen: true as const, ...(no && { noTrash: no }) }
  if (ws.archived) {
    if (ws.host) return ws.codespace ? kept : {} // Archive keeps nothing of an SSH host's
    return git(findProject(ws.project), 'for-each-ref', archivedRef(ws.id)).then(s => (s ? kept : {}), () => unseen) // no such ref: '', no error
  }
  if (away(ws) || !(ws.host || existsSync(ws.path))) return unseen
  const count = (args: string[]) => git(ws, ...args).then(s => Number(s) || 0, () => undefined)
  const [left, ahead, unpushed] = await Promise.all([
    unsaved(ws).catch(() => undefined),
    count(['rev-list', '--count', `${ws.base}..HEAD`]),
    count(['rev-list', '--count', 'HEAD', '--not', ws.base, '--remotes']),
  ])
  const files = left?.files.filter(f => !left.subs.includes(f)).slice(0, 10) // E3: the dialog names them (a submodule's line is subs')
  const op = ws.host ? undefined : opOf(ws.path)?.kind
  return { dirty: left?.dirty, ahead, unpushed, ...(op && { op }), ...(left?.subs.length && { subs: left.subs }), ...(left?.ignored.length && { ignored: left.ignored, ...(!left.dirty && !left.subs.length && !unpushed && (await mergedWhole(ws)) && { merged: true as const }) }), ...(files?.length && { files }), ...(left?.hidden && { hidden: left.hidden }), ...((!left || unpushed === undefined) && { unseen: true }), ...(no && { noTrash: no }) }
}

// what goes with a removed worktree: `dirty`, git status' lines (untracked ones whatever your status.showUntrackedFiles
// says), and what that status doesn't count:
// - subs: the submodules with uncommitted work (noNested keeps status out of them). Asked without the submodule's own
//   config or hooks, which an agent can write (core.fsmonitor: a program): git under a git dir of Laki's, made here and
//   empty but for HEAD (the commit the worktree records), over the submodule's files, its objects and a copy of its
//   index (the stat data: only what changed is hashed; one git can't read: the commit's tree, all of it hashed). -c
//   flags over its config instead would leave its filter.<name>.clean, which status runs too. One that fails counts.
//   R145: and the ones with commits on no remote of theirs (its git folder goes with the worktree's): its HEAD, branches
//   and stash, by a copy of its refs there, less what the base records and what git fetched (a pin on no branch isn't
//   yours). HEAD only when its log says a commit was made there (none: it's at what came with the clone, a release's tag on
//   no branch); no log: counted. A tag alone doesn't count as pushed. Those inside a submodule too (subsInit checks them out), less what the
//   base's one records. ponytail: git keeps its last fetch only: after another, such a pin counts (you're asked)
// - ignored: ignored files and folders, but the ones a setup script makes again (REBUILT, at any depth) and the ones your
//   checkout has the same (A198: a merged branch's build output and logs too, BUILT) (copyIncludes' .env: nothing of the worktree's own). ponytail: on a host every one counts
//   (nothing is copied there; a setup script's .env keeps Archive on merge off: archive it yourself). A submodule's
//   count the same way (R28), under its path: by its .gitignore files and yours, not its own info/exclude (those are subs)
const REBUILT = new Set(['node_modules', 'dist', 'build', '.next', 'target', '.venv', 'coverage', '__pycache__', '.cache', 'tmp', 'log', '.DS_Store'])
const SUB_STATUS = [
  'set -e',
  'p=$2; while :; do [ ! -L "$p" ] || exit 0; case $p in */*) p=${p%/*} ;; *) break ;; esac; done', // a link in its place or above it: git status' to say, and what's behind it stays (one to its own parent has no end)
  '[ -d "$2" ] || exit 0', // not checked out (F6: outside its folders); one deleted is git status' to say
  'cd -- "$2"',
  '[ -e .git ] || exit 0', // never checked out: nothing of yours in it
  `gd=.git; [ -d .git ] || gd=$(sed -n 's/^gitdir: //p' .git)`,
  `t=$(mktemp -d); trap 'rm -rf "$t"' EXIT`,
  'mkdir "$t/refs"; echo "$1" > "$t/HEAD"',
  'export GIT_DIR="$t" GIT_WORK_TREE="$PWD" GIT_OBJECT_DIRECTORY="$(cd "$gd" && pwd)/objects" GIT_INDEX_FILE="$t/index"',
  'st() { git -c core.fsmonitor=false -c core.quotePath=false --no-optional-locks status --porcelain --untracked-files=normal --ignored=matching --ignore-submodules=dirty; }', // fsmonitor: yours (global) would start its daemon on the temp git dir
  '{ cp "$gd/index" "$t/index" && st; } 2>/dev/null || { rm -f "$t/index"; git read-tree HEAD; st; }',
  'git -c core.fsmonitor=false -c core.quotePath=false ls-files -s | sed -n "/^160000 /p"',
  'cp "$gd/HEAD" "$t/HEAD"; cp -R "$gd/refs" "$t/"; for f in packed-refs shallow; do [ ! -e "$gd/$f" ] || cp "$gd/$f" "$t/$f"; done',
  '[ ! -d "$gd/reftable" ] || { cp -R "$gd/reftable" "$t/"; printf "[core]\\nrepositoryformatversion=1\\n[extensions]\\nrefstorage=reftable\\n" > "$t/config"; }', // refs git keeps the newer way: a config of Laki's own says so
  'git cat-file -e "$3^{commit}" 2>/dev/null || set -- "$1" "$2"', // the base's, when this submodule has it
  '[ -z "$3" ] || git -c core.quotePath=false ls-tree -r "$3" | sed -n "/^160000 /p"', // and the submodules that one records: "160000 commit <sha>", the index's "160000 <sha> <stage>"
  `got=$(cat "$gd/FETCH_HEAD" "$gd/shallow" 2>/dev/null | sed -n '/[[:space:]]\\.$/d; s/^\\([0-9a-f]\\{40,\\}\\).*/\\1/p' | git cat-file --batch-check | sed -n '/missing$/!s/ .*//p')`, // what a fetch brought, by sha alone (an agent can write both files), less what gc took since (rev-list fails on it); from "." is its own
  'tab=$(printf "\\t"); head=HEAD; [ ! -s "$gd/logs/HEAD" ] || grep -Eqv "^[^$tab]*$tab((clone|checkout|reset): |(merge|pull)[^:]*: Fast-forward\\$)" "$gd/logs/HEAD" || [ $? != 1 ] || head=', // HEAD never committed here, by its log: it's only at what the clone brought (a release's tag on no branch)
  'n=$(git rev-list --count $head --branches --glob="refs/stas[h]" --not --remotes $3 $got); [ "$n" = 0 ] || echo "unpushed $n"', // [h]: --glob takes a name with no pattern for a folder
].join('\n')
// a worktree's file or folder that the checkout has too, the same (a folder: all that's in it; a file of another time: by
// its bytes, up to 16 MB)
async function same(a: string, b: string, room = { left: 64 << 20 }): Promise<boolean> { // ponytail: 64 MB read per ask at most (wsPeek's hover, each Archive if clean); past it they count as not the same: you're asked
  try {
    const [x, y] = [await lstat(a), await lstat(b)]
    if (x.isSymbolicLink()) return y.isSymbolicLink() && (await readlink(a)) === (await readlink(b))
    if (x.isDirectory()) {
      if (!y.isDirectory()) return false
      for (const n of await readdir(a)) if (!(await same(join(a, n), join(b, n), room))) return false
      return true
    }
    return x.isFile() && y.isFile() && x.size === y.size && (x.mtimeMs === y.mtimeMs || (x.size <= 16 << 20 && (room.left -= 2 * x.size) >= 0 && (await readFile(a)).equals(await readFile(b))))
  } catch {
    return false
  }
}
// A198: what a build or a test run makes again too, passed over only once the branch is merged whole (mergedWhole) with nothing uncommitted: out/, a
// tool's caches and logs. Never a .env, a key or an agent's own folder: those are named
const BUILT = /^(?:out|\.turbo|\.nuxt|\.parcel-cache|\.nyc_output|\.pytest_cache|test-results|playwright-report|\.eslintcache|.+\.log|.+\.tsbuildinfo)$/
// its PR merged since the workspace was made, and no commit here past what merged; not known: no
async function mergedWhole(ws: Workspace) {
  const pr = prs.get(ws.id)
  if (pr?.state !== 'MERGED' || !pr.head || !(Date.parse(pr.mergedAt ?? '') >= ws.created)) return false
  return git(ws, 'rev-list', '--count', `${pr.head}..HEAD`).then(n => n.trim() === '0', () => false)
}
const isIgnored = (l: string) => l.startsWith('!! ')
const unquote = (p: string) => { try { return p.startsWith('"') ? (JSON.parse(p) as string) : p } catch { return p } } // quoted: one with a space
const ignoredPath = (l: string) => unquote(l.slice(3)).replace(/\/$/, '')
export async function unsaved(ws: Workspace) {
  const lines = (await git(ws, '-c', 'core.quotePath=false', '--no-optional-locks', 'status', '--porcelain', '--untracked-files=normal', '--ignored=matching')).split('\n').filter(Boolean) // matching: pkg/node_modules/, not a pkg/ that has nothing else
  const mine = lines.filter(isIgnored).map(ignoredPath)
  const root = ws.host ? '' : findProject(ws.project).path
  const ignored: string[] = []
  const room = { left: 64 << 20 }
  let whole: Promise<boolean> | undefined // asked once, and only with something of BUILT's there
  const look = async (rels: string[], sub = '') => {
    for (const rel of rels) if (!rel.split('/').some(s => REBUILT.has(s)) && !(rel.split('/').some(s => BUILT.test(s)) && lines.length === mine.length && (await (whole ??= mergedWhole(ws)))) && !(root && (await same(join(ws.path, sub, rel), join(root, sub, rel), room)))) ignored.push(sub ? `${sub}/${rel}` : rel)
  }
  await look(mine)
  const subs: string[] = []
  const seen = new Set<string>() // a submodule in a merge's conflict: a line per side
  const isLink = (l: string) => l.startsWith('160000 ')
  const pathOf = (l: string) => l.slice(l.indexOf('\t') + 1)
  const pins = (ls: string[]) => new Map(ls.map(l => [pathOf(l), l.split(/[ \t]/)[2]])) // git ls-tree's lines: the commit each path is at
  const visit = async (sha: string, path: string, base = '') => {
    if (subs.includes(path)) return
    const all = await exec(ws, 'sh', ['-c', SUB_STATUS, 'sh', sha, path, base], { timeout: 30000 }).then(r => r.stdout.split('\n').filter(x => x.trim()), () => ['?'])
    const out = all.filter(x => !isLink(x))
    if (out.some(x => !isIgnored(x))) subs.push(path)
    if (seen.has(path)) return
    seen.add(path)
    await look(out.filter(isIgnored).map(ignoredPath), path)
    const was = pins(all.filter(l => l.startsWith('160000 commit ')))
    for (const l of all.filter(l => isLink(l) && !l.startsWith('160000 commit '))) await visit(l.split(' ')[1], `${path}/${unquote(pathOf(l))}`, was.get(pathOf(l)))
  }
  const links = (await git(ws, 'ls-files', '-s', '-z')).split('\0').filter(isLink)
  const based = links.length ? await git(ws, 'merge-base', ws.base, 'HEAD').then(at => git(ws, 'ls-tree', '-z', at, '--', ...links.map(pathOf))).then(s => pins(s.split('\0')), () => undefined) : undefined
  for (const l of links) await visit(l.split(' ')[1], pathOf(l), based?.get(pathOf(l)))
  const files = lines.filter(l => !isIgnored(l)).map(l => l.replace(/^\S{1,2}\s+/, '').replace(/^.* -> /, '').replace(/\/$/, '')) // XY, then the path (git()'s trim took the first line's space); a rename's new name
  const hidden = await hiddenEdits(ws) // R113: git status says nothing of these
  return { dirty: lines.length - mine.length + hidden.length, subs, ignored, files: [...files, ...hidden], hidden: hidden.length }
}
// R110: commits made on a detached HEAD, which removing the worktree would leave on nothing: on a branch of their own,
// <branch>-detached (-2, -3 while taken), before anything is stopped. None when it's on a branch, or a branch, a remote's
// or a tag has its commit, or its folder is gone or no worktree git knows. One git can't make throws: the folder stays
export async function keepDetached(ws: Workspace): Promise<DetachedKept | undefined> {
  if (ws.kind !== 'worktree' || ws.codespace !== undefined || (!ws.host && !existsSync(ws.path))) return
  const sha = await git(ws, 'rev-parse', '-q', '--verify', 'HEAD').catch(() => '')
  if (!sha || (await git(ws, 'symbolic-ref', '-q', 'HEAD').then(() => true, () => false))) return
  if (await git(ws, 'for-each-ref', '--contains', sha, '--count=1', '--format=%(refname)', 'refs/heads', 'refs/remotes', 'refs/tags')) return
  const commits = Number(await git(ws, 'rev-list', '--count', sha, '--not', '--branches', '--remotes', '--tags').catch(() => 0)) || 1
  let branch = `${ws.branch}-detached`
  for (let n = 2; await hasRef(ws, `refs/heads/${branch}`); n++) branch = `${ws.branch}-detached-${n}`
  await git(ws, ...SAFE_GIT, 'branch', '--no-track', branch, sha).catch(e => {
    throw new Error(`${ws.name ?? ws.id} has ${commits} commit${commits === 1 ? '' : 's'} on no branch, and git couldn't make ${branch} for ${commits === 1 ? 'it' : 'them'} (${gitWhy(e)}): nothing was removed`)
  })
  wsLog(ws, `${commits} commit${commits === 1 ? '' : 's'} on a detached HEAD kept on ${branch}`)
  return { branch, commits }
}
// wsArchive's { dirty } in words, for a log: why it stays
export const unsavedWhy = (r: { dirty?: number; subs?: string[]; ignored?: string[] }) =>
  [(r.dirty ?? 0) > (r.subs?.length ?? 0) + (r.ignored?.length ?? 0) && 'uncommitted changes', r.subs && `uncommitted or unpushed work in a submodule (${r.subs.join(', ')})`, r.ignored && `ignored files your checkout doesn't have (${r.ignored.slice(0, 3).join(', ')}${r.ignored.length > 3 ? '…' : ''})`].filter(Boolean).join(', ')
// the archives due within a day (the view's archivedSoon)

// F280: a git lock in the way (said: git's words): whose it is, or that it's left over; and Remove lock, the user's click
// (gitLock.ts looks at it again first). A host's workspace, or no lock there any more: none, git's words as ever
const lockWs = (id: unknown) => (x => (x.host ? undefined : x))(findWs(String(id ?? '')))
export async function gitLock(p: { ws: string; said: string }) {
  const x = lockWs(p.ws)
  const path = x && lockOf(String(p.said ?? ''), x.path)
  return path ? lockLook(path, x.path) : null
}
export async function gitUnlock(p: { ws: string; said: string }) {
  const x = lockWs(p.ws)
  if (!x) throw new Error('a host’s workspace: remove its lock there')
  const path = await lockRemove(String(p.said ?? ''), x.path)
  wsLog(x, `git's lock removed, left over: ${path}`)
  return { removed: path }
}
