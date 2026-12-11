// R2: a turn's end or an ask (claude's Stop, StopFailure and Notification, codex's notify) the daemon didn't answer
// (restarting, an update, a stall): laki hook keeps it in <data>/hooks-late/<tab>.jsonl (src/cli/hook.ts), and this
// replays them, oldest first, as the daemon starts (main.ts, right after ptyAdopt: R18) and with each sweep (core's
// sweepRunning), so its Done check, done notice, workflow step and bots still happen. Each by its key (the tab's live
// start's, hookOk: a start before's is dropped), within LATE_MAX, and never one the daemon took already (at its last
// hook's time or before: it answered, the hook just didn't hear), but a turn's end while its turn still runs: a tool's
// background hook (PostToolUse) a little after it moves that time on, and the end would be lost (R18). A file is deleted
// once its rows are replayed: a crash midway leaves it for the next start. In core's cycle: nothing here reads another
// module's binding as it loads
import { readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { dir } from './dir.ts'
import { hook, hookOk, log, rtOf, state } from './core.ts'

const LATE_MAX = 30 * 60_000
type Late = { tab: string; state: string; payload?: unknown; key?: string; at: number }
export function hookSpool() {
  const d = join(dir, 'hooks-late')
  let names: string[]
  try {
    names = readdirSync(d)
  } catch {
    return // none
  }
  const rows: Late[] = []
  const taken: string[] = []
  for (const n of names) {
    // taken first (a rename), so a laki hook appending meanwhile starts a file of its own; one left by a crash mid-replay too
    const f = join(d, n)
    const take = n.endsWith('.jsonl') ? `${f}.${process.pid}.taken` : n.endsWith('.taken') ? f : ''
    if (!take) continue
    try {
      if (take !== f) renameSync(f, take)
      const own = n.replace(/\.jsonl(\.\d+\.taken)?$/, '') // its file's tab: a row naming another isn't this one's
      rows.push(...readFileSync(take, 'utf8').split('\n').flatMap(l => {
        try {
          const x = l && JSON.parse(l)
          return x && typeof x.tab === 'string' && x.tab.replace(/[^\w.-]/g, '') === own && typeof x.state === 'string' && typeof x.at === 'number' ? [x as Late] : []
        } catch {
          return [] // a torn line
        }
      }))
      taken.push(take)
    } catch {}
  }
  for (const x of rows.sort((a, b) => a.at - b.at)) {
    if (!/^(idle|done|waiting|failed)$/.test(x.state) || !state.tabs.some(t => t.id === x.tab) || !hookOk(x.tab, x.key) || Date.now() - x.at >= LATE_MAX) continue // a closed tab's: no runtime made for it
    const r = rtOf(x.tab)
    const ended = x.state !== 'waiting' && r.status === 'running' && x.at >= (r.turnFrom ?? Infinity) // its turn's end, the turn still running (its start unknown: never an earlier turn's)
    if (x.at <= (r.hookAt ?? 0) && !ended) continue
    log(`hook ${x.state} for ${x.tab}, ${Math.round((Date.now() - x.at) / 1000)} s late (kept while the daemon didn't answer): taken now`)
    try {
      hook({ tab: x.tab, state: x.state, payload: x.payload, at: x.at })
    } catch (e) {
      log(`hook ${x.state} for ${x.tab}: not taken (${(e as Error).message})`) // the rest still go, and the sweep after
    }
  }
  for (const f of taken) rmSync(f, { force: true })
}
