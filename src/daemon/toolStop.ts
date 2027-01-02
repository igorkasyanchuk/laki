// A Laki AI read tool's Stop (ai.ts runTool runs it under toolStop): the commands (run, core's: every execFile of the
// daemon's) and requests (outProxy.ts' fetch) it starts while it runs end with it, its own signal joined; one started
// after the Stop (a refresh it set off) runs as ever. Out of core's import cycle: outProxy reads it too
import { abortAny } from '../shared/conn.ts'
import { AsyncLocalStorage } from 'node:async_hooks'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { folderStuck } from './folderFacts.ts'

export const toolStop = new AsyncLocalStorage<AbortSignal>()
export const stopOf = (s?: AbortSignal | null) => (t => (s && t ? abortAny(s, t) : (s ?? t)))((t => (t && !t.aborted ? t : undefined))(toolStop.getStore()))
const execP = promisify(execFile)
export const run = ((cmd: string, args?: readonly string[], o?: { cwd?: string; signal?: AbortSignal }) => {
  try {
    if (o?.cwd) folderStuck(String(o.cwd)) // R363: a program started in a folder that doesn't answer holds the thread: a schedule's gh and check too, not exec's alone
  } catch (e) {
    return Promise.reject(e)
  }
  return workCount(cmd, args), execP(cmd, args ?? [], { ...o, signal: stopOf(o?.signal) })
}) as unknown as typeof execP

// Laki's own work (ownWork, Settings › Resources): each program run starts, by name (git and gh by their command too:
// git status, gh pr), this hour's and the last full hour's; an hour from the daemon's start, then the next. An agent's
// commands (its terminal) and an extension's (widgetEvents' spawn) start elsewhere: not counted. A Map's add, never a throw
const HOUR = 3_600_000
const work = { since: Date.now(), now: new Map<string, number>(), last: new Map<string, number>() }
const roll = (at: number) => {
  const n = Math.floor((at - work.since) / HOUR)
  if (n < 1) return
  work.last = n === 1 ? work.now : new Map() // an hour with none between: the last full hour had none
  work.now = new Map()
  work.since += n * HOUR
}
export function workCount(cmd: string, args: readonly string[] = [], at = Date.now()) {
  try {
    roll(at)
    let k = cmd.slice(cmd.lastIndexOf('/') + 1)
    if (k === 'git' || k === 'gh') {
      let i = 0
      while (i < args.length && args[i]?.startsWith('-')) i += /^-[cC]$/.test(args[i]) ? 2 : 1 // git -c x=y, -C dir
      if (args[i]) k += ` ${args[i].slice(0, 40)}`
    }
    work.now.set(k, (work.now.get(k) ?? 0) + 1)
  } catch {} // counting never stops a command
}
const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
export const ownWork = (at = Date.now()) => (roll(at), { since: work.since, now: top(work.now), lastHour: top(work.last) })
