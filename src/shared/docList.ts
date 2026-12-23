// V83: a Word document's list items (daemon/doc.ts readDoc) as lists: what an item's mark reads, and which items make one
// list, its nested ones inside. Pure: test/doc.test.ts
export type ListKind = 'bullet' | 'decimal' | 'letter' | 'roman'
export type Item = { t: string; n?: number /* its depth, from 0 */; kind: ListKind; up?: true /* A, I */; i?: number /* its number; a bullet has none */ }
export type List = { kind: ListKind; up?: true; start: number; depth: number; items: { t: string; in: List[] }[] }

const ROMAN: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]
const roman = (i: number) => ROMAN.reduce((s, [v, r]) => (s += r.repeat(Math.floor(i / v)), (i %= v), s), '')
// 26 z, 27 aa, 28 ab: as the page's own <ol type="a"> counts
const letters = (i: number): string => (i > 0 ? letters(Math.floor((i - 1) / 26)) + String.fromCharCode(97 + ((i - 1) % 26)) : '')

/** "3.", "c.", "III." or a bullet, for where a list is text (the gallery's thumbnail, an agent's read). */
export function itemMark({ kind = 'bullet', up, i = 0 }: Pick<Item, 'kind' | 'up' | 'i'>) {
  if (kind === 'bullet') return '•'
  const s = (kind !== 'decimal' && i > 0 && i < 4000 && (kind === 'letter' ? letters(i) : roman(i))) || String(i)
  return `${up ? s.toUpperCase() : s}.`
}

/** A run of items as lists: a deeper one goes inside the item before it; another kind, or a number that isn't the next, starts a new list.
 * One with no kind (a daemon from before the numbers sends none): a bullet. */
export function listsOf(items: Item[]): List[] {
  const out: List[] = []
  for (let at = 0; at < items.length; ) {
    const { n: depth = 0, kind = 'bullet', up, i = 1 } = items[at]
    const list: List = { kind, ...(up && { up }), start: i, depth, items: [] }
    while (at < items.length) {
      const x = items[at]
      if ((x.n ?? 0) !== depth || (x.kind ?? 'bullet') !== kind || x.up !== up || (kind !== 'bullet' && x.i !== i + list.items.length)) break
      const from = ++at
      while (at < items.length && (items[at].n ?? 0) > depth) at++
      list.items.push({ t: x.t, in: listsOf(items.slice(from, at)) })
    }
    out.push(list)
  }
  return out
}
