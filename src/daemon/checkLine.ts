// R304: Done checks' local scripts take turns: settings.checksAtOnce workspaces at a time (CHECKS_AT_ONCE unset), the rest
// in line, first come first (laki check and Check now ahead). A check holds its place for its scripts alone, never its
// reviewer; one on an SSH host has that host's (hosts.ts slot). alone: one that ran out of time beside others, again by
// itself: none runs with it. Its scripts' time limit begins as they do, not in line
import { changed, checks, state } from './core.ts'
import { CHECKS_AT_ONCE } from '../shared/types.ts'

type Waiter = { ws: string; alone?: boolean; go: (ok: boolean) => void }
const inside = new Map<string, { crowd: boolean; alone?: boolean }>() // who runs now; crowd: another ran beside it since it began
let line: Waiter[] = []
const atOnce = () => Math.min(16, Math.max(1, Math.round(Number(state.settings?.checksAtOnce ?? CHECKS_AT_ONCE)) || CHECKS_AT_ONCE))
function next() {
  // an archived or deleted workspace leaves it
  for (const w of line.filter(w => !state.workspaces.some(x => x.id === w.ws && !x.archived))) lineLeave(w.ws)
  while (line.length && inside.size < atOnce() && ![...inside.values()].some(x => x.alone) && !(line[0].alone && inside.size)) enter(line.shift()!)
  let moved = false
  for (const [i, w] of line.entries()) {
    const c = checks.get(w.ws)
    if (c && c.line !== i + 1) (c.line = i + 1), (moved = true)
  }
  if (moved) changed()
}
function enter(w: Waiter) {
  inside.set(w.ws, { crowd: inside.size > 0, ...(w.alone && { alone: true }) })
  if (inside.size > 1) for (const x of inside.values()) x.crowd = true
  const c = checks.get(w.ws)
  if (c?.line) delete c.line
  w.go(true)
}
// true: its turn; false: it left (Stop, archived, deleted)
export const lineJoin = (ws: string, o: { front?: boolean; alone?: boolean } = {}) =>
  new Promise<boolean>(go => {
    line = o.front ? [{ ws, alone: o.alone, go }, ...line] : [...line, { ws, alone: o.alone, go }]
    next()
  })
// its place given back, or out of the line
export function lineLeave(ws: string) {
  const w = line.find(x => x.ws === ws)
  line = line.filter(x => x !== w)
  const c = checks.get(ws)
  if (c?.line) delete c.line
  w?.go(false)
  if (inside.delete(ws) || w) next()
}
// Check now: in at once, however many run
export function lineNow(ws: string) {
  const w = line.find(x => x.ws === ws)
  if (!w) return false
  line = line.filter(x => x !== w)
  enter({ ...w, alone: false })
  next()
  changed()
  return true
}
export const lineCrowd = (ws: string) => !!inside.get(ws)?.crowd
