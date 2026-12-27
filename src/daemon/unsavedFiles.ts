// R192: a file of the user's that couldn't be written (no rights, a full disk), a chat's, a bot's events and asks, the
// prompts': kept in memory, said (the view's unsavedFiles, one line in the log a spell) and tried again every 30 s with
// state.json (main.ts' diskTick, saveRetry); as the daemon stops, once more, then a copy beside stateSave's (0600), its path
// in the log. Names and codes only leave here, never what a file says. No core import: core's modules use it
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import type { UnsavedFile } from '../shared/types.ts'
import { dir } from './dir.ts'

type Kept = { name: string; code: string; since: number; data: () => string; mode: number }
const failed = new Map<string, Kept>()
export const unsavedWire: { log: (line: string) => void; changed: () => void } = { log: () => {}, changed: () => {} } // core.ts
// data: read as it's written, so a try later has what's there by then
export function keepFile(path: string, name: string, data: () => string, mode = 0o600): boolean {
  const had = failed.get(path)
  try {
    writeAtomic(path, data(), mode)
    if (failed.delete(path)) unsavedWire.log(`${name}: saved again`), unsavedWire.changed()
    return true
  } catch (e) {
    const code = String((e as NodeJS.ErrnoException).code ?? 'error').slice(0, 40)
    failed.set(path, { name, code, since: had?.since ?? Date.now(), data, mode })
    if (!had) unsavedWire.log(`${name}: not saved: ${code} (kept in memory, tried again every 30 s)`)
    if (had?.code !== code) unsavedWire.changed()
    return false
  }
}
export const fileGone = (path: string) => void failed.delete(path) // deleted on purpose: nothing to save
export const unsavedFiles = (): UnsavedFile[] | undefined => (failed.size ? [...failed.values()].map(({ name, code, since }) => ({ name, code, since })) : undefined)
export function filesRetry(): UnsavedFile[] | undefined {
  for (const [path, k] of failed) keepFile(path, k.name, k.data, k.mode) // its folder gone too (a disk away): kept all the same; one deleted on purpose: fileGone's
  return unsavedFiles()
}
// the daemon stops: what still can't be written goes where it may fit
export function filesRescue(at = [dir, tmpdir()]) {
  filesRetry()
  for (const [i, [path, k]] of [...failed].entries()) {
    const name = `unsaved-${Date.now()}-${i}-${path.split(sep).slice(-3).join('-')}` // i: every bot's first thread is t1.json
    const to = at.map(d => join(d, name)).find(f => { try { return writeFileSync(f, k.data(), { mode: 0o600, flag: 'wx' }), true } catch { return false } })
    unsavedWire.log(`${k.name}: not saved as Laki stopped (${k.code})${to ? `: a copy is in ${to}` : ', and no copy could be written'}`)
  }
}
