// R100: GitHub's Viewed marks clicked faster than GitHub answers (Diff.tsx useGhViewed): each click numbers its files;
// a failed call puts back only the files no later click has changed since, never over a newer pick. Pure: its test
// is test/gh-viewed.test.ts
export function viewedMarks() {
  const seq: Record<string, number> = {}
  return {
    // a click's files, each its number now
    mark: (ps: string[]) => Object.fromEntries(ps.map(p => [p, (seq[p] = (seq[p] ?? 0) + 1)])),
    // what a failed click puts back: its files as they were, those still at its number
    back: <V>(ps: string[], seen: Record<string, number>, was: Record<string, V>) => Object.fromEntries(ps.filter(p => seq[p] === seen[p]).map(p => [p, was[p]])),
  }
}
