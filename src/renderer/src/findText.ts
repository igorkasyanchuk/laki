// ⌘F's matching (Diff.tsx DiffFind: a diff's, C10 the Reader's chat): a word in rendered text nodes' text, any case,
// each match as its node's index and offset; a step through them wraps. Pure: no DOM, the find bar's walk feeds it
export function matchesIn(texts: readonly string[], word: string, max = Infinity): [node: number, at: number][] {
  const w = word.toLowerCase()
  const out: [number, number][] = []
  if (!w) return out
  for (let n = 0; n < texts.length && out.length < max; n++) {
    const t = texts[n].toLowerCase()
    for (let j = t.indexOf(w); j >= 0 && out.length < max; j = t.indexOf(w, j + w.length)) out.push([n, j])
  }
  return out
}
// the match after (or before, by) i of n: wrapping, 0 when there are none
export const stepTo = (i: number, n: number) => (n ? (((i % n) + n) % n) : 0)
