// F173: Fix failing CI (pr.ts autoPR): a failure that isn't the code's (shared/ciWhy.ts: the runner, the network while
// installing, tests the project knows as flaky) has its failed jobs run again, once a head commit, before an agent is woken;
// red again: the agent gets it, with a line that says so. What it did is in PRFix.rerun (state.json: a restart between keeps it)
import { CI_JOBS } from '../shared/ciLog.ts'
import { ciWhy, ciWhyAll, type CiWhy } from '../shared/ciWhy.ts'
import { type Check, type Flake, jobOf, type PR, type PRFix, runOf } from '../shared/types.ts'
import { labJobOf } from './gitlab.ts'

export const RERUN_STALE = 10 * 60_000 // how long the failed jobs' old result may still be what the forge shows
const jobId = (c: Check) => jobOf(c.url) ?? labJobOf(c.url)
const whys = new Map<string, { key: string; why: CiWhy }>() // a workspace's last look: its logs are read once, not each scan its run goes on

type Deps = { ws: string; allowed: boolean /* the project's re-run permission */; flakes?: readonly Flake[]; read: (job: string) => Promise<string>; rerun: (failed: Check[]) => Promise<unknown>; say: (line: string) => void }
// wait: nothing to send now; else the logs it read (no second download), and after a re-run its line for the agent
export async function rerunFirst(pr: PR, f: PRFix, o: Deps): Promise<{ wait?: true; line?: string; logs?: Map<string, string> }> {
  const failed = (pr.list ?? []).filter(c => c.state === 'fail')
  const jobs = failed.map(jobId)
  if (f.rerun?.head === pr.head) {
    const { jobs: was, at, why } = f.rerun!
    if (jobs.every(j => !!j && was.includes(j)) && Date.now() - at < RERUN_STALE) return o.say(`fix CI: re-run (${why}): its new result isn't there yet`), { wait: true }
    return { line: `Laki re-ran the failed checks once on this commit (it looked like ${why}): they failed again.` }
  }
  if (!o.allowed || !pr.head || !failed.length || failed.length > CI_JOBS || !jobs.every(j => !!j)) return {}
  const key = `${pr.head} ${jobs.join(' ')}`
  const logs = new Map<string, string>()
  let why = whys.get(o.ws)?.key === key ? whys.get(o.ws)!.why : undefined
  if (!why) {
    const all: CiWhy[] = []
    for (const j of jobs as string[]) {
      const log = await o.read(j).catch((e: Error) => (o.say(`fix CI: job ${j}'s log: ${e.message}`), ''))
      if (log) logs.set(j, log)
      all.push(ciWhy(log, o.flakes))
      if (all.at(-1)!.kind === 'code') break // the code's: nothing more to ask
    }
    whys.set(o.ws, { key, why: (why = ciWhyAll(all)) })
  }
  if (why.kind === 'code') return { logs }
  const runs = new Set(failed.map(c => runOf(c.url)).filter(Boolean))
  if (pr.list!.some(c => c.state === 'pending' && runs.has(runOf(c.url)))) return o.say(`fix CI: ${why.said}: re-run once the rest of its run ends`), { wait: true } // GitHub re-runs a finished one only
  try {
    await o.rerun(failed)
  } catch (e) {
    return o.say(`fix CI: ${why.said}, not re-run: ${(e as Error).message}`), { logs }
  }
  f.rerun = { head: pr.head, why: why.said, at: Date.now(), jobs: jobs as string[], ...(why.tests && { flaky: why.tests }) }
  o.say(`fix CI: re-run once, nothing sent: ${why.said}`)
  return { wait: true }
}
