// A tab's queue changed by hand (the strip under its terminal): where each message of the old list is in the new one, -1
// for one taken out. The queue is plain texts (state.json), so two alike are told apart by their order: the second of
// them before is the second after. An edited one is the new text most like it, so one edited while another goes isn't
// taken for the one that went. Pure: test/bot-follow.test.ts
const alike = (a: string, b: string) => {
  const n = Math.min(a.length, b.length)
  let i = 0
  while (i < n && a[i] === b[i]) i++
  let j = 0
  while (j < n - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++
  return (i + j) / Math.max(a.length, b.length, 1)
}
// the index of the nth of `text` in a list (the last there is, when there are fewer), and which one the item at i is
export const nthOf = (list: readonly string[], is: (text: string) => boolean, n = 0) => (at => at[Math.min(n, at.length - 1)] ?? -1)(list.flatMap((t, i) => (is(t) ? [i] : [])))
export const orderOf = (list: readonly string[], i: number) => list.slice(0, i).filter(t => t === list[i]).length
// from: for each new message its old place, when whoever changed the list says (the strip knows); else worked out
export function queueMap(was: readonly string[], now: readonly string[], from?: readonly number[]): number[] {
  const map = was.map(() => -1)
  if (from && from.length === now.length && new Set(from).size === from.length && from.every(i => Number.isInteger(i) && i >= 0 && i < was.length)) return from.forEach((i, j) => (map[i] = j)), map
  const free = new Set(now.keys())
  was.forEach((t, i) => (j => j !== undefined && ((map[i] = j), free.delete(j)))([...free].find(j => now[j] === t)))
  const pairs = was.flatMap((t, i) => (map[i] < 0 ? [...free].map(j => ({ i, j, like: alike(t, now[j]), off: Math.abs(i - j) })) : [])).sort((a, b) => b.like - a.like || a.off - b.off)
  for (const { i, j } of pairs) if (map[i] < 0 && free.has(j)) (map[i] = j), free.delete(j)
  return map
}
