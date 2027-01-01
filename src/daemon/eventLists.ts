// W118: a task's GitHub lists (schedule.ts eventsOf), read back to its mark: gh's run, pr and issue lists have no pages,
// only --limit, so more is asked for while even the oldest row is newer than the mark; past the last step the log says
// that some weren't. And a PR's new reviews as one event's words
import { plain } from '../shared/fence.ts'

export const MOST = 150
const LIMITS = [30, 60, MOST + 1] // one past it: whether any is left
export async function backTo<T>(read: (limit: number) => Promise<T[]>, newer: (oldest: T) => boolean): Promise<{ rows: T[]; cut: boolean }> {
  for (const limit of LIMITS) {
    const rows = await read(limit)
    const more = rows.length >= limit && newer(rows.at(-1)!)
    if (!more || limit > MOST) return { rows: rows.slice(0, MOST), cut: more }
  }
  return { rows: [], cut: false }
}

// a PR's reviews as gh has them: --json reviews, a PR's first 100 in a list, and latestReviews for the ones past those (one
// a person: a later comment hides their changes requested); one in both is said once, one being written has no time
export type Review = { author?: { login?: string }; state?: string; submittedAt?: string }
const NAMED = 6
export function reviewWords(rs: Review[]) {
  const all = [...new Set(rs.map(r => `${(r.state ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim() || 'reviewed'} by ${plain(r.author?.login ?? '') || 'someone'}`))] // the same one twice: once
  return all.slice(0, NAMED).join(', ') + (all.length > NAMED ? ` and ${all.length - NAMED} more` : '')
}
