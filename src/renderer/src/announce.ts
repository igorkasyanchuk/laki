// screen readers: what agents did, in words, through App's one live region (aria-live polite). useDaemon feeds it where
// Needs you hears of a turn (heard); a line at most every SAY_EVERY, what came meanwhile merged into the next one: each
// new ask "<workspace> needs you: <its choices>", finishes counted ("2 agents finished"), one that
// stopped without finishing by its workspace and why, more of them counted. useDaemon leaves out Quiet,
// a hidden window, muted ones and a private workspace in Recording mode
export type Heard = { kind: 'ask'; ws: string; choices?: string[] } | { kind: 'done' } | { kind: 'stopped'; ws: string; why?: string } // stopped: it ended without finishing: an error, a limit, signed out (C34)
export const SAY_EVERY = 5000

// the line for what came since the last one
export function sayLine(q: Heard[]): string {
  const asks = q.flatMap(h => (h.kind === 'ask' ? [h] : []))
  const done = q.filter(h => h.kind === 'done').length
  const stops = q.flatMap(h => (h.kind === 'stopped' ? [h] : []))
  const parts = asks.map(a => `${a.ws} needs you${a.choices?.length ? `: ${a.choices.join(', ')}` : ''}`)
  if (stops.length === 1) parts.push(`${stops[0].ws} stopped${stops[0].why ? `: ${stops[0].why}` : ''}`)
  else if (stops.length) parts.push(`${stops.length} agents stopped`)
  if (done) parts.push(`${done} agent${done === 1 ? '' : 's'} finished`)
  return parts.join('. ')
}

// the queue: the first at once, then at most one line per `every` (a clock of its own for the test)
export function announcer(say: (line: string) => void, o: { every?: number; now?: () => number; after?: (f: () => void, ms: number) => void } = {}) {
  const { every = SAY_EVERY, now = Date.now, after = (f, ms) => void setTimeout(f, ms) } = o
  const q: Heard[] = []
  let last = -Infinity
  let waiting = false
  const flush = () => {
    waiting = false
    if (!q.length) return
    last = now()
    say(sayLine(q.splice(0)))
  }
  return (h: Heard) => {
    q.push(h)
    if (!waiting) (waiting = true), after(flush, Math.max(0, last + every - now()))
  }
}

// App's live region: the line and its count (a new node each time, so the same words are read again)
let said = { line: '', n: 0 }
const subs = new Set<() => void>()
export const sayStore = { on: (f: () => void) => (subs.add(f), () => void subs.delete(f)), now: () => said }
export const heard = announcer(line => ((said = { line, n: said.n + 1 }), subs.forEach(f => f())))
