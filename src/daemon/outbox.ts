// R361: what Laki owes someone outside it: a /laki comment's answer to GitHub (schedule.ts replyOn), a bot's to a client's
// webhook (clientBots.ts). Each is kept in <data>/outbox.json (0600, in DATA_SECRETS, in no backup) until it's there, so a
// minute without network or a restart doesn't lose it: tried at once, then after STEPS, then hourly for a day; one at a
// time a destination, in order. An answer that can't change (401, 403, 404, 410, 422) ends it. Past that the user is
// told, and GitHub's waits KEPT for Post it. How each kind is sent, whether it's still wanted and what it says when it
// isn't there is its module's (outboxKind). hears: who asked each bot, kept with it (clientBots.ts)
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { dir, inRig } from './dir.ts'
import { safeOn } from './safe.ts'

export type OutRow = { id: string; kind: 'github' | 'client'; to: string /* the destination: one at a time */; where: Record<string, string>; text: string; made: number; first?: number /* made before Post it set it anew */; tries: number /* begun, the one under way too */; next: number; failed?: string }
export type OutResult = 'sent' | { end: string } | { again: string; after?: number /* ms: Retry-After */ }
type Kind = { send: (r: OutRow, signal: AbortSignal) => Promise<OutResult>; wanted: (r: OutRow) => boolean; told: (r: OutRow) => void }
export type Hears = Record<string /* bot */, Record<string /* client */, number /* when it asked */>>

const log = (s: string) => console.log(new Date().toISOString(), s) // not core's: schedule.ts and clientBots.ts register here as they load, in core's cycle
const FILE = join(dir, 'outbox.json')
const MAX = 100
const BYTES = 64 << 10
const DAY = 24 * 3600e3
const KEPT = 7 * DAY
const UNIT = (inRig() && Number(process.env.LAKI_OUTBOX_MS)) || 10_000 // a test's: what the first wait takes
const STEPS = [1, 6, 30, 180].map(n => n * UNIT) // 10 s, 1, 5 and 30 minutes
export const outEnds = (status: number) => [401, 403, 404, 410, 422].includes(status)

const kinds = new Map<string, Kind>()
export const outboxKind = (kind: OutRow['kind'], k: Kind) => void kinds.set(kind, k)
let box: { rows: OutRow[]; hears: Hears } | undefined
function load() {
  if (box) return box
  box = { rows: [], hears: {} }
  try {
    const b = JSON.parse(readFileSync(FILE, 'utf8')) as Partial<typeof box>
    const ok = (r: OutRow) => typeof r?.id === 'string' && ['github', 'client'].includes(r.kind) && typeof r.text === 'string' && typeof r.to === 'string' && !!r.where && Number.isFinite(r.next)
    box = { rows: Array.isArray(b.rows) ? b.rows.filter(ok) : [], hears: b.hears && typeof b.hears === 'object' ? b.hears : {} }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') log(`outbox.json: ${(e as Error).message}`)
  }
  return box
}
const keep = () => {
  try {
    writeAtomic(FILE, JSON.stringify(load()), 0o600)
  } catch (e) {
    log(`outbox.json: ${(e as Error).message}`) // in memory meanwhile
  }
}
export const outHears = () => load().hears
export const outHearsKeep = keep
// text by its bytes, a character never cut in half
export const outCut = (s: string, max = BYTES - 4096) => (Buffer.byteLength(s) <= max ? s : `${Buffer.from(s).subarray(0, max).toString('utf8').replace(/\uFFFD$/, '')}…`)

export function outboxAdd(r: Pick<OutRow, 'id' | 'kind' | 'to' | 'where' | 'text'>) {
  const b = load()
  b.rows.push({ ...r, made: Date.now(), tries: 0, next: 0 })
  while (b.rows.length > MAX) { // the ones already given up first
    const at = Math.max(0, b.rows.findIndex(x => x.failed))
    const [old] = b.rows.splice(at, 1)
    if (!old.failed) over(old, 'too many wait')
  }
  keep()
  outboxTick()
}
export const outboxRow = (id: string) => load().rows.find(r => r.id === id)
export function outboxDrop(gone: (r: OutRow) => boolean) {
  const b = load()
  const left = b.rows.filter(r => !gone(r))
  for (const s of sending.values()) if (b.rows.includes(s.r) && !left.includes(s.r)) s.ctl.abort()
  if (left.length !== b.rows.length) (b.rows = left), keep()
}
// Post it: from the start again, now
export function outboxAgain(r: OutRow) {
  delete r.failed
  Object.assign(r, { first: r.first ?? r.made, made: Date.now(), next: 0 }) // tries and first stay: a second try looks first whether it's there, since then
  keep()
  outboxTick()
}
function over(r: OutRow, why: string) {
  r.failed = why
  log(`outbox: ${r.id} to ${r.kind} not delivered: ${why}`)
  kinds.get(r.kind)?.told(r)
}

const sending = new Map<string, { r: OutRow; ctl: AbortController }>()
export function outboxTick(now = Date.now()) {
  const b = load()
  if (!b.rows.length || safeOn()) return
  outboxDrop(r => !kinds.get(r.kind)?.wanted(r) || (!!r.failed && now - r.made > KEPT + DAY))
  const seen = new Set<string>()
  for (const r of b.rows) {
    if (r.failed || seen.has(r.to)) continue
    seen.add(r.to) // the ones after it wait for it: in order
    if (!sending.has(r.to) && r.next <= now) void go(r)
  }
}
async function go(r: OutRow) {
  const ctl = new AbortController()
  sending.set(r.to, { r, ctl })
  r.tries++, keep() // before it goes: cut off now (a restart, a kill), it may be there, and the next start's looks first
  let got: OutResult
  try {
    got = await kinds.get(r.kind)!.send(r, ctl.signal)
  } catch (e) {
    got = { again: (e as Error).message.split('\n')[0].slice(0, 160) }
  }
  sending.delete(r.to)
  const b = load()
  if (!b.rows.includes(r)) return // dropped meanwhile
  if (got === 'sent' || ('end' in got && r.kind === 'client')) b.rows.splice(b.rows.indexOf(r), 1)
  if (got !== 'sent') {
    if ('end' in got) over(r, got.end)
    else {
      const wait = Math.max(STEPS[r.tries - 1] ?? 360 * UNIT, got.after ?? 0)
      r.next = Date.now() + wait
      if (r.next > r.made + 8640 * UNIT) {
        if (r.kind === 'client') b.rows.splice(b.rows.indexOf(r), 1)
        over(r, got.again)
      } else log(`outbox: ${r.id} to ${r.kind}: ${got.again}; again in ${Math.round(wait / 1000)} s`)
    }
  }
  keep()
  outboxTick()
}
