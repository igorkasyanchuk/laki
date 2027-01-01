// laki check <ws|.> [--wait] [--tell] [--timeout 20m] (F91): your own run of a workspace's Done check (verify.ts checkAgain),
// its agent not told of a failure but with --tell. --wait: each step as it ends, then how it went: 0 passed, 1 failed, 3 out
// of time (the check goes on); 2: it couldn't start, or not run to its end (R182), and why. An agent's: refused by the daemon (gates.ts)
import { rpc } from '../shared/conn.ts'
import { failsLine } from '../shared/testFails.ts'
import { CHECK_TRIES, type CheckRun, type CheckStep, redBefore, type View } from '../shared/types.ts'

const took = (ms = 0) => (ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`)
export const stepLine = (s: CheckStep) =>
  s.state === 'pass' ? `✓ ${s.name}  ${took(s.ms)}${s.flaky ? `  passed the second time: ${s.flaky.join(', ')}` : ''}` : s.state === 'fail' ? `✕ ${s.name}  ${took(s.ms)}  ${s.fails ? failsLine(s.fails) : (s.out?.trim().split('\n').at(-1) ?? '')}`.trimEnd() : `- ${s.name}  not run`
export const checkSaid = (c: CheckRun) =>
  c.status === 'unchecked'
    ? `${redBefore(c) ? 'Done check red, not by this branch' : "Done check didn't run to its end"}: ${c.why ?? 'no reason given'}`
    : c.status === 'passed'
    ? `Done check passed${c.review?.state === 'note' ? `, ${c.review.agent} has notes:\n${c.review.note}` : ''}`
    : `Done check failed (${c.quiet ? "its agent wasn't told; --tell sends it" : c.status === 'over' ? `${c.tries} times in a row: over to you` : `sent back to its agent, try ${c.tries} of ${CHECK_TRIES}`})`

// the one meant: a live one by its id, else by its name, else an archived one's id (the daemon says it is): a task made again
// has the name of the archived one, which comes first in the list
export function wsNamed(all: View['workspaces'], ref: string) {
  const live = all.filter(w => !w.archived)
  const named = live.filter(w => w.name === ref)
  const ws = live.find(w => w.id === ref) ?? (named.length > 1 ? undefined : named[0])
  if (!ws && named.length) throw new Error(`${ref} matches ${named.length} workspaces: ${named.map(w => w.id).join(', ')}`)
  return ws ?? all.find(w => w.id === ref)
}

export async function checkCmd(ref: string | undefined, o: { wait: boolean; tell: boolean; ms: number; from?: object; say: (line: string) => void }): Promise<{ code: number; check?: CheckRun; error?: string }> {
  const all = async () => (await rpc('state', { pick: ['workspaces'] })).workspaces
  try {
    if (!ref) throw new Error('usage: laki check <ws|.> [--wait] [--tell] [--timeout 20m] (. only in a Laki tab)')
    const ws = wsNamed(await all(), ref)
    if (!ws) throw new Error(`no workspace ${ref}`)
    const r = await rpc<{ skipped?: string }>('checkAgain', { ws: ws.id, ...(!o.tell && { quiet: true }), from: o.from as { ws?: string; tab?: string } })
    if (r.skipped) throw new Error(r.skipped)
    if (!o.wait) return o.say(`the Done check of ${ws.name ?? ws.id} runs: Laki shows how it goes (--wait follows it here)`), { code: 0 }
    const end = Date.now() + o.ms
    for (let said = 0; ; ) {
      await new Promise(ok => setTimeout(ok, Math.max(0, Math.min(500, end - Date.now()))))
      const c = (await all()).find(w => w.id === ws.id)?.check
      if (c && c.at !== ws.check?.at) {
        const over = c.status !== 'checking'
        for (; said < c.steps.length && (over || ['pass', 'fail'].includes(c.steps[said].state)); said++) o.say(stepLine(c.steps[said]))
        if (over) return o.say(checkSaid(c)), { code: c.status === 'passed' ? 0 : c.status === 'unchecked' ? 2 : 1, check: c }
      }
      if (Date.now() >= end) return o.say('out of time: the check goes on in Laki'), { code: 3, ...(c && { check: c }) }
    }
  } catch (e) {
    return { code: 2, error: (e as Error).message }
  }
}
