// Send later (⌘L): a message for an agent tab at a time, kept here so it goes with no window open and after a restart.
// laterTick (every 30 s, and as the daemon starts): each one due through send's follow-up queue (whenIdle, steer: into a
// running turn where its profile reads that, else after it), its {{HH:mm}}-style dates as of then. Its tab gone or not
// running: kept, failed with why, until you send it again (laterSet) or remove it. F106: when: an event instead of a
// time (checks, merged, review, ws:<ids>: wakeOn.ts' own rules, waitOf and came), looked at each tick, so a restart
// misses nothing: it came: sent; it can't any more (checks failed, a PR closed): kept with why; a day passed: it asks (over). The window's `later` event says what
// happened. Laki AI's (its tab 'ai') stay in the window: App.tsx. In core's cycle: nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import { randomBytes } from 'node:crypto'
import { ageOf, stamp } from '../shared/when.ts'
import type { Later, LaterWhen } from '../shared/types.ts'
import { broadcast, changed, findWs, log, prOf, resolveTarget, rtOf, save, send, state, tabsOf, touched, tracked } from './core.ts'
import { safeOn } from './safe.ts'
import { came, says, waitOf, waitScan, WAKE_TTL } from './wakeOn.ts'

const TEXT_MAX = 100_000
const list = () => (state.laters ??= [])
const later = (id: unknown) => {
  const l = list().find(x => x.id === id)
  if (!l) throw new Error(`no message for later ${String(id)}`)
  return l
}
const tabOf = (id: unknown) => {
  const t = state.tabs.find(x => x.id === id)
  if (!t || t.kind !== 'agent') throw new Error(`no agent tab ${String(id)}`)
  return t
}
const textOf = (text: unknown) => {
  if (typeof text !== 'string' || !text.trim()) throw new Error('nothing to send')
  if (text.length > TEXT_MAX) throw new Error(`too long (${TEXT_MAX.toLocaleString('en')} characters at most)`)
  return text
}
const atOf = (at: unknown) => {
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) throw new Error('when? at: a time in ms')
  return at
}
const msOf = (ms: unknown) => (typeof ms === 'number' && ms > 0 && Number.isFinite(ms) ? { ms } : {})

// ms: how long it was set for (its bar's length in the window)
export async function laterAdd(o: { target?: unknown /* laki send --when's: as send's */; tab?: unknown; text?: unknown; at?: unknown; ms?: unknown; when?: unknown }) {
  const t = tabOf(o?.target === undefined ? o?.tab : resolveTarget(String(o.target)).id)
  const text = textOf(o.text)
  const when = o.when === undefined ? undefined : await whenOf(t.workspace, o.when)
  const l: Later = { id: randomBytes(4).toString('hex'), tab: t.id, ws: t.workspace, text, ...(when ? { at: when.at + WAKE_TTL, when } : { at: atOf(o.at), ...msOf(o.ms) }) }
  list().push(l)
  return kept(l)
}
// a new tab, text or time; a failed one tried again (at now or before: at once)
export async function laterSet(o: { id?: unknown; tab?: unknown; text?: unknown; at?: unknown; ms?: unknown; when?: unknown }) {
  const to = tabOf(o?.tab ?? later(o?.id).tab)
  const text = o.text === undefined ? undefined : textOf(o.text)
  const when = o.when === undefined ? undefined : await whenOf(to.workspace, o.when)
  const l = later(o?.id) // sent or removed meanwhile: said
  if (o.tab !== undefined) (l.tab = to.id), (l.ws = to.workspace)
  if (text !== undefined) l.text = text
  if (when) (l.when = when), (l.at = when.at + WAKE_TTL), delete l.ms
  else if (o.at !== undefined) (l.at = atOf(o.at)), delete l.when
  if (!when && o.ms !== undefined) delete l.ms, Object.assign(l, msOf(o.ms))
  delete l.failed, delete l.over
  return kept(l)
}
export function laterRm(o: { id?: unknown }) {
  const l = later(o?.id)
  state.laters = list().filter(x => x !== l)
  save()
  changed()
  return { ok: true }
}
const whenOf = async (ws: string, what: unknown): Promise<LaterWhen> => {
  if (!/^(checks|merged|review|ws:.+)$/.test(String(what))) throw new Error('when: checks, merged, review or ws:<workspace>[,<workspace>…]')
  const { text: _, ...w } = await waitOf(findWs(ws), what)
  const pr = w.until === 'checks' ? prOf(ws) : undefined
  return { ...w, ...(pr?.checks === 'fail' && pr.head && { red: pr.head }) } // red already: the next push's checks, or these run again
}
// what came of its event: undefined: not yet (its agent asking you isn't done; red since before it was set isn't news)
function cameOf(l: Later) {
  const ws = l.when && state.workspaces.find(w => w.id === l.ws)
  if (!l.when) return
  if (!ws || ws.archived) return { said: 'its workspace is archived', bad: true }
  const c = came(l.when, ws)
  return !c || ('asks' in c && c.asks) || (c.bad && l.when.red && prOf(ws.id)?.head === l.when.red && prOf(ws.id)?.state === 'OPEN') ? undefined : c
}
// what its event does now, for its strip
function nowOf(l: Later) {
  if (!l.when || l.failed) return
  if (l.when.until.startsWith('ws:')) {
    const all = l.when.until.slice(3).split(',').flatMap(id => tabsOf(id).filter(tracked))
    const [asks, works] = [all.filter(t => rtOf(t.id).status === 'waiting').length, all.filter(t => rtOf(t.id).status === 'running').length]
    return asks ? 'asks you something' : works ? 'at work' : 'about to be done'
  }
  const pr = prOf(l.ws)
  if (!pr) return 'its PR not read yet'
  const checks = l.when.head && pr.head === l.when.head ? 'its new push not checked yet' : pr.checks === 'pending' ? 'checks running' : pr.checks === 'fail' ? 'checks failing' : pr.checks === 'pass' ? 'checks passed' : 'no checks yet'
  return l.when.until === 'review' ? 'no new review yet' : checks
}
export const latersView = () => state.laters?.map(l => (l.when ? { ...l, ...((n => n && { now: n })(nowOf(l))) } : l))
function not(l: Later, why: string) {
  l.failed = why
  log(`send later ${l.id} to ${l.tab}: not sent (${why})`)
  broadcast({ ev: 'later', tab: l.tab, text: l.text, failed: why })
}
// now, by its event: sent, or kept with why; true: something came of it
function looked(l: Later, now: number) {
  const c = cameOf(l)
  if (c) return (c.bad ? not(l, c.said) : deliver(l)), true
  if (l.at > now) return false
  l.over = true // asks: Wait another day, or not
  return not(l, `nothing in ${Math.round(WAKE_TTL / 3_600_000)} hours: ${says(l.when!)}`), true
}
function kept(l: Later) {
  if (l.when) looked(l, Date.now())
  else if (l.at <= Date.now()) deliver(l)
  save()
  changed()
  return { ...l, ...(!list().includes(l) && { sent: true as const }) }
}
// R369: a timed one found this late (the Mac slept, Laki was off) isn't typed into a branch that has moved on: it asks
const LATE_MS = Number(process.env.LAKI_LATER_LATE_MS) || 3_600_000 // tests' shorter
const SAY_LATE = 5 * 60_000 // the notice says how late from here on
function deliver(l: Later, late = 0) {
  try {
    const r = send({ target: tabOf(l.tab).id, text: stamp(l.text, Date.now()), whenIdle: true, steer: true }) as { queued?: number }
    touched(l.tab) // A132: your message: its answer is yours to hear
    state.laters = list().filter(x => x !== l)
    broadcast({ ev: 'later', tab: l.tab, text: l.text, ...(r?.queued && { queued: r.queued }), ...(late > SAY_LATE && { late }) })
  } catch (e) {
    not(l, /^no agent tab/.test((e as Error).message) ? 'its agent tab is gone' : (e as Error).message)
  }
}
export function laterTick(now = Date.now()) {
  const waits = safeOn() ? [] : list().filter(l => !l.failed && l.when)
  const some = waits.filter(l => looked(l, now))
  waitScan(waits.flatMap(l => (!some.includes(l) && l.when!.pr !== undefined ? [{ ws: l.ws, since: l.when!.at }] : [])), now)
  const due = list().filter(l => !l.failed && !l.when && l.at <= now)
  if (!due.length && !some.length) return
  for (const l of due) {
    const late = now - l.at
    if (late <= LATE_MS) deliver(l, l.at ? late : 0)
    else (l.over = true), not(l, `${ageOf(late)} late: the Mac was asleep or Laki was off`) // asks: Send now, or drop it
  }
  save()
  changed()
}
