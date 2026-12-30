// F132: an action's lock: true (its own) or a name its extension's actions share. One at a time, across workspaces, in the
// order they came; WAITS at most wait, the next is told who has it. ponytail: a locked action whose own command runs
// another with the same lock waits for itself till its time is up
import { hm } from '../shared/botHold.ts'

const WAITS = 5
const line = new Map<string, { what: string; next: (() => void)[] }>() // what: the one at work, as said to one refused
export async function lockTake(key: string, action: string, where?: string): Promise<{ busy: string } | { waited: number; free: () => void }> {
  const what = () => `${action} runs since ${hm(Date.now())}${where ? ` (${where})` : ''}`
  const t0 = Date.now()
  const l = line.get(key)
  if (l && l.next.length >= WAITS) return { busy: `busy: ${l.what}, ${WAITS} more wait: try again` }
  if (!l) line.set(key, { what: what(), next: [] })
  else {
    await new Promise<void>(go => l.next.push(go))
    l.what = what()
  }
  let done = false
  const free = () => {
    if (done) return
    done = true
    const next = line.get(key)?.next.shift()
    if (next) next()
    else line.delete(key)
  }
  return { waited: Date.now() - t0, free }
}
