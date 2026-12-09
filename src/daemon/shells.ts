// Shells across a restart (core.ts' restoreAll and restoreNow bring them back): each local shell's folder and the program
// in front of it, and a Run tab that runs, kept in tab.again as the daemon stops (keepShells) and every minute for a
// crash or a power cut (shellCwds). Moved out of core.ts as it grew
import { execFileSync } from 'node:child_process'
import { readlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readJson } from '../shared/conn.ts'
import type { Tab } from '../shared/types.ts'
import { agentRuns, psRows, run, save, sessions, state } from './core.ts'

// each live local shell's again: its front program's folder and, when that isn't the shell, how it comes back (rerun),
// from one ps for the terminals' foreground groups, one for those programs' args and one lsof for their folders
// (Linux: /proc's). A generator yielding each command: keepShells runs them at a stop (sync), shellCwds every minute
function* frontsOf(shells: (readonly [Tab, number])[]): Generator<[string, string[]], Map<string, NonNullable<Tab['again']>>, string> {
  const fg = psRows(yield ['ps', ['-o', 'pid=,tpgid=', '-p', shells.map(([, p]) => p).join(',')]])
  const front = new Map(shells.map(([t, p]) => [t.id, Number(fg.get(p)) > 0 ? Number(fg.get(p)) : p])) // the program in front, or the shell
  const pids = [...new Set(front.values())]
  const args = psRows(yield ['ps', ['-o', 'pid=,args=', '-p', pids.join(',')]])
  const cwd = new Map<number, string>()
  if (process.platform === 'linux') for (const p of pids) (c => c && cwd.set(p, c))((() => { try { return readlinkSync(`/proc/${p}/cwd`) } catch { return '' } })())
  else {
    let at = 0
    for (const l of (yield ['lsof', ['-a', '-d', 'cwd', '-Fn', '-p', pids.join(',')]]).split('\n')) l[0] === 'p' ? (at = +l.slice(1)) : l[0] === 'n' && cwd.set(at, l.slice(1))
  }
  return new Map(shells.map(([t, p]) => (f => [t.id, { cwd: cwd.get(f), ...(f !== p && args.get(f) && rerun(f, args.get(f)!)) }] as const)(front.get(t.id)!)))
}
// the local shell and Run tabs whose terminal runs (a host's: its PTY runs ssh)
const liveLocal = (kinds: Tab['kind'][]) => state.tabs.flatMap(t => (s => (kinds.includes(t.kind) && s && !s.exited && !state.workspaces.find(w => w.id === t.workspace)?.host ? [[t, s.pty.pid] as const] : []))(sessions.get(t.id)))

// keepShells' for a crash or a power cut too (the daemon and the pty host gone, nothing kept at a stop): every minute
// (main.ts' ticks), each local shell's folder and the program in front of it, a Run tab's { run: true } while it runs;
// a program gone since (back at the prompt), its cmd and run go, the folder stays; a Run tab that ended, nothing. Saved
// only when one changed. restoreNow starts each so (a terminal the host kept: adoptPty clears it, never started twice)
export async function shellCwds() {
  let moved = false
  const set = (t: Tab, a: Tab['again']) => JSON.stringify(a ?? null) !== JSON.stringify(t.again ?? null) && ((t.again = a), (moved = true))
  for (const t of state.tabs) if (t.kind === 'dev' && !state.workspaces.find(w => w.id === t.workspace)?.host) (s => s && set(t, s.exited ? undefined : { run: true }))(sessions.get(t.id)) // queued (no session yet): as kept
  const shells = liveLocal(['shell'])
  if (shells.length) {
    const g = frontsOf(shells)
    let r = g.next()
    while (!r.done) r = g.next(String((await run(r.value[0], r.value[1], { timeout: 5000 }).catch(e => e)).stdout ?? '')) // ps exits 1 when one's gone
    for (const [t] of shells) (a => set(t, { ...((a.cwd ?? t.again?.cwd) && { cwd: a.cwd ?? t.again?.cwd }), ...(a.cmd && { cmd: a.cmd, ...(a.run && { run: true }) }) }))(r.value.get(t.id)!)
  }
  if (moved) save()
}

// keepShells, as the daemon stops (an update, a restart): each local shell's folder and the program in front of it,
// for its next start (restoreAll). A Run tab still running starts again. shellCwds keeps the same every minute, for a
// crash. ponytail: not on a host (its PTY runs ssh)
export function keepShells() {
  const live = liveLocal(['shell', 'dev'])
  for (const [t] of live) if (t.kind === 'dev') t.again = { run: true }
  const shells = live.filter(([t]) => t.kind === 'shell')
  if (shells.length) {
    const out = (cmd: string, args: string[]) => {
      try {
        return execFileSync(cmd, args, { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] })
      } catch (e) {
        return String((e as { stdout?: unknown })?.stdout ?? '') // ps exits 1 when one's gone
      }
    }
    const g = frontsOf(shells)
    let r = g.next()
    while (!r.done) r = g.next(out(...r.value))
    for (const [t] of shells) t.again = r.value.get(t.id)
  }
  save() // each agent's usedAt too
}

// how a program comes back: an agent resumes its chat (claude by its session file, else its last chat in that folder;
// codex its last chat there) and runs; anything else is typed for you to run with ⏎: a deploy caught mid-way mustn't
// run twice on its own. A node shim's line is its name again (node /opt/homebrew/bin/npm run dev: npm run dev)
// ponytail: the other agents are typed as they were, a prompt they started with too
export function rerun(pid: number, args: string): { cmd: string; run?: boolean } {
  const agent = agentRuns(args)
  if (agent === 'claude') {
    const id: unknown = readJson(join(homedir(), '.claude', 'sessions', `${pid}.json`))?.sessionId // claude's own, read only
    return { cmd: typeof id === 'string' && /^[\w-]+$/.test(id) ? `claude --resume ${id}` : 'claude --continue', run: true }
  }
  if (agent === 'codex') return { cmd: 'codex resume --last', run: true } // its newest chat in this folder
  return { cmd: args.replace(/^\S*\b(node|bun|deno)\s+\/\S*\/([\w-]+)(?=\s|$)/, '$2') }
}
