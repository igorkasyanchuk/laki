// R175: the pty host died (a SIGTERM, a crash) with its terminals: their tabs come back by themselves, as after a
// restart of Laki: a shell in its folder under its last screen, an agent in its chat, its queue kept; a Run tab that ran.
// Never a setup, Ship, Deploy or other command's tab: those stay ended, as their own end leaves them. ptyHost.ts calls
// keptNow as the host says it's about to end (what the shells run, while they run), then died before any tab is told;
// core.ts' onExit reads HostPty.died and closes nothing. A second death within AGAIN starts nothing: the tabs stay ended
// with their screens, Enter starts each. One notice says how many came back and why
import type { Tab } from '../shared/types.ts'
import type { HostPty } from './ptyHost.ts'
import { alertShow, popupShow } from './alerts.ts'
import { cutOffHook } from './cutOff.ts'
import { dormant, log, queued, restoreHold, restoreLost, sessions, state } from './core.ts'
import { ptyUp } from './ptyHost.ts'
import { screensSave } from './screens.ts'
import { shellCwds } from './shells.ts'

const AGAIN = 60_000
const TITLE = "The terminals' process stopped"
let last = 0
export function keptNow() {
  return shellCwds()
}
// what comes back by itself: an agent, a shell, a Run tab still running (shells.ts keeps its again)
export function comesBack(t: Tab) {
  return t.kind === 'agent' || t.kind === 'shell' || (t.kind === 'dev' && !!t.again)
}
export function died(why: string, ps: HostPty[]): boolean {
  const ts = state.tabs.filter(t => ps.some(p => p === sessions.get(t.id)?.pty) && comesBack(t))
  try {
    screensSave(true) // before its end is written on it
  } catch (e) {
    log(`keeping screens: ${(e as Error).message}`)
  }
  cutOffHook.died?.(ts) // R303
  const soon = Date.now() - last < AGAIN
  last = Date.now()
  if (!ts.length) return !soon
  if (soon) tell(why, ts, 'It stopped twice in a minute, so nothing was started: press Enter in a tab to start it again.')
  else void back(why, ts, ps.map(p => p.pid)).catch(e => log(`pty host: its tabs not brought back: ${(e as Error).message}`))
  return !soon
}
async function back(why: string, ts: Tab[], pids: number[]) {
  await new Promise(r => setImmediate(r)) // their exits first (ptyHost.ts gone)
  restoreHold(ts) // a look at one meanwhile shows its old screen: it starts once the new host is up
  try {
    await ended(pids)
    await ptyUp().catch(() => {}) // none: they run in Laki (its why is in Settings)
  } finally {
    restoreLost(ts)
  }
  while (ts.some(t => queued.has(t.id) && !dormant.has(t.id) && state.tabs.includes(t))) await new Promise(r => setTimeout(r, 300))
  const n = ts.filter(t => (s => s && !s.exited)(sessions.get(t.id))).length
  tell(why, ts, `${n === ts.length ? '' : `${n} of `}${ts.length} terminal${ts.length === 1 ? '' : 's'} came back.`)
}
// what still runs of the old ones (a program that ignores SIGHUP), ended first: two agents never write one chat
async function ended(pids: number[]) {
  const alive = (p: number) => {
    try {
      return p > 1 && process.kill(p, 0)
    } catch {
      return false
    }
  }
  for (const sig of ['SIGHUP', 'SIGKILL'] as const) {
    for (const p of pids.filter(alive)) try { process.kill(-p, sig) } catch { /* gone meanwhile */ }
    for (let i = 0; i < 20 && pids.some(alive); i++) await new Promise(r => setTimeout(r, 100))
  }
}
function tell(why: string, ts: Tab[], text: string) {
  log(`${TITLE} (${why}): ${text}`)
  const where = (t: Tab) => state.workspaces.find(w => w.id === t.workspace)?.name ?? t.workspace
  const plain = (s: string) => s.replace(/[*_`[\]<>]/g, ' ')
  try {
    void Promise.resolve(alertShow({ title: TITLE, text, choices: ['Details'], notify: true }, 'notice', 'Laki')).then(a => {
      if (a && 'choice' in a && a.choice === 'Details')
        popupShow({ title: TITLE, body: `${why.startsWith('SIGTERM') ? `Something told it to stop (${plain(why)}).` : `Why: ${plain(why)}.`} \`ptyhost.log\` in Laki's data folder has more.\n\n${ts.map(t => `- **${plain(where(t))} · ${plain(t.name)}**`).join('\n')}`, mode: 'modal' }, 'Laki').catch(e => log(`popup: ${(e as Error).message}`))
    })
  } catch (e) {
    log(`its notice: ${(e as Error).message}`)
  }
}
