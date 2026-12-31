// U365: one command, one shell: what the user's Yes ran (laki_run, laki_shell's run) goes into no other shell while the
// first still runs it. A tab back at its prompt, or gone, forgets it
import { psRows, run, sessions, state } from './core.ts'

const GRACE = 1500 // just typed: its program may not be up yet
let ran: { tab: string; text: string; at: number }[] = []

// the shell has something in front of it now (asked of ps: core's scan runs only while a window is open)
async function atWork(tab: string) {
  const s = sessions.get(tab)
  if (!s || s.exited) return false
  const pid = s.pty.pid
  const fg = Number(psRows(String((await run('ps', ['-o', 'pid=,tpgid=', '-p', String(pid)], { timeout: 5000 }).catch(e => e)).stdout ?? '')).get(pid)) // ps exits 1 when it's gone
  return fg > 0 && fg !== pid
}

export async function notTwice(text: string) {
  for (const r of ran.filter(x => x.text === text.trim())) {
    if (Date.now() - r.at >= GRACE && !(await atWork(r.tab))) {
      ran = ran.filter(x => x !== r)
      continue
    }
    const t = state.tabs.find(x => x.id === r.tab)
    if (!t) continue
    const ws = state.workspaces.find(w => w.id === t.workspace)
    throw new Error(`already running in ${t.name}${ws ? ` (${ws.name ?? ws.id})` : ''}: not run a second time`)
  }
}
// typed into it now: a tab has one, its newest
export const ranIn = (tab: string, text: string) => void (ran = [...ran.filter(x => x.tab !== tab), { tab, text: text.trim(), at: Date.now() }])
