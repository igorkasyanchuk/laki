// A workspace's storage folder ($LAKI_STORAGE_FOLDER): where it goes (storageRoot, storageOf), Settings › General ›
// Storage (storageInfo), its old files tidied (storageTidy), its agents' chats kept as it's archived (keepChats,
// keptChat, chatFile, keptOnly), and kept or gone as it's deleted (storageFull, keptRoot, rmStorage): moved out of
// core.ts as they were (test/docs.test.ts CORE_MAX); core re-exports them for the modules that import them from there.
// In core's cycle: nothing here reads another module's binding as it loads (test/load-order.test.ts).
import { counted, LAKI_FILES, LAKI_OWN, SCRATCH, SCRATCH_DAYS } from '../shared/storage.ts'
import { randomBytes } from 'node:crypto'
import { chmodSync, closeSync, constants, copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { move as moveFile } from '../shared/conn.ts'
import { STORAGE_DAYS } from '../shared/types.ts'
import type { Tab, Workspace } from '../shared/types.ts'
import { accountNamed, homeDir } from './accounts.ts'
import { alertShow } from './alerts.ts'
import { LINKS } from './artifacts.ts'
import { MARKS } from './artMark.ts'
import { firstLine, log, run, save, slug, state, tabsOf, tilde, wsLog } from './core.ts'
import { boardsTidy } from './mailbox.ts'
import { dir } from './dir.ts'
import { hidden } from './phone.ts'
import { SECRETS_DIR } from './secrets.ts'
import { transcriptOf } from './share.ts'

// where storage folders go: settings.storageDir (~ is home), else <data>/storage
export const storageRoot = (s: { storageDir?: unknown } | undefined = state.settings) => (root => (root ? resolve(homedir(), tilde(root)) : join(dir, 'storage')))(typeof s?.storageDir === 'string' ? s.storageDir.trim() : '')
// Settings › General › Storage: the folder and what's in it (du: its size; folders: one a workspace)
export async function storageInfo() {
  const root = storageRoot()
  const kb = await run('du', ['-sk', root], { timeout: 20000 }).then(r => Number(r.stdout.split(/\s/)[0]) || 0, () => 0)
  let folders = 0
  try {
    folders = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.')).length // not .kept (C5)
  } catch {}
  return { dir: root, bytes: kb * 1024, folders, days: state.settings?.storageDays ?? STORAGE_DAYS }
}
// files in workspaces' storage folders not changed for settings.storageDays (unset: STORAGE_DAYS; 0: never) go, then the
// folders left empty under them: hourly (main.ts). Only the folders Laki made (each workspace's own, live or
// archived), never anything else in storageDir; a link is removed, not followed. F14 (shared/storage.ts): never Laki's
// own (proof/: verify.ts keeps PROOF_KEEP turns itself; a brief, a recorded flow, the kept chats), .canvas/, the links or the marks;
// scratch/ always after SCRATCH_DAYS, whatever storageDays (0 too). ponytail: a sync walk, hourly; async if folders get huge
export function storageTidy(now = Date.now()) {
  const days = Number(state.settings?.storageDays ?? STORAGE_DAYS)
  const aged = days > 0 ? now - days * 86400e3 : -Infinity
  let n = 0
  const walk = (d: string, top: boolean, before = aged) => {
    if (!top && !statSafe(d)?.isDirectory()) return // scratch/ made a link: what it names is never touched
    const had = n
    const old = (statSafe(d)?.mtimeMs ?? now) < before // as it was before this walk changed it
    let names: string[] = []
    try {
      names = readdirSync(d)
    } catch {
      return
    }
    for (const f of names) {
      if (top && (f === LINKS || f === MARKS || f === '.canvas' || LAKI_OWN.includes(f) || LAKI_FILES.includes(f))) continue // its kept links, its important ones, its canvas, Laki's own (the chats go with the archive)
      const p = join(d, f)
      const st = statSafe(p)
      if (!st) continue
      if (top && f === SCRATCH) walk(p, false, Math.max(before, now - SCRATCH_DAYS * 86400e3))
      else if (st.isDirectory()) walk(p, false, before)
      else if (st.mtimeMs < before) rmSync(p, { force: true }), n++
    }
    if (!top && (old || n > had) && !readdirSafe(d).length) rmSync(d, { recursive: true, force: true }) // emptied now, or long empty: an empty one just made stays
  }
  for (const ws of state.workspaces) if (ws.storage && basename(ws.storage).includes(ws.id)) walk(ws.storage, true)
  // C56: a bot's long outputs; artifacts/ a link (its commands write there): none
  for (const d of (state.bots ?? []).map(b => join(dir, 'bots', b.id, 'artifacts'))) if (statSafe(d)?.isDirectory()) walk(join(d, SCRATCH), false, now - SCRATCH_DAYS * 86400e3)
  boardsTidy(now) // A335
  if (n) log(`storage: ${n} old file${n === 1 ? '' : 's'} deleted (${days > 0 ? `${days} days` : 'scratch only'})`)
  return n
}
const statSafe = (d: string) => {
  try {
    return lstatSync(d)
  } catch {
    return undefined
  }
}
const readdirSafe = (d: string) => {
  try {
    return readdirSync(d)
  } catch {
    return ['?'] // unreadable: kept
  }
}
// an archived workspace's agent chats (keepChats, as it's archived): each claude or codex tab's transcript at
// <storage>/chats/<tab id>.jsonl, a hard link where the volume allows, else a copy, its newest CHAT_KEEP (a line's start)
// past that; tab.kept names the chat it is. Against the agent deleting its own old sessions: chatFile reads it when the
// agent's file is gone, the Reader says "kept by Laki". Never a transcript that's a link out of the agent's folder, never
// a write into that folder; gone with the storage folder (the archive's delete, or its trash). A copy must be a plain
// file to be read (the agent's shell writes in its storage folder too). ponytail: the agent can still write one there
const CHAT_KEEP = 50 << 20
export const keptChat = (ws: Workspace | undefined, tab: string) => (ws?.storage && /^[\w.-]+$/.test(tab) ? join(ws.storage, 'chats', `${tab}.jsonl`) : undefined)
const agentHome = (t: { preset?: string; account?: string }) => accountNamed(t.account ?? '')?.dir ?? homeDir(t.preset as 'claude' | 'codex')
const plainFile = (f?: string) => (f && lstatSync(f, { throwIfNoEntry: false })?.isFile() ? f : undefined)
export function keepChats(ws: Workspace) {
  if (ws.host) return
  for (const t of tabsOf(ws.id)) {
    if ((t.preset !== 'claude' && t.preset !== 'codex') || !t.resumeId) continue
    try {
      const own = transcriptOf(t.preset, agentHome(t), t.resumeId)
      if (!own) continue
      const real = realpathSync(own)
      // under the agent's chats folder as it resolves (an account's projects/ or sessions/ is a link to the agent's own)
      if (!real.startsWith(realpathSync(join(agentHome(t), t.preset === 'claude' ? 'projects' : 'sessions')) + sep)) {
        wsLog(ws, `archive: ${t.name}'s chat not kept (its file is a link out of ${t.preset}'s folder)`)
        continue
      }
      storageOf(ws)
      const to = keptChat(ws, t.id)
      if (!to) continue
      mkdirSync(dirname(to), { recursive: true, mode: 0o700 })
      if (!lstatSync(dirname(to)).isDirectory()) throw new Error('its chats folder is a link') // an agent's, out of its storage folder: never followed
      rmSync(to, { force: true })
      const size = statSync(real).size
      if (size <= CHAT_KEEP)
        try {
          linkSync(real, to)
        } catch {
          copyFileSync(real, to, constants.COPYFILE_EXCL) // never through a link put there since the rm
        }
      else {
        const buf = Buffer.alloc(CHAT_KEEP)
        const fd = openSync(real, 'r')
        let got = 0
        try {
          got = readSync(fd, buf, 0, CHAT_KEEP, size - CHAT_KEEP)
        } finally {
          closeSync(fd)
        }
        const read = buf.subarray(0, got) // a short read (the file shrank since): what came, no zeros after it
        writeFileSync(to, read.subarray(read.indexOf(10) + 1), { mode: 0o600, flag: 'wx' }) // from a line's start; wx: as the copy
      }
      t.kept = t.resumeId
    } catch (e) {
      wsLog(ws, `archive: ${t.name}'s chat not kept (${firstLine(e)})`)
    }
  }
}
// a claude or codex tab's transcript: the agent's own, else the copy Laki kept of that chat (kept: true)
export function chatFile(t: Pick<Tab, 'id' | 'workspace' | 'preset' | 'account' | 'resumeId' | 'kept'>): { file: string; kept?: true } | undefined {
  if ((t.preset !== 'claude' && t.preset !== 'codex') || !t.resumeId) return
  const own = transcriptOf(t.preset, agentHome(t), t.resumeId)
  if (own) return { file: own }
  const k = t.kept === t.resumeId ? plainFile(keptChat(state.workspaces.find(w => w.id === t.workspace), t.id)) : undefined
  return k ? { file: k, kept: true } : undefined
}
// a restored tab whose chat the agent deleted meanwhile: Laki's copy of it (the Reader shows it above a New session line)
export const keptOnly = (t: Tab) => (t.kept && t.kept !== t.resumeId ? plainFile(keptChat(state.workspaces.find(w => w.id === t.workspace), t.id)) : undefined)

// a workspace's storage folder ($LAKI_STORAGE_FOLDER): <storageDir>/<name>-<id>, named and made at its first tab and kept
// (a rename doesn't move it); none for Terminals and Browsers. ponytail: on this Mac only, a host's workspaces get none
export function storageOf(ws: Workspace) {
  if (ws.host || state.projects.find(p => p.id === ws.project)?.kind) return undefined
  if (!ws.storage) {
    const name = slug(ws.name ?? '')
    const at = join(storageRoot(), name && name !== ws.id ? `${name}-${ws.id}` : ws.id)
    ws.storage = existsSync(at) ? `${at}-${randomBytes(3).toString('hex')}` : at // never a folder that's there already: wsRm deletes it
    save()
  }
  try {
    mkdirSync(ws.storage, { recursive: true, mode: 0o700 }) // what agents keep for you: yours alone
    chmodSync(ws.storage, 0o700) // one made before (the mode above is only a new folder's)
  } catch (e) {
    log(`storage ${ws.storage}: ${(e as Error).message}`)
  }
  return ws.storage
}

// a storage folder's own files (the Proof card's folder, the chats kept (keepChats) and the last Second opinion
// (verify.ts) aren't: Laki's own record, they go with the rest). R142: 'unknown' when it can't be read (a disk that isn't
// there, EIO, EMFILE): only ENOENT with its parent there says it was never made, or is gone
export function storageHas(ws: Workspace): 'files' | 'empty' | 'unknown' {
  if (!ws.storage || !basename(ws.storage).includes(ws.id)) return 'empty'
  try {
    return readdirSync(ws.storage, { withFileTypes: true }).some(e => !e.name.startsWith('.laki-') && counted(e.isDirectory() ? `${e.name}/-` : e.name)) ? 'files' : 'empty'
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT' && existsSync(dirname(ws.storage)) ? 'empty' : 'unknown'
  }
}
export const storageFull = (ws: Workspace) => storageHas(ws) !== 'empty' // (archive.ts' hasSaved, rmStorage's kept): unknown is full, so nothing is deleted unsaid
// C5: a deleted workspace's storage folder, only one Laki named (<…>-<id>): kept, unless drop (the delete's Also delete
// its artifacts) or settings.keepStorage false, in <storage>/.kept/<its folder> with who it was (KEPT_META): Artifacts
// of deleted workspaces (artifacts.ts keptList); its kept chats go (Laki's copy of the agent's), its proof stays. One
// with nothing of its own goes. R120: one that can't be moved (its storageDir a volume that isn't mounted, a full disk)
// stays where it is, said in the log and a notice: never deleted, only a copy cut short is (conn.ts move)
export const keptRoot = () => join(storageRoot(), '.kept')
export const KEPT_META = '.laki-kept.json'
export function rmStorage(ws: Workspace, drop = false) {
  if (!ws.storage || !basename(ws.storage).includes(ws.id)) return
  if (!drop && state.settings?.keepStorage !== false && storageFull(ws)) {
    let to = ''
    try {
      readdirSync(ws.storage) // one that can't be read (R142): not moved, nor its root made again; said below
      to = join(keptRoot(), basename(ws.storage))
      if (existsSync(to)) to = `${to}-${Date.now()}` // deleted before (restored, deleted again)
      mkdirSync(keptRoot(), { recursive: true, mode: 0o700 })
      moveFile(ws.storage, to)
      rmSync(join(to, 'chats'), { recursive: true, force: true })
      rmSync(join(to, SCRATCH), { recursive: true, force: true }) // F14: in-between files, never kept
      rmSync(join(to, SECRETS_DIR), { recursive: true, force: true }) // laki secret's tokens: never kept (secretsTidy doesn't look in .kept)
      writeFileSync(join(to, KEPT_META), JSON.stringify({ id: ws.id, name: ws.name ?? ws.id, project: ws.project, ...(ws.branch && { branch: ws.branch }), deleted: Date.now() }), { mode: 0o600 })
      return log(`${ws.id}: its artifacts kept in ${to}`)
    } catch (e) {
      if (existsSync(to)) return log(`${ws.id}: its artifacts kept in ${to}, but not tidied (${(e as Error).message})`) // its chats, secrets or who it was
      log(`${ws.id}: its artifacts couldn't be moved to ${keptRoot()} (${(e as Error).message}): left in ${ws.storage}`)
      if (!hidden(ws)) void Promise.resolve(alertShow({ title: 'Artifacts not moved', text: `${ws.name ?? ws.id} is deleted, but its artifacts couldn't be moved to Artifacts of deleted workspaces. They are still in ${ws.storage}` }, 'notice', 'Laki'))
      return
    }
  }
  void rm(ws.storage, { recursive: true, force: true }).catch(e => log(`storage ${ws.storage}: ${e.message}`))
}
