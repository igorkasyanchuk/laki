// F131: an extension's history on disk (shared/widgetHistory.ts): <data>/widget-data/<id>.points, a per-workspace one's beside its
// instance, <id>/ws/<ws>.points (no .json: foo.points.json is the store of an extension foo in a project named points; not
// .history: that's the folder of the studio's Undo, widgetFiles.ts histDir, in no backup).
// widgets.ts keep() adds to it; to the trash and back, gone with a workspace and in a backup as its store is
import { lstatSync, realpathSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { type HistorySpec, pointAdd, type Point } from '../shared/widgetHistory.ts'
import { dir } from './dir.ts'

export const pointsPath = (id: string, ws?: string) => (ws ? join(dir, 'widget-data', id, 'ws', `${ws}.points`) : join(dir, 'widget-data', `${id}.points`))
// F302: a file of its instances' folder (<id>/ws/…), which is its own to write, in its sandbox too, and bubblewrap can't
// refuse it a link there: one is never read through (its text would be kept in a file it reads), nor written through
const ownDir = (id: string) => join(dir, 'widget-data', id)
export function ownRead<T>(p: string): T | undefined {
  try {
    if (!lstatSync(p).isFile() /* a pipe holds who opens it */ || realpathSync(p) !== join(realpathSync(join(dir, 'widget-data')), p.slice(join(dir, 'widget-data').length))) return
  } catch {} // not there yet, or unreadable: readJson's
  return readJson<T>(p)
}
export function ownWrite(id: string, p: string, text: string) {
  for (const d of [ownDir(id), dirname(p)]) if (lstatSync(d, { throwIfNoEntry: false })?.isSymbolicLink()) rmSync(d)
  writeAtomic(p, text, 0o600, { noFollow: ownDir(id) })
}
export function pointsOf(id: string, ws?: string): Point[] {
  const l = ws ? ownRead<unknown>(pointsPath(id, ws)) : readJson<unknown>(pointsPath(id))
  return Array.isArray(l) ? l.filter((p): p is Point => typeof p?.at === 'number') : []
}
export function pointKeep(id: string, ws: string | undefined, spec: HistorySpec, data: unknown, at: number) {
  const l = pointAdd(pointsOf(id, ws), spec, data, at)
  if (l) ws ? ownWrite(id, pointsPath(id, ws), JSON.stringify(l)) : writeAtomic(pointsPath(id), JSON.stringify(l), 0o600)
}
export const pointsClear = (id: string, ws?: string) => rmSync(pointsPath(id, ws), { force: true })
