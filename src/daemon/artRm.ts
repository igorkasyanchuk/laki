// U190: artifacts deleted from the app, with Undo. Each goes to scratch/.deleted/<id>/<its path> in the same storage folder:
// hidden, and tidied with the rest of scratch/ after SCRATCH_DAYS (storage.ts), counted from now (moveIn sets its time). The
// user's alone (gates.ts). What a deletion moved is kept in memory: Undo is this run's; the files are in that folder still
import { randomUUID } from 'node:crypto'
import { lstatSync, realpathSync } from 'node:fs'
import { join, relative } from 'node:path'
import { kindOf, SCRATCH } from '../shared/storage.ts'
import { artFile, notNew, scanArtifacts } from './artifacts.ts'
import { findWs, wsLog } from './core.ts'
import { moveIn } from './storageIO.ts'

const MANY = 500
const KEPT = 50
const gone = new Map<string, { ws: string; at: { path: string; was: number }[] }>()
const placeOf = (id: string, path: string) => `${SCRATCH}/.deleted/${id}/${path}`

export function artifactRm(p: { ws: string; paths: string[] }): { id: string; n: number } {
  const ws = findWs(p.ws)
  const paths = [...new Set(Array.isArray(p.paths) ? p.paths.map(String) : [])]
  if (!paths.length || paths.length > MANY) throw new Error(`which artifacts? 1 to ${MANY} paths`)
  // all of them looked at first: one that may not go, and none does
  const own = paths.map(x => {
    const real = artFile(ws.storage, x) // no link, nothing hidden, no chats/ nor scratch/, inside the folder
    const path = relative(realpathSync(ws.storage!), real)
    if (kindOf(path) === 'laki') throw new Error(`${path}: Laki's own (a proof, a brief, a recorded flow, the canvas), not deleted here`)
    if (lstatSync(real).nlink > 1) throw new Error(`${path}: not a plain file`)
    return path
  })
  const id = randomUUID().slice(0, 8)
  const at: { path: string; was: number }[] = []
  gone.set(id, { ws: ws.id, at })
  for (const k of gone.keys()) if (gone.size > KEPT) gone.delete(k)
  try {
    for (const path of own) at.push({ path, was: moveIn(ws.storage!, path, placeOf(id, path), Date.now()) })
  } catch (e) {
    for (const x of at) moveIn(ws.storage!, placeOf(id, x.path), x.path, x.was) // the ones moved already, back
    gone.delete(id)
    throw e
  }
  wsLog(ws, `${at.length} artifact${at.length === 1 ? '' : 's'} deleted: in ${SCRATCH}/.deleted/${id} for a week`)
  void scanArtifacts()
  return { id, n: at.length }
}
// Undo: each back where it was, as old as it was; one whose name a new file has: none is moved, and it says which
export function artifactBack(p: { ws: string; id: string }): { n: number } {
  const ws = findWs(p.ws)
  const g = gone.get(String(p.id))
  if (!g || g.ws !== ws.id || !ws.storage) throw new Error(`that can't be undone any more: look in ${SCRATCH}/.deleted in its storage folder`)
  const taken = g.at.filter(x => lstatSync(join(ws.storage!, x.path), { throwIfNoEntry: false }))
  if (taken.length) throw new Error(`${taken[0].path}: a new file has that name now${taken.length > 1 ? `, and ${taken.length - 1} more` : ''}, so nothing was put back`)
  const all = g.at.length
  const lost: string[] = []
  g.at = g.at.filter(x => {
    try {
      moveIn(ws.storage!, placeOf(p.id, x.path), x.path, x.was)
      notNew(ws.id, [x.path])
      return false
    } catch (e) {
      lost.push(`${x.path}${(e as NodeJS.ErrnoException).code === 'ENOENT' ? ' is gone' : ` (${(e as Error).message})`}`) // its agent can write that folder too
      return true
    }
  })
  if (!lost.length) gone.delete(p.id)
  wsLog(ws, `${all - lost.length} deleted artifact${all - lost.length === 1 ? '' : 's'} put back${lost.length ? `; not ${lost.join(', ')}` : ''}`)
  void scanArtifacts()
  if (lost.length) throw new Error(`${all - lost.length} of ${all} put back: ${lost.slice(0, 3).join(', ')}${lost.length > 3 ? ` and ${lost.length - 3} more` : ''}`)
  return { n: all }
}
