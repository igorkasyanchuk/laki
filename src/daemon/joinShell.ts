// A356: a shell's command (or a script's tab) a bot waits on with its tabs (laki_bot_wake tabs; bots.ts joinSet): its
// name, its exit code when the shell says it (OSC 133) and how long it ran, never what it printed. Heard as it ends
// (scriptEnd.ts endHooks); a full-screen program's end, or one while Laki restarted, is looked for by joinTick
import { now } from '../shared/clock.ts'
import type { Tab } from '../shared/types.ts'
import { joinLook, where } from './bots.ts'
import { busyShells, findWs, resolveTarget, sessions, shellTick, state } from './core.ts'
import { type End, spanOf } from './scriptEnd.ts'

const IDLE_MS = 5000 // seen idle twice, so far apart: a shell with no marks is known busy only from the next look (shellTick)
const ended = new Map<string, { over: string; ok: boolean }>() // by tab, while waited on
const idle = new Map<string, number>()
const code = (n?: number) => (n === undefined ? 'over, its exit code unknown' : `exit ${n}`)
// at work now: a script's or a dev server's process; a shell's command, by its marks or the program in front of it
export function cmdBusy(t: Tab) {
  const s = sessions.get(t.id)
  if (!s || s.exited) return false
  return t.kind !== 'shell' || (s.marks ? !!s.lastCmd?.running : busyShells.has(t.id))
}
export const waits = (tab: string) => (state.bots ?? []).filter(b => b.joins?.some(j => j.also?.some(x => x.id === `cmd:${tab}` && !j.done.includes(x.id) && !j.lost?.includes(x.id))))

// joinHooks.cmd. set: as the wait is made (one that runs nothing is over at once)
export function cmdPart(id: string, set = false) {
  const t = state.tabs.find(x => x.id === id)
  if (!t) return { name: 'a tab', over: 'closed' }
  const ws = findWs(t.workspace)
  const name = `${JSON.stringify(t.name.replace(/\s+/g, ' ').trim().slice(0, 60))} in ${where(ws)}`
  if (set) ended.delete(id), idle.delete(id)
  const had = ended.get(id)
  if (had) return { name, ...had }
  const s = sessions.get(id)
  if (!set && t.kind === 'shell' && !s?.marks) void shellTick(true) // no window open, or Laki just restarted (busyShells empty): nobody else looks what's in front, so the next look here knows
  if (cmdBusy(t)) return idle.delete(id), { name }
  if (set && t.kind === 'shell' && ws.host && !s?.marks) return { name, over: 'a shell on another computer that doesn’t mark its commands (OSC 133): Laki can’t tell when one ends' }
  const last = t.kind === 'shell' ? s?.lastCmd : s?.exited ? { exit: s.exitCode } : undefined
  if (set) return { name, ok: !last?.exit, over: `nothing runs in it${last ? `; its last ${t.kind === 'shell' ? 'command' : 'run'}: ${code(last.exit)}` : ''}` }
  const at = idle.get(id) ?? now()
  idle.set(id, at)
  return now() - at < IDLE_MS ? { name } : { name, over: code(last?.exit), ok: !last?.exit }
}
// scriptEnd.ts endHooks: told at once; its bot off: once it's on (joinTick)
export function cmdEnded(tab: Tab, e: End) {
  const its = waits(tab.id)
  if (!its.length) return
  ended.set(tab.id, { over: `${code(e.code)}, after ${spanOf(e.ms)}`, ok: !e.code })
  for (const b of its) joinLook(b.id, `cmd:${tab.id}`)
  if (!waits(tab.id).length) ended.delete(tab.id)
}
// a shell among them: the program in front of each looked at now, so a command just started is seen
export const cmdFresh = (tabs: unknown) =>
  Array.isArray(tabs) && tabs.some(x => { try { return resolveTarget(String(x)).kind !== 'agent' } catch { return false /* joinSet says why */ } }) ? shellTick(true) : undefined
