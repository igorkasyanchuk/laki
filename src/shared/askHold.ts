// R174: an agent's ask, kept by the window till the daemon's state shows it waiting (told then, once) or it's over: its
// event may come seconds before that state on a busy Mac. By tab, the newest ask alone. Pure: test/ask-hold.test.ts
export const ASK_MS = 800 // not before: its menu is often drawn after the hook
export const ASK_OVER_MS = 60_000 // no state showed it waiting by then: over
// old: the state showed its tab waiting as the ask came, so on an ask before it, till a state doesn't. seen: a state showed
// this one waiting: not any more, it's answered, and a later wait of its tab isn't it (one a rule allows has no event)
export type HeldAsk = { at: number; old?: boolean; seen?: boolean }
// the ones to tell now, out of held with the ones that are over. A tab not in the state yet: later (one gone never is)
export function dueAsks<T extends HeldAsk>(held: Map<string, T>, tabs: readonly { id: string; status?: string }[] | undefined, now: number): T[] {
  const due: T[] = []
  for (const [tab, a] of held) {
    const waits = tabs?.find(t => t.id === tab)?.status === 'waiting'
    if (!waits) a.old = false
    else if (!a.old) a.seen = true
    const answered = !waits && a.seen
    if (now - a.at < ASK_MS && !answered) continue
    if (waits) due.push(a)
    if (waits || answered || now - a.at > ASK_OVER_MS) held.delete(tab)
  }
  return due
}
