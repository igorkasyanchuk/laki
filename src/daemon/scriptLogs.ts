// development mode's script logs (Settings › General › Development's Setup & teardown), out of core.ts
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ScriptRun, Workspace } from '../shared/types.ts'
import { dir } from './dir.ts'
import { log, state } from './core.ts'

// setup's, teardown's, suspend's and resume's output in development mode (Settings › General › Development's Setup & teardown): a line per
// run in <data>/script-logs/<ws>.jsonl, kept after the workspace goes; the newest SCRIPT_LOGS workspaces' files stay,
// each run its output's last SCRIPT_TEXT, a file past 1 MB its last 10 runs
const scriptDir = join(dir, 'script-logs')
const SCRIPT_LOGS = 30
const SCRIPT_TEXT = 64 << 10
export function scriptLog(ws: Workspace, kind: ScriptRun['kind'], cmd: string, at: number, code: number | null, text: string) {
  if (!state.settings?.devMode) return
  try {
    mkdirSync(scriptDir, { recursive: true, mode: 0o700 })
    const f = join(scriptDir, `${ws.id}.jsonl`)
    const run: ScriptRun = { ws: ws.id, name: ws.name ?? ws.id, project: state.projects.find(p => p.id === ws.project)?.name ?? ws.project, kind, cmd, at, secs: Math.round((Date.now() - at) / 1000), code, text: text.length > SCRIPT_TEXT ? `…\n${text.slice(-SCRIPT_TEXT)}` : text }
    appendFileSync(f, `${JSON.stringify(run)}\n`, { mode: 0o600 })
    if (statSync(f).size > 1 << 20) writeFileSync(f, `${readFileSync(f, 'utf8').trimEnd().split('\n').slice(-10).join('\n')}\n`)
    const files = readdirSync(scriptDir).filter(x => x.endsWith('.jsonl')).map(x => [x, statSync(join(scriptDir, x)).mtimeMs] as const)
    for (const [x] of files.sort((a, b) => b[1] - a[1]).slice(SCRIPT_LOGS)) rmSync(join(scriptDir, x), { force: true })
  } catch (e) {
    log(`script log ${ws.id}: ${(e as Error).message}`)
  }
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
