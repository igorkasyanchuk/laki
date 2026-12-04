// #3: a Markdown file's diff as the page reads (Diff.tsx MdDiff): the file before (oldOf: the new one with the diff
// undone), both cut into blocks (a heading, a paragraph, a list item, a table, a quote, a code block) with their source
// lines, matched by the longest common run of blocks, a deleted block and the added one that replaced it paired when
// alike, and a pair's words diffed inside the sentence
export type MdKind = 'h' | 'li' | 'p' | 'code' | 'table' | 'quote'
export type MdBlock = { text: string; from: number; to: number; kind: MdKind }
export type MdOp = { op: 'same' | 'add' | 'del' | 'chg'; a?: MdBlock; b?: MdBlock }
export type WordOp = [string, 0 | 1 | -1] // its text; 0 the same, 1 added, -1 gone
type Line = { text: string; old?: number; new?: number }

// the file before: its new text with each hunk undone (a + line dropped, a - line put back); the gaps between hunks are
// the same on both sides. None when the text isn't the diff's new side (the file changed since)
export function oldOf(next: string, lines: Line[]): string | undefined {
  const now = next === '' ? [] : next.replace(/\r?\n$/, '').split(/\r?\n/)
  const out: string[] = []
  const text = (l: Line) => l.text.slice(1).replace(/\r$/, '')
  let n = 1 // the new side's next line not yet copied
  let o = 1 // the old side's
  const copy = (k: number) => {
    while (n < k && n <= now.length) out.push(now[n++ - 1]), o++
  }
  for (const l of lines) {
    const c = l.text[0]
    if (c === '-' && l.new === undefined && l.old !== undefined) (copy(n + l.old - o), out.push(text(l)), (o = l.old + 1))
    else if ((c === '+' || c === ' ') && l.new !== undefined) {
      if (now[l.new - 1] !== text(l)) return
      copy(l.new)
      if (c === ' ') out.push(text(l)), (o = (l.old ?? o) + 1)
      n = l.new + 1
    }
  }
  copy(Infinity)
  return out.join('\n')
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/
const ITEM = /^\s*([-*+]|\d{1,9}[.)])\s/
// its blocks, each with its first and last line (1 is the first)
export function mdBlocks(src: string): MdBlock[] {
  const lines = src === '' ? [] : src.split(/\r?\n/)
  const out: MdBlock[] = []
  let cur: { kind: MdKind; from: number; lines: string[]; fence?: string } | undefined
  const end = () => cur && (out.push({ text: cur.lines.join('\n'), from: cur.from, to: cur.from + cur.lines.length - 1, kind: cur.kind }), (cur = undefined))
  const start = (kind: MdKind, i: number, l: string, fence?: string) => (end(), (cur = { kind, from: i + 1, lines: [l], fence }))
  lines.forEach((l, i) => {
    if (cur?.fence) {
      cur.lines.push(l)
      if (l.trim().startsWith(cur.fence) && cur.lines.length > 1 && !l.trim().slice(cur.fence.length).trim()) end()
      return
    }
    const f = l.match(FENCE)
    if (f) return void start('code', i, l, f[1])
    if (!l.trim()) return void end()
    if (/^ {0,3}#{1,6}(\s|$)/.test(l)) return void (start('h', i, l), end())
    if (ITEM.test(l)) return void start('li', i, l)
    const table = /^\s*\|/.test(l)
    const quote = /^ {0,3}>/.test(l)
    if (cur && (table ? cur.kind === 'table' : quote ? cur.kind === 'quote' : cur.kind !== 'table' && cur.kind !== 'quote')) return void cur.lines.push(l)
    start(table ? 'table' : quote ? 'quote' : 'p', i, l)
  })
  end()
  return out
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const WORDS = /[\p{L}\p{N}_]+/gu
// how alike two blocks' words are (0 to 1): a pair to diff inside, or a block gone and another come
function alike(a: string, b: string) {
  const x = new Set(a.toLowerCase().match(WORDS))
  const y = new Set(b.toLowerCase().match(WORDS))
  if (!x.size && !y.size) return 1
  let both = 0
  for (const w of x) if (y.has(w)) both++
  return both / (x.size + y.size - both)
}

// the blocks of before and after, matched: the same ones, those gone and come, and a gone one paired with the one that
// replaced it (the same kind, alike) as changed. ponytail: a run of over 4M block pairs between the common head and tail
// is all gone, then all come
export function mdDiff(before: string, after: string): MdOp[] {
  const a = mdBlocks(before)
  const b = mdBlocks(after)
  const A = a.map(x => norm(x.text))
  const B = b.map(x => norm(x.text))
  let head = 0
  while (head < a.length && head < b.length && A[head] === B[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && A[a.length - 1 - tail] === B[b.length - 1 - tail]) tail++
  const ops: MdOp[] = a.slice(0, head).map((x, i) => ({ op: 'same', a: x, b: b[i] }))
  const ma = a.slice(head, a.length - tail)
  const mb = b.slice(head, b.length - tail)
  const mid: MdOp[] = []
  if (ma.length * mb.length > 4e6) mid.push(...ma.map(x => ({ op: 'del' as const, a: x })), ...mb.map(x => ({ op: 'add' as const, b: x })))
  else {
    const ka = A.slice(head, a.length - tail)
    const kb = B.slice(head, b.length - tail)
    const lcs = Array.from({ length: ma.length + 1 }, () => new Uint32Array(mb.length + 1))
    for (let i = ma.length - 1; i >= 0; i--) for (let j = mb.length - 1; j >= 0; j--) lcs[i][j] = ka[i] === kb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    let i = 0
    let j = 0
    while (i < ma.length || j < mb.length)
      if (i < ma.length && j < mb.length && ka[i] === kb[j]) mid.push({ op: 'same', a: ma[i++], b: mb[j++] })
      else if (j >= mb.length || (i < ma.length && lcs[i + 1][j] >= lcs[i][j + 1])) mid.push({ op: 'del', a: ma[i++] })
      else mid.push({ op: 'add', b: mb[j++] })
  }
  // each run of gone and come blocks: the k-th gone with the k-th come when alike, else gone then come
  for (let k = 0; k < mid.length; ) {
    if (mid[k].op === 'same') {
      ops.push(mid[k++])
      continue
    }
    const run: MdOp[] = []
    while (k < mid.length && mid[k].op !== 'same') run.push(mid[k++])
    const gone = run.filter(x => x.op === 'del')
    const come = run.filter(x => x.op === 'add')
    for (let n = 0; n < Math.max(gone.length, come.length); n++) {
      const x = gone[n]?.a
      const y = come[n]?.b
      if (x && y && x.kind === y.kind && x.kind !== 'code' && x.kind !== 'table' && alike(x.text, y.text) >= 0.3) ops.push({ op: 'chg', a: x, b: y })
      else ops.push(...(x ? [{ op: 'del' as const, a: x }] : []), ...(y ? [{ op: 'add' as const, b: y }] : []))
    }
  }
  ops.push(...a.slice(a.length - tail).map((x, i) => ({ op: 'same' as const, a: x, b: b[b.length - tail + i] })))
  return ops
}

// a changed block's words, before and after in one sentence (words, numbers, a punctuation mark, a run of spaces); none
// past 2,000 tokens a side
const TOKENS = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu
export function wordOps(before: string, after: string): WordOp[] | undefined {
  const a = before.match(TOKENS) ?? []
  const b = after.match(TOKENS) ?? []
  if (a.length > 2000 || b.length > 2000) return
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const out: WordOp[] = []
  const put = (t: string, k: 0 | 1 | -1) => (out.length && out[out.length - 1][1] === k ? (out[out.length - 1][0] += t) : out.push([t, k]))
  let i = 0
  let j = 0
  while (i < a.length || j < b.length)
    if (i < a.length && j < b.length && a[i] === b[j]) (put(a[i], 0), i++, j++)
    else if (j >= b.length || (i < a.length && lcs[i + 1][j] >= lcs[i][j + 1])) put(a[i++], -1)
    else put(b[j++], 1)
  return out
}
