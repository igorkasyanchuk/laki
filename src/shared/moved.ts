// V28: lines taken out in one place and added in another: a moved block is one run of at least MOVED_LINES lines with words
// and MOVED_CHARS characters (spaces aside), alike but for the spaces around each line; a line edited inside it stays
// plain. Found from a line there's one of on each side of the whole diff, then grown both ways, so what repeats (a
// license, the same three closing lines) is never paired. id: the pair's; to: its taken out half; file, line: the other
// half's; head: the half's first line. ponytail: over MOVED_MAX changed lines, none
export type Moved = { id: number; to: boolean; file: string; line: number; head: boolean }
const MOVED_LINES = 3
const MOVED_CHARS = 40
const MOVED_MAX = 20_000
export function movedBlocks<T extends { text: string; old?: number; new?: number; hunk?: number }>(files: Iterable<readonly [string, { lines: T[] }]>) {
  const out = new Map<T, Moved>()
  type Run = { file: string; ls: T[]; keys: string[] }
  type Seen = { old: number; new: number; at: { old?: [Run, number]; new?: [Run, number] } }
  const seen = new Map<string, Seen>()
  const gone: Run[] = []
  let n = 0
  for (const [file, { lines }] of files) {
    let run: Run | undefined
    let was = ''
    for (const l of lines) {
      const side = (l.old === undefined) === (l.new === undefined) ? undefined : l.new === undefined ? 'old' : 'new'
      if (!side) {
        run = undefined
        continue
      }
      if (++n > MOVED_MAX) return out
      if (!run || was !== `${side}${l.hunk}`) (run = { file, ls: [], keys: [] }), side === 'old' && gone.push(run)
      was = `${side}${l.hunk}`
      const key = l.text.slice(1).trim()
      run.ls.push(l), run.keys.push(key)
      if (!key) continue
      const k = seen.get(key) ?? { old: 0, new: 0, at: {} }
      k[side]++, (k.at[side] = [run, run.ls.length - 1]), seen.set(key, k)
    }
  }
  let id = 0
  for (const a of gone)
    for (let i = 0; i < a.ls.length; i++) {
      const k = seen.get(a.keys[i])
      if (out.has(a.ls[i]) || k?.old !== 1 || k.new !== 1) continue
      const [b, j] = k.at.new!
      const same = (d: number) => a.keys[i + d] !== undefined && a.keys[i + d] === b.keys[j + d] && !out.has(a.ls[i + d]) && !out.has(b.ls[j + d])
      const at = [0]
      for (const step of [-1, 1]) for (let d = step; same(d) || same(d + step); d += step) if (same(d)) at.push(d) // one line edited: past it
      const words = at.map(d => a.keys[i + d]).filter(Boolean)
      if (words.length < MOVED_LINES || words.join('').replace(/\s/g, '').length < MOVED_CHARS) continue
      const top = Math.min(...at)
      const line = (r: Run, x: number) => (r.ls[x].old ?? r.ls[x].new)!
      id++
      for (const d of at) {
        out.set(a.ls[i + d], { id, to: true, file: b.file, line: line(b, j + top), head: d === top })
        out.set(b.ls[j + d], { id, to: false, file: a.file, line: line(a, i + top), head: d === top })
      }
    }
  return out
}
