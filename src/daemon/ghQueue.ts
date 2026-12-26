// R231: GitHub's own merge queue. On a base that has one, gh pr merge only puts the PR in it: queued is never told as
// merged. Asked as Laki merges, and at a scan only for a PR it put there, or one whose base is known to have a queue
import type { PR, Workspace } from '../shared/types.ts'
import { exec } from './core.ts'

const KEEP = 10 * 60_000 // whether a base has a queue
const GRACE = Number(process.env.LAKI_QUEUE_GRACE_MS) || 60_000 // after it's asked: GitHub may show no entry yet (the env: tests')
const bases = new Map<string, { has: boolean; at: number }>() // owner/repo base
const asked = new Map<string, number>() // a PR's url: when Laki put it there
const refPR = (url: string) => /^https:\/\/([^/]+)\/([^/]+)\/([^/]+)\/pull\/\d+/.exec(url)
const baseKey = (pr: PR) => (m => (m ? `${m[1]}/${m[2]}/${m[3]} ${pr.base ?? ''}` : ''))(refPR(pr.url))

const QUERY = `query($owner: String!, $repo: String!, $pr: Int!, $base: String!) { repository(owner: $owner, name: $repo) {
  mergeQueue(branch: $base) { id }
  pullRequest(number: $pr) { state isInMergeQueue mergeQueueEntry { position state }
    timelineItems(last: 1, itemTypes: [REMOVED_FROM_MERGE_QUEUE_EVENT]) { nodes { ... on RemovedFromMergeQueueEvent { reason createdAt } } } } } }`
type Got = { has: boolean; over?: true /* merged or closed by now */; entry?: { position?: number; state?: string }; out?: { why: string; at: number } }
// one that refuses the fields (an older GitHub Enterprise), or doesn't answer: undefined
async function ask(ws: Workspace, pr: PR): Promise<Got | undefined> {
  const m = refPR(pr.url)
  if (!m || !pr.base) return
  try {
    const { stdout } = await exec(ws, 'gh', ['api', 'graphql', ...(m[1] !== 'github.com' ? ['--hostname', m[1]] : []), '-f', `owner=${m[2]}`, '-f', `repo=${m[3]}`, '-F', `pr=${pr.number}`, '-f', `base=${pr.base}`, '-f', `query=${QUERY}`], { timeout: 20000 })
    const r = JSON.parse(stdout)?.data?.repository
    const p = r?.pullRequest
    if (!p) return
    const out = p.timelineItems?.nodes?.[0]
    return {
      has: !!r.mergeQueue?.id || p.isInMergeQueue === true,
      ...(typeof p.state === 'string' && p.state !== 'OPEN' && { over: true as const }),
      ...(p.isInMergeQueue === true && { entry: { position: Number(p.mergeQueueEntry?.position) || undefined, state: typeof p.mergeQueueEntry?.state === 'string' ? p.mergeQueueEntry.state : undefined } }),
      ...(out?.createdAt && { out: { why: String(out.reason ?? '').slice(0, 200), at: Date.parse(out.createdAt) || 0 } }),
    }
  } catch {
    return undefined
  }
}

// as Laki merges: does its base have a queue
export async function hasQueue(ws: Workspace, pr: PR): Promise<boolean> {
  const key = baseKey(pr)
  const was = bases.get(key)
  if (was && Date.now() - was.at < KEEP) return was.has
  const got = await ask(ws, pr)
  if (got) bases.set(key, { has: got.has, at: Date.now() })
  return !!got?.has
}
export const queuedNow = (pr: PR) => void asked.set(pr.url, Date.now())
// a scan's: its place there now; out: Laki put it there and it left, not merged, and why as GitHub says it. mine: Laki's
// own queue, or Merge when green, waits on it (kept over a restart, where asked isn't); look: it may be there, asked once
export async function queueLook(ws: Workspace, pr: PR, mine: boolean, look = false): Promise<{ queued?: PR['queued']; out?: string }> {
  if (pr.state !== 'OPEN') return asked.delete(pr.url), {}
  if (!asked.has(pr.url) && !mine && !look && !bases.get(baseKey(pr))?.has) return {}
  const got = await ask(ws, pr)
  const at = asked.get(pr.url) // now: Laki may have put it there while GitHub answered
  if (!got || got.over) return at === undefined && !mine ? {} : { queued: pr.queued ?? { state: 'QUEUED' } } // not known now, or merged since this scan read it as open (never "left"): as it was, the next scan says
  bases.set(baseKey(pr), { has: got.has, at: Date.now() })
  if (got.entry) return { queued: { ...(got.entry.position && { position: got.entry.position }), state: got.entry.state ?? 'QUEUED' } }
  if (at === undefined && !mine) return {}
  const left = !!got.out && got.out.at >= (at ?? 0)
  if (!left && Date.now() - (at ?? 0) < GRACE) return { queued: { state: 'QUEUED' } }
  asked.delete(pr.url)
  return { out: left && got.out!.why ? got.out!.why : 'GitHub gives no reason' }
}
