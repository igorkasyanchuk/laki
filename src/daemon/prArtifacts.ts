// A workspace's PR's artifacts: the reports GitHub keeps on its head commit (a Lighthouse or bundle-size audit, a test
// summary), read through gh api when asked (the side panel's Changes › Artifacts, laki pr --artifacts, MCP's laki_pr),
// kept a minute per head; never polled. Markdown ones (GitHub's generic) as text, HTML ones (embedded_html) as their
// source, for the window's sandboxed preview. GitHub's alone: GitLab and a host without them list none
import type { PrArtifact } from '../shared/types.ts'
import { exec, findWs, ghSays, prs } from './core.ts'

const BODY_MAX = 2 << 20 // 2 MiB: past it, cut and said so (the preview needs the whole page: it shows the source)
const kept = new Map<string, { at: number; list: Promise<PrArtifact[]> }>()
type Row = { number?: unknown; name?: unknown; type?: unknown; body?: unknown; commit_oid?: unknown; updated_at?: unknown; updated_by_actor?: { login?: unknown } | null }

export function artifactsOf(rows: Row[]): PrArtifact[] {
  return rows.flatMap(r => {
    const body = typeof r.body === 'string' ? r.body : ''
    const kind = r.type === 'embedded_html' ? 'html' : r.type === 'generic' ? 'markdown' : undefined
    if (!kind || !Number.isInteger(r.number)) return [] // a kind this Laki doesn't know: left out
    const cut = Buffer.byteLength(body) > BODY_MAX
    return [{ n: r.number as number, name: String(r.name ?? `Artifact ${r.number}`).slice(0, 200), kind, body: cut ? Buffer.from(body).subarray(0, BODY_MAX).toString() : body, ...(cut && { cut: true as const }), ...(typeof r.updated_by_actor?.login === 'string' && { by: r.updated_by_actor.login }), at: String(r.updated_at ?? ''), ...(typeof r.commit_oid === 'string' && { sha: r.commit_oid }) }]
  })
}

export async function prArtifacts(o: { ws?: unknown }): Promise<{ list: PrArtifact[]; head?: string; url: string }> {
  const ws = findWs(String(o.ws ?? ''))
  const pr = prs.get(ws.id)
  if (!pr) throw new Error(`${ws.id} has no PR`)
  const u = new URL(pr.url)
  const [owner, repo, pull, n] = u.pathname.split('/').slice(1)
  if (pull !== 'pull' || !/^\d+$/.test(n ?? '')) return { list: [], url: pr.url } // a merge request (GitLab): none
  const key = `${pr.url}@${pr.head ?? ''}`
  const k = kept.get(key)
  if (k && Date.now() - k.at < 60e3) return { list: await k.list, ...(pr.head && { head: pr.head }), url: pr.url }
  if (kept.size > 100) kept.clear() // ponytail: a minute each, a few PRs looked at
  const path = `repos/${owner}/${repo}/pulls/${n}/artifacts?per_page=20${pr.head ? `&commit_oid=${pr.head}` : ''}`
  const list = exec(ws, 'gh', ['api', ...(u.host !== 'github.com' ? ['--hostname', u.host] : []), path], { timeout: 30000, why: 'PR artifacts' }).then(
    r => artifactsOf(JSON.parse(r.stdout || '[]') as Row[]),
    e => {
      if (/HTTP 404/.test(String((e as { stderr?: string }).stderr ?? (e as Error).message))) return [] // none, or a host without them
      throw new Error(ghSays(e, `PR #${n}`))
    },
  )
  kept.set(key, { at: Date.now(), list })
  list.catch(() => kept.delete(key)) // a failure isn't kept: Retry asks again
  return { list: await list, ...(pr.head && { head: pr.head }), url: pr.url }
}
