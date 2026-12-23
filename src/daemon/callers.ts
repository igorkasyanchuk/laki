// Who's calling (M5, S1): the tab or terminal a local connection comes from, out of core.ts (test/docs.test.ts
// CORE_MAX); core re-exports what other modules import from it. In core's cycle: nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import { join } from 'node:path'
import { readFile, readlink } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import type { Tab } from '../shared/types.ts'
import { appBinOk, lsAppExe } from '../shared/helper.ts'
import { daemonPort } from './remote.ts'
import { procParent, procPeer, procSession, procTty, progName } from './peer.ts'
import { psRows, sessions, state } from './core.ts'
import { run } from './toolStop.ts'
// M5: the tab a local connection comes from, by its process, not its env (an agent's env -u LAKI_TAB changes nothing):
// the socket's other end (lsof; Linux: /proc, procPeer), up its parents (ps; /proc/<pid>/stat) to a tab's own process.
// undefined: a process of yours in no tab: one with a terminal of its own that isn't a Laki tab's (your Terminal's, an
// editor's, an ssh session's), or one the daemon started (Laki AI's laki mcp, an extension's script). S1: one with
// neither (a setsid and a double fork out of its tab, a launchd job, an app's MCP server) throws WHO, as one with no
// process at all does (it closed, or the port can't be read): main.ts refuses the call, never takes it for yours. The
// app's own window and calls carry its token instead (main.ts' appToken). ponytail: an lsof and a ps per connection
// asked about (gates.ts' FROM and CALLER methods only); a process that gives itself a new terminal (script, expect, a
// tmux server it starts) is asked about once in Laki's window before its calls are yours (Term, termOk: main.ts' termAsk);
// a user per agent is the real fix
export const WHO = "couldn't tell who's calling: try again"
// S1: a terminal that isn't a tab's, by its tty and its session's leader (pid and start time): a new pty an agent gives
// itself (script, expect, tmux) is another one, never the one you allowed. cmd: the leader's; chain: the caller and its parents
export type Term = { key: string; tty: string; leader: number; cmd: string; chain: string[] }
type Peer = { pid: number; tab?: Tab; term?: Term; own?: boolean } // term: a terminal of its own, not a tab's; own: the daemon's child
const base = (c: string) => c.trim().split('/').pop() || '?'
async function termOf(pid: number, tty: string, up: (p: number) => Promise<number>, proc: string): Promise<Term | undefined> {
  const pids = [pid]
  for (let p = await up(pid), n = 0; p > 1 && n < 6; p = await up(p), n++) pids.push(p)
  if (proc) {
    const s = await procSession(pid, proc)
    if (!s) return
    const name = async (p: number) => base(await progName(p, (await readFile(join(proc, String(p), 'comm'), 'utf8').catch(() => '?')).trim(), proc))
    return { key: `${tty}:${s.leader}:${s.start}`, tty, leader: s.leader, cmd: await name(s.leader), chain: await Promise.all(pids.map(name)) }
  }
  // macOS's ps has no session id: the leader is the process on that tty whose state says so (s)
  const rows = (await run('/bin/ps', ['-t', tty, '-o', 'pid=,stat=,lstart=,comm=']).catch(e => ({ stdout: String(e?.stdout ?? '') }))).stdout.split('\n').map(l => /^\s*(\d+)\s+(\S+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.*)$/.exec(l))
  const lead = rows.find(m => m && m[2].includes('s'))
  if (!lead) return // its session's leader is gone: nobody's terminal any more
  const names = psRows((await run('/bin/ps', ['-o', 'pid=,comm=', '-p', pids.join(',')]).catch(e => ({ stdout: String(e?.stdout ?? '') }))).stdout)
  return { key: `${tty}:${lead[1]}:${lead[3].replace(/\s+/g, ' ')}`, tty, leader: Number(lead[1]), cmd: base(lead[4]), chain: pids.map(p => base(names.get(p) ?? '?')) }
}
// the terminals you allowed (and the one the daemon was started from), in memory: gone with the daemon, with its leader
// (gone when it exits), what the card showed, when it was allowed and its last call (termList, Settings › Security ›
// Terminals). An allowed one with no call for 12 hours goes too (start: the daemon's own, kept: headless has no window to ask in)
type TermOk = { leader: number; tty: string; cmd: string; chain: string[]; at: number; lastAt: number; start?: true }
const termsOk = new Map<string, TermOk>()
export const TERM_IDLE = 12 * 3600_000
const alive = (pid: number) => { try { return process.kill(pid, 0) } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' } } // EPERM: root's login
const termPrune = (now = Date.now()) => {
  for (const [k, e] of termsOk) if (!alive(e.leader) || (!e.start && now - e.lastAt > TERM_IDLE)) termsOk.delete(k)
}
export const termOk = (t: Term) => (termPrune(), termsOk.has(t.key))
export const termSeen = (t: Term) => void (e => e && (e.lastAt = Date.now()))(termsOk.get(t.key)) // main.ts' termAsk: its call passed
export const termAllow = (t: Term, start?: true) => void termsOk.set(t.key, { leader: t.leader, tty: t.tty, cmd: t.cmd, chain: t.chain, at: Date.now(), lastAt: Date.now(), ...(start && { start }) })
export const termList = () => (termPrune(), [...termsOk].map(([key, e]) => ({ key, ...e })).sort((a, b) => b.lastAt - a.lastAt))
export function termRevoke(key: unknown) {
  const e = typeof key === 'string' ? termsOk.get(key) : undefined
  if (!e) throw new Error('no such terminal (it closed, or was revoked)')
  if (e.start) throw new Error('the terminal that started Laki stays allowed until it closes')
  termsOk.delete(key as string)
  return { ok: true }
}
// the terminal the daemon itself was started from (laki daemon, --headless, the CLI's first call: LAKI_START_PID): yours
// from the start. ponytail: whoever starts the daemon names it; an agent that can start Laki's daemon is past this gate anyway
export async function termStart(proc = process.platform === 'linux' ? '/proc' : '') {
  for (const pid of new Set([process.pid, Number(process.env.LAKI_START_PID) || 0])) {
    if (pid <= 1) continue
    const tty = (await ttys([pid], proc)).get(pid)
    const up = proc ? (p: number) => procParent(p, proc) : async (p: number) => Number((await run('/bin/ps', ['-o', 'ppid=', '-p', String(p)]).catch(() => ({ stdout: '' }))).stdout) || 0
    const t = tty && (await termOf(pid, tty, up, proc).catch(() => undefined))
    if (t) termAllow(t, true)
  }
}
async function peerInfo(port: number, proc = process.platform === 'linux' ? '/proc' : '', server = daemonPort): Promise<Peer> {
  let pid: number | undefined
  let up: (p: number) => Promise<number>
  if (proc) {
    pid = await procPeer(port, server, proc)
    up = p => procParent(p, proc)
  } else {
    // macOS's own, by path: a daemon with no PATH (the app's, its login shell failing) still finds them
    const lsof = await run('/usr/sbin/lsof', ['-nP', `-iTCP@127.0.0.1:${port}`, '-sTCP:ESTABLISHED', '-Fpn']).catch(e => ({ stdout: String(e?.stdout ?? '') }))
    let p = 0 // the process whose end is that port's (ours, the daemon's, has the other)
    for (const l of lsof.stdout.split('\n')) if (l[0] === 'p') p = Number(l.slice(1)); else if (l.startsWith(`n127.0.0.1:${port}->`)) pid = p
    const { stdout } = pid && pid !== process.pid ? await run('/bin/ps', ['-axo', 'pid=,ppid=']).catch(() => ({ stdout: '' })) : { stdout: '' }
    const pp = new Map([...psRows(stdout)].map(([p, x]) => [p, Number(x)]))
    up = async p => pp.get(p) ?? 0
  }
  if (!pid) throw new Error(WHO)
  if (pid === process.pid) return { pid, own: true } // the daemon's own process: laki serve's, in it (yours)
  const roots = new Map<number, string>()
  for (const [id, s] of sessions) if (!s.exited) roots.set(s.pty.pid, id)
  const tabOf = (id?: string) => state.tabs.find(t => t.id === id)
  for (let p = pid, n = 0; p > 1 && n < 100; p = await up(p), n++) {
    if (roots.has(p)) return { pid, tab: tabOf(roots.get(p)) }
    if (p === process.pid) return { pid, own: true } // under the daemon, not under a tab's terminal
  }
  // #14: one that left its tab's tree (a double fork: launchd's then) keeps its terminal: the tab whose PTY that is. One
  // lookup for it and every tab's own process
  const tty = await ttys([pid, ...roots.keys()], proc)
  const mine = tty.get(pid)
  if (!mine) return { pid }
  for (const [p, id] of roots) if (tty.get(p) === mine) return { pid, tab: tabOf(id) }
  return { pid, term: await termOf(pid, mine, up, proc) }
}
// each process's controlling terminal, none left out when it has none: ps's tty (?? for none); Linux: /proc/<pid>/stat's tty_nr
async function ttys(pids: number[], proc: string) {
  if (proc) return new Map((await Promise.all(pids.map(async p => [p, await procTty(p, proc)] as const))).filter(([, t]) => t))
  const rows = psRows((await run('/bin/ps', ['-o', 'pid=,tty=', '-p', pids.join(',')]).catch(e => ({ stdout: String(e?.stdout ?? '') }))).stdout) // ps exits 1 when one's gone
  return new Map([...rows].filter(([, t]) => t && !/^\?+$/.test(t)))
}
// T13: a bound client's caller (main.ts' clientBound): its process id; throws WHO when it can't be found
export const peerPid = async (port: number, proc = process.platform === 'linux' ? '/proc' : '') => (await peerInfo(port, proc)).pid
// T1: a trusted client's process (main.ts' clientCalls): the tab it runs in, or none (in no tab: the client itself);
// throws WHO only when it can't be found at all
export const peerTab = async (port: number, proc = process.platform === 'linux' ? '/proc' : '') => (await peerInfo(port, proc)).tab
// S9: a connection to another of the daemon's servers (netProxy.ts' port): its tab, or whether it's the daemon's own
// (under it, in no tab: a bot's box). Never just "in no tab": a sibling's double fork (launchd's, no terminal) is that too
export const peerOn = async (port: number, server: number) => (p => ({ tab: p.tab, own: !!p.own }))(await peerInfo(port, undefined, server))
// who a local connection is: its tab, a terminal of its own (term: asked about once, main.ts' termAsk), or neither (yours: the daemon's own)
export async function peerWho(port: number, proc = process.platform === 'linux' ? '/proc' : ''): Promise<{ tab?: Tab; term?: Term }> {
  const p = await peerInfo(port, proc)
  if (p.tab || p.term || p.own) return { tab: p.tab, term: p.term }
  throw Object.assign(new Error(WHO), { pid: p.pid }) // S1: in no tab, with no terminal of its own, not the daemon's: an agent's that left its tab, as likely as yours
}
// S1: the app's own process asking for its token (main.ts' appPair: a daemon the app didn't start, the CLI's or the
// one an earlier app left running): a GUI app on this daemon's own binary that LaunchServices knows has finished
// launching (Electron run as node, open --env ELECTRON_RUN_AS_NODE=1 too, never signals it), in no tab; this daemon on
// the helper inside the bundle: the outer app's binary (helper.ts appBinOk). Linux: its
// binary, and no ELECTRON_RUN_AS_NODE in the environment it started with. ponytail: a native addon loaded into Electron
// run as node could signal it too; the app's binary without the runAsNode fuse (SECURITY.md) is the real fix
export async function appPeer(port: number, proc = process.platform === 'linux' ? '/proc' : ''): Promise<boolean> {
  if (!process.versions.electron) return false // a daemon on plain node: the app (Electron) is never on its binary, any node script is (Linux)
  const p = await peerInfo(port, proc).catch(() => undefined)
  if (!p || p.tab || p.own) return false
  const bin = realpathSync(process.execPath)
  if (proc) {
    const exe = await readlink(join(proc, String(p.pid), 'exe')).catch(() => '')
    const env = await readFile(join(proc, String(p.pid), 'environ'), 'utf8').catch(() => 'ELECTRON_RUN_AS_NODE=')
    return appBinOk(exe, bin) && !env.split('\0').some(l => l.startsWith('ELECTRON_RUN_AS_NODE='))
  }
  const asn = (await run('/usr/bin/lsappinfo', ['find', `pid=${p.pid}`]).catch(() => ({ stdout: '' }))).stdout.trim()
  if (!asn) return false
  const at = lsAppExe((await run('/usr/bin/lsappinfo', ['info', '-long', asn]).catch(() => ({ stdout: '' }))).stdout, p.pid)
  return !!at && (() => { try { return appBinOk(realpathSync(at), bin) } catch { return false } })()
}
