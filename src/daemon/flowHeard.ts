// The newest payload of each event per project (workflow.ts: flowEvent's "the last one", Save as a fixture), and a copy on
// disk (W14), read back as Laki starts: <data>/workflow-heard, 0600, a file each, its strings redacted, FIXTURE_MAX at
// most, the HEARD_KEPT newest
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import type { FlowHeard } from '../shared/workflow.ts'
import { log } from './core.ts'
import { dir } from './dir.ts'
import { redact, redactDeep } from './share.ts'

export const FIXTURE_MAX = 64 << 10 // a workflow's fixture too
const HEARD_MAX = 200 // custom.<name> takes any name (an agent's emit too): past this, the oldest go
const HEARD_KEPT = 50
const HEARD_MS = 2000 // the same event again and again: written once in this long, its last one then
type Heard = { at: number; payload: Record<string, unknown> }
const folder = join(dir, 'workflow-heard')
const due = new Set<string>()
const fileOf = (k: string) => join(folder, `${createHash('sha256').update(k).digest('hex').slice(0, 32)}.json`)
const onDisk = () => (existsSync(folder) ? readdirSync(folder) : []).filter(f => /^[0-9a-f]{32}\.json$/.test(f)).flatMap(f => (x => (typeof x?.k === 'string' && typeof x.at === 'number' && x.payload && typeof x.payload === 'object' ? [{ ...x, f }] : []))(readJson<Heard & { k: string }>(join(folder, f)))).sort((a, b) => a.at - b.at)
export const heard = new Map<string, Heard>(onDisk().map(x => [x.k, { at: x.at, payload: x.payload }])) // by <project>:<event>, the newest last

export function heardNow(k: string, payload: Record<string, unknown>) {
  heard.delete(k)
  heard.set(k, { at: Date.now(), payload })
  if (heard.size > HEARD_MAX) heard.delete(heard.keys().next().value!)
  if (k.startsWith(':') || due.has(k)) return // no project: nothing asks for it
  due.add(k)
  keep(k)
  const { at } = heard.get(k)!
  setTimeout(() => (due.delete(k), (heard.get(k)?.at ?? 0) > at && keep(k)), HEARD_MS).unref() // ponytail: one heard in the 2 s before a stop may be lost
}
function keep(k: string) {
  const x = heard.get(k)!
  const file = fileOf(k)
  try {
    const text = JSON.stringify({ k, at: x.at, payload: redactDeep(x.payload) })
    if (text.length > FIXTURE_MAX) return rmSync(file, { force: true }) // no older one in its place
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    const more = !existsSync(file)
    writeAtomic(file, text, 0o600)
    if (more) for (const o of onDisk().slice(0, -HEARD_KEPT)) rmSync(join(folder, o.f), { force: true })
  } catch (e) {
    log(`workflow events: ${k} not kept: ${(e as Error).message}`)
  }
}

// each workflow's last FLOW_HEARD outcomes (its settings' Last events), the newest EVENTS_KEPT of them all kept in
// <data>/workflow-events.json (0600, each why redacted) and read back as Laki starts; the events' bodies: above
export const FLOW_HEARD = 5
const EVENTS_KEPT = 50
const eventsFile = join(dir, 'workflow-events.json')
export const lastEvents = new Map<string, FlowHeard[]>(Object.entries(readJson<Record<string, FlowHeard[]>>(eventsFile) ?? {}).filter(([, l]) => Array.isArray(l)))
export function eventsKeep() {
  const out: Record<string, FlowHeard[]> = {}
  for (const [k, e] of [...lastEvents].flatMap(([k, l]) => l.map(e => [k, e] as const)).sort((a, b) => b[1].at - a[1].at).slice(0, EVENTS_KEPT)) (out[k] ??= []).push({ ...e, ...(e.why && { why: redact(e.why) }) })
  try {
    writeAtomic(eventsFile, JSON.stringify(out))
  } catch (err) {
    log(`workflow events: not kept: ${(err as Error).message}`)
  }
}
