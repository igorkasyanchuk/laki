// R174: an agent's ask made while no window of the app's was connected (none open, or its socket cut): kept, the newest of
// each tab, for the first window that connects, which tells it the usual way if it still waits. One window alone gets it, so
// nobody is told twice. ponytail: in memory, LATE_MS; a window that goes in the second before it tells loses it
import type { Conn } from './core.ts'
const LATE_MS = 10 * 60_000
const late = new Map<string, { ev: object; at: number }>()
export const lateHooks: { window?: () => boolean } = {} // main.ts: a window with the app's token is connected
export function askLate(tab: string, ev: object) {
  if (lateHooks.window?.()) late.delete(tab)
  else late.set(tab, { ev, at: Date.now() })
}
export function lateAsksTo(c: Pick<Conn, 'send'>, waits: (tab: string) => boolean) {
  const all = [...late]
  late.clear()
  for (const [tab, a] of all) if (Date.now() - a.at < LATE_MS && waits(tab)) c.send(a.ev)
}
