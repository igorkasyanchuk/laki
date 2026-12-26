// R2: a turn's end or an ask (claude's Stop, StopFailure and Notification, codex's notify) the daemon didn't answer
// (restarting, an update, a stall): laki hook keeps it in <data>/hooks-late/<tab>/events.jsonl (src/cli/hook.ts; an older one's <tab>.jsonl too), and this
// replays them, oldest first, as the daemon starts (main.ts, right after ptyAdopt: R18) and with each sweep (core's
// sweepRunning), so its Done check, done notice, workflow step and bots still happen. Each by its key (the tab's live
// start's, hookOk: a start before's is dropped), within LATE_MAX (R187: a tab this daemon adopted mid-turn: its newest one
// since that turn began, however old), and never one the daemon took already (at its last
// hook's time or before: it answered, the hook just didn't hear), but a turn's end while its turn still runs: a tool's
// background hook (PostToolUse) a little after it moves that time on, and the end would be lost (R18). A file is deleted
// once its rows are replayed: a crash midway leaves it for the next start. In core's cycle: nothing here reads another
// module's binding as it loads
import { readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { dir } from './dir.ts'
import { adopted, hook, hookOk, log, rtOf, state } from './core.ts'

const LATE_MAX = 30 * 60_000
type Late = { tab: string; state: string; payload?: unknown; key?: string; at: number }
// a tab's name as its file or folder has it
const bare = (tab: string) => tab.replace(/[^\w.-]/g, '')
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
  const gone: string[] = [] // a closed tab's folder, once read
  // taken first (a rename), so a laki hook appending meanwhile starts a file of its own; one left by a crash mid-replay too
  const take = (f: string, to: string, own: string) => {
    if (!to) return
    try {
      if (to !== f) renameSync(f, to)
      rows.push(...readFileSync(to, 'utf8').split('\n').flatMap(l => {
        try {
          const x = l && JSON.parse(l)
          return x && typeof x.tab === 'string' && bare(x.tab) === own && typeof x.state === 'string' && typeof x.at === 'number' ? [x as Late] : [] // a row naming another tab isn't this one's
        } catch {
          return [] // a torn line
        }
      }))
      taken.push(to)
    } catch {}
  }
  for (const n of names) {
    const f = join(d, n)
    // R22: a tab's own folder, <tab>/events.jsonl: the folder stays while the tab does (a Linux sandbox binds it, so a
    // rename in it never leaves the tab's appends on a file no one reads), only its file is taken
    if ((() => { try { return statSync(f).isDirectory() } catch { return false } })()) {
      let inner: string[] = []
      try {
        inner = readdirSync(f)
      } catch {}
      for (const m of inner) take(join(f, m), m === 'events.jsonl' ? join(f, `${m}.${process.pid}.taken`) : /^events\.jsonl\.\d+\.taken$/.test(m) ? join(f, m) : '', n)
      if (!state.tabs.some(t => bare(t.id) === n)) gone.push(f)
      continue
    }
    // an older laki hook's flat <tab>.jsonl
    take(f, n.endsWith('.jsonl') ? `${f}.${process.pid}.taken` : n.endsWith('.taken') ? f : '', n.replace(/\.jsonl(\.\d+\.taken)?$/, ''))
  }
  rows.sort((a, b) => a.at - b.at)
  // the terminals went on with no daemon (a night, a trip): the turn they were in ended or asks, hours ago
  const newest = new Map(rows.filter(x => adopted.has(x.tab) && rtOf(x.tab).turnFrom !== undefined && x.at > rtOf(x.tab).turnFrom! && hookOk(x.tab, x.key)).map(x => [x.tab, x]))
  for (const x of rows) {
    if (!(/^(idle|done|waiting|failed)$/.test(x.state) || (x.state === 'cursor' && (x.payload as { hook_event_name?: unknown } | undefined)?.hook_event_name === 'stop')) || !state.tabs.some(t => t.id === x.tab) || !hookOk(x.tab, x.key) || (Date.now() - x.at >= LATE_MAX && newest.get(x.tab) !== x)) continue // a closed tab's: no runtime made for it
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
  for (const f of gone) rmSync(f, { recursive: true, force: true })
}
