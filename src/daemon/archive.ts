// Archived workspaces' tidy (R8): past settings.archivedDays deleted (hourly, as the daemon starts, Disk's Tidy), with a
// day's notice first and what can't be had again to the trash; Keep on the notice. Moved out of core.ts as it was
// (test/docs.test.ts CORE_MAX). In core's cycle (core › resources.ts › here): nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { move as moveFile } from '../shared/conn.ts'
import type { Workspace } from '../shared/types.ts'
import { alone, changed, dropWs, findWs, log, rmStorage, save, state, storageFull } from './core.ts'
import { dir } from './dir.ts'
import { archiveHas, archivePatch } from './files.ts'
import * as cs from './codespace.ts'

// archived workspaces past settings.archivedDays (hourly, and as the daemon starts) are deleted, their branch kept:
// their worktree went as they were archived. One archived before archivedAt counts from now. R8: nothing that can't be
// had again goes silently: a day before, it's in the view (archivedSoon) with a notice (Keep / OK: soonSay, main.ts);
// one with something of its own (hasSaved: its uncommitted files kept at archive, a storage folder with files in it)
// waits until a day after that notice, then those go to the trash (trashSaved), not away
export const soonSay: { fn?: (ws: Workspace) => void } = {} // main.ts': the notice
const DAY = 86400e3
const CS_SOON = 7 * DAY
const TRASH_DAYS = 30 // Linux's trash folder (Laki's own): what's in it this long goes, as workflows' trash
export const trashRoot = () => (process.platform === 'darwin' ? join(homedir(), '.Trash') : join(dir, 'trash'))
// C5: lost when the workspace is deleted: settings.keepStorage false (unset: its storage goes to the kept artifacts)
const storageLost = (ws: Workspace) => state.settings?.keepStorage === false && storageFull(ws)
const repoOf = (ws: Workspace) => (ws.host ? '' : (state.projects.find(p => p.id === ws.project)?.path ?? ''))
// what deleting it would lose for good, in words: none, nothing of its own
export async function hasSaved(ws: Workspace) {
  return [(await archiveHas(repoOf(ws), ws.id)) && 'its uncommitted changes', storageLost(ws) && 'its storage folder'].filter((x): x is string => !!x)
}
// Disk's Tidy: a workspace's storage folder alone to the trash (<name>-<time>/<folder>), as trashSaved puts it
export function storageTrash(ws: Workspace, now = Date.now()) {
  if (!storageFull(ws)) return
  const to = join(trashRoot(), `${String(ws.name ?? ws.id).replace(/[^\w.-]+/g, '-').replace(/^[-.]+/, '').slice(0, 60) || ws.id}-storage-${now}`)
  mkdirSync(to, { recursive: true, mode: 0o700 })
  moveFile(ws.storage!, join(to, basename(ws.storage!)))
  return to
}
// its kept changes as changes.patch (git apply puts them back) and its storage folder, in the trash as <name>-<time>
async function trashSaved(ws: Workspace, now: number) {
  const name = `${String(ws.name ?? ws.id).replace(/[^\w.-]+/g, '-').replace(/^[-.]+/, '').slice(0, 60) || ws.id}-${now}`
  const to = join(trashRoot(), name)
  mkdirSync(to, { recursive: true, mode: 0o700 })
  if (await archiveHas(repoOf(ws), ws.id)) writeFileSync(join(to, 'changes.patch'), await archivePatch(repoOf(ws), ws.id), { mode: 0o600 })
  if (storageLost(ws)) moveFile(ws.storage!, join(to, basename(ws.storage!))) // across volumes too
  return to
}
function trashTidy(now: number) {
  if (process.platform === 'darwin') return // Finder empties it
  let names: string[] = []
  try {
    names = readdirSync(trashRoot())
  } catch {}
  for (const n of names) if (now - Number(/-(\d{12,})$/.exec(n)?.[1] ?? now) > TRASH_DAYS * DAY) rmSync(join(trashRoot(), n), { recursive: true, force: true })
}
let tidying: Promise<void> | undefined // one run at a time: the hourly tick and the start's (its awaits between the checks and the trash)
// days: Disk's Tidy (archives past that many days, now: through the same notice and trash; a noticed one keeps its days,
// soon.days, for the hourly run to finish)
export const archivedTidy = (now = Date.now(), days?: number) => (tidying ??= tidyNow(now, days).finally(() => (tidying = undefined)))
async function tidyNow(now: number, over?: number) {
  trashTidy(now)
  const set = Number(state.settings?.archivedDays)
  let n = 0
  let dated = false
  // an archived cloud workspace's stopped codespace: GitHub deletes it at csGoneAt (one archived before: 30 days from
  // then), its unpushed work with it; a week before, it's in Needs you (csSoon) until restored, kept (csKeep) or deleted
  for (const ws of state.workspaces) {
    const soon = !!(ws.archived && ws.codespace && now >= (ws.csGoneAt ?? (ws.archivedAt ?? now) + cs.KEEP_MS) - CS_SOON)
    if (soon === !!ws.csSoon) continue
    if (soon) (ws.csSoon = true), log(`${ws.id}: its codespace ${ws.codespace} is deleted by GitHub within a week`)
    else delete ws.csSoon
    dated = true
  }
  for (const ws of state.workspaces.filter(w => w.archived)) {
    const days = over ?? ws.soon?.days ?? set
    if (!(days >= 0) || (over === undefined && ws.soon?.days === undefined && !(set > 0))) continue // archivedDays unset: only Disk's Tidy's
    if (!ws.archivedAt) (ws.archivedAt = now), (dated = true)
    if (over !== undefined && now < ws.archivedAt + over * DAY) continue // Disk's Tidy: only the archives it listed (over its days); the others' notices stay as they are
    const due = ws.archivedAt + days * DAY
    if (now < due - DAY) {
      if (ws.soon) delete ws.soon, (dated = true) // not within a day any more (archivedDays raised): its notice comes again then
      continue
    }
    const what = await hasSaved(ws)
    if (!ws.soon) {
      ws.soon = { at: now, what, ...(over !== undefined && { days: over }) }
      dated = true
      soonSay.fn?.(ws)
      log(`${ws.id}: deleted within a day (archived over ${days} days)${what.length ? `; ${what.join(' and ')} to the trash` : ''}`)
    }
    if (now < due || (what.length && now < ws.soon.at + DAY)) continue // its own: a full day's notice first
    if (!state.workspaces.includes(ws) || !ws.archived) continue // restored or deleted while git ran
    let trashed = ''
    try {
      trashed = await alone(ws, async () => (what.length ? await trashSaved(ws, now) : '')) // R385: not while it's restored, nor a Restore meanwhile
    } catch (e) {
      log(`${ws.id}: kept, it or its files couldn't go to the trash (${(e as Error).message})`)
      continue // never deleted with them lost
    }
    dropWs(ws)
    rmStorage(ws) // kept (C5), or gone; one in the trash already isn't there
    n++
    log(`deleted ${ws.id} (${ws.name ?? ws.branch}): archived over ${days} days${trashed ? `; ${what.join(' and ')} in ${trashed}` : ''}`)
  }
  if (dated || n) save()
  if (dated || n) changed()
}
// Needs you's Start and stop: a stopped codespace started and stopped again, so GitHub's retention starts over
export async function csKeep(o: { ws?: unknown }) {
  const ws = findWs(String(o?.ws ?? ''))
  if (!ws.archived || !ws.codespace) throw new Error(`${ws.name ?? ws.id} isn't an archived cloud workspace`)
  await cs.start(ws.codespace)
  // restored meanwhile: it's in use now, so not stopped. ponytail: a restore during the stop itself still loses it
  if (!ws.archived || !ws.codespace) return { ok: true }
  await cs.stop(ws.codespace)
  const keep = await cs.keepMs(ws.codespace)
  if (!ws.archived) return { ok: true }
  ws.csState = 'Shutdown'
  ws.csGoneAt = Date.now() + keep
  delete ws.csSoon
  save()
  changed()
  return { ok: true }
}
// R8: Keep on the notice: a full archivedDays again from now
export function archivedKeep(o: { ws?: unknown }) {
  const ws = findWs(String(o?.ws ?? ''))
  if (!ws.archived) throw new Error(`${ws.name ?? ws.id} isn't archived`)
  ws.archivedAt = Date.now()
  delete ws.soon
  save()
  changed()
  return { ok: true }
}
