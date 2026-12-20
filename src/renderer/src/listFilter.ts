// U73: a list's quick filter (the Bots list, the Workflows index), pure: every word typed found in an item's words (its
// name, group, project, state: asks, working, off, paused…), any case; nothing typed keeps all
export type Words = (string | undefined | false | null)[]
export const matchWords = (q: string, words: Words) => (hay => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w)))(words.filter(Boolean).join(' ').toLowerCase())
export const listMatch = <T,>(items: readonly T[], q: string, wordsOf: (t: T) => Words) => (q.trim() ? items.filter(t => matchWords(q, wordsOf(t))) : [...items])
// the arrows' pick in the matches (Enter opens it): ↓ the next, ↑ the one before, kept inside the list; -1: none yet
export const stepIn = (at: number, n: number, key: string) => (n <= 0 ? -1 : key === 'ArrowDown' ? Math.min(n - 1, at + 1) : key === 'ArrowUp' ? Math.max(0, at - 1) : at)
// U75: Settings' Find: the active match kept inside the list (a new query: from its first; none found: -1); ↓↑ wrap
export const findClamp = (at: number, n: number) => (n ? Math.min(Math.max(0, at), n - 1) : -1)
// U87: the matches shown (the first FIND_MAX) and how many more there are, said under them
export const FIND_MAX = 12
export const findCut = <T,>(all: readonly T[], max = FIND_MAX) => ({ shown: all.slice(0, max), more: Math.max(0, all.length - max) })
export const findMove = (at: number, n: number, key: string) => (n && (key === 'ArrowDown' || key === 'ArrowUp') ? (findClamp(at, n) + (key === 'ArrowDown' ? 1 : -1) + n) % n : findClamp(at, n))
