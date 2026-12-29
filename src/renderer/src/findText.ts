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
// U309: a long review's matching files (files: in the page's order), drawn FIND_FILES at once: those about one of them, the
// first ones when it's none of them
export const FIND_FILES = 40
export function findWindow(files: readonly string[], around: string, size = FIND_FILES): string[] {
  const i = Math.max(0, files.indexOf(around))
  const from = Math.max(0, Math.min(i - Math.floor(size / 2), files.length - size))
  return files.slice(from, from + size)
}
// a step off the file from: the matching file to draw and go to first, when the next match drawn (in to) isn't in it;
// undefined: all of them are drawn, or it's the right one
export function findFar(files: readonly string[], from: string, to: string, dir: 1 | -1, size = FIND_FILES): string | undefined {
  const i = files.indexOf(from)
  if (files.length <= size || i < 0) return
  const next = files[(i + dir + files.length) % files.length]
  return next === to ? undefined : next
}
