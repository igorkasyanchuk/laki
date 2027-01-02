// Deleted workspaces' trash: a local worktree deleted with uncommitted files or commits on no remote keeps them under
// refs/laki/trash/<id> in its project's repo (the archive's saved tree: files.ts archiveKeep, its parent the branch's
// head), with a small record in state.wsTrash, for settings.wsTrashDays (WS_TRASH_DAYS; 0: off). Restore makes the
// worktree again on its branch (made again at that head if it went) and puts the files back (archiveBack); past its
// days, the record and its ref go (wsTrashTidy, hourly). An archived one's kept files (refs/laki/archived) move over.
// Its agent tabs come back too (their profile, name and chat), asleep as restoreAll leaves an unused one (core's dormant:
// a look, a key or a message starts it, its chat resumed); a claude or codex chat that's gone starts a new one, and the
// workspace's log says so. ponytail: SSH hosts and codespaces aren't kept (their files are there, not here: noTrash). Its
// tabs' model, effort, mode, sandbox and fast come back too, their queue held (Resume queue sends it: nothing goes on its
// own as a tab wakes) and their Reader draft. Never kept: a submodule's own changes and commits, a paused merge's or
// rebase's steps, and ignored files (R145: often secrets or big, and a ref would put a .env in the repo's objects for
// days), so one with only those has no record. Each delete's question says so (WsRemove, tools.ts trashLoses)
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { HOME_ACCOUNT, isAgent, type Tab, TRASH_FAILED, type TrashedTab, WS_TRASH_DAYS, type Workspace, type WsTrashed } from '../shared/types.ts'
import { accountNamed, homeDir } from './accounts.ts'
import { allocPort, changed, copyIncludes, dormant, findProject, git, hasRef, log, presetNamed, prs, queued, save, saveFlush, state, uniqueWsId, wsLog, wsPeek } from './core.ts'
import { sparseAdd } from './sparse.ts'
import { archivedRef, archiveKeep, gitWhy, unrestoredTidy } from './files.ts'
import { branchGone } from './branchTidy.ts'
import { asleep } from './resources.ts'
import { transcriptOf } from './share.ts'
import { begun, filesBack, leavingNo, leftThere, mayStop, startAgain, stopWsWait, unrestoredSay } from './wsArchive.ts'

const DAY = 86400e3
export const trashRef = (id: string) => `refs/laki/trash/${id}`
export const trashDays = () => (n => (Number.isFinite(n) && n >= 0 ? n : WS_TRASH_DAYS))(Number(state.settings?.wsTrashDays ?? WS_TRASH_DAYS))
// why nothing of a workspace goes there, undefined: it does (wsPeek's, for the question). gone: its folder isn't there now (its
// volume unplugged): nothing here to keep, and a delete goes on all the same
export const noTrash = (ws: Workspace): 'codespace' | 'host' | 'off' | 'gone' | undefined => (ws.codespace !== undefined ? 'codespace' : ws.host ? 'host' : !trashDays() ? 'off' : ws.archived || existsSync(ws.path) ? undefined : 'gone')
const repoGit = (repo: string, args: string[]) => new Promise<string>((ok, no) => execFile('git', ['-C', repo, ...args], (e, out) => (e ? no(e) : ok(out))))

// R111: an earlier deleted workspace of this id still in the trash (from before uniqueWsId looked there): under a new id
// first, its ref copied and read back before the old one goes, so the two are kept side by side. Throws as a failed keep
async function aside(id: string) {
  for (const r of (state.wsTrash ?? []).filter(x => x.id === id)) {
    if (restoring.has(id)) throw new Error(`an earlier ${id} in the trash is being restored right now`) // R385: its ref is being read
    const proj = state.projects.find(p => p.id === r.project)
    const to = await uniqueWsId(id, proj)
    const sha = proj ? await refAt(proj.path, trashRef(id)) : '' // its project gone from Laki: no repo to look in, only its record
    if (proj && sha) {
      await repoGit(proj.path, ['update-ref', trashRef(to), sha])
      if ((await refAt(proj.path, trashRef(to))) !== sha) throw new Error(`${trashRef(to)} wasn't written`)
      await repoGit(proj.path, ['update-ref', '-d', trashRef(id), sha])
    }
    r.id = to
    save()
    log(`trash: an earlier ${id} there is ${to} now`)
  }
}
// a ref's commit, '' when it isn't there (git's exit 1); git failing otherwise throws
const refAt = (repo: string, ref: string) => repoGit(repo, ['rev-parse', '-q', '--verify', ref]).then(s => s.trim(), (e: { code?: unknown }) => (e.code === 1 ? '' : Promise.reject(e)))

// wsRm's, before its teardown: kept (true), or nothing to keep (false: the trash off, not a local worktree, its folder
// gone, nothing uncommitted or unpushed). Work of its own that git couldn't keep (a ref it can't write, a locked repo)
// throws, so the delete stops with its folder still there, unless the user said to lose it (allowLose). R114: looked at
// and kept once before anything stops, then again once its tabs have ended: what they still wrote is in it
export async function trashKeep(ws: Workspace, o: { allowLose?: boolean } = {}): Promise<boolean> {
  const proj = state.projects.find(p => p.id === ws.project)
  if (noTrash(ws) || ws.kind !== 'worktree' || !proj || proj.host || proj.git === false || !/^[\w.-]+$/.test(ws.id)) return false
  let n: { dirty?: number; unpushed?: number } = {}
  let stopped = false
  if (!ws.archived) {
    if (ws.imported && !existsSync(join(ws.path, '.git'))) return false // made outside Laki, git can't see it: git won't remove it, so it stays (core.ts wsRm)
    await mayStop(ws)
  }
  try {
    if (ws.archived) {
      // its files went as it was archived: what that kept moves here (dropWs deletes the archive's ref)
      if (!(await refAt(proj.path, archivedRef(ws.id)))) return false // R145: git failing throws: not the same as none
      await aside(ws.id)
      await repoGit(proj.path, ['update-ref', trashRef(ws.id), archivedRef(ws.id)])
    } else {
      const own = async () => ((n = await wsPeek(ws.id).catch(() => ({}))), n.dirty !== 0 || n.unpushed !== 0) // a count git couldn't make: kept all the same
      const keep = () => archiveKeep(ws, trashRef(ws.id), true, true)
      const had = await own()
      if (had) await aside(ws.id), await keep()
      await stopWsWait(ws)
      stopped = true
      if (await own()) {
        if (!had) await aside(ws.id)
        await keep()
      } else {
        if (had) await repoGit(proj.path, ['update-ref', '-d', trashRef(ws.id)]).catch(() => {})
        return false // nothing of its own
      }
    }
  } catch (e) {
    const why = `${ws.name ?? ws.id}'s uncommitted files and unpushed commits ${TRASH_FAILED} (git: ${gitWhy(e)})`
    log(`trash: ${why}${o.allowLose ? ': deleted all the same, as asked' : ''}`)
    if (!o.allowLose) throw (stopped && startAgain(ws), new Error(`${why}: nothing was deleted`))
    return false
  }
  try {
    const tabs: TrashedTab[] = state.tabs.filter(t => t.workspace === ws.id && t.kind === 'agent' && isAgent(t.preset ?? '')).map(t => ({ kind: 'agent', name: t.name, ...(t.preset && { preset: t.preset }), ...(t.profile && { profile: t.profile }), ...(t.account && { account: t.account }), ...(t.resumeId && { resumeId: t.resumeId }), ...(t.usedAt && { usedAt: t.usedAt }), ...kept(t) }))
    const rec: WsTrashed = { id: ws.id, name: ws.name, project: ws.project, branch: ws.branch, base: ws.base, path: ws.path, deletedAt: Date.now(), ...(ws.unrestored && { unrestored: ws.unrestored }), ...(n.dirty && { dirty: n.dirty }), ...(n.unpushed && { unpushed: n.unpushed }), ...(tabs.length && { tabs }), ...(ws.madeBranch && { madeBranch: true }), ...(ws.imported && { imported: true }), ...(ws.paths && { paths: ws.paths }), ...(ws.fork && { fork: true }), ...(ws.forkHeld && { forkHeld: ws.forkHeld }), ...((ws.merged || ws.mergedAt || prs.get(ws.id)?.state === 'MERGED') && { prMerged: true }) }
    state.wsTrash = [...(state.wsTrash ?? []).filter(x => x.id !== ws.id), rec]
    wsLog(ws, `deleted: its files and commits kept at ${trashRef(ws.id)} for ${trashDays()} days`)
    save(), await saveFlush() // R385: on disk before its folder goes (a teardown may take a minute): a crash meanwhile leaves it in the trash
    return true
  } catch (e) {
    log(`trash: ${ws.id}'s files weren't kept: ${(e as Error).message}`)
    return false
  }
}

// a tab's own settings, its queue and draft (TrashedTab): as it had them
const kept = (t: Tab) => ({ ...(t.model && { model: t.model }), ...(t.effort && { effort: t.effort }), ...(t.perm !== undefined && { perm: t.perm }), ...(t.sandbox !== undefined && { sandbox: t.sandbox }), ...(t.fast !== undefined && { fast: t.fast }), ...(t.subagents && { subagents: t.subagents }), ...(t.queue?.length && { queue: [...t.queue], ...(t.queueMine && { queueMine: [...t.queueMine] }), ...(t.queueSoon && { queueSoon: [...t.queueSoon] }) }), ...(t.draft && { draft: t.draft }) })

// a delete that failed after trashKeep, its worktree still whole: its record and ref go again. R121: once its folder began
// to go (or it's gone from Laki), they stay: the only copy
export const untrash = (id: string) => ((r, ws) => r && ws && !begun.has(ws) && drop([r], false))(state.wsTrash?.find(x => x.id === id), state.workspaces.find(w => w.id === id))

export const wsTrashList = () => [...(state.wsTrash ?? [])].sort((a, b) => b.deletedAt - a.deletedAt)
const recOf = (id: unknown) => {
  const r = state.wsTrash?.find(x => x.id === String(id ?? ''))
  if (!r) throw new Error(`no deleted workspace ${String(id ?? '')} in the trash`)
  return r
}

const restoring = new Map<string, Promise<Workspace>>() // asked twice at once: one Restore (as wsArchive.ts')
export function wsTrashRestore(o: { id: string }): Promise<Workspace> {
  const r = recOf(o.id)
  leavingNo(r.id, r.name) // R385: its record is there while its folder still goes
  const p = restoring.get(r.id) ?? fromTrash(r).finally(() => restoring.delete(r.id))
  restoring.set(r.id, p)
  return p
}
// R131: a restart in the middle of it leaves its worktree there and its record here: asked again, it goes on from that
async function fromTrash(r: WsTrashed) {
  const proj = findProject(r.project)
  const ref = trashRef(r.id)
  const id = state.workspaces.some(w => w.id === r.id) ? await uniqueWsId(r.id, proj) : r.id
  const ws: Workspace = { id, project: proj.id, path: r.path, branch: r.branch, base: r.base, kind: 'worktree', port: 0, created: Date.now(), ...(r.unrestored && { unrestored: r.unrestored }), ...(r.name && { name: r.name }), ...(r.madeBranch && { madeBranch: true }), ...(r.imported && { imported: true }), ...(r.paths && { paths: r.paths }), ...(r.fork && { fork: true }), ...(r.forkHeld && { forkHeld: r.forkHeld }) }
  const there = await leftThere(proj, ws)
  // no ref beside its own worktree: cut right after its files came back
  if (!there && !(await hasRef(proj, ref))) throw new Error(`its kept files are gone from ${proj.name}'s repo (${ref})`)
  if (!there) {
    // its branch, or made again at the commit it was on (a branch deleted since)
    if (!(await hasRef(proj, `refs/heads/${r.branch}`))) await git(proj, 'branch', r.branch, `${ref}^`)
    await sparseAdd(proj, r.paths, r.path, r.branch).catch(e => {
      throw new Error(`git worktree add failed: ${gitWhy(e)}`)
    })
  }
  const lost = await filesBack(ws, ref) // back: its ref goes too
  if (ws.unrestored) (r.unrestored = ws.unrestored), save() // where they are now, should it be cut here
  await copyIncludes(proj, ws).catch(() => {}) // .env and the like: they went with the worktree
  while (state.workspaces.some(w => w.id === ws.id)) ws.id = await uniqueWsId(r.id, proj) // taken meanwhile
  // in the state at once with its tabs, its record out: no await from here to the save
  ws.port = allocPort()
  state.workspaces.push(ws)
  for (const k of r.tabs ?? []) {
    const agent = k.preset === 'claude' || k.preset === 'codex' ? k.preset : undefined
    const account = k.account === HOME_ACCOUNT || accountNamed(k.account) ? k.account : undefined // its chat is in that account's folder (a gone one: the agent's own)
    const gone = !!k.resumeId && !!agent && !transcriptOf(agent, accountNamed(account)?.dir ?? homeDir(agent), k.resumeId)
    if (gone) wsLog(ws, `restore: ${k.name}'s chat (${k.resumeId}) is gone: it starts a new one`)
    // its own usedAt: an old one stays asleep through a restart too (restoreAll), as the tab would have
    const t: Tab = { id: randomUUID().slice(0, 8), workspace: ws.id, name: k.name, kind: 'agent', ...(k.preset && { preset: k.preset }), ...(k.profile && presetNamed(k.profile) && { profile: k.profile }), ...(account && { account }), ...(!gone && k.resumeId && { resumeId: k.resumeId }), usedAt: k.usedAt ?? Date.now(), ...(k.model && { model: k.model }), ...(k.effort && { effort: k.effort }), ...(k.perm !== undefined && { perm: k.perm }), ...(k.sandbox !== undefined && { sandbox: k.sandbox }), ...(k.fast !== undefined && { fast: k.fast }), ...(k.subagents && { subagents: k.subagents }), ...(k.queue?.length && { queue: [...k.queue], ...(k.queueMine && { queueMine: [...k.queueMine] }), ...(k.queueSoon && { queueSoon: [...k.queueSoon] }), queueHeld: true }), ...(k.draft && { draft: k.draft }) }
    state.tabs.push(t)
    queued.add(t.id), asleep.add(t.id), dormant.add(t.id) // restoreAll's unused one: restoreNow starts it, resumed
  }
  state.wsTrash = state.wsTrash?.filter(x => x !== r)
  wsLog(ws, `restored from the trash${r.tabs?.length ? ` with ${r.tabs.length} agent tab${r.tabs.length > 1 ? 's' : ''}, asleep` : ''}`)
  save()
  changed()
  if (lost) unrestoredSay(ws, lost)
  return ws
}

// one, or all; its ref with it. R385: one being restored is refused (all: left there), its ref is what the Restore reads
export async function wsTrashRm(o: { id?: string; all?: boolean }) {
  const gone = o.all === true ? (state.wsTrash ?? []).filter(r => !restoring.has(r.id)) : [recOf(o.id)]
  if (restoring.has(gone[0]?.id)) throw new Error(`${gone[0].name ?? gone[0].id} is being restored right now`)
  await drop(gone)
  return gone.length
}
// forGood: the workspace gone for good now (past its days, deleted here): its branch too, merged and Laki's (branchTidy.ts)
async function drop(gone: WsTrashed[], forGood = true) {
  if (!gone.length) return
  state.wsTrash = state.wsTrash?.filter(x => !gone.includes(x))
  for (const r of gone) {
    const repo = state.projects.find(p => p.id === r.project)?.path
    if (repo && existsSync(repo)) await repoGit(repo, ['update-ref', '-d', trashRef(r.id)]).catch(() => {})
    if (forGood && !state.workspaces.some(w => w.project === r.project && w.branch === r.branch)) await branchGone({ id: r.id, project: r.project, branch: r.branch, base: r.base, kind: 'worktree', madeBranch: r.madeBranch, imported: r.imported }, { prMerged: r.prMerged })
  }
  save()
  changed()
}
// hourly and as the daemon starts: past wsTrashDays (counted from its delete; off: kept as they are), gone; the files a
// Restore couldn't put back too (R115), and the card that names them
export async function wsTrashTidy(now = Date.now()) {
  const days = trashDays()
  await drop(days ? (state.wsTrash ?? []).filter(r => now - r.deletedAt > days * DAY && !restoring.has(r.id)) : [])
  if (!days) return
  const before = now - days * DAY
  for (const p of state.projects) if (!p.host && !p.kind && p.git !== false && existsSync(p.path)) await unrestoredTidy(p.path, before).catch(e => log(`trash: ${p.name}: ${gitWhy(e)}`))
  const old = state.workspaces.filter(w => w.unrestored && w.unrestored.at < before)
  for (const w of old) delete w.unrestored
  if (old.length) save(), changed()
}
