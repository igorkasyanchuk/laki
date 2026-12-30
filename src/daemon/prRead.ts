// A353: one PR of a project by its number, read only, by Laki's own gh: its state, checks, open review threads, what it
// changes and its base branch's CI. For a bot (laki_prs' number): its commands can't use gh, whose sign-in (~/.config/gh,
// the Keychain) its sandbox hides on purpose (shared/wrap.ts), and it never gets a token. Nothing here writes: prAct,
// prSay, prLabel and prRerun ask first (laki_pr). Outsiders' words: the tool fences them. ponytail: the repo gh picks for
// the project's folder; a fork's upstream isn't looked in
import { checkRuns } from './baseCi.ts'
import { exec, findProject, ghSays } from './core.ts'
import { checkOf, newest, reviewThreads } from './pr.ts'
import { redactDeep } from './share.ts'

const FIELDS = 'number,title,state,isDraft,url,author,headRefName,baseRefName,mergeable,mergeStateStatus,reviewDecision,additions,deletions,changedFiles,files,updatedAt,mergedAt,statusCheckRollup'
const FILES = 50
const THREADS = 30
const cut = (s: unknown, n: number) => (t => (t.length > n ? `${t.slice(0, n)}…` : t))(String(s ?? ''))

export async function prRead(o: { project: string; number: number }) {
  const p = findProject(String(o.project ?? ''))
  if (p.git === false || p.kind) throw new Error(`${p.name} isn't a git repository`)
  const n = Number(o.number)
  if (!Number.isInteger(n) || n < 1) throw new Error('number: a pull request’s, as 12')
  const { stdout } = await exec(p, 'gh', ['pr', 'view', String(n), '--json', FIELDS], { timeout: 30000 }).catch(e => {
    throw new Error(ghSays(e, `PR #${n}`))
  })
  const j = JSON.parse(stdout) as Record<string, unknown> & { url?: string; baseRefName?: string; author?: { login?: string }; files?: { path?: string; additions?: number; deletions?: number }[]; statusCheckRollup?: Parameters<typeof newest>[0] }
  const u = URL.canParse(j.url ?? '') ? new URL(j.url!) : undefined
  const repo = u?.pathname.split('/').slice(1, 3).join('/') ?? ''
  const [threads, base] = await Promise.all([
    reviewThreads(p, n, true).then(r => r.threads.filter(t => !t.isResolved), (e: Error) => e.message),
    u && j.baseRefName && /^[\w.-]+\/[\w.-]+$/.test(repo) ? checkRuns(p, u.host, repo, j.baseRefName).then(r => ({ sha: r.sha.slice(0, 7), failed: r.failed, pending: r.pending, passed: r.passed.length }), (e: Error) => ({ error: cut(e.message, 200) })) : undefined,
  ])
  const checks = newest(j.statusCheckRollup ?? []).map(checkOf)
  const by = (s: string) => checks.filter(c => c.state === s).map(c => c.name)
  const files = j.files ?? []
  return redactDeep({
    number: n, title: j.title, state: j.isDraft && j.state === 'OPEN' ? 'DRAFT' : j.state, url: j.url, author: j.author?.login, branch: j.headRefName, base: j.baseRefName, review: j.reviewDecision || undefined,
    conflict: j.mergeable === 'CONFLICTING' || undefined, mergeState: j.mergeStateStatus, updated: j.updatedAt, mergedAt: j.mergedAt || undefined,
    checks: { failed: by('fail'), pending: by('pending'), cancelled: by('cancelled'), passed: by('pass').length },
    baseChecks: base,
    diff: { files: j.changedFiles ?? files.length, additions: j.additions, deletions: j.deletions, list: files.slice(0, FILES).map(f => `${f.path} +${f.additions ?? 0} -${f.deletions ?? 0}`), ...(files.length > FILES && { more: files.length - FILES }) },
    threads: typeof threads === 'string' ? { error: cut(threads, 200) } : threads.slice(0, THREADS).map(t => ({ path: t.path, line: t.line ?? undefined, outdated: t.isOutdated || undefined, comments: t.comments.nodes.slice(-5).map(c => ({ author: c.author?.login ?? 'ghost', body: cut(c.body, 600) })) })),
  })
}
