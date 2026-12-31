// A356: a release of Laki's own under way (scripts/release-run.ts), read from the run.json its worker writes by rename at
// each change (<base>/runs/<id>/): the stage it's in, a question that waits for the user, how it ended. Only while a bot
// waits on it (botWhen.ts), and never written to
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pidRunning } from '../shared/conn.ts'
import { oneLine } from '../shared/fence.ts'

type Run = { v: 1; id: string; status: string; repo: string; pid?: number; version?: string; startedAt: number; stages: { id: string; state: string }[]; ask?: string; error?: string }
const runs = () => join(process.env.LAKI_RELEASE_DIR || join(homedir(), '.laki-release'), 'runs')
function read(id: string): Run | undefined {
  try {
    const f = join(runs(), id, 'run.json')
    if (statSync(f).size > 1 << 20) return
    const r = JSON.parse(readFileSync(f, 'utf8')) as Run
    return r.v === 1 && r.id === id && typeof r.repo === 'string' && Array.isArray(r.stages) ? r : undefined
  } catch {} // gone, or not a run
}
const newest = () => {
  let ids: string[] = []
  try {
    ids = readdirSync(runs())
  } catch {} // no release was ever made here
  return ids.flatMap(id => read(id) ?? []).sort((a, b) => b.startedAt - a.startedAt)[0]
}
export type RunSaw = { id: string; repo: string; over: boolean; now: string }
// the run by its id, none: the newest
export function runLook(id: string): RunSaw | undefined {
  const r = id ? read(id) : newest()
  if (!r) return
  const i = r.stages.findIndex(s => s.state === 'run')
  const at = i < 0 ? '' : `stage ${r.stages[i].id} (${i + 1} of ${r.stages.length})`
  const name = `the release${r.version ? ` of ${r.version}` : ''}`
  const gone = r.status === 'running' && !(r.pid && pidRunning(r.pid))
  const bad = r.stages.find(s => s.state === 'fail')?.id
  return {
    id: r.id,
    repo: r.repo,
    over: gone || r.status !== 'running',
    now: gone ? `${name}: its process is gone${at && `, in ${at}`}` : r.status !== 'running' ? `${name}: ${r.status}${bad ? ` in stage ${bad}` : ''}${r.error ? ` (${oneLine(r.error)})` : ''}` : r.ask ? `${name} waits for the user's answer: ${oneLine(r.ask)}` : `${name}: ${at || 'starting'}`,
  }
}
