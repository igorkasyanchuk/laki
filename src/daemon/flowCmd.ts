// A workflow's commands (its run blocks and a parallel block's): the process, in the run's folder or on its SSH host, and
// its end. W115: each one under way is kept on its run (FlowRun.cmds), so after a restart (an update's too) the run knows
// what was cut: it runs again only when its block says so (retry:, after a restart: again) or you do (cutLook, asked by
// workflow.ts), never beside the old one still alive after a crash
import { type ChildProcess, spawn } from 'node:child_process'
import type { Workspace } from '../shared/types.ts'
import { type Block, blockName, type FlowRun } from '../shared/workflow.ts'
import { isolationEnv } from '../shared/isolation.ts'
import { lstartOf } from './botWork.ts'
import { plainEnv, projectConfig, shell, state, storageOf } from './core.ts'
import { clip } from './flowSchema.ts'
import { hostScript, live as hostLive, sshOpts } from './hosts.ts'
import { killGroup } from './resources.ts'
import { wsDir } from './sparse.ts'
import { save } from './stateSave.ts'

// its group: npm and what it started; an SSH host's command (onHost): its group there first, over the host's connection
// (TERM, then KILL 3 s later), then the ssh here (once that's said, or 5 s on)
const remote = new WeakMap<ChildProcess, { host: string; pgid: number }>()
export function kill(c: ChildProcess) {
  const h = remote.get(c)
  if (!h || !(h.pgid > 1)) return killGroup(c)
  remote.delete(c)
  const k = spawn('ssh', [...sshOpts(h.host), h.host, 'sh -s'], { stdio: ['pipe', 'ignore', 'ignore'] })
  const then = () => (clearTimeout(t), killGroup(c))
  const t = setTimeout(then, 5000)
  k.on('error', then).on('close', then)
  k.stdin!.on('error', () => {})
  k.stdin!.end(`kill -s TERM -- -${h.pgid} 2>/dev/null\n(sleep 3; kill -s KILL -- -${h.pgid} 2>/dev/null) </dev/null >/dev/null 2>&1 &\n`)
}
// a command's process in the run's folder, a group of its own: Laki's env and the project's, its values as env (shellFill)
export function spawnIn(r: FlowRun, ws: Workspace, cmd: string, vals: Record<string, string>) {
  if (ws.host) return onHost(r, ws, cmd, vals)
  const storage = storageOf(ws)
  return spawn(shell, ['-lc', cmd], { cwd: wsDir(ws), detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...plainEnv(), ...state.settings?.env, ...projectConfig(ws).env, PORT: String(ws.port), ...isolationEnv(ws.port, ws.project), LAKI_WORKSPACE: ws.id, LAKI_FLOW: r.id, ...(storage && { LAKI_STORAGE_FOLDER: storage }), ...vals, CI: '1' } })
}
// an SSH host's workspace: the command there, on the host's connection (hosts.ts sshOpts), as a script on its stdin
// (hostScript: its folder, then the project's env and the run's values exported, each quoted as data, never on a command
// line, then the command with its env references); not this Mac's env. Its first line says its process group there
// (PGID_LINE, out of its output): Stop ends that group (kill). ponytail: a command there that leaves its group (setsid,
// a daemon) runs on; a host without ps: Stop ends the ssh only
export const PGID_LINE = /(^|\n)__LAKI_PGID__(\d*)\n/
function onHost(r: FlowRun, ws: Workspace, cmd: string, vals: Record<string, string>) {
  if (!hostLive.has(ws.host!)) throw new Error(`${ws.host} isn't connected: open ${ws.name ?? ws.id} in Laki, then try again`)
  const child = spawn('ssh', [...sshOpts(ws.host!), ws.host!, 'sh -s'], { detached: true, stdio: ['pipe', 'pipe', 'pipe'] })
  child.stdin!.on('error', () => {}) // ssh gone early: its exit says why
  child.stdin!.end(hostScript(ws, { ...projectConfig(ws).env, LAKI_WORKSPACE: ws.id, LAKI_FLOW: r.id, ...vals, CI: '1' }, cmd, ["printf '__LAKI_PGID__%s\\n' \"$(ps -o pgid= -p $$ 2>/dev/null | tr -d ' ')\""]))
  const h = { host: ws.host!, pgid: 0 }
  remote.set(child, h)
  let head = ''
  const first = (d: Buffer) => {
    head += d.toString()
    const m = PGID_LINE.exec(head)
    if (m || head.length > 4096) child.stdout!.off('data', first), m && (h.pgid = Number(m[2]))
  }
  child.stdout!.on('data', first)
  return child
}

// ---------- W115: what a restart cut
export type CmdMark = NonNullable<FlowRun['cmds']>[string]
const lastOf = new Map<CmdMark, () => string>() // this daemon's own, and its last output line so far
let kept = false // Laki stops: what's cut stays on its run
// ponytail: a crash in the 80 ms before state.json is written leaves no mark: that command runs again unasked (saveNow here if it ever matters)
export function cmdBegan(r: FlowRun, b: Block, c: ChildProcess, cmd: string, host: string | undefined, last: () => string): CmdMark {
  const m: CmdMark = { at: Date.now(), cmd: clip(cmd, 200), ...(c.pid && { pid: c.pid }), ...(host && { host }) }
  ;(r.cmds ??= {})[b.id] = m
  lastOf.set(m, last)
  save()
  if (c.pid) void lstartOf(c.pid).then(l => l && r.cmds?.[b.id] === m && ((m.lstart = l), save()))
  return m
}
// it ended, or was stopped (no id: all of the run's); one of the daemon before, still alive: ended now. of: that command's
// own mark alone (its block may be at work again by the time a stopped one closes)
export function cmdOver(r: FlowRun, id?: string, of?: CmdMark) {
  if (kept || !r.cmds) return
  for (const [k, m] of Object.entries(r.cmds)) {
    if ((id !== undefined && k !== id) || (of && m !== of)) continue
    if (!lastOf.delete(m)) void cmdAlive(m).then(yes => (yes ? cmdEnd(m) : undefined))
    delete r.cmds[k]
  }
  if (!Object.keys(r.cmds).length) delete r.cmds
}
export function cmdsKeep(runs: FlowRun[]) {
  for (const r of runs)
    for (const m of Object.values(r.cmds ?? {})) if (lastOf.has(m)) (m.ms = Date.now() - m.at), (m.last = clip(lastOf.get(m)!(), 200) || undefined)
  kept = true
  save()
}
// the same process as then (its start time too: a pid is given again)
export const cmdAlive = async (m: CmdMark) => {
  if (!m.pid || !m.lstart) return false
  try {
    process.kill(m.pid, 0)
  } catch {
    return false
  }
  return (await lstartOf(m.pid)) === m.lstart
}
export async function cmdEnd(m: CmdMark) {
  killGroup({ pid: m.pid } as ChildProcess)
  for (let i = 0; i < 40 && (await cmdAlive(m)); i++) await new Promise(ok => setTimeout(ok, 200))
}
const span = (ms: number) => (ms < 60e3 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60e3)} min`)
export const CUT_DONE = 'It’s done, go on'
// a run back at its block after a restart: what to ask before its cut commands run again (ids: theirs; none: nothing), and
// a line for each that runs again by itself
export async function cutLook(r: FlowRun, b: Block, off = 0 /* as Laki went, when it was no tidy stop: its last tick */): Promise<{ said: string[]; ask?: { question: string; show?: string; options: string[]; cut: string[] } }> {
  const ran = (m: CmdMark) => (ms => (ms > 0 ? ` after ${span(ms)}` : ''))(m.ms ?? off - m.at)
  const its = b.kind === 'parallel' ? (b.children ?? []).filter(c => !r.par?.[b.id]?.[c.id]) : [b]
  const cut = await Promise.all(its.flatMap(c => (m => (c.kind === 'run' && m ? [cmdAlive(m).then(alive => ({ c, m, alive }))] : []))(r.cmds?.[c.id])))
  const again = (x: (typeof cut)[number]) => !x.alive && (!!x.c.retry || x.c.restart === 'again')
  const asks = cut.filter(x => !again(x))
  const said = cut.filter(again).map(x => `${blockName(x.c)}: cut off by the restart${ran(x.m)}, runs again (${x.c.retry ? 'retry:' : 'after a restart: again'})`)
  if (!asks.length) return { said }
  const alive = asks.some(x => x.alive)
  return {
    said,
    ask: {
      question: asks.map(x => (x.alive ? `${blockName(x.c)} still runs from before Laki restarted: ${x.m.cmd}` : `${blockName(x.c)} was cut off by a restart${ran(x.m)}${x.m.host ? ` (on ${x.m.host}, where it may still run)` : ''}: ${x.m.cmd}`)).join('\n') + (alive ? '\nWait for its end, or end it?' : '\nDid it finish?'),
      show: asks.flatMap(x => (x.m.last ? [`${asks.length > 1 ? `${blockName(x.c)}: ` : ''}${x.m.last}`] : [])).join('\n') || undefined,
      options: [alive ? 'End it and run again' : 'Run it again', CUT_DONE, 'Stop the run'],
      cut: asks.map(x => x.c.id),
    },
  }
}
