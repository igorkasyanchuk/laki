// Send later (⌘L): a message for an agent tab at a time, kept here so it goes with no window open and after a restart.
// laterTick (every 30 s, and as the daemon starts): each one due through send's follow-up queue (whenIdle, steer: into a
// running turn where its profile reads that, else after it), its {{HH:mm}}-style dates as of then. Its tab gone or not
// running: kept, failed with why, until you send it again (laterSet) or remove it. The window's `later` event says what
// happened. Laki AI's (its tab 'ai') stay in the window: App.tsx. In core's cycle: nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import { randomBytes } from 'node:crypto'
import { stamp } from '../shared/when.ts'
import type { Later } from '../shared/types.ts'
import { broadcast, changed, log, save, send, state, touched } from './core.ts'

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
export function laterAdd(o: { tab?: unknown; text?: unknown; at?: unknown; ms?: unknown }) {
  const t = tabOf(o?.tab)
  const l: Later = { id: randomBytes(4).toString('hex'), tab: t.id, ws: t.workspace, text: textOf(o.text), at: atOf(o.at), ...msOf(o.ms) }
  list().push(l)
  return kept(l)
}
// a new tab, text or time; a failed one tried again (at now or before: at once)
export function laterSet(o: { id?: unknown; tab?: unknown; text?: unknown; at?: unknown; ms?: unknown }) {
  const l = later(o?.id)
  if (o.tab !== undefined) (t => ((l.tab = t.id), (l.ws = t.workspace)))(tabOf(o.tab))
  if (o.text !== undefined) l.text = textOf(o.text)
  if (o.at !== undefined) l.at = atOf(o.at)
  if (o.ms !== undefined) delete l.ms, Object.assign(l, msOf(o.ms))
  delete l.failed
  return kept(l)
}
export function laterRm(o: { id?: unknown }) {
  const l = later(o?.id)
  state.laters = list().filter(x => x !== l)
  save()
  changed()
  return { ok: true }
}
function kept(l: Later) {
  if (l.at <= Date.now()) deliver(l)
  save()
  changed()
  return { ...l }
}
function deliver(l: Later) {
  try {
    const r = send({ target: tabOf(l.tab).id, text: stamp(l.text, Date.now()), whenIdle: true, steer: true }) as { queued?: number }
    touched(l.tab) // A132: your message: its answer is yours to hear
    state.laters = list().filter(x => x !== l)
    broadcast({ ev: 'later', tab: l.tab, text: l.text, ...(r?.queued && { queued: r.queued }) })
  } catch (e) {
    l.failed = /^no agent tab/.test((e as Error).message) ? 'its agent tab is gone' : (e as Error).message
    log(`send later ${l.id} to ${l.tab}: not sent (${l.failed})`)
    broadcast({ ev: 'later', tab: l.tab, text: l.text, failed: l.failed })
  }
}
export function laterTick(now = Date.now()) {
  const due = list().filter(l => !l.failed && l.at <= now)
  if (!due.length) return
  for (const l of due) deliver(l)
  save()
  changed()
}
