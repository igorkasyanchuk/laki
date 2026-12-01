// Deleted workspaces' trash: a local worktree deleted with uncommitted files or commits on no remote keeps them under
// refs/laki/trash/<id> in its project's repo (the archive's saved tree: files.ts archiveKeep, its parent the branch's
// head), with a small record in state.wsTrash, for settings.wsTrashDays (WS_TRASH_DAYS; 0: off). Restore makes the
// worktree again on its branch (made again at that head if it went) and puts the files back (archiveBack); past its
// days, the record and its ref go (wsTrashTidy, hourly). An archived one's kept files (refs/laki/archived) move over.
// ponytail: SSH hosts and codespaces aren't kept (their files are there, not here: the delete dialog says so); its tabs
// aren't made again (a new agent, a new chat)
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { WS_TRASH_DAYS, type Workspace, type WsTrashed } from '../shared/types.ts'
import { allocPort, changed, copyIncludes, findProject, git, hasRef, log, save, state, uniqueWsId, worktreeAdd, wsLog, wsPeek } from './core.ts'
import { archiveBack, archivedRef, archiveKeep } from './files.ts'

const DAY = 86400e3
export const trashRef = (id: string) => `refs/laki/trash/${id}`
export const trashDays = () => (n => (Number.isFinite(n) && n >= 0 ? n : WS_TRASH_DAYS))(Number(state.settings?.wsTrashDays ?? WS_TRASH_DAYS))
const repoGit = (repo: string, args: string[]) => new Promise<string>((ok, no) => execFile('git', ['-C', repo, ...args], (e, out) => (e ? no(e) : ok(out))))

// wsRm's, before its teardown: kept or not (never throws: a delete goes on without it)
export async function trashKeep(ws: Workspace): Promise<boolean> {
  try {
    const proj = state.projects.find(p => p.id === ws.project)
    if (!trashDays() || ws.kind !== 'worktree' || ws.host || ws.codespace !== undefined || !proj || proj.host || proj.git === false || !/^[\w.-]+$/.test(ws.id)) return false
    let n: { dirty?: number; unpushed?: number } = {}
    if (ws.archived) {
      // its files went as it was archived: what that kept moves here (dropWs deletes the archive's ref)
      if (!(await hasRef(proj, archivedRef(ws.id)))) return false
      await repoGit(proj.path, ['update-ref', trashRef(ws.id), archivedRef(ws.id)])
    } else {
      n = await wsPeek(ws.id).catch(() => ({}))
      if (n.dirty === 0 && n.unpushed === 0) return false // nothing of its own; a count git couldn't make: kept all the same
      if (!(await archiveKeep(ws, trashRef(ws.id), true))) return false
    }
    const rec: WsTrashed = { id: ws.id, name: ws.name, project: ws.project, branch: ws.branch, base: ws.base, path: ws.path, deletedAt: Date.now(), ...(n.dirty && { dirty: n.dirty }), ...(n.unpushed && { unpushed: n.unpushed }) }
    state.wsTrash = [...(state.wsTrash ?? []).filter(x => x.id !== ws.id), rec]
    wsLog(ws, `deleted: its files and commits kept at ${trashRef(ws.id)} for ${trashDays()} days`)
    return true
  } catch (e) {
    log(`trash: ${ws.id}'s files weren't kept: ${(e as Error).message}`)
    return false
  }
}

// a delete that failed after trashKeep (its worktree still there): its record and ref go again
export const untrash = (id: string) => (r => r && drop([r]))(state.wsTrash?.find(x => x.id === id))

export const wsTrashList = () => [...(state.wsTrash ?? [])].sort((a, b) => b.deletedAt - a.deletedAt)
const recOf = (id: unknown) => {
  const r = state.wsTrash?.find(x => x.id === String(id ?? ''))
  if (!r) throw new Error(`no deleted workspace ${String(id ?? '')} in the trash`)
  return r
}

export async function wsTrashRestore(o: { id: string }) {
  const r = recOf(o.id)
  const proj = findProject(r.project)
  const ref = trashRef(r.id)
  if (!(await hasRef(proj, ref))) throw new Error(`its kept files are gone from ${proj.name}'s repo (${ref})`)
  if (existsSync(r.path)) throw new Error(`a folder is at ${r.path} now: Laki won't make the worktree over it`)
  // its branch, or made again at the commit it was on (a branch deleted since)
  if (!(await hasRef(proj, `refs/heads/${r.branch}`))) await git(proj, 'branch', r.branch, `${ref}^`)
  await worktreeAdd(proj, r.path, r.branch).catch(e => {
    throw new Error(`git worktree add failed: ${String(e.stderr || e.message).trim()}`)
  })
  const id = state.workspaces.some(w => w.id === r.id) ? await uniqueWsId(r.id, proj) : r.id
  const ws: Workspace = { id, project: proj.id, path: r.path, branch: r.branch, base: r.base, kind: 'worktree', port: allocPort(), created: Date.now(), ...(r.name && { name: r.name }) }
  state.workspaces.push(ws)
  await copyIncludes(proj, ws).catch(() => {}) // .env and the like: they went with the worktree
  await archiveBack(ws, ref).catch(e => wsLog(ws, `restore: its files didn't come back (${(e as Error).message}): git has them at ${ref}`)) // back: its ref goes too
  state.wsTrash = state.wsTrash?.filter(x => x !== r)
  wsLog(ws, 'restored from the trash')
  save()
  changed()
  return ws
}

// one, or all; its ref with it
export async function wsTrashRm(o: { id?: string; all?: boolean }) {
  const gone = o.all === true ? [...(state.wsTrash ?? [])] : [recOf(o.id)]
  await drop(gone)
  return gone.length
}
async function drop(gone: WsTrashed[]) {
  if (!gone.length) return
  state.wsTrash = state.wsTrash?.filter(x => !gone.includes(x))
  for (const r of gone) {
    const repo = state.projects.find(p => p.id === r.project)?.path
    if (repo && existsSync(repo)) await repoGit(repo, ['update-ref', '-d', trashRef(r.id)]).catch(() => {})
  }
  save()
  changed()
}
// hourly and as the daemon starts: past wsTrashDays (counted from its delete; off: kept as they are), gone
export const wsTrashTidy = (now = Date.now()) => (days => drop(days ? (state.wsTrash ?? []).filter(r => now - r.deletedAt > days * DAY) : []))(trashDays())
