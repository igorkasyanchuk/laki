// Merge when green's reason not to merge yet (R302), the first that holds, as a key and in words: pr.ts autoPR's log, and
// whether GitHub is asked to update the branch (behind alone). Pure (test/land-why.test.ts)
import type { PR } from './types.ts'

export type LandKey = 'off' | 'queue' | 'working' | 'draft' | 'checks' | 'conflict' | 'review' | 'behind' | 'blocked' | 'tried'
export function landWhy(pr: PR, o: { off?: boolean; working?: boolean; tried?: boolean } = {}): { key: LandKey; says: string } | undefined {
  const r = (key: LandKey, says: string) => ({ key, says })
  if (o.off) return r('off', "off in the project's settings")
  if (pr.queued) return r('queue', "in GitHub's merge queue")
  if (o.working) return r('working', 'its agent is working: a push may come')
  if (pr.draft) return r('draft', 'a draft')
  if (pr.checks !== 'pass') return r('checks', `checks ${pr.checks || 'none yet'}`)
  if (pr.conflict !== false) return r('conflict', pr.conflict ? 'conflicts' : 'GitHub is still working out whether it merges')
  if (pr.review && pr.review !== 'APPROVED') return r('review', `review ${pr.review}`)
  if (pr.ready === false && pr.behind) return r('behind', `green, only behind ${pr.base ?? 'its base'}`)
  if (pr.ready === false) return r('blocked', 'GitHub blocks it still: a required check or review to come')
  if (o.tried) return r('tried', `tried ${pr.head?.slice(0, 7)} already`)
}
export const LAND_UPDATES = 3 // how often one PR's branch is updated by itself before it's yours
