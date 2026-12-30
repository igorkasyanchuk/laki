// processes: each workspace's listening ports, memory and CPU by tab (Settings › Resources), process groups, and idle
// agents put to sleep. core.ts imports it, and its users import it directly.

import { type ChildProcess, spawn, type SpawnOptions } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, statfsSync } from 'node:fs'
import { stat, statfs } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { cpus, freemem, loadavg, totalmem } from 'node:os'
import { DISK_LOW, type DiskPart, wsShown, type DiskTidyWhat, type DiskUsage, type DiskWs, type Proc, type ProcUse, type Resources, canResume, HELPER_SLEEP_AFTER, LOW_SLEEP, MERGED_SLEEP, SLEEP_AFTER, type Tab, type Workspace } from '../shared/types.ts'
import { dir, inRig } from './dir.ts'
import { alertShow } from './alerts.ts'
import { archivedTidy, storageTrash } from './archive.ts'
import { agyChat } from './agentUsage.ts'
import { scanArtifacts } from './artifacts.ts'
import { progName } from './peer.ts'
import { wsPort } from '../shared/isolation.ts'
import { bgTell, boxEmpty, broadcast, changed, halfTyped, CLONE_DIRS, findTab, findWs, log, machine, modeNow, modeStart, ports, recHidden, prs, procs, projectConfig, queued, restoreNow, childEnv, shell, rt, rtOf, run, save, used, sandboxed, sessions, spawnTab, state, storageHas, tabStatus } from './core.ts'
import { syncBranches } from './pr.ts'
import { ranOf, scriptRan } from './scriptLogs.ts'
import { gitFacts } from './gitTidy.ts'
import { buildSweep } from './buildOut.ts'
import { Session } from './session.ts'
import { meterView } from './meters.ts'
import { BG_MS } from './stuck.ts'
import { widgetEvent } from './widgets.ts'
import type { turnsDrop, turnsKept } from './turns.ts'
import { safeOn } from './safe.ts'
import { wsDir } from './sparse.ts'

const KILL_AFTER = Number(process.env.LAKI_KILL_AFTER_MS) || 3000 // SIGKILL this long after a SIGTERM that's shrugged off (tests' shorter)
// what an agent runs without a shell between (its browser bridge, an MCP server, the browser that one drives), any
// browser and an Android emulator (its console, adb, gRPC and netsimd's ports: none is the workspace's server) listen
// for the agent, not as the workspace's servers: kept in procs (sleep sees them), left out of ports (the status bar's
// ↗, the menus). What it starts through its shell tool (a dev server) is the workspace's
const SHELLS = /^-?(?:ba|z|fi|da|k|tc|c)?sh$/
const THEIRS = /chrom|firefox|webkit|msedge|headless|^qemu-system|^netsimd$/i // browsers, an emulator
// a port of a tab brought back at start, in its first minute: noted, no port.open (it listened before the restart).
// ponytail: a minute; a server that takes longer to come back is new to extensions
export const restoredAt = new Map<string, number>()
const RESTORED_QUIET = 60_000
let portScanning = false
let portAgain = false
// F95: only the port Laki gave a workspace ($PORT, shared/isolation.ts wsPort) is looked for, and only while a tab of it
// runs: with none to look for neither lsof nor ps starts. ps, for whose process it is, only once something listens
export async function scanPorts() {
  if (portScanning) return void (portAgain = true)
  portScanning = true
  try {
    syncBranches()
    void scanArtifacts()
    if (safeOn()) return // safe mode: no port scan (safe.ts)
    const tabById = new Map(state.tabs.map(t => [t.id, t]))
    const wsById = new Map(state.workspaces.map(w => [w.id, w]))
    const root = new Map<number, string>()
    const rootTab = new Map<number, string>() // each pid's tab (the tree it's under)
    const agents: number[] = [] // agent tabs' pids
    const want = new Map<number, string>() // each $PORT looked for: its workspace
    for (const [id, s] of sessions) {
      const t = tabById.get(id)
      const w = t && wsById.get(t.workspace)
      const port = w && !w.host && !s.exited && wsPort(w, state.projects.find(p => p.id === w.project)) // a host's is forwarded here: ssh listens, no process of its
      if (port) want.set(port, w.id), root.set(s.pty.pid, w.id), rootTab.set(s.pty.pid, id), t.kind === 'agent' && agents.push(s.pty.pid)
    }
    const next = new Map<string, number[]>()
    const nextProcs = new Map<string, Record<number, Proc>>()
    const { out, slow } = want.size ? await lsof([`-iTCP:${[...want.keys()].join(',')}`, '-sTCP:LISTEN', '-Fpcn']) : { out: '', slow: false }
    if (slow) return // cut before it said all: the last scan stands, no server gone and back
    if (out.trim()) {
      const kids = new Map<number, number[]>()
      const comm = new Map<number, string>() // each one's program, by name
      const { stdout: ps } = await run('ps', ['-axo', 'pid=,ppid=,comm=']).catch(() => ({ stdout: '' }))
      for (const l of ps.split('\n')) {
        const m = /^\s*(\d+)\s+(\d+)\s*(.*)$/.exec(l)
        if (!m || !Number(m[1])) continue
        const pid = Number(m[1]), ppid = Number(m[2])
        ;(kids.get(ppid) ?? (kids.set(ppid, []), kids.get(ppid)!)).push(pid)
        comm.set(pid, basename(m[3].trim()))
      }
      const own = new Set<number>()
      const mine = (pid: number) => {
        own.add(pid)
        for (const k of kids.get(pid) ?? []) if (!own.has(k) && !SHELLS.test(comm.get(k) ?? '')) mine(k)
      }
      agents.forEach(mine)
      const owner = new Map<number, string>()
      const walk = (pid: number, ws: string, tab: string) => {
        owner.set(pid, ws)
        rootTab.set(pid, tab)
        for (const k of kids.get(pid) ?? []) if (!owner.has(k)) walk(k, ws, tab)
      }
      for (const [pid, ws] of root) walk(pid, ws, rootTab.get(pid)!)
      let pid = 0
      let cmd = ''
      for (const l of out.split('\n')) {
        if (l[0] === 'p') pid = Number(l.slice(1))
        else if (l[0] === 'c') cmd = await progName(pid, l.slice(1))
        else if (l[0] === 'n') {
          const port = Number(l.slice(l.lastIndexOf(':') + 1))
          const ws = owner.get(pid)
          if (!ws || want.get(port) !== ws) continue // another's port, or a stranger on it
          const inner = own.has(pid) || THEIRS.test(cmd)
          if (!inner) next.set(ws, [port])
          nextProcs.set(ws, { [port]: { pid, cmd, ...(inner && { own: true }) } })
        }
      }
    }
    // a port newly listening in a workspace
    for (const [w, list] of next)
      for (const port of list)
        if (!ports.get(w)?.includes(port)) {
          const p = nextProcs.get(w)?.[port]
          const tab = p && rootTab.get(p.pid)
          if (tab && Date.now() - (restoredAt.get(tab) ?? 0) < RESTORED_QUIET) continue
          const x = state.workspaces.find(v => v.id === w)
          const name = x && (projectConfig(x).ports as Record<string, unknown> | undefined)?.[port]
          widgetEvent('port.open', { port, pid: p?.pid, command: p?.cmd, ...(typeof name === 'string' && { name }) }, w)
        }
    if (JSON.stringify([...next, ...nextProcs]) !== JSON.stringify([...ports, ...procs])) {
      ports.clear()
      procs.clear()
      for (const [k, v] of next) ports.set(k, v)
      for (const [k, v] of nextProcs) procs.set(k, v)
      changed()
    }
  } finally {
    portScanning = false
    if (portAgain) (portAgain = false), void scanPorts()
  }
}

// the status bar's ✕ on a port: what listens there, found by the last scan in the workspace's own processes and yours
// (uid), gets SIGTERM, then SIGKILL 3 s later if it's still there; the ports are scanned again after each
// p: who listens there, found just now (portBusy.ts); none: the last scan's
export async function portKill(o: { ws: string; port: number }, p: Proc | undefined = procs.get(findWs(o.ws).id)?.[Number(o.port)]) {
  const ws = findWs(o.ws)
  if (!p) throw new Error(`nothing of ${ws.id}'s listens on :${o.port}`)
  // its owner and start time: the SIGKILL goes only to the same process, not one that took its pid since
  const who = () => run('ps', ['-o', 'uid=,lstart=', '-p', String(p.pid)]).then(r => r.stdout.trim(), () => '')
  // and that it still listens there: the scan is up to 5 s old, and a pid may be another process's by now
  const listens = run('lsof', ['-nP', '-a', '-p', String(p.pid), `-iTCP:${Number(o.port)}`, '-sTCP:LISTEN', '-t']).then(r => !!r.stdout.trim(), () => false)
  const [was, still] = await Promise.all([who(), listens])
  if (!still) {
    void scanPorts()
    throw new Error(`${p.cmd} (pid ${p.pid}) no longer listens on :${o.port}`)
  }
  if (was.split(/\s+/)[0] !== String(process.getuid?.())) throw new Error(`${p.cmd} (pid ${p.pid}) isn't yours to stop`)
  try {
    process.kill(p.pid, 'SIGTERM')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ESRCH') throw e // ESRCH: it ended on its own, as asked
  }
  setTimeout(() => void scanPorts(), 500)
  setTimeout(async () => {
    if ((await who()) === was) {
      try {
        process.kill(p.pid, 'SIGKILL')
        log(`port ${o.port}: ${p.cmd} (pid ${p.pid}) outlived SIGTERM, killed`)
      } catch {}
    }
    void scanPorts()
  }, KILL_AFTER)
  return p
}

// ---------- resources (Settings): memory and CPU by process; idle agents put to sleep

type PsRow = ProcUse & { ppid: number }
// every process, from one ps (%cpu may have the locale's decimal comma)
async function psAll(): Promise<PsRow[]> {
  const { stdout } = await run('ps', ['-axo', 'pid=,ppid=,rss=,%cpu=,command='], { maxBuffer: 64 << 20 }).catch(() => ({ stdout: '' }))
  return stdout.split('\n').flatMap(l => {
    const m = l.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+([\d.,]+)\s+(.*)$/)
    return m ? [{ pid: +m[1], ppid: +m[2], rss: +m[3], cpu: Number(m[4].replace(',', '.')) || 0, cmd: m[5].slice(0, 300) }] : []
  })
}
// a process and everything under it, the process first
function trees(rows: PsRow[]) {
  const kids = new Map<number, PsRow[]>()
  for (const r of rows) kids.get(r.ppid)?.push(r) ?? kids.set(r.ppid, [r])
  return (pid: number) => {
    const out = new Set<PsRow>()
    const walk = (r?: PsRow) => {
      if (!r || out.has(r)) return
      out.add(r)
      for (const k of kids.get(r.pid) ?? []) walk(k)
    }
    walk(rows.find(r => r.pid === pid))
    return [...out]
  }
}
const use = ({ pid, rss, cpu, cmd }: PsRow): ProcUse => ({ pid, rss, cpu, cmd })
const sum = (ps: PsRow[], k: 'rss' | 'cpu') => Math.round(ps.reduce((n, p) => n + p[k], 0) * 10) / 10

// a command in a process group of its own (detached), so a timeout or a Stop ends what it started too (python3 fetch.py,
// npm run…, a sleep holding its stdout): SIGTERM to the group, SIGKILL 3 s later if it's still there
export function killGroup(c: ChildProcess) {
  try {
    process.kill(-c.pid!, 'SIGTERM')
    setTimeout(() => {
      try {
        process.kill(-c.pid!, 'SIGKILL')
      } catch {}
    }, KILL_AFTER).unref()
  } catch {}
}
// a server kept running in a group of its own (an MCP server's command: often a wrapper, npx or sh -c, its child deaf to
// stdin's end): ended with killGroup; what its wrapper leaves behind as it ends, and what still runs as this process
// exits, goes too
const groups = new Set<ChildProcess>()
export function spawnGroup(cmd: string, args: string[], o: SpawnOptions): ChildProcess {
  const c = spawn(cmd, args, { ...o, detached: true })
  if (!c.pid) return c // not started: its 'error' says why
  groups.add(c)
  return c.once('exit', () => (killGroup(c), setTimeout(() => groups.delete(c), KILL_AFTER + 100).unref()))
}
// each one told to stop (killGroup), ended: what a shutdown waits for (main.ts), so a server closes its browser or its file first
export const groupsEnd = () => [...groups].filter(c => c.exitCode === null && c.signalCode === null).map(c => new Promise<void>(r => c.once('exit', () => r())))
process.once('exit', () => {
  for (const c of groups)
    try {
      process.kill(-c.pid!, 'SIGKILL')
    } catch {} // ended already
})
// execFile's shape (its callback's error has code, the exit code or an errno, and killed) for a command run as a group:
// its timeout and signal end the group; stdin is ended with what's given; past maxBuffer it's stopped
export type GroupError = Error & { code?: number | string; killed?: boolean }
export function execGroup(cmd: string, args: string[], o: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number; maxBuffer?: number; signal?: AbortSignal; stdin?: string }, cb: (e: GroupError | null, stdout: string, stderr: string) => void): ChildProcess {
  const p = spawn(cmd, args, { cwd: o.cwd, env: o.env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] })
  const out: Buffer[] = []
  const err: Buffer[] = []
  let size = 0
  let killed = false
  let over = false
  let done = false
  const stop = () => {
    if (killed) return
    killed = true
    killGroup(p)
    setTimeout(() => (p.stdout?.destroy(), p.stderr?.destroy()), 5000).unref() // one that left the group keeps the pipe: close anyway
  }
  const take = (l: Buffer[]) => (b: Buffer) => {
    size += b.length
    if (size > (o.maxBuffer ?? 1 << 20)) return (over = true), stop()
    l.push(b)
  }
  p.stdout!.on('data', take(out))
  p.stderr!.on('data', take(err))
  const timer = o.timeout ? setTimeout(stop, o.timeout) : undefined
  o.signal?.addEventListener('abort', stop, { once: true })
  if (o.signal?.aborted) stop()
  const end = (e: GroupError | null) => {
    if (done) return
    done = true
    clearTimeout(timer)
    o.signal?.removeEventListener('abort', stop)
    cb(e, Buffer.concat(out).toString(), Buffer.concat(err).toString())
  }
  p.on('error', e => !p.pid && end(Object.assign(e, { killed }))) // never started (ENOENT)
  p.on('close', code => end(code === 0 && !killed ? null : Object.assign(new Error(over ? 'maxBuffer exceeded' : `Command failed: ${cmd} ${args.join(' ')}`), { code: code ?? undefined, killed })))
  p.stdin!.on('error', () => {}) // one that never reads it
  p.stdin!.end(o.stdin ?? '')
  return p
}

// what this daemon runs besides tabs, by pid, for Resources: Laki AI's agent, a tunnel, remote access, an SSH host's
// connection, a widget's fetch; stop: main.ts' resourceStop key. Dropped as it exits
const owned = new Map<number, { name: string; stop?: string }>()
// K1: a process that isn't a ChildProcess (an extension's terminal, node-pty's): by its pid, the remover back
export const ownPid = (pid: number, name: string, stop?: string) => (owned.set(pid, { name, ...(stop && { stop }) }), () => void owned.delete(pid))
export function own(c: ChildProcess, name: string, stop?: string) {
  const pid = c.pid
  if (!pid) return
  owned.set(pid, { name, ...(stop && { stop }) })
  c.once('exit', () => owned.delete(pid))
}

// macOS counts everything Laki starts as Laki's: each tab's agent, its MCP servers, its dev servers. Laki's own are the
// app bundle's processes (main, windows, GPU, network…; none in dev, on plain node), this daemon and the short commands
// it runs (git, gh, lsof: in app, as their names); what own named is others, a row each.
// ponytail: a process that left its tab's tree (a double fork) shows nowhere, nor main's own short helpers (screencapture,
// afplay), nor, for a refresh, a closed tab's still exiting
export async function resources(): Promise<Resources> {
  const rows = await psAll()
  const tree = trees(rows)
  const tabs = [...sessions].flatMap(([tab, s]) => {
    if (s.exited || !state.tabs.some(t => t.id === tab)) return []
    const ps = tree(s.pty.pid)
    return [{ tab, rss: sum(ps, 'rss'), cpu: sum(ps, 'cpu'), procs: ps.map(use) }]
  })
  const mine = new Set([process.pid, ...tabs.flatMap(t => t.procs.map(p => p.pid))])
  const others: NonNullable<Resources['others']> = []
  const rest: PsRow[] = []
  for (const k of rows.filter(r => r.ppid === process.pid && !mine.has(r.pid) && !r.cmd.startsWith('ps -axo '))) {
    const ps = tree(k.pid)
    const o = owned.get(k.pid)
    if (o) others.push({ ...o, rss: sum(ps, 'rss'), cpu: sum(ps, 'cpu'), procs: ps.map(use) })
    else rest.push(...ps)
  }
  for (const o of others) for (const p of o.procs) mine.add(p.pid)
  for (const r of rest) mine.add(r.pid)
  const bundle = process.execPath.match(/^(.*?\.app)\//)?.[1]
  const kind = (cmd: string) => cmd.match(/--utility-sub-type=(\w+)/)?.[1] ?? cmd.match(/--type=([\w-]+)/)?.[1] ?? 'main'
  const app = [
    ...(bundle ? rows.filter(r => r.cmd.startsWith(`${bundle}/`) && !mine.has(r.pid)).map(r => ({ ...use(r), kind: kind(r.cmd) })) : []),
    ...rest.map(r => ({ ...use(r), kind: basename(r.cmd.split(' ')[0]) })), // a moment's git or gh: Laki's own work
  ]
  const me = rows.find(r => r.pid === process.pid)
  const mem = process.memoryUsage()
  const kb = (b: number) => Math.round(b / 1024)
  // A355: the Mac's busiest processes, by CPU and by memory: each one's name alone, never its arguments (a key may be in them)
  const most = (k: 'cpu' | 'rss') => [...rows].sort((a, b) => b[k] - a[k]).slice(0, 10)
  const nameOf = (cmd: string) => /\/([^/]+)\.app\//.exec(cmd)?.[1] ?? basename(cmd.split(' ')[0])
  const top = [...new Set([...most('cpu'), ...most('rss')])].map(r => ({ pid: r.pid, name: nameOf(r.cmd), cpu: r.cpu, rss: r.rss }))
  return { liveMax: liveMax(), top, app, daemon: { ...(me ? use(me) : { pid: process.pid, rss: kb(mem.rss), cpu: 0, cmd: process.argv.join(' ') }), heap: kb(mem.heapUsed) }, tabs, others }
}

// An idle agent nobody looks at (claude, codex, grok, opencode, pi, cursor, agy, an ACP one: resumable), quiet for settings.sleepAfter minutes, is put to sleep: its process ends
// (it frees what it holds, and a long one grows), its screen stays, and a look (attach), a key or a message resumes
// its chat (wake). Not one with a queue or a usage limit, without a chat to resume, on an SSH host, in a workspace
// whose PR feedback goes to it (autoFix…), nor one with a port listening under it (a dev server it started).
// ponytail: in memory; a daemon restart resumes every tab in turn, but those unused for sleepAfter (core.ts restoreAll)
export const asleep = new Set<string>()
export const isLive = (t: Tab) => asleep.has(t.id) || !!(sessions.get(t.id) && !sessions.get(t.id)!.exited)
// a chat its next start resumes (core's agentCmd): by its id, or agy as its workspace's only agy tab (-c: its folder's
// latest) before it said its id
const resumable = (t: Tab) => canResume(t, state.tabs)
// why a tab can't sleep even when asked: a chat it can resume, here, idle with nothing waiting for it
// A18: reuse or reap. An agent's helpers (tabs it opened in its workspace: parentTab): --reuse sends a new task to one
// that fits (an agent's: one of its own helpers you never touched; yours: an agent tab there) (its profile; its name, or one starting with it, when given; its model, when given) and is idle or asleep,
// woken, instead of a new tab; past HELPERS idle ones of a parent, the oldest unused that you never touched sleeps
// (one that can't resume is left be). Only the user's tabs are never theirs: userTouched (core's touched)
export const HELPERS = 3
export const helpersOf = (parent: string) => state.tabs.filter(t => t.parentTab === parent)
// A41: bot: its own only (Tab.byBot), never yours nor another bot's, nor one you promoted
// S84: a mode asked for (perm; '': the agent's own) is the one it's in now, asleep the one it wakes in; not known now: it
// doesn't fit. So with the sandbox. Not asked for: any, as its model
const actsAs = (t: Tab, o: { perm?: string; sandbox?: boolean }) =>
  (o.perm === undefined || (asleep.has(t.id) ? modeStart(t) ?? 'default' : rt.get(t.id)?.modeUnknown ? 'unknown' : modeNow(t) ?? 'default') === (o.perm || 'default')) && (o.sandbox === undefined || sandboxed(t) === o.sandbox)
export function helperFit(ws: string, o: { preset: string; name?: string; model?: string; effort?: string; perm?: string; sandbox?: boolean; parent?: string; bot?: string }) {
  const name = o.name?.trim().toLowerCase()
  return state.tabs.find(t => t.workspace === ws && t.kind === 'agent' && t.preset === o.preset && (!o.parent || (t.parentTab === o.parent && !t.userTouched)) && (!o.bot || helperOf(t, o.bot)) && (!name || (t.name.toLowerCase().startsWith(name) && !/[\p{L}\p{N}]/u.test(t.name[name.length] ?? ''))) && (!o.model || t.model === o.model) && (!o.effort || t.effort === o.effort) /* A82 */ && actsAs(t, o) && isLive(t) && tabStatus(t.id) === 'idle' && !t.riskHeld && !t.queue?.length && !rt.get(t.id)?.limit)
}
const helperOf = (t: Tab, bot: string) => t.byBot === bot && t.helper !== false && !t.userTouched
// A41: one of its own a bot may close unasked: its work done and told, nothing of yours in it (a draft, a queue, a held
// turn), no command of its chat's still at work, no other bot waiting on it
export const helperSpare = (t: Tab, bot: string) => helperOf(t, bot) && tabStatus(t.id) === 'idle' && !t.riskHeld && !t.wakeOn && !t.queue?.length && !t.draft?.trim() && !t.follows?.some(f => f.bot !== bot || f.state !== 'told') && !meterView(t).background?.now.length
const oldest = (l: Tab[]) => l.sort((a, b) => (a.usedAt ?? 0) - (b.usedAt ?? 0)) // the longest unused first: a parent's helpers past HELPERS, the Mac's past liveMax
export function helperTidy(parent: string, now = Date.now()) {
  const idle = helpersOf(parent).filter(t => !t.userTouched && !asleep.has(t.id) && tabStatus(t.id) === 'idle' && !t.queue?.length && !cantSleep(t) && !stillNeeded(t, now) && !typedLeft(t))
  for (const t of oldest(idle).slice(0, Math.max(0, idle.length - HELPERS))) {
    const s = sessions.get(t.id)
    if (s && !s.exited) toSleep(t, s), log(`helper ${t.id} of ${parent} asleep: more than ${HELPERS} idle (${Math.round((now - (t.usedAt ?? now)) / 60000)} min unused)`)
  }
}
// U131: what ending a tab's process would cut short, in words, for every tab from one ps: a command its chat left running in
// the background, or a port something of its own tree listens on (a dev server it started)
const bgCommand = (t: Tab) => !!meterView(t).background?.now.length
// F95: the scan looks for $PORT alone, so what these tabs' own processes listen on (any port) is asked for here, as one is
// about to lose its process, never on a timer: a port each, or UNSURE when lsof was too slow to say (the tab stays)
const UNSURE = 'a port'
// servers: not what an agent runs for itself (no shell between, as the scan's own: an MCP server, OpenCode's own port)
async function listening(tabs: Tab[], servers = false): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const live = tabs.flatMap(t => (s => (s && !s.exited ? [{ id: t.id, pid: s.pty.pid, agent: t.kind === 'agent' }] : []))(sessions.get(t.id)))
  if (!live.length) return out
  const tree = trees(await psAll())
  const tabOf = new Map(live.flatMap(x => {
    const rows = tree(x.pid) // a parent before its own
    const own = new Set([x.pid])
    for (const r of rows) if (own.has(r.ppid) && !SHELLS.test(basename(r.cmd.split(' ')[0]))) own.add(r.pid)
    return [x.pid, ...rows.map(r => r.pid)].filter(pid => !(servers && x.agent && own.has(pid))).map(pid => [pid, x.id] as const)
  }))
  if (!tabOf.size) return out
  const r = await lsof(['-p', [...tabOf.keys()].join(','), '-iTCP', '-sTCP:LISTEN', '-Fpn'])
  if (r.slow) for (const x of live) out.set(x.id, UNSURE)
  let id: string | undefined
  for (const l of r.out.split('\n')) {
    if (l[0] === 'p') id = tabOf.get(Number(l.slice(1)))
    else if (l[0] === 'n' && id && (!out.has(id) || out.get(id) === UNSURE)) out.set(id, l.slice(l.lastIndexOf(':') + 1))
  }
  return out
}
// one that finds nothing exits 1, with what it found before; none on this machine: nothing (as ever). slow: cut at 10 s
const lsof = (args: string[]) => run('lsof', ['-nP', '-a', ...args], { timeout: 10_000 }).then(r => ({ out: r.stdout, slow: false }), e => ({ out: String(e.stdout ?? ''), slow: !!e.killed }))
export async function behind(tabs: Tab[]): Promise<(t: Tab) => string | undefined> {
  const ports = await listening(tabs)
  return t => (bgCommand(t) ? 'a background command runs' : (p => p && `it listens on ${p === UNSURE ? p : `port ${p}`}`)(ports.get(t.id)))
}
// a server of the workspace's on any port, now: before Laki removes or empties it by itself (pr.ts, buildOut.ts)
export const servesNow = async (ws: string) => (await listening(state.tabs.filter(t => t.workspace === ws), true)).size > 0
// R59: asleep it would lose something: a bot hasn't read its result yet (botFollow.ts; a day at most), or its chat left a
// command running in the background, which its process' end kills (BG_MS at most: a watcher never ends)
function stillNeeded(t: Tab, now: number) {
  if (t.follows?.some(f => now - f.at < 86_400_000 && state.bots?.some(b => b.id === f.bot && !b.off))) return true
  const r = rt.get(t.id)
  return now - (r?.endAt ?? r?.idleAt ?? now) < BG_MS && bgCommand(t)
}
function cantSleep(t: Tab) {
  const r = rt.get(t.id)
  if (!resumable(t)) return `${t.name} can't resume a chat: Claude Code, Codex, Grok, OpenCode, Pi, Antigravity and an ACP agent that loads its chats (Cursor) can, once they have one` // acp: resumeId only when it loads (acp.ts)
  if (state.workspaces.find(w => w.id === t.workspace)?.host) return `${t.name} runs on an SSH host: its memory is there`
  if (r?.status !== 'idle' || r.limit || t.queue?.length) return `${t.name} is busy: it can sleep once its turn ends${r?.limit ? ' and its usage limit resets' : ''}`
}
// words typed in its box and not sent, gone with its process: known by your keys there (halfTyped; an adopted terminal's
// by its screen), unless its box is seen empty again
const typedLeft = (t: Tab) => !!halfTyped(t.id) && !boxEmpty(sessions.get(t.id)?.litText(16) ?? '')
// quiet: idle since (view sets idleAt) and since anyone last looked at it, not since it last printed: a TUI may redraw
// while it waits (a status line)
const quiet = (t: Tab, now: number) => now - Math.max(rt.get(t.id)?.idleAt ?? now, sessions.get(t.id)?.lookedAt ?? now)
// nothing of it lost and nobody at it, however long it's been quiet
function spare(t: Tab, now: number) {
  const s = sessions.get(t.id)
  const ws = state.workspaces.find(w => w.id === t.workspace)
  return !!(s && !s.exited && !asleep.has(t.id) && !s.attachedClients().length && !cantSleep(t) && !stillNeeded(t, now) && !typedLeft(t) && ws && !ws.archived && !ws.autoFix && !ws.autoReview && !ws.autoMerge)
}
// F277: sooner than its time: for memory (sleepSoon, liveMax, a critical spell) or Sleep all idle: never while a command
// of its chat runs in the background, however long, nor with a draft in the Reader's box
const spareSoon = (t: Tab, now: number) => spare(t, now) && !bgCommand(t) && !t.draft?.trim()
const low = () => state.settings?.lowMemory === true
export const sleepMins = () => (all => (low() ? Math.min(all || LOW_SLEEP, LOW_SLEEP) : all))(Number(state.settings?.sleepAfter ?? SLEEP_AFTER) || 0) // 0: never; restoreAll's too
// Low memory mode's agents up at once: 8 on a Mac of up to 16 GB, one more for each 2 GB past it
export const liveMax = () => Number(process.env.LAKI_LIVE_MAX) || Math.max(8, Math.round(totalmem() / 2 ** 31))
let pressing = false
const PRESS_MS = Number(process.env.LAKI_PRESS_MS) || 4000 // one ended at a critical level: its memory back before the next look at it
function sleepy(t: Tab, now: number) {
  if (!spare(t, now)) return false
  const all = Number(state.settings?.sleepAfter ?? SLEEP_AFTER) || 0 // 0: never
  const help = Number(state.settings?.helperSleepAfter ?? HELPER_SLEEP_AFTER) || 0 // 0: as the others
  const ws = state.workspaces.find(w => w.id === t.workspace)
  const pr = ws && prs.get(ws.id)
  const merged = pr?.state === 'MERGED' && Date.parse(pr.mergedAt ?? '') >= ws!.created // A198: its work is in: sooner too
  const min = all && Math.min(all, t.helper && !t.userTouched && help > 0 ? help : all, merged ? MERGED_SLEEP : all) // U20: a helper you never touched: sooner
  if (min > 0 && quiet(t, now) > min * 60_000) return true
  const soon = low() ? (merged ? 0 : LOW_SLEEP) : all && memLevel() ? LOW_SLEEP : undefined // macOS says memory is short: 10 minutes, unless you said Never
  return soon !== undefined && quiet(t, now) > soon * 60_000 && spareSoon(t, now)
}
export async function sleepTick(now = Date.now()) {
  suspendSync() // a restart's tab started by a look (restoreNow): its workspace resumed here
  const due = state.tabs.filter(t => sleepy(t, now))
  // F277: idle a minute or more, the longest unused first: those past liveMax (Low memory mode), or any at a critical level
  const up = low() ? state.tabs.filter(t => t.kind === 'agent' && !asleep.has(t.id) && sessions.get(t.id)?.exited === false).length : 0
  const crit = () => memLevel() > 1 && !!sleepMins() && !pressing
  const more = up - due.length > liveMax() || crit() ? oldest(state.tabs.filter(t => !due.includes(t) && quiet(t, now) > 60_000 && spareSoon(t, now))) : []
  if (!due.length && !more.length) return []
  const ports = await listening([...due, ...more])
  const slept: string[] = []
  const end = (t: Tab, still: (t: Tab, now: number) => boolean) => {
    if (!state.tabs.includes(t) || ports.has(t.id) || !still(t, now)) return false // again: a look or a turn may have come during lsof
    toSleep(t, sessions.get(t.id)!)
    return slept.push(t.id)
  }
  for (const t of due) end(t, sleepy)
  for (const t of more)
    if (low() && up - slept.length > liveMax()) end(t, spareSoon)
    else if (!crit()) break
    else if (end(t, spareSoon)) {
      changed(), (pressing = true) // the next minute's tick leaves the rest to this one
      await new Promise(r => setTimeout(r, PRESS_MS)).then(() => loadTick()).finally(() => (pressing = false))
    }
  if (slept.length) log(`asleep: ${slept.join(', ')}`), changed()
  return slept
}
// Sleep all idle (Resources, the Memory pill): every one nothing of is lost, however short its idle; kept: the idle ones that stay
export async function sleepIdle() {
  const now = Date.now()
  const idle = state.tabs.filter(t => t.kind === 'agent' && !asleep.has(t.id) && sessions.get(t.id)?.exited === false && tabStatus(t.id) === 'idle')
  const go = idle.filter(t => spareSoon(t, now))
  const ports = go.length ? await listening(go) : new Map<string, string>()
  const slept = go.filter(t => state.tabs.includes(t) && !ports.has(t.id) && spareSoon(t, now) && (toSleep(t, sessions.get(t.id)!), true)).map(t => t.id)
  if (slept.length) log(`asleep, all idle: ${slept.join(', ')}`), changed()
  return { slept, kept: idle.length - slept.length }
}
function toSleep(t: Tab, s: Session) {
  const id = t.id
  // agy before it printed its id: its folder's latest now (another agy tab opened before it wakes would make -c a guess)
  if (t.preset === 'gemini' && !t.resumeId) (c => c && ((t.resumeId = c), save()))(agyChat((w => (w ? wsDir(w) : ''))(state.workspaces.find(w => w.id === t.workspace))))
  asleep.add(id)
  s.end('\r\n\x1b[90m[asleep: ended to free memory · look at it, type or send it a message to resume it]\x1b[0m\r\n')
  suspendSync()
}

// #7: a worktree workspace's Suspend or Resume script (suspendSync), as teardown's: in its folder with its env,
// two minutes at most, a failure told and its output kept (scriptRan)
// its exit code (null: past its two minutes, or killed), none when nothing ran
export async function wsScript(ws: Workspace, kind: 'suspend' | 'resume'): Promise<number | null | undefined> {
  const cmd = projectConfig(ws)[kind]
  if (!cmd || ws.kind !== 'worktree' || ws.forkHeld /* S111 */ || !existsSync(ws.path)) return
  const none: Tab = { id: '', workspace: ws.id, name: '', kind: 'shell' }
  const at = Date.now()
  const ran = (code: number | null, text: string) => (scriptRan(ws, kind, cmd, at, code, text), code)
  return run(shell, ['-lc', cmd], { cwd: wsDir(ws), env: childEnv(ws, none), timeout: 120000 }).then(r => ran(0, ranOf(r)), e => ran(typeof e.code === 'number' ? e.code : null, ranOf(e)))
}
// #7: a project's Suspend script (docker compose stop) runs once every agent of a worktree workspace is asleep, its
// Resume as one is up again; one at a time per workspace, so a quick sleep then wake waits for the suspend.
// ws.suspended is saved: after a restart only those resume. Not on SSH hosts or codespaces.
// A woken agent waits for Resume (wake, waking): its services (Docker, Postgres) are up before it runs a command
const wsQ = new Map<string, Promise<unknown>>()
// the workspace's Suspend or Resume under way, both if one waits for the other: settled once they're done (a failed or
// timed-out script too: wsScript logs it), at once with none
export const awaitResume = (wsId: string): Promise<void> => (wsQ.get(wsId) ?? Promise.resolve()).then(() => {}, () => {})
// the last Resume that failed or timed out, by workspace: a woken tab says so as its agent starts all the same
const resumeFail = new Map<string, string>()
const queue = (ws: Workspace, kind: 'suspend' | 'resume') => {
  const q = (wsQ.get(ws.id) ?? Promise.resolve())
    .then(() => wsScript(ws, kind))
    .then(code => void (kind === 'resume' && (code === 0 || code === undefined ? resumeFail.delete(ws.id) : resumeFail.set(ws.id, code === null ? 'it took over two minutes' : `exit ${code}`))))
    .catch(e => log(`${kind} ${ws.id}: ${(e as Error).message}`))
  wsQ.set(ws.id, q)
  void q.then(() => wsQ.get(ws.id) === q && wsQ.delete(ws.id))
}
// a new agent tab in a suspended workspace (main.ts tabNew): its Resume first, as a woken one's; what went wrong, if it did
// (counted up meanwhile: suspendSync queues no Suspend behind it while the tab isn't made yet)
export async function resumeFirst(ws: Workspace) {
  if (ws.kind !== 'worktree' || ws.host || !ws.suspended || !projectConfig(ws).resume) return
  ws.suspended = undefined
  save()
  resuming.add(ws.id)
  try {
    queue(ws, 'resume')
    await awaitResume(ws.id)
    return resumeFail.get(ws.id)
  } finally {
    resuming.delete(ws.id)
  }
}
const resuming = new Set<string>() // workspaces whose new agent tab waits for their Resume (resumeFirst)
const waking = new Set<string>() // woken tabs waiting for their workspace's Resume: up already, as suspendSync counts
export function suspendSync() {
  for (const ws of state.workspaces) {
    if (ws.kind !== 'worktree' || ws.host || ws.codespace !== undefined || ws.archived) continue
    const agents = state.tabs.filter(t => t.workspace === ws.id && t.kind === 'agent')
    const live = resuming.has(ws.id) || agents.some(t => waking.has(t.id) || (!asleep.has(t.id) && (s => !!s && !s.exited)(sessions.get(t.id))))
    const kind = !ws.suspended && !live && agents.some(t => asleep.has(t.id)) ? 'suspend' : ws.suspended && live ? 'resume' : undefined
    if (!kind || (kind === 'suspend' && !projectConfig(ws).suspend)) continue
    ws.suspended = kind === 'suspend' || undefined
    save()
    queue(ws, kind)
  }
}

// Resources' Sleep: now, looked at or not (a dev server it started goes with it: your call)
export function sleepNow(id: string) {
  const t = findTab(id)
  const s = sessions.get(t.id)
  if (!s || s.exited || asleep.has(t.id)) return false
  const why = cantSleep(t)
  if (why) throw new Error(why)
  toSleep(t, s)
  changed()
  return true
}

// an agent put to sleep resumes its chat; it counts as running until its screen goes quiet (sweepRunning), which
// then delivers what was sent meanwhile. Its unread ● stays
export function wake(id: string) {
  const tab = state.tabs.find(t => t.id === id)
  // no session: a restart's, not started yet (core's queue: a shell's key or message goes straight in), else the
  // daemon dropped it (shutdown)
  if (!tab || !asleep.has(id) || !(sessions.has(id) || queued.has(id))) return false
  if (waking.has(id)) return true // its workspace's Resume still runs: it starts after
  const done = rtOf(id).done
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  // #7: a suspended workspace's Resume first (suspendSync queues it as this tab counts up), its output and code in the
  // log; failed or past its two minutes, the agent starts all the same. ponytail: no skip but waiting it out
  if (!queued.has(id) && ws?.suspended && projectConfig(ws).resume) {
    waking.add(id)
    suspendSync()
    sessions.get(id)?.output('\x1b[90m[waking services…: its workspace\'s Resume script runs first]\x1b[0m\r\n')
    void awaitResume(ws.id).then(() => {
      waking.delete(id)
      const fail = resumeFail.get(ws.id)
      // running until its screen goes quiet, as below: spawnTab's idle would leave what was sent meanwhile in the queue
      if (asleep.has(id) && sessions.has(id) && state.tabs.includes(tab)) bgTell(tab, spawnTab(tab, { resume: true }), 'sleep'), Object.assign(rtOf(id), { status: 'running', done })
      // on the new session's screen (spawnTab's: the old one's went with it)
      if (fail) sessions.get(id)?.output(`\x1b[33m[its Resume script failed (${fail}): the agent starts anyway; Settings › General › Setup & teardown has its output]\x1b[0m\r\n`)
      suspendSync()
      changed()
    })
  } else if (!queued.has(id)) bgTell(tab, spawnTab(tab, { resume: true }), 'sleep') // its background commands ended with it
  else if (!restoreNow(id)) return false
  Object.assign(rtOf(id), { status: 'running', done })
  used(tab) // looked at, typed in, sent to: back at once after the next restart
  suspendSync()
  changed()
  return true
}

// ---------- Settings › Resources › Disk (diskUsage, laki doctor --disk): what each workspace takes on disk, by project.
// du -sk under nice, one path at a time and two at most at once, each 2 minutes at most: a workspace's worktree, the
// dependency folders in it (CLONE_DIRS, and .laki.json's clone; shared: cloned by Laki, whose APFS clones du counts whole),
// its storage folder; git's own count of what only its kept turns and an archive's saved files hold (rev-list
// --disk-usage, git 2.38 on; older: not said). A path gone meanwhile is left out. Kept 10 minutes, measured only when asked.
// diskTidy: three ways to make room, each in Laki's own data or worktrees it made, each said first (dry) and then done
const DISK_KEEP = 10 * 60_000
let disk: { at: number; data: DiskUsage } | undefined
let diskNow: Promise<DiskUsage> | undefined
// two of du's and git's walks at once: a slot handed straight to the next waiting one, so a new call can't slip in
const slots = { n: 0, q: [] as (() => void)[] }
async function limited<T>(f: () => Promise<T>): Promise<T> {
  if (slots.n >= 2) await new Promise<void>(r => slots.q.push(r))
  else slots.n++
  try {
    return await f()
  } finally {
    const next = slots.q.shift()
    if (next) next()
    else slots.n--
  }
}
export async function du(path: string): Promise<number | undefined> {
  if (!existsSync(path)) return
  return limited(async () => {
    try {
      const r = await run('nice', ['-n', '10', 'du', '-sk', path], { timeout: 120_000 })
      const kb = Number(r.stdout.split(/\s/)[0])
      return Number.isFinite(kb) ? kb * 1024 : undefined
    } catch {
      return // gone meanwhile, unreadable, too slow
    }
  })
}
const gitUse = (repo: string, ...refs: string[]) =>
  limited(() =>
    run('git', ['-C', repo, 'rev-list', '--objects', '--disk-usage', ...refs, '--not', '--branches', '--tags', '--remotes'], { timeout: 120_000 }).then(
      r => (n => (Number.isFinite(n) && n > 0 ? n : undefined))(Number(r.stdout.trim())),
      () => undefined,
    ),
  )
// turns.ts' kept turns, set by main.ts as it loads: imported here, turns.ts would load inside core's import cycle (it reads
// core's as it loads); a dynamic import() splits core into a chunk of its own in the build, where its import.meta.url
// paths (cliPath) are wrong and the packaged daemon dies as it starts (test/load-order.test.ts)
export const turnsOf: { kept?: typeof turnsKept; drop?: typeof turnsDrop } = {}
export function diskUsage(o: { again?: boolean } = {}): Promise<DiskUsage> {
  const built = (d: DiskUsage): DiskUsage => (state.buildFreed ? { ...d, built: state.buildFreed } : d) // #2: as it is now, not as measured
  if (disk && !o.again && Date.now() - disk.at < DISK_KEEP) return Promise.resolve(built(disk.data))
  return (diskNow ??= diskScan().then(d => ((disk = { at: d.at, data: d }), d)).finally(() => (diskNow = undefined))).then(built)
}
export async function diskScan(): Promise<DiskUsage> {
  const turnsKept = turnsOf.kept ?? (() => ({ turns: [] as { ended: number }[] }))
  const wsOf = async (w: (typeof state.workspaces)[number]): Promise<DiskWs> => {
    const repo = state.projects.find(p => p.id === w.project)?.path ?? ''
    const parts: DiskPart[] = []
    const add = (what: DiskPart['what'], bytes: number | undefined, more: Partial<DiskPart> = {}) => bytes !== undefined && parts.push({ what, bytes, ...more })
    if (!w.archived && w.kind === 'worktree') {
      const wt = await du(w.path)
      add('worktree', wt)
      if (wt !== undefined) {
        const own = projectConfig(w).clone
        for (const rel of new Set([...CLONE_DIRS, ...(Array.isArray(own) ? own.filter((x): x is string => typeof x === 'string') : [])])) {
          const at = join(w.path, rel)
          if (rel.split('/').includes('..') || !lstatSync(at, { throwIfNoEntry: false })?.isDirectory()) continue
          add('deps', await du(at), { name: rel, ...(w.cloned?.includes(rel) && { shared: true as const }) })
        }
      }
    }
    if (repo && /^[\w.-]+$/.test(w.id)) {
      if (turnsKept(w).turns.length) add('turns', await gitUse(repo, `--glob=refs/laki/turns/${w.id}/*`))
      if (w.archived) add('saved', await gitUse(repo, `refs/laki/archived/${w.id}`).catch(() => undefined))
    }
    if (w.storage && basename(w.storage).includes(w.id)) add('storage', await du(w.storage))
    return { id: w.id, name: w.name ?? w.id, ...(w.archived && { archived: true as const }), ...(w.merged && { merged: true as const }), parts, bytes: parts.filter(x => x.what !== 'deps').reduce((n, x) => n + x.bytes, 0) }
  }
  const projects: DiskUsage['projects'] = []
  for (const p of state.projects) {
    if (p.host) continue
    const workspaces = (await Promise.all(state.workspaces.filter(w => w.project === p.id && !w.host).map(wsOf))).sort((a, b) => b.bytes - a.bytes)
    const g = await gitFacts(p) // B8: its .git, loose objects, last tidy
    if (workspaces.length || g) projects.push({ id: p.id, name: p.name, bytes: workspaces.reduce((n, w) => n + w.bytes, 0), workspaces, ...(g && { git: g }) })
  }
  const free = (() => {
    try {
      const f = statfsSync(dir)
      return f.bavail * f.bsize
    } catch {}
  })()
  return { at: Date.now(), ...(free !== undefined && { free }), ...(process.platform === 'darwin' && { backup: { tm: !!state.settings?.tmExclude, spotlight: !!state.settings?.spotlightExclude } }), projects: projects.sort((a, b) => b.bytes - a.bytes) }
}
// what: turns (kept turns older than days, of workspaces with no turn running), storage (the storage folders of archived
// workspaces whose PR merged, to the trash), archives (archived over days: archivedTidy's own way, its day's notice and
// trash for what's its own). dry: what would go, by name. ponytail: merged is as Laki last saw the PR (or archived for it)
export async function diskTidy(o: { what?: unknown; days?: unknown; dry?: unknown; now?: unknown }) {
  const what = o.what as DiskTidyWhat
  const days = Math.max(0, Math.floor(Number(o.days ?? 7)))
  if (!Number.isFinite(days)) throw new Error('days: a number')
  const dry = o.dry === true
  const { kept: turnsKept, drop: turnsDrop } = turnsOf
  if (!turnsKept || !turnsDrop) throw new Error("kept turns aren't loaded")
  const now = typeof o.now === 'number' && Number.isFinite(o.now) ? o.now : Date.now() // a test's clock (main.ts drops it otherwise)
  const before = now - days * 86400e3
  const named = (w: { name?: string; id: string }) => w.name ?? w.id
  const goes: string[] = []
  if (what === 'turns') {
    const idle = state.workspaces.filter(w => !w.host && !state.tabs.some(t => t.workspace === w.id && tabStatus(t.id) === 'running'))
    for (const w of idle) {
      const n = turnsKept(w).turns.filter(x => x.ended < before).length
      if (!n) continue
      goes.push(`${named(w)}: ${n} kept turn${n === 1 ? '' : 's'}`)
      if (!dry) await turnsDrop(w, before)
    }
  } else if (what === 'storage') {
    for (const w of state.workspaces.filter(w => w.archived && (w.merged || prs.get(w.id)?.state === 'MERGED') && storageHas(w) === 'files')) {
      goes.push(`${named(w)}: its storage folder`)
      if (!dry) storageTrash(w)
    }
  } else if (what === 'archives') {
    const due = state.workspaces.filter(w => w.archived && (w.archivedAt ?? now) < before)
    goes.push(...due.map(named)) // what's its own (uncommitted changes, a storage folder) to the trash after a day's notice, as archivedTidy does
    if (!dry && due.length) await archivedTidy(now).then(() => archivedTidy(now, days)) // after an hourly one under way, which would take this call (archivedTidy shares one run)
  } else if (what === 'build') {
    // #2: build output of workspaces untouched that many days (buildOut.ts); bytes: what it frees
    const r = await buildSweep({ dry, days: o.days === undefined ? undefined : days, ...(typeof o.now === 'number' && { now }) })
    if (!dry && r.goes.length) disk = undefined
    return { goes: r.goes.map(g => `${g.name} ${g.bytes >= 1e9 ? `${(g.bytes / 1e9).toFixed(1)} GB` : `${Math.round(g.bytes / 1e6)} MB`}`), bytes: r.bytes }
  } else throw new Error('tidy what? turns, storage, archives or build')
  if (!dry && goes.length) (disk = undefined), save(), changed(), log(`disk: tidied ${what}: ${goes.length}`)
  return { goes }
}

// before the disk fills (R4 only reacts once it's full): each volume a worktree (or the data folder) is on, every few
// minutes (main.ts' diskLowTick); under settings.diskLow GB free (unset: DISK_LOW; 0: never) a notice once a low spell,
// Make room… opening Settings › Resources › Disk (each project's workspaces biggest first), quiet again once it has twice
// that. Each folder's stat and statfs async, DISK_ASK ms at most: a hung mount is left out, never waited on.
// <data>/test-disk-low: a test's free bytes (a rig's daemon only). ponytail: the threshold only, no 5% rule: one knob
const DISK_ASK = 3000
const lowVols = new Set<number>() // the volumes (st_dev) said low this spell
const within = <T>(p: Promise<T>) => Promise.race([p, new Promise<undefined>(ok => setTimeout(ok, DISK_ASK))]).catch(() => undefined)
export async function diskLowTick() {
  const gb = state.settings?.diskLow ?? DISK_LOW
  if (!(gb > 0)) return void lowVols.clear()
  const at = new Map<number, string>() // a volume, by one of its folders
  const dirs = [...new Set([dir, ...state.workspaces.filter(w => !w.archived && !w.host && w.kind === 'worktree').map(w => w.path)])]
  const sts = await Promise.all(dirs.map(f => within(stat(f)))) // at once: a hung mount costs one DISK_ASK, not one per worktree
  dirs.forEach((f, i) => (st => st && !at.has(st.dev) && at.set(st.dev, f))(sts[i]))
  const fake = inRig() && existsSync(join(dir, 'test-disk-low')) ? Number(readFileSync(join(dir, 'test-disk-low'), 'utf8')) : undefined
  const fs = fake === undefined ? await Promise.all([...at.values()].map(f => within(statfs(f)))) : []
  for (const [i, [dev, f]] of [...at].entries()) {
    const s = fs[i]
    const free = fake ?? (s ? s.bavail * s.bsize : undefined)
    if (free === undefined) continue
    if (free >= gb * 2e9) lowVols.delete(dev)
    if (free >= gb * 1e9 || lowVols.has(dev)) continue
    lowVols.add(dev)
    const holds = f === dir ? "Laki's data" : 'your worktrees'
    log(`disk low: ${(free / 1e9).toFixed(1)} GB free on the volume of ${f}`)
    void Promise.resolve(alertShow({ title: 'The disk is filling up', text: `${(free / 1e9).toFixed(1)} GB free on the disk that holds ${holds}: new workspaces, installs and builds may fail soon.`, choices: ['Make room…', 'Later'] }, 'notice', 'Laki'))
      .then(a => (a as { choice?: string }).choice === 'Make room…' && broadcast({ ev: 'ui', do: 'link', link: 'laki://settings/resources?spot=Disk' }))
      .catch(e => log(`disk low: ${(e as Error).message}`))
  }
}

// #1: the Mac short on memory or overloaded, every LAKI_LOAD_MS (30 s): macOS's memory pressure (sysctl
// kern.memorystatus_vm_pressure_level: 1 normal, 2 warn, 4 critical; the kernel's own level, already steady) and the
// 1-minute load over the cores, which enters a level at its mark and leaves it under a lower one (no flicker at the
// edge): elevated from 2 per core (under 1.5 it's over), severe from 3 (under 2.5). The view's load while either is
// up (the status bar's pill, with the three agents holding the most memory to put to sleep), told again only as its
// level or cause changes; laki load reads it fresh (agents, before a heavy build or test run). Off a Mac: the load
// alone. <data>/test-load: a test's { mem, perCore } (a rig's daemon only)
const CPU_MARKS: [number, number][] = [[2, 1.5], [3, 2.5]]
let sample = { mem: 0, perCore: 0, cores: 1 }
let cpuWas = 0 // the load's level at the last look
export async function loadTick(now = Date.now()) {
  const fake = inRig() && existsSync(join(dir, 'test-load')) ? (JSON.parse(readFileSync(join(dir, 'test-load'), 'utf8')) as { mem?: number; perCore?: number }) : undefined
  const raw = fake?.mem ?? (process.platform === 'darwin' ? Number((await run('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level']).catch(() => ({ stdout: '1' }))).stdout.trim()) : 1)
  const mem = raw >= 4 ? 2 : raw >= 2 ? 1 : 0
  const cores = Math.max(1, cpus().length)
  const perCore = fake?.perCore ?? loadavg()[0] / cores
  const was = machine.load
  const cpu = (cpuWas = CPU_MARKS.reduce((l, [enter, leave], i) => (perCore >= enter || (cpuWas > i && perCore >= leave) ? i + 1 : l), 0))
  sample = { mem, perCore, cores }
  const level = Math.max(mem, cpu) as 0 | 1 | 2
  if (!level) return void (was && ((machine.load = undefined), log('load: back to normal'), changed()))
  const why = mem >= cpu ? 'memory' : 'cpu'
  const r = await resources().catch(() => undefined) // the heaviest now, each look: one put to sleep or closed meanwhile goes
  const heavy = (r?.tabs ?? [])
    .flatMap(x => (t => (t?.kind === 'agent' ? [{ tab: t.id, ws: t.workspace, name: (w => (w ? wsShown(w) : t.workspace))(state.workspaces.find(w => w.id === t.workspace)), agent: t.preset, mb: Math.round(x.rss / 1024) }] : []))(state.tabs.find(t => t.id === x.tab)))
    .sort((a, b) => b.mb - a.mb)
    .slice(0, 3)
  const same = was && was.level === level && was.why === why && JSON.stringify(was.heavy.map(h => h.tab)) === JSON.stringify(heavy.map(h => h.tab))
  if (same) return void Object.assign(was, { perCore, heavy }) // the same spell, the same agents: no new view
  machine.load = { level, why, mem, perCore, cores, since: was?.since ?? now, heavy }
  if (!was || was.level !== level || was.why !== why) log(`load: ${why === 'memory' ? `memory pressure ${['normal', 'warn', 'critical'][mem]}` : `${perCore.toFixed(1)} per core`}, ${level === 2 ? 'severe' : 'elevated'}`)
  changed()
}
export const memLevel = () => sample.mem // #6: 0 normal, 1 warn, 2 critical (device.ts' sleep sooner)
// Activity Monitor's Memory Used from vm_stat: App Memory (anonymous pages less purgeable), Wired and Compressed
// (the compressor's own pages), in bytes; undefined when a field is missing
export function vmUsed(text: string) {
  const n = (k: string) => Number(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(text)?.[1])
  const page = Number(/page size of (\d+) bytes/.exec(text)?.[1])
  const used = (n('Anonymous pages') - n('Pages purgeable') + n('Pages wired down') + n('Pages occupied by compressor')) * page
  return Number.isFinite(used) && used > 0 ? used : undefined
}
// the status bar's free memory and disk (a Terminals workspace's): memory as Activity Monitor has it, Physical
// Memory less Memory Used (vmUsed), else node's freemem; the disk of the data folder's volume. Nothing about any tab
// or file. disk: false, memory only (the bar asks for the disk far less often)
export async function machineFree(o: { disk?: boolean } = {}) {
  const memTotal = totalmem()
  const used = process.platform === 'darwin' ? vmUsed((await run('vm_stat', []).catch(() => ({ stdout: '' }))).stdout) : undefined
  const mem = used !== undefined ? Math.max(0, memTotal - used) : freemem()
  const s = o.disk === false ? undefined : (() => {
    try {
      return statfsSync(dir)
    } catch {
      return undefined // no answer: no disk shown
    }
  })()
  return { mem, memTotal, ...(s && { disk: s.bavail * s.bsize, diskTotal: s.blocks * s.bsize }) }
}
export async function loadNow() {
  await loadTick()
  return { level: machine.load?.level ?? 0, ...sample, ...(machine.load && { why: machine.load.why, since: machine.load.since, heavy: machine.load.heavy.filter(h => !recHidden(h.ws)) }) } // Recording mode: a private one's name not said, as view()'s
}
