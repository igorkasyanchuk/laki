// F131: an extension's history on disk (shared/widgetHistory.ts): <data>/widget-data/<id>.points, a per-workspace one's beside its
// instance, <id>/ws/<ws>.points (no .json: foo.points.json is the store of an extension foo in a project named points; not
// .history: that's the folder of the studio's Undo, widgetFiles.ts histDir, in no backup).
// widgets.ts keep() adds to it; to the trash and back, gone with a workspace and in a backup as its store is
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { type HistorySpec, pointAdd, type Point } from '../shared/widgetHistory.ts'
import { dir } from './dir.ts'

export const pointsPath = (id: string, ws?: string) => (ws ? join(dir, 'widget-data', id, 'ws', `${ws}.points`) : join(dir, 'widget-data', `${id}.points`))
export function pointsOf(id: string, ws?: string): Point[] {
  const l = readJson<unknown>(pointsPath(id, ws))
  return Array.isArray(l) ? l.filter((p): p is Point => typeof p?.at === 'number') : []
}
export function pointKeep(id: string, ws: string | undefined, spec: HistorySpec, data: unknown, at: number) {
  const l = pointAdd(pointsOf(id, ws), spec, data, at)
  if (l) writeAtomic(pointsPath(id, ws), JSON.stringify(l), 0o600)
}
export const pointsClear = (id: string, ws?: string) => rmSync(pointsPath(id, ws), { force: true })
