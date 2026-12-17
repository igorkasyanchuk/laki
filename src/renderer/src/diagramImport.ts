// F32: a Mermaid flowchart (flowchart or graph) as a diagram of Laki's, the other way of diagramExport.ts' diagramToMermaid:
// its nodes and their shapes, its arrows (dashed, thick, both ways, no head, a circle) and their words, its subgraphs as
// zones, its direction. A line it can't read is left out whole and counted; what only styles (classDef, style, click) is
// too. Pure: test/diagram-import.test.ts. ponytail: no class, shape or icon of Mermaid 11's @{…} beyond the common ones; a
// subgraph in a subgraph is a zone beside it; RL and BT run as LR and TD
import type { Diagram, DiagramEdge, DiagramNode } from './specmd.ts'

export const MERMAID_MAX = 200_000
const NODES_MAX = 500
const EDGES_MAX = 2000 // a & b --> c & d is every pair: capped before they're made
export type Imported = { diagram: Diagram; skipped: number } | { why: string }
export const isMermaid = (text: string) => /^\s*(?:```\s*mermaid\s*\n\s*)?(?:---\n[\s\S]{0,2000}?\n---\s*)?(?:%%[^\n]*\n\s*)*(?:flowchart|graph)(?:-elk)?(?:\s+(?:TB|TD|BT|RL|LR))?\s*(?:[;\n]|$)/i.test(text)

const NAMED: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', nbsp: ' ' }
const wordsOf = (raw: string) => {
  const t = raw.trim().replace(/^"([\s\S]*)"$/, '$1').replace(/^`([\s\S]*)`$/, '$1')
  return t
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^<>]{0,200}>/gi, '')
    .replace(/[#&](\d{1,7});/g, (all, n: string) => (Number(n) > 0 && Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : all))
    .replace(/[#&]([a-z]+);/gi, (all, n: string) => NAMED[n.toLowerCase()] ?? all)
    .trim()
    .slice(0, 1000)
}
// a node's brackets, the longest first, and the shape each is
const SHAPES: [string, string, string][] = [
  ['(((', ')))', 'final'], ['((', '))', 'terminal'], ['([', '])', 'terminal'], ['[[', ']]', 'queue'], ['[(', ')]', 'database'],
  ['[/', '/]', 'io'], ['[\\', '\\]', 'io'], ['[/', '\\]', 'io'], ['[\\', '/]', 'io'], ['{{', '}}', 'process'], ['[', ']', 'process'], ['(', ')', 'process'], ['{', '}', 'decision'], ['>', ']', 'note'],
]
const NEW_SHAPES: Record<string, string> = { diam: 'decision', diamond: 'decision', decision: 'decision', cyl: 'database', db: 'database', database: 'database', cylinder: 'database', stadium: 'terminal', terminal: 'terminal', pill: 'terminal', circle: 'terminal', circ: 'terminal', 'lean-r': 'io', 'lean-l': 'io', 'in-out': 'io', 'out-in': 'io', doc: 'note', document: 'note', braces: 'note', comment: 'note' }
const ID = /^[\p{L}\p{N}_]+(?:[-.](?=[\p{L}\p{N}_])[\p{L}\p{N}_]+)*/u // a-b and a.b, never the start of an arrow (a-->b, a-.->b)
const HEAD: Record<string, string> = { '>': 'arrow', '<': 'arrow', o: 'circle', x: 'arrow' }

// statements: by line and ;, neither inside quotes or brackets
function statements(text: string): string[] {
  const out: string[] = []
  let now = ''
  let quoted = false
  let deep = 0
  for (const c of text) {
    if (c === '"') quoted = !quoted
    else if (!quoted && '[({'.includes(c)) deep++
    else if (!quoted && '])}'.includes(c)) deep = Math.max(0, deep - 1)
    // a quote or a bracket never shut doesn't swallow the rest: a line's end ends it, but for a quoted label's own break
    if (c === '\n' ? !quoted || !deep : c === ';' && !quoted && !deep) out.push(now), (now = ''), (quoted = false), (deep = 0)
    else now += c
  }
  return [...out, now].map(l => l.trim()).filter(Boolean)
}

type Link = Pick<DiagramEdge, 'label' | 'dashed' | 'accent' | 'fromEnd' | 'toEnd'> & { none?: true }
// an arrow at the start of s: what it's like, and what follows it
function linkAt(s: string): [Link, string] | undefined {
  let m = /^~~~+/.exec(s)
  if (m) return [{ none: true }, s.slice(m[0].length)]
  const of = (from: string | undefined, to: string | undefined, o: Link): Link => ({ ...o, ...(from && { fromEnd: HEAD[from] }), ...(to ? HEAD[to] !== 'arrow' && { toEnd: HEAD[to] } : { toEnd: 'none' }) })
  for (const [whole, open, close, look] of [
    [/^([<ox])?(?:--+([>ox])|---+)/, /^([<ox])?--(?![->ox])/, /(?:--+([>ox])|---+)/, {}],
    [/^([<ox])?-\.+-([>ox])?/, /^([<ox])?-\.(?![.-])/, /\.+-([>ox])?/, { dashed: true }],
    [/^([<ox])?(?:==+([>ox])|===+)/, /^([<ox])?==(?![=>ox])/, /(?:==+([>ox])|===+)/, { accent: true }],
  ] as [RegExp, RegExp, RegExp, Link][]) {
    if ((m = whole.exec(s))) {
      const rest = s.slice(m[0].length)
      const l = /^\s*\|("[^"]*"|[^|]*)\|/.exec(rest)
      const label = l ? wordsOf(l[1]) : ''
      return [of(m[1], m[2], { ...look, ...(label && { label }) }), rest.slice(l ? l[0].length : 0)]
    }
    if ((m = open.exec(s))) {
      const rest = s.slice(m[0].length)
      const q = /^\s*"[^"]*"/.exec(rest)?.[0].length ?? 0 // its words may hold dashes when they're quoted
      const end = close.exec(rest.slice(q))
      if (!end) continue
      const label = wordsOf(rest.slice(0, q + end.index))
      return [of(m[1], end[1], { ...look, ...(label && { label }) }), rest.slice(q + end.index + end[0].length)]
    }
  }
  return undefined
}

type Seen = { id: string; shape?: string; label?: string }
function nodeAt(s: string): [Seen, string] | undefined {
  const id = ID.exec(s)?.[0]
  if (!id) return undefined
  let rest = s.slice(id.length)
  const out: Seen = { id }
  const at = /^@\{([^}]*)\}/.exec(rest)
  if (at) {
    const shape = /\bshape\s*:\s*"?([\w-]+)/.exec(at[1])?.[1]
    const label = /\blabel\s*:\s*("[^"]*"|[^,}]+)/.exec(at[1])?.[1]
    out.shape = NEW_SHAPES[shape ?? ''] ?? 'process'
    if (label) out.label = wordsOf(label)
    rest = rest.slice(at[0].length)
  } else
    for (const [open, close, shape] of SHAPES) {
      if (!rest.startsWith(open)) continue
      const q = /^\s*"[^"]*"\s*/.exec(rest.slice(open.length))?.[0].length ?? 0 // quoted: its brackets are words
      const end = rest.indexOf(close, open.length + q)
      if (end < 0 || (q && end !== open.length + q)) continue
      out.shape = shape
      out.label = wordsOf(rest.slice(open.length, end))
      rest = rest.slice(end + close.length)
      break
    }
  return [out, rest.replace(/^:::[\w-]+(?:,[\w-]+)*/, '')]
}

// a chain: a & b --> c -->|no| d; undefined: not one, whole (a word left over too)
function chain(line: string): { nodes: Seen[]; edges: DiagramEdge[] } | undefined {
  const nodes: Seen[] = []
  const edges: DiagramEdge[] = []
  const group = (s: string): [Seen[], string] | undefined => {
    const l: Seen[] = []
    for (;;) {
      const n = nodeAt(s.trimStart())
      if (!n) return undefined
      l.push(n[0])
      s = n[1].trimStart()
      if (!s.startsWith('&')) return [l, s]
      s = s.slice(1)
    }
  }
  let g = group(line)
  if (!g) return undefined
  nodes.push(...g[0])
  while (g[1]) {
    const link = linkAt(g[1].replace(/^[\w-]+@(?=[-=<~ox])/, '')) // Mermaid 11's name for an arrow (e1@-->)
    const next: [Seen[], string] | undefined = link && group(link[1])
    if (!link || !next || edges.length + g[0].length * next[0].length > EDGES_MAX) return undefined
    nodes.push(...next[0])
    const { none, ...look } = link[0]
    if (!none) for (const a of g[0]) for (const b of next[0]) edges.push({ from: a.id, to: b.id, ...look })
    g = next
  }
  return { nodes, edges }
}

export function mermaidToDiagram(text: string): Imported {
  if (text.length > MERMAID_MAX) return { why: `Too long: ${MERMAID_MAX.toLocaleString('en')} characters at most` }
  const src = text
    .replace(/\r\n?/g, '\n')
    .replace(/^\s*```\s*mermaid[^\n]*\n([\s\S]*?)(?:\n\s*```[\s\S]*)?$/i, '$1')
    .replace(/^\s*---\n[\s\S]*?\n---\s*(?:\n|$)/, '')
    .replace(/^\s*%%.*$/gm, '')
  const [head = '', ...lines] = statements(src)
  const h = /^(?:flowchart|graph)(?:-elk)?(?:\s+(TB|TD|BT|RL|LR))?$/i.exec(head)
  if (!h) return { why: head ? 'Only a flowchart: its first line is flowchart LR, or graph TD' : 'Nothing yet' }
  const dir = /^(LR|RL)$/i.test(h[1] ?? '') ? 'right' : 'down'
  const nodes = new Map<string, DiagramNode>()
  const edges: DiagramEdge[] = []
  const within: string[] = [] // the subgraphs open now, the innermost last
  let skipped = 0
  const note = new Set<string>()
  for (const l of lines) {
    const sub = /^subgraph\b\s*(.*)$/i.exec(l)
    if (sub) {
      const n = nodeAt(sub[1].replace(/^(\S+)\s+(?=\[)/, '$1')) // id [Its title]
      const named = n?.[0].label !== undefined && !n[1].trim()
      const id = named ? n[0].id : /^\s*"?([^"]*?)"?\s*$/.exec(sub[1])![1] || `subgraph ${nodes.size + 1}`
      const label = named ? n[0].label! : wordsOf(sub[1])
      nodes.delete(id) // an arrow named it before
      nodes.set(id, { id, shape: 'zone', label })
      within.push(id)
      continue
    }
    if (/^end$/i.test(l)) {
      if (!within.pop()) skipped++
      continue
    }
    if (/^direction\s+(TB|TD|BT|RL|LR)$/i.test(l)) continue // a subgraph's own way: Tidy runs one way for all
    const cls = /^class\s+([\w.,\s-]+?)\s+([\w-]+)$/.exec(l)
    if (cls && cls[2] === 'note') {
      for (const id of cls[1].split(',')) note.add(id.trim())
      continue
    }
    const c = /^(classDef|class|style|linkStyle|click|accTitle|accDescr)\b/.test(l) ? undefined : chain(l)
    if (!c || edges.length + c.edges.length > EDGES_MAX || nodes.size + new Set(c.nodes.flatMap(n => (nodes.has(n.id) ? [] : n.id))).size > NODES_MAX) {
      skipped++
      continue
    }
    for (const n of c.nodes) {
      const had = nodes.get(n.id)
      const box = within.at(-1)
      if (had?.shape === 'zone') continue
      nodes.set(n.id, { ...(had ?? { id: n.id, shape: 'process', label: n.id }), ...(n.shape && { shape: n.shape }), ...(n.label !== undefined && { label: n.label }), ...(box && !had?.in && { in: box }) })
    }
    edges.push(...c.edges)
  }
  for (const id of note) if (nodes.has(id)) nodes.get(id)!.shape = 'note'
  return { diagram: { kind: 'flowchart', dir, nodes: [...nodes.values()], edges }, skipped }
}
