// A workspace archived, brought back, deleted or its broken worktree repaired: its tabs stopped, its teardown script run,
// its worktree removed (teardown), its uncommitted files kept for Restore (files.ts archiveKeep). Out of core.ts
// (test/docs.test.ts CORE_MAX); core re-exports it. In core's cycle: nothing here reads another module's binding as it
// loads (test/load-order.test.ts).
import { followsLeft } from './botFollow.ts'
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { ARCHIVE_FAILED, type DetachedKept, type GateHeld, type Project, RAIL_PINS, type Tab, type Unrestored, type Workspace } from '../shared/types.ts'
import { alertShow } from './alerts.ts'
import { branchGone } from './branchTidy.ts'
import * as cs from './codespace.ts'
import { allocPort, callerAgent, causeEv, causeRun, changed, childEnv, dropWs, excludeWs, exec, findProject, findWs, gated, type GateOpts, git, hasRef, lakiEnv, runHooks, log, projectConfig, prs, q, railTaken, save, scratchOf, sessions, setupMarker, shell, spawnTab, state, tabsOf, worktreeDo, wsLog } from './core.ts'
import { freshDrop } from './viewFacts.ts'
import { archiveBack, archivedHead, archivedRef, archiveHas, archiveHead, archiveKeep, brokenOf, gitWhy } from './files.ts'
import { SAFE_GIT, worktreeLock } from './gitFence.ts'
import { pruneSafe } from './gitTidy.ts'
import { broken, forward, hosts, hostScript, hostUp, live, mac, making, readHostCfgs, sshIn } from './hosts.ts'
import { agentWork, headOf, opOf } from './pr.ts'
import { stopShares, stopTunnels } from './remote.ts'
import { asleep } from './resources.ts'
import { ranOf, scriptRan } from './scriptLogs.ts'
import { sparseAdd, sparseAs, wsDir } from './sparse.ts'
import { chatFile, keepChats, rmStorage } from './storage.ts'
import { run } from './toolStop.ts'
import { turnDrop } from './turnKeep.ts'
import { widgetEvent } from './widgets.ts'
import { copyIncludes, keepDetached, unsaved } from './worktreeOps.ts'

// its tunnels, shares, forwarded port and terminals stopped (teardown's start, wsRepair's forget)
function stopWs(ws: Workspace) {
  stopTunnels(ws.id)
  stopShares({ ws: ws.id })
  forward(ws, false)
  for (const t of tabsOf(ws.id)) {
    sessions.get(t.id)?.kill()
    sessions.delete(t.id)
    asleep.delete(t.id)
  }
}
// what may refuse it, asked with its tabs still running (R114): a lock, a detached HEAD's branch git can't make (R110:
// teardown says which was made)
const detachedAs = new WeakMap<Workspace, DetachedKept>()
export async function mayStop(ws: Workspace) {
  lockNo(ws)
  await nestedNo(ws)
  const kept = await keepDetached(ws)
  if (kept) detachedAs.set(ws, kept)
}
// R114: stopped, and each of its terminals ended (6 s at most: kill escalates after 5), so nothing writes in its folder as
// its files are kept (wsArchive, wsTrash.ts trashKeep). Never under worktreeDo: other worktrees' calls go on
export async function stopWsWait(ws: Workspace) {
  const all = tabsOf(ws.id).flatMap(t => sessions.get(t.id) ?? [])
  wasUp.set(ws, new Set(tabsOf(ws.id).flatMap(t => (asleep.has(t.id) || sessions.get(t.id)?.exited !== false ? [] : [t.id]))))
  stopWs(ws)
  for (const end = Date.now() + 6000; all.some(s => !s.exited) && Date.now() < end; ) await new Promise(ok => setTimeout(ok, 25))
}
const wasUp = new WeakMap<Workspace, Set<string>>() // its tabs that ran as it was stopped
// it stays after all (its files couldn't be kept once it was stopped): its tabs that ran again, their chats resumed, the
// other agents asleep till you look; as after a restart (restoreAll), never a Deploy's, Ship's or setup's: its command
// would run twice. One that can't start says why itself
export function startAgain(ws: Workspace) {
  detachedAs.delete(ws)
  const ran = wasUp.get(ws)
  state.tabs = state.tabs.filter(t => t.workspace !== ws.id || t.kind === 'agent' || t.kind === 'shell' || (t.kind === 'dev' && ran?.has(t.id)))
  for (const t of tabsOf(ws.id)) {
    if (sessions.has(t.id)) continue
    if (!ran?.has(t.id)) asleep.add(t.id)
    else
      try {
        spawnTab(t, { resume: true })
      } catch (e) {
        log(`${ws.id}: ${t.name} not started again: ${(e as Error).message}`)
      }
  }
  save()
  changed()
}
// one archive, delete or restore of a workspace at a time: each waits for its terminals (R114), and another one meanwhile
// would remove the worktree under it, and keep what is left of it over the good copy
const leaving = new Set<string>()
export const leavingNo = (id: string, name = id) => {
  if (leaving.has(id)) throw new Error(`${name} is being archived or deleted already`)
}
export async function alone<T>(ws: Workspace, f: () => Promise<T>): Promise<T> {
  if (leaving.has(ws.id) || restoring.has(ws.id)) throw new Error(`${ws.name ?? ws.id} is being ${restoring.has(ws.id) ? 'restored' : 'archived or deleted'} already`)
  leaving.add(ws.id)
  try {
    return await f()
  } finally {
    leaving.delete(ws.id)
  }
}
// a worktree you locked (git worktree lock) is yours to keep: deleting or archiving it is refused before anything stops
// (an imported one's folder is never deleted: git refuses, its record goes)
const lockNo = (ws: Workspace, lock = ws.kind === 'worktree' && !ws.host && ws.codespace === undefined ? worktreeLock(ws.path) : undefined) => {
  if (lock !== undefined && !ws.imported) throw new Error(`${ws.name ?? ws.id}'s worktree is locked${lock ? ` (${lock})` : ''}: nothing removed. Unlock it first: git worktree unlock ${ws.path}`)
}
// C51: another worktree of its repository inside its folder (agents make them under .claude/worktrees): both removals would take
// it, and what isn't committed there is in no copy (a nested repo is only its commit in one). Nothing passes it, allowLose
// neither. One whose folder is gone is git's stale record: no matter. ponytail: a clone inside, or an SSH host's, isn't looked for
export async function nestedNo(ws: Workspace) {
  if (ws.kind !== 'worktree' || ws.host || ws.codespace !== undefined || !existsSync(ws.path)) return
  const root = realpathSync(ws.path) + sep
  const list = await git(ws, 'worktree', 'list', '--porcelain').catch(() => '') // git can't say: as before
  for (const b of list.split(/\n\n+/)) {
    const path = /^worktree (.+)$/m.exec(b)?.[1]
    if (path && existsSync(path) && realpathSync(path).startsWith(root)) throw new Error(`${ws.name ?? ws.id} has another git worktree inside it (${path}${(x => (x ? `, branch ${x}` : ''))(/^branch refs\/heads\/(.+)$/m.exec(b)?.[1])}): nothing removed. Remove or move it first`)
  }
}
// R121: ones whose folder and git's record of it began to go: what was kept of their files is the only copy (wsTrash.ts untrash)
export const begun = new WeakSet<Workspace>()
// left: a folder that couldn't be removed whole (a file of another user's, a folder with no write)
async function teardown(ws: Workspace): Promise<{ detached?: DetachedKept; left?: string }> {
  let left: string | undefined
  const detached = (await keepDetached(ws)) ?? detachedAs.get(ws) // R110: first, its folder and tabs still there: a branch git can't make stops it
  stopWs(ws)
  const cfg: ReturnType<typeof projectConfig> = ws.forkHeld ? {} : projectConfig(ws) // S111: its setup never ran, and this would run its code as you
  const none: Tab = { id: '', workspace: ws.id, name: '', kind: 'shell' }
  // a worktree's, as setup is: a local workspace is the project's own folder, which other sessions (and you) still use
  const at = Date.now()
  const ran = (code: number | null, text: string) => scriptRan(ws, 'teardown', cfg.teardown!, at, code, text)
  if (cfg.teardown && ws.kind === 'worktree' && ws.host && ws.codespace === undefined) // a codespace's: its stop or delete
    await hostUp(ws.host)
      .then(h => sshIn(ws.host!, 'sh -s', hostScript(ws, lakiEnv(ws, none, {}, h.dir), `exec "$SHELL" -lc ${q(cfg.teardown!)}`)))
      .then(out => ran(0, out), e => ran(typeof e.code === 'number' ? e.code : null, ranOf(e)))
  else if (cfg.teardown && ws.kind === 'worktree' && existsSync(ws.path))
    await run(shell, ['-lc', cfg.teardown], { cwd: wsDir(ws), env: childEnv(ws, none), timeout: 60000 }).then(r => ran(0, ranOf(r)), e => ran(typeof e.code === 'number' ? e.code : null, ranOf(e)))
  if (ws.kind === 'worktree' && ws.codespace === undefined) {
    const proj = state.projects.find(p => p.id === ws.project)
    // one locked since lockNo looked: git refuses, and its folder stays (a failure for any other reason, a submodule's: removed below)
    if (proj) await worktreeDo(proj, () => git(proj, 'worktree', 'remove', '--force', ws.path)).catch((e: { stderr?: string }) => lockNo(ws, /locked working tree/.test(String(e.stderr)) ? '' : undefined))
    begun.add(ws)
    // what git didn't remove: only a folder Laki made. An imported one's is git's alone to remove, which checks it's
    // that repo's worktree (its .git file points back): .git/worktrees/<x>/gitdir, which any agent can write, may name
    // any folder of yours (~/Documents), and git worktree list then shows it
    if (!ws.host) {
      try {
        ws.imported || rmSync(ws.path, { recursive: true, force: true })
      } catch (e) {
        left = ws.path
        log(`${ws.id}: ${ws.path} couldn't be removed whole (${(e as Error).message}): what's left stays there`), wsLog(ws, `its folder couldn't be removed whole (${(e as Error).message}): what's left stays there`)
      }
    }
    else if (ws.path.includes(`/.laki-host/${mac()}/worktrees/`)) await exec({ host: ws.host, path: '/' }, 'rm', ['-rf', '--', ws.path]).catch(() => {}) // only one Laki made
    // after the dir is gone: drops the registration a failed remove left, which would block re-adding the branch
    if (proj) await pruneSafe(proj, ws).catch(() => {})
  }
  rmSync(setupMarker(ws), { force: true }), freshDrop(`setup|${ws.id}`)
  if (ws.codespace !== undefined) {
    // its connection, nothing else's: the next use connects anew (and starts it: Restore)
    const h = hosts.get(ws.host!)
    hosts.delete(ws.host!), live.delete(ws.host!)
    void h?.then(x => x.master.kill(), () => {})
  }
  return { ...(detached && { detached }), ...(left && { left }) }
}

// wsRm kills its tabs, runs teardown and removes the worktree; its branch goes too when Laki made it and it's merged
// (branchTidy.ts), unless the trash keeps the workspace (wsTrash.ts: its record goes later, and the branch then)
export async function wsRm(ref: string, o: { dropArtifacts?: boolean } = {}) { // dropArtifacts (C5): Also delete its artifacts
  const ws = findWs(ref)
  lockNo(ws)
  await nestedNo(ws)
  // first: one left there is billed (a failure leaves the workspace, to try again); '': none for dropWs to delete
  if (ws.codespace) await cs.remove(ws.codespace).then(() => (ws.codespace = ''))
  const prMerged = prs.get(ws.id)?.state === 'MERGED' // dropWs forgets it
  const r = await teardown(ws)
  dropWs(ws)
  rmStorage(ws, o.dropArtifacts === true)
  save()
  changed()
  if (!state.wsTrash?.some(r => r.id === ws.id && r.project === ws.project)) await branchGone(ws, { prMerged })
  return r
}
export const soonList = () => state.workspaces.filter(w => w.archived && w.soon).map(w => ({ id: w.id, name: w.name ?? w.id, what: w.soon!.what }))

// wsArchive is wsRm that keeps the workspace's record (branch, agents' resume ids) for wsRestore.
// ifClean: only with nothing uncommitted (archiving removes the worktree; R2 keeps its uncommitted files for Restore,
// not ignored ones or a submodule's), else how many paths are:
// status' lines, and unsaved's submodules and ignored files (named, when there are some)
// R109: files git can't keep (a repo inside with no commit, one it can't read) refuse it (ARCHIVE_FAILED), nothing
// stopped or removed; allowLose (the user's second yes, never an agent's or an automatic archive's): archived without them
type Archived = { dirty?: number; subs?: string[]; ignored?: string[]; held?: GateHeld[]; detached?: DetachedKept; left?: string } | undefined
export async function wsArchive(ref: string, o: { ifClean?: boolean; allowLose?: boolean; head?: string /* its merged PR's: not with commits past it */ } & GateOpts = {}): Promise<Archived> {
  const ws = findWs(ref)
  return alone(ws, () => archive(ws, o))
}
async function archive(ws: Workspace, o: { ifClean?: boolean; allowLose?: boolean; head?: string } & GateOpts): Promise<Archived> {
  const scratch = scratchOf(ws) // No project's: its tabs stop, its folder stays as it is (no git to keep it in)
  if (ws.kind !== 'worktree' && !scratch) throw new Error('only worktree workspaces can be archived')
  lockNo(ws)
  await nestedNo(ws)
  if (scratch) return (h => h ?? void (stopWs(ws), archivedNow(ws, o)))(await gated('archive', ws, o))
  // R128: what git keeps of a paused merge or rebase is in the worktree's own git dir: gone with it, a Restore has only its files
  const op = !ws.host && ws.codespace === undefined && existsSync(ws.path) ? opOf(ws.path) : undefined
  if (op) throw new Error(`${ws.name ?? ws.id} was not archived: a ${op.kind} is paused in it. Continue or abort it first. Nothing was removed`)
  if (ws.codespace === '') throw new Error(making.has(ws.id) ? 'its codespace is still being made' : 'it has no codespace (making it failed): delete it')
  if (ws.host && ws.codespace === undefined) await hostUp(ws.host) // else teardown leaves the worktree there, and Restore fails on it
  // R135: a folder that isn't there (its volume unplugged) isn't a clean one
  const gone = !ws.host && ws.codespace === undefined && !existsSync(ws.path)
  if (o.ifClean && gone) throw new Error(`${ws.name ?? ws.id} was not archived: its folder isn't at ${ws.path} now, so its uncommitted files can't be checked`)
  if (o.ifClean && ws.codespace === undefined) { // a stopped codespace keeps its files
    const u = await unsaved(ws)
    const dirty = u.dirty + u.subs.length + u.ignored.length
    if (dirty) return { dirty, ...(u.subs.length && { subs: u.subs }), ...(u.ignored.length && { ignored: u.ignored }) }
  }
  const h = await gated('archive', ws, o)
  if (h) return h
  // F127: its gates may take 15 minutes: an agent you put to work meanwhile isn't stopped by an archive nobody clicked
  const work = o.by === 'auto' && agentWork(ws)
  if (work) throw new Error(`${ws.name ?? ws.id} was not archived: ${work} since its check began. Nothing was removed`)
  // after its files and its gates: a commit made meanwhile leaves clean files, and the caller's own look was before it
  if (o.head && (await git(ws, 'rev-list', '--count', `${o.head}..HEAD`).catch(() => '?')) !== '0') throw new Error(`${ws.name ?? ws.id} was not archived: commits past its PR's head since its check began. Nothing was removed`)
  // R2: its uncommitted files, for Restore: before anything stops, to see that git can, and again once all of it has (R114)
  const keep = (stopped = false) =>
    archiveKeep(ws, undefined, false, true).catch(e => {
      const why = `${ws.name ?? ws.id} ${ARCHIVE_FAILED} (${gitWhy(e)})`
      if (!o.allowLose) throw (stopped && startAgain(ws), new Error(`${why}. Nothing was deleted`))
      log(`${why}: archived all the same, as asked`), wsLog(ws, 'archive: without its uncommitted files, as you asked')
    })
  await keep()
  if (gone) wsLog(ws, `archive: its uncommitted files weren't kept: its folder isn't at ${ws.path}`)
  if (!ws.host && ws.codespace === undefined && existsSync(ws.path)) await mayStop(ws), await stopWsWait(ws), await keep(true), await archiveHead(ws)
  // stopped, its files kept for Restore. GitHub deletes a stopped one after its retention period (30 days by default),
  // its uncommitted and unpushed work with it: the app's archive ask says so (text.ts rmVerdict's cs), and a week before
  // (csGoneAt, archive.ts' hourly check) Needs you does
  if (ws.codespace) await cs.stop(ws.codespace).then(async () => ((ws.csState = 'Shutdown'), (ws.csGoneAt = Date.now() + (await cs.keepMs(ws.codespace!)))))
  keepChats(ws) // its agents' chats, in case an agent deletes its own old ones
  if (prs.get(ws.id)?.state === 'MERGED' || ws.autoArchived) ws.merged = true // Disk's Tidy: an archive whose PR merged
  const r = await teardown(ws)
  archivedNow(ws, o)
  if (r.detached || r.left) return r
}
function archivedNow(ws: Workspace, o: GateOpts) {
  runHooks.gone?.(state.tabs.filter(t => t.workspace === ws.id).map(t => t.id), 'its workspace was archived') // R178
  followsLeft(ws, 'archived') // R183
  ws.archived = true
  ws.archivedAt = Date.now()
  for (const c of ws.closed ?? []) turnDrop(ws.storage, c.tab); delete ws.closed // ⇧⌘T's: gone with it (R93: their long-turn files too)
  ws.port = 0
  stopTunnels(ws.id) // one started during the teardown
  stopShares({ ws: ws.id })
  state.tabs = state.tabs.filter(t => t.workspace !== ws.id || t.kind === 'agent' || t.kind === 'shell')
  for (const t of state.tabs) if (t.workspace === ws.id) delete t.alias // an @name is a working agent's: free again
  save()
  changed()
  widgetEvent('workspace.archived', causeRun(o), ws.id, undefined, causeEv(callerAgent(o.from) ?? o.agent, o))
}

// T13: a broken worktree repaired (the user's: AGENT_NO, REMOTE_NO). recreate: gone, its branch checked out again at
// its path (never over a folder there now), the archive's saved copy of its files put back, else said lost; relink:
// unlinked or moved, git worktree repair; forget: archived as it is, the branch and a folder still there left alone
// (imported: teardown and Disk's Tidy never remove it). git in the project's repo only, no hooks, no fsmonitor; an SSH
// host's or a codespace's is found, not repaired
export async function wsRepair(o: { ws: string; how?: unknown } & GateOpts) {
  const w = findWs(o.ws)
  const b = w.host ? broken.get(w.id) : brokenOf(w)
  if (!b) throw new Error(`${w.name ?? w.id}'s worktree isn't broken`)
  if (w.host) throw new Error(`its worktree is on ${w.host}: Laki finds it broken there, but doesn't repair it`)
  const proj = findProject(w.project)
  if (proj.host || !existsSync(join(proj.path, '.git'))) throw new Error(`the project's repo isn't at ${proj.path}`)
  const gitErr = (what: string) => (e: { stderr?: unknown; message: string }) => {
    throw new Error(`git worktree ${what} failed: ${String(e.stderr || e.message).trim()}`)
  }
  let lost: string | undefined
  if (o.how === 'forget') {
    stopWs(w)
    if (existsSync(w.path)) w.imported = true
    await pruneSafe(proj, w).catch(() => {})
    broken.delete(w.id)
    wsLog(w, `broken worktree (${b.kind}): archived as it is`)
    archivedNow(w, o)
    return { fixed: 'forget', ...(w.imported && existsSync(w.path) && { kept: w.path }) }
  } else if (o.how === 'recreate') {
    if (existsSync(w.path)) throw new Error(`a folder is at ${w.path} now: Laki won't make the worktree over it`)
    if (!(await hasRef(proj, `refs/heads/${w.branch}`))) throw new Error(`its branch ${w.branch} is gone too: nothing to check out`)
    await pruneSafe(proj, w).catch(gitErr('prune'))
    await sparseAdd(proj, w.paths, w.path, w.branch).catch(gitErr('add'))
    if (await archiveHas(proj.path, w.id)) lost = await filesBack(w)
    else lost = `uncommitted files, if it had any: it's back at ${w.branch}'s last commit`
  } else if (o.how === 'relink') {
    if (b.kind === 'gone') throw new Error('its folder is gone: recreate it')
    // it exits 1 as it says what it repaired (".git file broken"): the link, read again, says whether it worked
    const said = await worktreeDo(proj, () => git(proj, ...SAFE_GIT, 'worktree', 'repair', w.path)).then(() => '', e => String(e.stderr || e.message).trim())
    const still = brokenOf(w)
    if (still) throw new Error(`git worktree repair didn't fix it: ${said || still.detail}`)
  } else throw new Error('how? recreate, relink or forget')
  broken.delete(w.id)
  wsLog(w, `broken worktree (${b.kind}): ${o.how}${lost ? `; lost: ${lost}` : ''}`)
  changed()
  return { fixed: o.how, ...(lost && { lost }) }
}

// R115: its kept files put back; what git couldn't stays on the workspace (its card), said once
export const filesBack = (ws: Workspace, ref?: string): Promise<string | undefined> =>
  archiveBack(ws, ref).then(
    () => undefined,
    (e: Error & { unrestored?: Unrestored }) => {
      if (e.unrestored) ws.unrestored = e.unrestored
      save()
      wsLog(ws, `restore: ${e.message}`)
      if (state.workspaces.includes(ws)) unrestoredSay(ws, e.message) // one from the trash isn't there yet: wsTrashRestore's, once it is
      return e.message
    },
  )
export const unrestoredSay = (ws: Workspace, why: string) =>
  void Promise.resolve(alertShow({ title: 'Files not restored', text: `${ws.name ?? ws.id}: its uncommitted files didn't come back (${ws.unrestored?.why ?? why}). Laki keeps them: Try again is on the workspace.`, to: ws.id }, 'notice', 'Laki')).catch(() => {})
// its card's Try again, once what was in the way is gone; dismiss: put right by hand, the card goes (git keeps them till
// the trash's days end). The user's (gates.ts)
export async function wsFilesBack(o: { ws: string; dismiss?: boolean }) {
  const ws = findWs(o.ws)
  const u = ws.unrestored
  if (!u) throw new Error(`${ws.name ?? ws.id} has no files to put back`)
  if (ws.archived) throw new Error(`${ws.name ?? ws.id} is archived: restore it first`)
  if (o.dismiss !== true)
    await archiveBack(ws, u.ref).catch((e: Error & { unrestored?: Unrestored }) => {
      if (e.unrestored) (ws.unrestored = e.unrestored), save(), changed()
      throw e
    })
  delete ws.unrestored
  save()
  changed()
  return { ok: true }
}

// R116: at its path already: its own worktree, sound and on its branch, is what a Restore cut short (the daemon stopped)
// left, gone on with; anything else is refused in words, never written over. An empty folder is git's to fill
export async function leftThere(proj: Project, ws: Workspace, why: 'restore' | 'remove' = 'restore' /* R191: makingWs.ts, to take it away */) {
  if (proj.host || !existsSync(ws.path) || (statSync(ws.path).isDirectory() && !readdirSync(ws.path).length)) return false
  const no = (what: string) => new Error(`${ws.path} is there already, ${what}: ${why === 'remove' ? 'so Laki leaves it. Move it away, then again' : "Laki won't write over it. Move it away, then restore again"}`)
  const its = state.workspaces.find(w => w.id !== ws.id && !w.archived && w.path === ws.path)
  if (its) throw no(`the workspace ${its.name ?? its.id}'s`)
  const real = realpathSync(ws.path)
  const listed = (await git(proj, 'worktree', 'list', '--porcelain')).split('\n').some(l => l.startsWith('worktree ') && (p => p === real || (existsSync(p) && realpathSync(p) === real))(l.slice(9)))
  if (!listed || brokenOf({ ...ws, archived: false })) throw no("and it isn't this workspace's worktree")
  const on = headOf(ws.path)
  if (on !== ws.branch && !(why === 'remove' && !on)) throw no(`a worktree on ${on ?? 'no branch'}, not ${ws.branch}`) // no branch yet: a PR's before gh pr checkout, the spare one before its switch
  if (why === 'remove') return true
  // cut before its files were all checked out: git writes its index last
  if (!(await git(ws, 'ls-files', '-z'))) await sparseAs(proj, ws.path, ws.paths), await git(ws, ...SAFE_GIT, 'reset', '-q', '--hard')
  wsLog(ws, 'restore: its worktree was there already (a restore cut short): gone on with')
  return true
}
// R124: its branch deleted since: made again where it was as it was archived (an archive from before archived-head: its
// kept files' commit has it as its parent)
async function branchBack(proj: Project, ws: Workspace) {
  if (proj.host || (await hasRef(proj, `refs/heads/${ws.branch}`))) return
  for (const at of [archivedHead(ws.id), `${archivedRef(ws.id)}^`])
    if (await hasRef(proj, at)) return void (await git(proj, 'branch', '--no-track', ws.branch, at), wsLog(ws, `restore: its branch ${ws.branch} was gone: made again at ${at}`))
  throw new Error(`its branch ${ws.branch} is gone, and git has no commit it was on${(await archiveHas(proj.path, ws.id)) ? `. Its files are still at ${archivedRef(ws.id)} in ${proj.name}'s repo` : ''}`)
}
const restoring = new Map<string, Promise<Workspace>>() // R116: asked twice at once: one Restore
export async function wsRestore(ref: string): Promise<Workspace> {
  const ws = findWs(ref)
  const on = restoring.get(ws.id)
  if (on) return on
  leavingNo(ws.id, ws.name) // R385: a delete of an archived one moves its kept files to the trash: put back now, they'd go with its folder
  if (!ws.archived) return ws
  const p = restore(ws).finally(() => restoring.delete(ws.id))
  restoring.set(ws.id, p)
  return p
}
async function restore(ws: Workspace) {
  const proj = findProject(ws.project)
  if (proj.kind === 'scratch') mkdirSync(ws.path, { recursive: true, mode: 0o700 }) // No project's: its folder, as it was
  else if (ws.codespace === undefined && !(await leftThere(proj, ws))) {
    await branchBack(proj, ws)
    await sparseAdd(proj, ws.paths, ws.path, ws.branch).catch(e => {
      throw new Error(`git worktree add failed: ${gitWhy(e)}`)
    })
  }
  if (ws.codespace) await hostUp(ws.host!, true).catch(() => {}) // started again (connect's csUp): hostUp refuses an archived one's otherwise
  if (ws.host) await readHostCfgs(ws)
  if (proj.kind !== 'scratch') await filesBack(ws)
  if (!ws.host && proj.kind !== 'scratch') await copyIncludes(proj, ws) // archiving took them with the worktree. R130: after its own files: the checkout's copy never stands in their way
  if (!proj.host && proj.git !== false) await git(proj, 'update-ref', '-d', archivedHead(ws.id)).catch(() => {})
  if (!state.workspaces.includes(ws)) throw new Error(`${ws.name ?? ws.id} was removed from Laki as it was restored (its project too?): its folder is at ${ws.path}`) // R385
  ws.archived = false
  ws.archivedAt = undefined
  broken.delete(ws.id) // a scan between archive's teardown and its archived flag marked it gone: away, wsPeek saw nothing and rm asked nothing
  delete ws.soon
  delete ws.csGoneAt
  delete ws.csSoon
  void excludeWs(ws, proj) // its folder is new: out of Time Machine again (excludable: not archived any more)
  ws.touchedAt = Date.now() // archive when idle: a full period from here, so an Undo stays undone
  if (ws.railPin && railTaken() > RAIL_PINS) ws.railPin = undefined // the rail filled up meanwhile
  ws.port = allocPort()
  save()
  forward(ws)
  if (ws.codespace) void hostUp(ws.host!).catch(() => {}) // a failed start above: tried again, its tabs or none
  // a chat the agent deleted meanwhile can't be resumed: a new one, Laki's copy of the old shown above it (keptOnly)
  for (const t of tabsOf(ws.id)) if (t.kept && t.kept === t.resumeId && chatFile(t)?.kept) (delete t.resumeId), wsLog(ws, `restore: ${t.name}'s chat is gone from ${t.preset}'s folder: a new session, the old one shown from Laki's copy`)
  save()
  for (const t of tabsOf(ws.id)) spawnTab(t, { resume: true })
  changed()
  widgetEvent('workspace.restored', {}, ws.id)
  return ws
}
