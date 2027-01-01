// U243: each extension's last runs (widgets.ts runs: its fetches and actions, what they said masked already) over a
// restart: <data>/widget-data/<id>.runs (0600; no .json: foo.runs.json is the store of an extension runs in project foo),
// { key: runs } with a key a workspace's instance, written LATER after the last one and as the daemon stops. Read back once
// as the extension is first scanned. To the trash and back with its store, in a backup as its data is
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import type { WidgetRun } from '../shared/types.ts'
import { dir } from './dir.ts'

const LATER = 2000
export const runsPath = (id: string) => join(dir, 'widget-data', `${id}.runs`)
type Runs = Map<string, WidgetRun[]>
const due = new Map<string, NodeJS.Timeout>()
const read = new Set<string>()
const idOf = (key: string) => key.split('@')[0]
const say = (e: unknown) => console.log(new Date().toISOString(), `an extension's runs not kept: ${(e as Error).message}`)

function write(id: string, runs: Runs) {
  clearTimeout(due.get(id))
  due.delete(id)
  const mine = [...runs].filter(([k, l]) => idOf(k) === id && l.length)
  try {
    if (mine.length) writeAtomic(runsPath(id), JSON.stringify(Object.fromEntries(mine)), 0o600)
    else rmSync(runsPath(id), { force: true })
  } catch (e) {
    say(e)
  }
}
export function runsLater(key: string, runs: Runs) {
  const id = idOf(key)
  clearTimeout(due.get(id))
  due.set(id, setTimeout(() => write(id, runs), LATER).unref())
}
// what waits, now: the daemon stops, or (id) its files go to the trash; that one is read anew if it comes back
export function runsNow(runs: Runs, id?: string) {
  for (const x of id === undefined ? [...due.keys()] : due.has(id) ? [id] : []) write(x, runs)
  if (id !== undefined) read.delete(id), [...runs.keys()].filter(k => idOf(k) === id).forEach(k => runs.delete(k))
}
export function runsBack(id: string, runs: Runs, most: number) {
  if (read.has(id)) return
  read.add(id)
  const had = readJson<Record<string, unknown>>(runsPath(id))
  for (const [k, l] of Object.entries(had && typeof had === 'object' ? had : {})) if (idOf(k) === id && Array.isArray(l) && !runs.has(k)) runs.set(k, (l as WidgetRun[]).filter(r => typeof r?.at === 'number' && typeof r.reason === 'string').slice(0, most))
}
