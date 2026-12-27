// F87: laki run and Run look at the workspace's $PORT first: held by something else, nothing starts and who holds it is
// said (instead of EADDRINUSE, or another app in the Preview). A look that fails starts it as ever. The user's alone:
// the workspace moved to the next free port, or what holds it in another Laki tab stopped
import { busySays, type PortBusy } from '../shared/portBusy.ts'
import { BLOCK, PORT_BASE, wsPort } from '../shared/isolation.ts'
import { type RunScript, type Workspace, wsShown } from '../shared/types.ts'
import { callerAgent, changed, findWs, runDev, save, sessions, state, wsLog } from './core.ts'
import { hidden } from './phone.ts'
import { portKill } from './resources.ts'
import { run } from './toolStop.ts'

const LOOK_MS = 3000
// the first that listens there: its pid and program. none: nothing does, or the look failed (undefined either way)
async function holder(port: number): Promise<{ pid: number; cmd: string } | undefined> {
  const out = await run('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpc'], { timeout: LOOK_MS }).then(r => r.stdout, () => '') // exit 1: nobody
  const pid = Number(/^p(\d+)$/m.exec(out)?.[1])
  return pid ? { pid, cmd: /^c(.+)$/m.exec(out)?.[1] ?? 'a program' } : undefined
}
// the Laki tab whose process tree it's in
async function tabOfPid(pid: number) {
  const out = await run('ps', ['-axo', 'pid=,ppid='], { timeout: LOOK_MS, maxBuffer: 8 << 20 }).then(r => r.stdout, () => '')
  const up = new Map(out.split('\n').flatMap(l => (m => (m ? [[Number(m[1]), Number(m[2])] as const] : []))(/^\s*(\d+)\s+(\d+)/.exec(l))))
  const roots = new Map([...sessions].filter(([, s]) => !s.exited).map(([id, s]) => [s.pty.pid, id]))
  for (let p: number | undefined = pid, n = 0; p && p > 1 && n < 64; p = up.get(p), n++) if (roots.has(p)) return state.tabs.find(t => t.id === roots.get(p!))
}
// the next port free in Laki's workspaces and on this Mac. ponytail: only a block's first port is looked at
async function nextPort(ws: Workspace) {
  const used = new Set(state.workspaces.filter(w => !w.archived && w !== ws).map(w => w.port).concat(ws.port))
  for (let port = PORT_BASE; ; port += BLOCK) if (!used.has(port) && !(await holder(port))) return port
}
async function portBusy(ws: Workspace): Promise<PortBusy | undefined> {
  const port = ws.host ? undefined : wsPort(ws, state.projects.find(p => p.id === ws.project)) // a host's is over there
  const by = port && (await holder(port))
  if (!port || !by) return
  const tab = await tabOfPid(by.pid)
  if (tab?.workspace === ws.id && tab.kind === 'dev') return // its own: Restart
  const at = tab && state.workspaces.find(w => w.id === tab.workspace)
  return { port, ...by, next: await nextPort(ws), ...(at && { ws: at.id, wsName: wsShown(at), tab: tab.name }) }
}

// its own dev server through a program outside its tab (docker compose's port is Docker's): Restart, as with a tab's own
const devUp = (ws: Workspace) => state.tabs.some(t => t.workspace === ws.id && t.kind === 'dev' && sessions.get(t.id)?.exited === false)
export async function runAsked(p: { ws: string; script?: string; anyway?: unknown; caller?: { ws?: unknown; tab?: unknown } }) {
  const ws = findWs(p.ws)
  const by = (p.script === undefined || p.script === 'run') && p.anyway !== true ? await portBusy(ws) : undefined
  // one Recording mode hides isn't named: on the screen, nor to an agent
  const busy = by?.ws && by.ws !== ws.id && hidden(findWs(by.ws)) ? { ...by, ws: 'private', wsName: 'a private workspace', tab: undefined } : by
  return busy && (busy.ws || !devUp(ws)) ? { busy } : runDev(p.ws, p.script === 'run' ? undefined : (p.script as RunScript | undefined), callerAgent(p.caller))
}
// how: move (the next free port is this workspace's from now on), stop (what holds it in another Laki tab)
export async function runPort(p: { ws: string; how: 'move' | 'stop' }) {
  const ws = findWs(p.ws)
  const busy = await portBusy(ws)
  if (busy && p.how === 'move') {
    ws.port = busy.next
    save()
    wsLog(ws, `its port is :${busy.next} now: ${busySays(busy)}`)
    changed()
  } else if (busy && p.how === 'stop') {
    if (!busy.ws) throw new Error(`${busySays(busy)}: stop it yourself`)
    await portKill({ ws: busy.ws, port: busy.port }, busy)
    for (let n = 0; n < 40 && (await holder(busy.port))?.pid === busy.pid; n++) await new Promise(r => setTimeout(r, 100)) // SIGKILL comes 3 s after its SIGTERM
  }
  return runDev(ws.id)
}
