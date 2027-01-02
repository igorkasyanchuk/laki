// R186: what stopping the daemon cuts off, from its view: Quit Completely's question and laki stop's (pure:
// test/stops-what.test.ts). A command by its program's name only (TabView front), never its arguments
import { FLOW_ENDED } from './flowWords.ts'
import { type View, wsShown } from './types.ts'

export type StopRow = { kind: 'agent' | 'command' | 'server' | 'bot' | 'flow'; what: string; where?: string; since?: number; ends?: true /* even with the terminals kept: it runs in the daemon */ }
type Seen = Pick<View, 'tabs' | 'workspaces' | 'projects' | 'settings' | 'bots' | 'flows'>
const KIND: Record<StopRow['kind'], [string, string]> = { agent: ['agent', 'agents'], command: ['command', 'commands'], server: ['script', 'scripts'], bot: ['bot', 'bots'], flow: ['workflow', 'workflows'] }

// a Run tab, a setup, Ship's: the view calls them idle for as long as they run (core.ts statusOf)
const SCRIPTS = ['script', 'dev', 'setup', 'ship']

export function stopsWhat(v: Seen): StopRow[] {
  const quiet = (ws?: string, project?: string) => {
    const w = v.workspaces.find(x => x.id === ws)
    return !!v.settings.recording && (!!w?.private || !!v.projects.find(p => p.id === (w?.project ?? project))?.private)
  }
  const at = (ws?: string, project?: string) => (quiet(ws, project) ? 'a private workspace' : (w => w && wsShown(w))(v.workspaces.find(x => x.id === ws)) || undefined)
  const rows: StopRow[] = v.tabs
    .filter(t => t.status === 'running' || (t.kind === 'shell' && !t.runs && t.status === 'waiting') /* U378: its command asks something */ || (SCRIPTS.includes(t.kind) && t.status !== 'exited' && !t.asleep))
    .map(t => {
      const kind = t.kind === 'agent' || t.runs ? 'agent' : SCRIPTS.includes(t.kind) ? 'server' : 'command'
      const what = kind === 'command' ? t.front || 'a command' : quiet(t.workspace) ? (kind === 'agent' ? 'An agent' : 'A script') : t.name
      return { kind, what, where: at(t.workspace), ...(t.runAt && { since: t.runAt }), ...(t.inDaemon && { ends: true as const }) }
    })
  for (const b of v.bots ?? []) if (b.state === 'working') rows.push({ kind: 'bot', what: b.name, ends: true })
  for (const r of v.flows ?? []) if (!FLOW_ENDED.includes(r.status)) rows.push({ kind: 'flow', what: quiet(r.ws, r.project) ? 'A workflow' : r.name, where: at(r.ws, r.project), since: r.started, ends: true })
  const order: StopRow['kind'][] = ['agent', 'command', 'server', 'bot', 'flow']
  return rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.since ?? 0) - (b.since ?? 0))
}

// a line each, 8 at most; keep: the terminals can stay, so what ends anyway is marked
export function stopLines(rows: StopRow[], keep = false, now = Date.now()): string[] {
  const ago = (t: number) => (m => (m < 1 ? 'just now' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`))(Math.floor((now - t) / 60_000))
  const line = (r: StopRow) => [`${r.what} (${[KIND[r.kind][0], r.where, r.since && ago(r.since)].filter(Boolean).join(', ')})`, keep && r.ends && 'ends either way'].filter(Boolean).join(': ')
  return [...rows.slice(0, 8).map(line), ...(rows.length > 8 ? [`and ${rows.length - 8} more`] : [])]
}
export const stopCount = (rows: StopRow[]) => (Object.keys(KIND) as StopRow['kind'][]).flatMap(k => (n => (n ? [`${n} ${KIND[k][n === 1 ? 0 : 1]}`] : []))(rows.filter(r => r.kind === k).length)).join(', ')

// Quit Completely's question: none when nothing is cut off; no answer from the daemon (no rows): asked, saying so. What
// each button does: keep (the terminals go on), stop, or nothing
export type QuitDo = 'keep' | 'stop' | undefined
export function quitAsk(app: string, rows: StopRow[] | undefined, keep: boolean): { message: string; detail: string; buttons: string[]; does: QuitDo[] } | undefined {
  if (rows && !rows.length) return
  const picks: [string, QuitDo][] = [...(keep ? [['Quit, Keep Terminals Running', 'keep'] as [string, QuitDo]] : []), ['Quit Completely', 'stop'], ['Cancel', undefined]]
  const detail = rows ? `This ends:\n${stopLines(rows, keep).map(l => `• ${l}`).join('\n')}\n\nAgents resume when ${app} opens again; a command doesn't.` : `${app} couldn't see what's running: whatever runs in its terminals ends.`
  return { message: `Quit ${app} completely?`, detail, buttons: picks.map(p => p[0]), does: picks.map(p => p[1]) }
}
