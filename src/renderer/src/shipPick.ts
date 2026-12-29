// U188: the Ship sheet's Base and Reviewers, picked: whether a base is there to open a PR against, and who to suggest
const bare = (b: string) => b.trim().replace(/^origin\//, '')
// lists: baseBranches' answer, as of the last fetch; none read, or no origin's at all (another remote's name): nothing is said of it
export function baseState(base: string, lists?: { local: string[]; remote: string[] }): 'remote' | 'local' | 'unknown' | 'unread' {
  if (!lists?.remote.length || !bare(base)) return 'unread'
  return lists.remote.includes(`origin/${bare(base)}`) ? 'remote' : lists.local.includes(bare(base)) ? 'local' : 'unknown'
}

export type Suggest = { who: string; why: string }
export const suggestLeft = (l: Suggest[], value: string) => (has => l.filter((x, i) => !has.has(x.who.toLowerCase()) && l.findIndex(y => y.who.toLowerCase() === x.who.toLowerCase()) === i))(new Set(value.toLowerCase().split(',')))

// the last REVIEWERS you asked in a project, newest first, kept as its PR opened (text.ts shipDone)
const KEY = 'laki.shipReviewers'
const REVIEWERS = 5
const all = (): Record<string, string[]> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    return {}
  }
}
export const reviewersNext = (was: string[], asked: string) => [...new Set([...asked.split(',').map(x => x.trim()).filter(Boolean), ...was])].slice(0, REVIEWERS)
export const reviewersLast = (project: string) => all()[project] ?? []
export const reviewersKeep = (project: string, asked: string) => localStorage.setItem(KEY, JSON.stringify({ ...all(), [project]: reviewersNext(reviewersLast(project), asked) }))
