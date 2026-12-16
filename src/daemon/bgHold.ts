// Settings › Notifications › Wait for background work (settings.bgHold, off unless true): a claude turn that ends cleanly
// while its background tasks still run (its Stop's background_tasks: shells, monitors, MCP tasks; not a teammate's,
// "running" for as long as its team lives; subagents already hold the turn itself, core's bgAgents) isn't told done
// yet: no notification, sound, phone push, Needs you or Dock count; its row says Working in the background (the tab
// view's bgHold). Told once (core's own telling, as the turn's end would have) when the meters' background (its
// transcript) has none running, or BG_MS past its end (stuck.ts' 20 minutes) all the same; a new turn meanwhile drops
// it (that turn's end tells). A failed turn, a limit, a sign-out or a Done check to follow: told at once. ponytail: the
// meters off (Settings' context meter and costs), nothing says they ended: held the whole BG_MS
import type { Tab } from '../shared/types.ts'
import { changed, type Runtime, state } from './core.ts'
import { meterRead, meterView } from './meters.ts'
import { BG_MS } from './stuck.ts'

const ENDED = /^(completed?|done|failed|killed|stopped|cancell?ed|error)$/i
export const bgBusy = (tasks: unknown) => Array.isArray(tasks) && tasks.some(x => x?.type !== 'teammate' && !ENDED.test(String(x?.status ?? '')))
const running = (t: Tab) => meterView(t).background?.now.length // undefined: the meters don't read it

// as a turn ends (core's turn, its Stop's background_tasks): held, or told now
export function bgHold(t: Tab, r: Runtime, clean: boolean, tell: () => void, tasks?: unknown) {
  r.bgHold = undefined
  if (!clean || state.settings?.bgHold !== true || t.preset !== 'claude' || !bgBusy(tasks)) return tell()
  meterRead(t, true) // its transcript to now: the tasks this turn started
  r.bgHold = { at: Date.now(), tell }
  changed()
}

// sweepRunning's, every few seconds: a held turn's background work over (or past BG_MS): told
export function bgHoldScan(t: Tab, r: Runtime, now: number) {
  const h = r.bgHold
  if (!h) return
  if (r.status !== 'idle') return void ((r.bgHold = undefined), changed()) // a new turn: its own end tells
  if (running(t) !== 0 && now - h.at < BG_MS) return
  r.bgHold = undefined
  h.tell()
  changed()
}
