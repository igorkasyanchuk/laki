// V106: where a ship is: its script writes each step's name to a file of Laki's as it starts it ($LAKI_STEP), read here
// while its tab runs and put on the workspace's view (WorkspaceView.ship). In memory: gone with a restart (Ship.tsx lost)
import { existsSync, readFileSync } from 'node:fs'
import { SHIP_STEPS, type ShipRun, type ShipStep } from '../shared/shipSteps.ts'
import type { PR, Workspace } from '../shared/types.ts'
import { changed, exec, sessions } from './core.ts'
import { redact } from './share.ts'

const runs = new Map<string, ShipRun>()
const timers = new Map<string, NodeJS.Timeout>()
const KEEP = 10 * 60_000 // over: how long the view says how it went
export const shipNow = (ws: string) => runs.get(ws)
const read = async (ws: Workspace, file: string) => (ws.host ? (await exec(ws, 'cat', [file], { timeout: 5000 })).stdout : existsSync(file) ? readFileSync(file, 'utf8') : '')
async function look(ws: Workspace, run: ShipRun, file: string) {
  const s = (await read(ws, file).catch(() => '')).trim() as ShipStep
  if (!SHIP_STEPS.includes(s) || s === run.step || !run.steps.includes(s)) return
  run.step = s
  if (runs.get(ws.id) === run) changed()
}
export function shipBegan(ws: Workspace, tab: string, steps: ShipStep[], file: string) {
  stop(ws.id)
  const run: ShipRun = { tab, steps, step: steps[0], at: Date.now() }
  runs.set(ws.id, run)
  let busy = false
  timers.set(ws.id, setInterval(() => busy || ((busy = true), void look(ws, run, file).finally(() => (busy = false))), ws.host ? 2000 : 400).unref())
  changed()
}
const stop = (ws: string) => (clearInterval(timers.get(ws)), clearTimeout(timers.get(ws)), timers.delete(ws))
export async function shipEnded(ws: Workspace, tab: string, ok: boolean, file: string) {
  const run = runs.get(ws.id)
  if (run?.tab !== tab || run.end) return
  stop(ws.id)
  const s = ok ? undefined : sessions.get(tab)
  await look(ws, run, file)
  await s?.flushed() // its last words are in the terminal only then
  if (runs.get(ws.id) !== run) return // shipped again meanwhile: the timer and the file are that one's
  run.end = ok ? 'ok' : 'failed'
  // whole lines, one the terminal wrapped too (a token cut in two is none redact knows), less the session's own exit line
  const said = redact((s?.allText() ?? '').replace(/\s*\[process exited[^\]]*\]\s*$/, '').trimEnd()).split('\n').slice(-12).join('\n').trim()
  if (said) run.said = said.slice(-2000)
  timers.set(ws.id, setTimeout(() => runs.get(ws.id) === run && (stop(ws.id), runs.delete(ws.id), changed()), KEEP).unref())
  void exec(ws, 'rm', ['-f', file]).catch(() => {}) // a leftover: the next one writes over it
  changed()
}
export function shipPr(ws: string, tab: string, pr?: Pick<PR, 'number' | 'url'>) {
  const run = runs.get(ws)
  if (run?.tab === tab && run.end === 'ok' && pr) (run.pr = { number: pr.number, url: pr.url }), changed()
}
