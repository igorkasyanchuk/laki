// F103: PRs that wait for your review, in the repositories of your projects: one GraphQL search every 5 minutes, while a
// window or a phone is connected and gh answers (pr.ts ghRests: its back-off). The view's `reviews`; Review makes a
// workspace on the PR's branch with no agent (reviewStart), Hide this one keeps its head: a new commit brings it back.
// gh missing, signed out or failing: no rows and no error, said once in the log. U358: only with Settings.reviewsFor on
// (off unless you turn it on): off, GitHub isn't asked and the view has none
import type { Project, ReviewAsk } from '../shared/types.ts'
import { changed, clients, exec, findWs, firstLine, log, prs, save, state, wsNew } from './core.ts'
import { forkSetup } from './forkHeld.ts'
import { ghRepos, ghRests } from './pr.ts'
import { register } from './ticks.ts'

const REVIEWS_MS = Number(process.env.LAKI_REVIEWS_MS) || 5 * 60_000
const QUERY = 'query($q: String!) { search(query: $q, type: ISSUE, first: 30) { nodes { ... on PullRequest { number title url isDraft additions deletions createdAt headRefOid author { login } repository { nameWithOwner } } } } }'
type Node = { number?: number; title?: string; url?: string; isDraft?: boolean; additions?: number; deletions?: number; createdAt?: string; headRefOid?: string; author?: { login?: string } | null; repository?: { nameWithOwner?: string } }
let list: ReviewAsk[] = []
let at = 0
let failed = false
const on = () => state.settings?.reviewsFor === true
const key = (url?: string) => url?.toLowerCase().replace(/\/+$/, '')

export async function reviewsTick(now = Date.now()) {
  if (!on()) return void (list = [])
  if (now - at < REVIEWS_MS || !clients.size || ghRests(now)) return
  at = now
  const projects = state.projects.filter(p => !p.archived && !p.host && !p.kind && p.git !== false)
  const of = new Map<string, string>() // a repository, its first project
  for (const [i, repos] of (await Promise.all(projects.map(p => ghRepos(p).catch(() => [])))).entries()) for (const { repo } of repos) if (!of.has(repo.toLowerCase())) of.set(repo.toLowerCase(), projects[i].id)
  let got: ReviewAsk[] = []
  if (of.size)
    try {
      // C52: asked once an account, from its first project (one whose folder is there): it says of its own projects' alone
      const byAs = new Map<string | undefined, Project>()
      for (const id of of.values()) (p => p && !byAs.has(p.ghAccount) && byAs.set(p.ghAccount, p))(projects.find(p => p.id === id))
      const asked = await Promise.allSettled(
        [...byAs].map(async ([as, one]) => {
          const { stdout } = await exec(one, 'gh', ['api', 'graphql', '--hostname', 'github.com', '-f', `query=${QUERY}`, '-f', 'q=is:open is:pr review-requested:@me archived:false draft:false sort:updated-desc'], { timeout: 20_000, why: 'reviews' })
          const nodes = (JSON.parse(stdout) as { data?: { search?: { nodes?: (Node | null)[] } } }).data?.search?.nodes ?? []
          return nodes.filter(n => projects.find(p => p.id === of.get(n?.repository?.nameWithOwner?.toLowerCase() ?? ''))?.ghAccount === as)
        }),
      )
      const nodes = asked.flatMap(r => (r.status === 'fulfilled' ? r.value : []))
      got = nodes.flatMap(n => {
        const project = of.get(n?.repository?.nameWithOwner?.toLowerCase() ?? '')
        return n?.url && n.number && project && !n.isDraft ? [{ project, number: n.number, title: String(n.title ?? ''), author: String(n.author?.login ?? ''), url: n.url, add: n.additions ?? 0, del: n.deletions ?? 0, at: Date.parse(n.createdAt ?? '') || now, head: String(n.headRefOid ?? '') }] : []
      })
      const bad = asked.find(r => r.status === 'rejected')
      if (bad) throw bad.reason // the others' rows stay
      failed = false
      const hid = Object.entries(state.reviewsHidden ?? {}).filter(([u, h]) => nodes.some(n => key(n?.url) === u && n?.headRefOid === h))
      if (hid.length !== Object.keys(state.reviewsHidden ?? {}).length) (state.reviewsHidden = hid.length ? Object.fromEntries(hid) : undefined), save()
    } catch (e) {
      if (!failed) log(`reviews asked of you: ${firstLine(e)}: ${got.length ? "that account's not shown" : 'none shown'}`)
      failed = true
    }
  if (on() && JSON.stringify(got) !== JSON.stringify(list)) (list = got), changed() // turned off as it asked: none kept
}
// Settings' switch turned (core's settingsSet): off, its rows go with the setting's own change; on, asked now
export function reviewsTurned() {
  list = []
  at = 0
  void reviewsTick()
}
// the view's: no PR a workspace is on, none hidden, none of a muted project, nor of a private one in Recording mode
export function reviewsView(): ReviewAsk[] | undefined {
  if (!on() || !list.length) return
  const taken = new Set(state.workspaces.filter(w => !w.archived).map(w => key(prs.get(w.id)?.url ?? w.prUrl)))
  const l = list.filter(r => {
    const p = state.projects.find(x => x.id === r.project)
    return !!p && !p.archived && !p.muted && !(state.settings?.recording && p.private) && !taken.has(key(r.url)) && state.reviewsHidden?.[key(r.url)!] !== r.head
  })
  return l.length ? l : undefined
}
const rowOf = (url: unknown) => (r => { if (r) return r; throw new Error("that review isn't asked any more") })(list.find(x => key(x.url) === key(String(url))))
export function reviewHide(p: { url?: string }) {
  const r = rowOf(p.url)
  state.reviewsHidden = { ...state.reviewsHidden, [key(r.url)!]: r.head }
  save(), changed()
}
// a workspace on its branch with a shell, no agent; reviewOf: once your review is sent its next step is Archive
export async function reviewStart(p: { url?: string }) {
  const r = rowOf(p.url)
  const ws = await wsNew({ project: r.project, pr: r.url, preset: 'shell' })
  ws.reviewOf = true
  save(), changed()
  return { id: ws.id }
}
// your review sent (prReview, Approve): its row stays away till a new commit asks again
export function reviewSent(id: string) {
  const w = findWs(id)
  const r = list.find(x => key(x.url) === key(prs.get(w.id)?.url ?? w.prUrl))
  if (r) reviewHide(r)
}
export const reviewsApi = { reviewHide, reviewStart, forkSetup }
export const reviewsWire = () => void register('reviewsTick', Math.min(60_000, REVIEWS_MS), () => reviewsTick(), { idle: 'slow' })
