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
// a step off the file from: the matching file to draw and go to first, unless it's drawn and marked (has) already: the next
// match on the page leads there. to: the file that one is in, never enough by itself: every file's head is on the page, its
// path with the word maybe, its lines not drawn. '': from had none after all, the one past it whatever is drawn
export function findFar(files: readonly string[], drawn: ReadonlySet<string>, from: string, to: string, dir: 1 | -1, has: (file: string) => boolean = () => false): string | undefined {
  const i = files.indexOf(from)
  const next = i < 0 ? to : files[(i + dir + files.length) % files.length]
  return files.includes(next) && !(to && drawn.has(next) && has(next)) ? next : undefined
}
// U369: the hits' ticks beside the scrollbar: tops (each hit's distance from the top of what scrolls, total high) on a track
// px high, those under gap px of the one before in its tick; hits: which, as counted, the first where a click goes
export function ticksOf(tops: readonly number[], total: number, track: number, gap = 2): { y: number; hits: number[] }[] {
  const out: { y: number; hits: number[] }[] = []
  if (total <= 0 || track <= 0) return out
  for (const [top, i] of tops.map((t, i) => [t, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const y = Math.max(0, Math.min(track - gap, (top / total) * track))
    const last = out.at(-1)
    last && y - last.y < gap ? last.hits.push(i) : out.push({ y, hits: [i] })
  }
  return out
}
