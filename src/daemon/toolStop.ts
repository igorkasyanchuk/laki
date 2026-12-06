// A Laki AI read tool's Stop (ai.ts runTool runs it under toolStop): the commands (run, core's: every execFile of the
// daemon's) and requests (outProxy.ts' fetch) it starts while it runs end with it, its own signal joined; one started
// after the Stop (a refresh it set off) runs as ever. Out of core's import cycle: outProxy reads it too
import { AsyncLocalStorage } from 'node:async_hooks'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

export const toolStop = new AsyncLocalStorage<AbortSignal>()
export const stopOf = (s?: AbortSignal | null) => (t => (s && t ? AbortSignal.any([s, t]) : (s ?? t)))((t => (t && !t.aborted ? t : undefined))(toolStop.getStore()))
const execP = promisify(execFile)
export const run = ((cmd: string, args?: readonly string[], o?: { signal?: AbortSignal }) => execP(cmd, args ?? [], { ...o, signal: stopOf(o?.signal) })) as unknown as typeof execP
