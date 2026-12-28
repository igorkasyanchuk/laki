// the scripts' logs (Settings › General › Development's Setup & teardown): every run in development mode, else (R366) the failed ones; out of core.ts
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type ScriptRun, type Workspace, wsShown } from '../shared/types.ts'
import { dir } from './dir.ts'
import { broadcast, log, state } from './core.ts'
import { hidden } from './phone.ts'
import { redact } from './share.ts'

// setup's, teardown's, suspend's and resume's output, redacted: a line per run in <data>/script-logs/<ws>.jsonl, kept after the workspace goes; the newest SCRIPT_LOGS workspaces' files stay,
// each run its output's last SCRIPT_TEXT, a file past 1 MB its last 10 runs
const scriptDir = join(dir, 'script-logs')
const SCRIPT_LOGS = 30
const SCRIPT_TEXT = 64 << 10
let kept: boolean | undefined
export const scriptKept = () => (kept ??= existsSync(scriptDir) && readdirSync(scriptDir).some(x => x.endsWith('.jsonl'))) // the view's: there's something to show
// yours: you ended it (its tab closed), no failure
export function scriptLog(ws: Workspace, kind: ScriptRun['kind'], cmd: string, at: number, code: number | null, out: string, yours = false) {
  if (!state.settings?.devMode && (code === 0 || yours)) return
  const text = redact(out) // before the cut: half a key looks like none
  try {
    mkdirSync(scriptDir, { recursive: true, mode: 0o700 })
    const f = join(scriptDir, `${ws.id}.jsonl`)
    const run: ScriptRun = { ws: ws.id, name: ws.name ?? ws.id, project: state.projects.find(p => p.id === ws.project)?.name ?? ws.project, kind, cmd: redact(cmd), at, secs: Math.round((Date.now() - at) / 1000), code, text: text.length > SCRIPT_TEXT ? `…\n${text.slice(-SCRIPT_TEXT)}` : text }
    appendFileSync(f, `${JSON.stringify(run)}\n`, { mode: 0o600 })
    kept = true
    if (statSync(f).size > 1 << 20) writeFileSync(f, `${readFileSync(f, 'utf8').trimEnd().split('\n').slice(-10).join('\n')}\n`)
    const files = readdirSync(scriptDir).filter(x => x.endsWith('.jsonl')).map(x => [x, statSync(join(scriptDir, x)).mtimeMs] as const)
    for (const [x] of files.sort((a, b) => b[1] - a[1]).slice(SCRIPT_LOGS)) rmSync(join(scriptDir, x), { force: true })
  } catch (e) {
    log(`script log ${ws.id}: ${(e as Error).message}`)
  }
}
// R366: a teardown, suspend or resume that ended: kept as above, and a failure told once to the window (which offers its
// log) till one of that kind goes well there. A failed setup is told by stuck.ts setupTold
const failed = new Set<string>()
export function scriptRan(ws: Workspace, kind: 'teardown' | 'suspend' | 'resume', cmd: string, at: number, code: number | null, text: string) {
  scriptLog(ws, kind, cmd, at, code, text)
  const key = `${kind} ${ws.id}`
  if (code === 0) return void failed.delete(key)
  if (failed.has(key)) return
  if (kind !== 'teardown') failed.add(key) // a teardown's workspace is going
  log(`${key}: ${code === null ? 'stopped' : `exit ${code}`}: ${cmd}`.slice(0, 300))
  broadcast({ ev: 'scriptFailed', ws: ws.id, name: hidden(ws) ? 'A private workspace' : wsShown(ws), kind, code, at })
}
// every kept run, newest first; read async: up to 30 files of 1 MB, the terminals go on meanwhile
export async function scriptLogs(): Promise<ScriptRun[]> {
  if (!existsSync(scriptDir)) return []
  const texts = await Promise.all(readdirSync(scriptDir).filter(x => x.endsWith('.jsonl')).map(x => readFile(join(scriptDir, x), 'utf8').catch(() => '')))
  return texts
    .flatMap(t => t.split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as ScriptRun] : [] } catch { return [] } }))
    .sort((a, b) => b.at - a.at)
}
export const ranOf = (r: { stdout?: unknown; stderr?: unknown; killed?: boolean; message?: string }) => [String(r.stdout ?? '').trimEnd(), r.stderr && `--- stderr\n${String(r.stderr).trimEnd()}`, r.killed && '[stopped: it ran too long]', !r.stdout && !r.stderr && r.message].filter(Boolean).join('\n') // execFile's result or error
