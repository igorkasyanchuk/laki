// W120: the pull request (a GitLab merge request too) or issue a workflow's run is about, by its address: kept with the
// run, so its list finds #412 and the issue's panel shows what ran for it
export type FlowSubject = { kind: 'pr' | 'issue'; repo: string /* owner/name, as its address has it */; number: number; title?: string; url: string }

const PLACE = /^\/([\w.-]+(?:\/[\w.-]+)+?)\/(?:-\/)?(pull|merge_requests|issues)\/(\d{1,9})(?:\/|$)/
export function subjectOf(url: unknown, title?: unknown): FlowSubject | undefined {
  if (typeof url !== 'string' || url.length > 500 || !URL.canParse(url)) return undefined
  const u = new URL(url)
  const m = /^https?:$/.test(u.protocol) ? PLACE.exec(u.pathname) : null
  if (!m) return undefined
  const words = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim().slice(0, 200) : ''
  return { kind: m[2] === 'issues' ? 'issue' : 'pr', repo: m[1], number: Number(m[3]), ...(words && { title: words }), url: `${u.origin}${m[0].replace(/\/$/, '')}` }
}
type Placed = { url?: unknown; title?: unknown }
// what an event is about (pr.*, issue.*: GitHub's feed says it at the top, Laki's own under pr), else the workspace's PR, else its issue
export function subjectFrom(event: Record<string, unknown> | undefined, ws?: { pr?: Placed; prUrl?: string; issue?: Placed }): FlowSubject | undefined {
  const its = event && /^(pr|issue)\./.test(String(event.event)) ? [event.pr as Placed | undefined, event as Placed] : []
  for (const x of [...its, ws?.pr, { url: ws?.prUrl }, ws?.issue]) {
    const s = subjectOf(x?.url, x?.title)
    if (s) return s
  }
}
export const sameSubject = (a?: FlowSubject, b?: FlowSubject) => !!a && !!b && a.number === b.number && a.repo.toLowerCase() === b.repo.toLowerCase()
export const subjectWords = (s: FlowSubject) => `${s.kind === 'pr' ? 'PR' : 'Issue'} #${s.number}`
// #412 (that number alone), acme/web#412, or words of its title
export function subjectMatch(s: FlowSubject | undefined, q: string): boolean {
  const w = q.trim().toLowerCase()
  if (!s || !w) return false
  const m = /^([\w./-]*)#(\d+)$/.exec(w)
  return m ? Number(m[2]) === s.number && (!m[1] || m[1] === s.repo.toLowerCase()) : !!s.title?.toLowerCase().includes(w)
}
