// F81: which checks fail on a PR's base branch now: Fix failing CI waits on one that's red there too (nothing the PR did),
// the agent's prompt names it, and the workspace says Red on main too. GitHub's check runs of the base's newest commit,
// asked only when a PR's check failed. pr.ts
import { exec, type At } from './core.ts'
import type { PR } from '../shared/types.ts'

export type BaseRed = { sha: string; failed: string[] }
const TTL = () => Number(process.env.LAKI_BASE_CI_MS) || 10 * 60_000 // tests' shorter
const seen = new Map<string, { at: number; red: Promise<BaseRed | undefined> }>() // the call itself: scans at once share one
type Run = { name?: unknown; conclusion?: unknown; at?: unknown; url?: unknown }
const FAILED = new Set(['failure', 'timed_out', 'startup_failure'])

// undefined: not known (no base, gh failed, not GitHub): as if none did, and asked again after TTL
// ponytail: no commit statuses (an old CI's): one of those isn't found, so its fix goes as before
export async function baseFails(at: At, pr: Pick<PR, 'url' | 'base'>): Promise<BaseRed | undefined> {
  const u = new URL(pr.url)
  const repo = u.pathname.split('/').slice(1, 3).join('/')
  if (!pr.base || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return
  const key = `${at.host ?? ''} ${u.host}/${repo} ${pr.base}`
  const had = seen.get(key)
  if (had && Date.now() - had.at < TTL()) return had.red
  const red = checkRuns(at, u.host, repo, pr.base).then(r => ({ sha: r.sha, failed: r.failed })).catch(() => undefined)
  seen.set(key, { at: Date.now(), red })
  return red
}
// a commit's check runs (a branch: its newest one's), each by its newest run: F174's too (landWatch.ts)
export async function checkRuns(at: At, host: string, repo: string, ref: string) {
  const r = await exec(at, 'gh', ['api', `repos/${repo}/commits/${encodeURIComponent(ref)}/check-runs?per_page=100`, '--paginate', '--hostname', host, '--jq', '{sha: (.check_runs[0].head_sha // ""), runs: [.check_runs[] | {name, conclusion, at: (.started_at // ""), url: .details_url}]}'], { timeout: 60_000, why: 'base' }) // every page: a busy default branch has 1,500 (its issue bots' too), 23 s
  const pages = r.stdout.split('\n').filter(l => l.trim()).map(l => JSON.parse(l) as { sha?: unknown; runs?: Run[] }) // --jq's answer a page, a line each: a big matrix has over 100
  // a check run again on that commit: its newest counts
  const last = new Map<string, Run>()
  for (const x of pages.flatMap(p => p.runs ?? [])) if (typeof x.name === 'string' && String(x.at ?? '') >= String(last.get(x.name)?.at ?? '')) last.set(x.name, x)
  const those = (f: (c: unknown) => boolean) => [...last].filter(([, x]) => f(x.conclusion)).map(([n]) => n)
  return { sha: String(pages[0]?.sha ?? ''), failed: those(c => FAILED.has(String(c))), pending: those(c => !c), passed: those(c => c === 'success'), links: Object.fromEntries([...last].flatMap(([n, x]) => (typeof x.url === 'string' ? [[n, x.url]] : []))) }
}
// a PR's failing checks that fail on its base too. ponytail: by name alone: one renamed since, or a matrix's under
// another name, isn't matched, and one that fails there for another reason is
export const redThere = (names: string[], base?: BaseRed) => names.filter(n => base?.failed.includes(n))
