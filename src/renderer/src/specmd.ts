// A spec's blocks (BlockNote's JSON) as the Markdown agents read: README.md, written beside spec.json on each save.
// Ported from specdrop (server/markdown.ts: blocksToMarkdown, diagramToText); a diagram block is its text (nodes and
// edges, a wireframe's components back to front) and its PNG in files/. Headings sit a level under README.md's title.

type Inline = { type: string; text?: string; href?: string; styles?: Record<string, unknown>; content?: Inline[]; props?: Record<string, any> }
export type Block = { type: string; props?: Record<string, any>; content?: Inline[] | { rows?: { cells: (Inline[] | { content?: Inline[] })[] }[] }; children?: Block[] }

// z: layer, higher on top; fill: a palette name (FILLS in diagram.tsx); in: the container it sits in (a lane, zone,
// column or quadrant's id), for the automatic layout
export type DiagramNode = { id: string; shape: string; label: string; sub?: string; tag?: string; accent?: boolean; fill?: string; x?: number; y?: number; w?: number; h?: number; z?: number; in?: string; ref?: string /* V21: what it points at (refOk) */ }
// V21: a node's ref: a laki:// link, a PR's https URL or "step: <a line of the spec's checklist>", 500 characters at most
export const refOk = (v: unknown) => (typeof v === 'string' && v.trim().length <= 500 && /^(laki:\/\/\S+|https:\/\/\S+\/(pull|merge_requests)\/\d+\S*|step:\s*\S.*)$/is.test(v.trim()) ? v.trim() : undefined)
// fromEnd, toEnd: what's drawn at each end (ENDS; unset: none at its start, an arrow at its end); line: how it runs
// (LINES; unset: step); bend: its middle segment moved by [dx, dy]
export type DiagramEdge = { id?: string; from: string; to: string; label?: string; dashed?: boolean; accent?: boolean; fromSide?: string; toSide?: string; fromEnd?: string; toEnd?: string; line?: string; bend?: [number, number] }
// dir: which way the automatic layout runs (unset: right; a tree: down)
export type Diagram = { kind: string; nodes: DiagramNode[]; edges: DiagramEdge[]; dir?: 'right' | 'down' }
export const ENDS = ['none', 'arrow', 'open', 'diamond', 'filled', 'circle', 'one', 'many']
export const LINES = ['step', 'straight', 'curve']
export const CONTAINERS = ['zone', 'lane', 'column', 'quadrant'] // drawn behind what's in them
// a sequence diagram: a participant's head, then a message every `step` down its lifeline
export const SEQ = { head: 52, step: 44 }

// a diagram file an agent wrote (<name>.diagram.json): only object nodes and edges, every field its type
const text = (v: unknown) => (v == null || v === '' ? undefined : String(v).slice(0, 1000))
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const side = (v: unknown) => (['l', 'r', 't', 'b'].includes(v as string) ? (v as string) : undefined)
const oneOf = (list: string[], v: unknown) => (list.includes(v as string) ? (v as string) : undefined)
const bend = (v: unknown): [number, number] | undefined => (Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number' && Number.isFinite(n)) ? [v[0], v[1]] : undefined)
const objects = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)).slice(0, 1000) : [])
export function normalizeDiagram(raw: unknown): Diagram | null {
  const d = (raw ?? {}) as { nodes?: unknown; edges?: unknown; kind?: unknown; dir?: unknown }
  if (!Array.isArray(d.nodes)) return null
  const nodes = objects(d.nodes)
  const ids = new Set(nodes.map(n => text(n.id)))
  let k = 0
  const fresh = () => {
    while (ids.has(`n${k}`)) k++
    ids.add(`n${k}`)
    return `n${k}`
  }
  return {
    kind: String(d.kind ?? 'flowchart'),
    nodes: nodes.map(n => ({
      id: text(n.id) ?? fresh(),
      shape: text(n.shape) ?? 'process',
      label: text(n.label) ?? '',
      sub: text(n.sub),
      tag: text(n.tag),
      accent: n.accent === true || undefined,
      fill: typeof n.fill === 'string' && /^[a-z]{1,16}$/.test(n.fill) ? n.fill : undefined,
      x: num(n.x),
      y: num(n.y),
      w: num(n.w),
      h: num(n.h),
      z: num(n.z),
      in: text(n.in),
      ref: refOk(n.ref),
    })),
    edges: objects(d.edges)
      .filter(e => text(e.from) && text(e.to))
      .map(e => ({ id: text(e.id), from: String(e.from), to: String(e.to), label: text(e.label), dashed: e.dashed === true || undefined, accent: e.accent === true || undefined, fromSide: side(e.fromSide), toSide: side(e.toSide), fromEnd: oneOf(ENDS, e.fromEnd), toEnd: oneOf(ENDS, e.toEnd), line: oneOf(LINES, e.line), bend: bend(e.bend) })),
    dir: d.dir === 'down' || d.dir === 'right' ? d.dir : undefined,
  }
}

function inline(content: Inline[] | undefined): string {
  if (!Array.isArray(content)) return ''
  return content
    .map(c => {
      if (c.type === 'link') return `[${inline(c.content)}](${c.href})`
      let t = c.text ?? ''
      if (!t) return t
      const s = c.styles ?? {}
      if (s.code) t = '`' + t + '`'
      if (s.bold) t = `**${t}**`
      if (s.italic) t = `_${t}_`
      if (s.strike) t = `~~${t}~~`
      return t
    })
    .join('')
}

// which container each node sits in: its `in`, else the smallest one that holds its middle
export function containerOf(d: Diagram): Map<string, string> {
  const boxes = d.nodes.filter(n => CONTAINERS.includes(n.shape))
  const ids = new Set(boxes.map(b => b.id))
  const out = new Map<string, string>()
  for (const n of d.nodes) {
    if (CONTAINERS.includes(n.shape)) continue
    if (n.in && ids.has(n.in)) {
      out.set(n.id, n.in)
      continue
    }
    if (n.x == null || n.y == null) continue
    const cx = n.x + (n.w ?? 0) / 2
    const cy = n.y + (n.h ?? 0) / 2
    let best: DiagramNode | undefined
    for (const b of boxes) if (b.x != null && b.y != null && b.w && b.h && cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h && (!best || b.w * b.h < best.w! * best.h!)) best = b
    if (best) out.set(n.id, best.id)
  }
  return out
}

// an arrow in words: -> (dashed -->), <- back, <-> both ways, -- no arrowheads (any other end is said after it)
const arrowOf = (e: DiagramEdge) => {
  const a = e.fromEnd === 'arrow'
  const b = (e.toEnd ?? 'arrow') === 'arrow'
  return `${a ? '<' : ''}${e.dashed ? '--' : '-'}${b ? '>' : a ? '' : '-'}`
}
const plainEnd = (v?: string) => !v || v === 'none' || v === 'arrow'

export function diagramToText(d: Diagram): string {
  const name = new Map(d.nodes.map(n => [n.id, n.label || n.id]))
  const wire = d.kind === 'wireframe'
  // a wireframe is a layout: back to front, each component under the one it sits on, with where it sits and how big it is
  const z = (n: DiagramNode) => Number(n.z) || 0
  const nodes = wire ? d.nodes.map((n, i) => [n, i] as const).sort(([a, i], [b, j]) => z(a) - z(b) || i - j).map(([n]) => n) : d.nodes
  const sized = (o: DiagramNode) => o.x != null && o.y != null && !!o.w && !!o.h
  const area = (o: DiagramNode) => o.w! * o.h!
  const kids = new Map<DiagramNode | undefined, DiagramNode[]>()
  // any other diagram: what's in a lane, zone, column or quadrant goes under it
  const holds = wire ? undefined : containerOf(d)
  const byId = new Map(d.nodes.map(n => [n.id, n]))
  nodes.forEach((n, i) => {
    // the smallest component behind it that holds all of it (a tie: the upper one)
    let on: DiagramNode | undefined = holds && byId.get(holds.get(n.id) ?? '')
    if (wire && sized(n))
      nodes.forEach((o, j) => {
        if (o === n || !sized(o) || !(j < i || (o.z == null && area(o) > area(n)))) return
        if (o.x! <= n.x! && o.y! <= n.y! && o.x! + o.w! >= n.x! + n.w! && o.y! + o.h! >= n.y! + n.h! && (!on || area(o) <= area(on))) on = o
      })
    if (!kids.has(on)) kids.set(on, [])
    kids.get(on)!.push(n)
  })
  const seq = d.kind === 'sequence'
  const lines = [`Diagram type: ${d.kind}`, wire ? 'Components, back to front (indented: sits on the one above), @ x,y w×h:' : seq ? 'Participants:' : 'Nodes:']
  const put = (n: DiagramNode, pad: string) => {
    const extra = [n.tag && `tag: ${n.tag}`, n.accent && 'highlighted', n.fill && `fill: ${n.fill}`, n.ref && `links to ${n.ref}`].filter(Boolean).join(', ')
    const at = wire && n.x != null && n.y != null ? ` @ ${n.x},${n.y}${n.w && n.h ? ` ${n.w}×${n.h}` : ''}` : ''
    lines.push(`${pad}- [${n.shape}] ${n.label || n.id}${extra ? ` (${extra})` : ''}${at}`)
    if (n.sub) for (const l of n.sub.split('\n')) lines.push(`${pad}    ${l}`)
    for (const c of kids.get(n) ?? []) put(c, pad + '  ')
  }
  for (const n of kids.get(undefined) ?? []) put(n, '')
  if (d.edges.length) lines.push(seq ? 'Messages, in order (--> a reply):' : 'Edges:')
  d.edges.forEach((e, i) =>
    lines.push(`${seq ? `${i + 1}.` : '-'} ${name.get(e.from) ?? e.from} ${arrowOf(e)} ${name.get(e.to) ?? e.to}${e.label ? ` : ${e.label}` : ''}${plainEnd(e.fromEnd) && plainEnd(e.toEnd) ? '' : ` [${e.fromEnd ?? 'none'} to ${e.toEnd ?? 'arrow'}]`}`),
  )
  return lines.join('\n')
}

// ---------- the automatic layout: where a node without x and y goes (an agent's diagram), or every node (the editor's Tidy)
type Size = (n: DiagramNode) => [number, number]
type At = { x: number; y: number; w?: number; h?: number }
const inner = (d: Diagram) => d.nodes.filter(n => !CONTAINERS.includes(n.shape))
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)

export function layoutDiagram(d: Diagram, size: Size, force = false): Diagram {
  d = { ...d, nodes: d.nodes ?? [], edges: d.edges ?? [] } // output rows are written by anyone
  const todo = (n: DiagramNode) => force || n.x == null || n.y == null
  if (!d.nodes.some(todo)) return d
  const lay = force ? d : { ...d, nodes: d.nodes.filter(todo) } // only the ones to place: a placed one stays out of their way
  const at =
    d.kind === 'sequence' ? seqLayout(lay, size) : d.kind === 'mindmap' || d.kind === 'tree' ? treeLayout(lay, size, d.kind === 'mindmap') : lay.nodes.some(n => n.shape === 'column' || n.shape === 'quadrant') ? boxLayout(lay, size) : bandLayout(lay, size)
  return {
    ...d,
    nodes: d.nodes.map(n => {
      const p = at.get(n.id)
      return p && todo(n) ? { ...n, ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Math.round(v)])) } : n
    }),
    // laid out again: each arrow leaves by the side that now faces its target
    edges: force ? d.edges.map(({ fromSide: _f, toSide: _t, bend: _b, ...e }) => e) : d.edges,
  }
}

// layers along the arrows (left to right, or top down: dir), each level centered on the others; a lane or a zone is a
// band across them, so what's in one never lands in another
function bandLayout(d: Diagram, size: Size): Map<string, At> {
  const lanes = d.nodes.some(n => n.shape === 'lane')
  const down = d.dir === 'down' && !lanes
  const holds = containerOf(d)
  const all = inner(d)
  const incoming = new Set(d.edges.map(e => e.to))
  const level = new Map<string, number>()
  const queue = all.filter(n => !incoming.has(n.id)).map(n => n.id)
  if (!queue.length && all[0]) queue.push(all[0].id)
  queue.forEach(id => level.set(id, 0))
  for (let i = 0; i < queue.length; i++)
    for (const e of d.edges)
      if (e.from === queue[i] && !level.has(e.to)) {
        level.set(e.to, level.get(queue[i])! + 1)
        queue.push(e.to)
      }
  const lv = (n: DiagramNode) => level.get(n.id) ?? 0
  const M = down ? 1 : 0 // the axis the arrows run along, in [w, h]
  const C = down ? 0 : 1
  // levels 240 apart and rows 120 (top down: 120 and 200), more where a node is bigger (screens, tables)
  const widest = new Map<number, number>()
  for (const n of all) widest.set(lv(n), Math.max(widest.get(lv(n)) ?? 0, size(n)[M]))
  const mainAt: number[] = []
  let total = 0
  for (let l = 0; l <= Math.max(0, ...all.map(lv)); l++) {
    mainAt[l] = total
    total += Math.max(down ? 120 : 240, (widest.get(l) ?? 0) + 80)
  }
  const step = (n: DiagramNode) => Math.max(down ? 200 : 120, size(n)[C] + 40)
  const boxes = d.nodes.filter(n => CONTAINERS.includes(n.shape))
  const out = new Map<string, At>()
  let start = 0
  for (const band of [...boxes.map(b => b.id), '']) {
    const box = boxes.find(b => b.id === band)
    const mine = all.filter(n => (holds.get(n.id) ?? '') === band)
    if (!mine.length && !box) continue
    const pad = !box ? 0 : box.shape === 'lane' ? 16 : 36
    const extent = new Map<number, number>()
    for (const n of mine) extent.set(lv(n), (extent.get(lv(n)) ?? 0) + step(n))
    const across = Math.max(mine.length ? 0 : 88, ...extent.values())
    const next = new Map<number, number>()
    for (const n of mine) {
      const c = next.get(lv(n)) ?? (across - extent.get(lv(n))!) / 2
      next.set(lv(n), c + step(n))
      const m = mainAt[lv(n)]
      const cross = start + pad + c + (step(n) - size(n)[C]) / 2
      out.set(n.id, down ? { x: cross, y: m } : { x: m, y: cross })
    }
    if (box?.shape === 'lane') out.set(box.id, { x: -56, y: start, w: total + 56, h: across + pad * 2 })
    else if (box) {
      const at = mine.map(n => ({ ...out.get(n.id)!, s: size(n) }))
      const x0 = mine.length ? Math.min(...at.map(a => a.x)) - 24 : down ? start : 0
      const y0 = mine.length ? Math.min(...at.map(a => a.y)) - pad : down ? 0 : start
      out.set(box.id, mine.length ? { x: x0, y: y0, w: Math.max(...at.map(a => a.x + a.s[0])) + 24 - x0, h: Math.max(...at.map(a => a.y + a.s[1])) + 24 - y0 } : { x: x0, y: y0 })
    }
    start += across + pad * 2 + (box && box.shape !== 'lane' ? 40 : 0)
  }
  return out
}

// a roadmap's columns side by side and a matrix's quadrants two by two, what's in each stacked under its label
function boxLayout(d: Diagram, size: Size): Map<string, At> {
  const holds = containerOf(d)
  const out = new Map<string, At>()
  const boxes = d.nodes.filter(n => n.shape === 'column' || n.shape === 'quadrant')
  const members = (id: string) => inner(d).filter(n => holds.get(n.id) === id)
  const need = (b: DiagramNode): [number, number] => {
    const ms = members(b.id)
    return [Math.max(size(b)[0], ...ms.map(m => size(m)[0] + 32)), Math.max(size(b)[1], 52 + sum(ms.map(m => size(m)[1] + 12)))]
  }
  const fill = (b: DiagramNode, x: number, y: number, w: number, h: number) => {
    out.set(b.id, { x, y, w, h })
    let at = y + 44
    for (const m of members(b.id)) {
      out.set(m.id, { x: x + 16, y: at })
      at += size(m)[1] + 12
    }
  }
  const cols = boxes.filter(b => b.shape === 'column')
  const tall = Math.max(0, ...cols.map(c => need(c)[1]))
  let x = 0
  for (const c of cols) {
    fill(c, x, 0, need(c)[0], tall)
    x += need(c)[0] + 16
  }
  const quads = boxes.filter(b => b.shape === 'quadrant')
  const w = Math.max(0, ...quads.map(q => need(q)[0]))
  const h = Math.max(0, ...quads.map(q => need(q)[1]))
  quads.forEach((q, i) => fill(q, x + (i % 2) * w, Math.floor(i / 2) * h, w, h))
  if (quads.length) x += Math.min(2, quads.length) * w + 16
  // what's in none of them: beside them, top down
  let y = 0
  for (const n of d.nodes)
    if (!out.has(n.id)) {
      out.set(n.id, { x: x + 24, y })
      y += size(n)[1] + 16
    }
  return out
}

// a tree of the arrows, each node under the first one that reaches it, centered on its children: top down, or a mind
// map's: the main idea in the middle, its branches to both sides
function treeLayout(d: Diagram, size: Size, sides: boolean): Map<string, At> {
  const nodes = inner(d)
  const byId = new Map(nodes.map(n => [n.id, n]))
  const kids = new Map<string, string[]>()
  const incoming = new Set(d.edges.filter(e => e.from !== e.to && byId.has(e.from)).map(e => e.to))
  const roots = nodes.filter(n => !incoming.has(n.id)).map(n => n.id)
  if (!roots.length && nodes[0]) roots.push(nodes[0].id)
  const seen = new Set(roots)
  const grow = (from: number) => {
    for (let i = from; i < queue.length; i++)
      for (const e of d.edges)
        if (e.from === queue[i] && byId.has(e.to) && !seen.has(e.to)) {
          seen.add(e.to)
          kids.set(e.from, [...(kids.get(e.from) ?? []), e.to])
          queue.push(e.to)
        }
  }
  const queue = [...roots]
  grow(0)
  for (const n of nodes)
    if (!seen.has(n.id)) {
      // a loop no root reaches: a tree of its own
      seen.add(n.id)
      roots.push(n.id)
      queue.push(n.id)
      grow(queue.length - 1)
    }
  const down = !sides
  const M = down ? 1 : 0
  const C = down ? 0 : 1
  const gapM = down ? 56 : 64
  const gapC = down ? 24 : 14
  const of = (id: string) => size(byId.get(id)!)
  const spans = new Map<string, number>()
  const span = (id: string): number => spans.get(id) ?? (spans.set(id, Math.max(of(id)[C] + gapC, sum((kids.get(id) ?? []).map(span)))), spans.get(id)!)
  const out = new Map<string, At>()
  // sign: which way its children go along the main axis (-1: main is its far edge)
  const put = (id: string, main: number, cross: number, sign: number) => {
    const list = kids.get(id) ?? []
    const m = sign > 0 ? main : main - of(id)[M]
    const c = cross + span(id) / 2 - of(id)[C] / 2
    out.set(id, down ? { x: c, y: m } : { x: m, y: c })
    row(list, main + sign * (of(id)[M] + gapM), cross + (span(id) - sum(list.map(span))) / 2, sign)
  }
  const row = (list: string[], main: number, cross: number, sign: number) => {
    for (const k of list) {
      put(k, main, cross, sign)
      cross += span(k)
    }
  }
  let cross = 0
  for (const r of roots) {
    const all = kids.get(r) ?? []
    if (sides && all.length > 1) {
      const right = all.filter((_, i) => i % 2 === 0)
      const left = all.filter((_, i) => i % 2 === 1)
      const [w, h] = of(r)
      const s = Math.max(h + gapC, sum(right.map(span)), sum(left.map(span)))
      out.set(r, { x: 0, y: cross + s / 2 - h / 2 })
      row(right, w + gapM, cross + (s - sum(right.map(span))) / 2, 1)
      row(left, -gapM, cross + (s - sum(left.map(span))) / 2, -1)
      cross += s + 40
    } else {
      put(r, 0, cross, 1)
      cross += span(r) + 40
    }
  }
  return out
}

// a sequence: the participants in a row, each lifeline long enough for every message; anything else (notes) beside them
function seqLayout(d: Diagram, size: Size): Map<string, At> {
  const out = new Map<string, At>()
  const h = Math.max(240, SEQ.head + SEQ.step * (d.edges.length + 1) + 16)
  let x = 0
  for (const n of d.nodes.filter(n => n.shape === 'participant')) {
    out.set(n.id, { x, y: 0, h })
    x += Math.max(220, size(n)[0] + 70)
  }
  let y = 0
  for (const n of d.nodes)
    if (!out.has(n.id)) {
      out.set(n.id, { x: x + 20, y })
      y += size(n)[1] + 20
    }
  return out
}

function block(b: Block, depth: number, n: number): string {
  const pad = '  '.repeat(depth)
  const p = b.props ?? {}
  const text = inline(Array.isArray(b.content) ? b.content : undefined)
  let out: string
  switch (b.type) {
    case 'heading':
      out = `${'#'.repeat(Math.min(6, (p.level ?? 1) + 1))} ${text}`
      break
    case 'bulletListItem':
      out = `${pad}- ${text}`
      break
    case 'numberedListItem':
      out = `${pad}${n}. ${text}`
      break
    case 'checkListItem':
      out = `${pad}- [${p.checked ? 'x' : ' '}] ${text}`
      break
    case 'quote':
      out = `> ${text}`
      break
    case 'codeBlock':
      out = '```' + (p.language ?? '') + '\n' + text + '\n```'
      break
    case 'image':
      out = `![${p.caption || p.name || 'image'}](${p.url})`
      break
    case 'file':
    case 'video':
    case 'audio':
      out = `Attachment: [${p.name || 'file'}](${p.url})${p.caption ? ` — ${p.caption}` : ''}`
      break
    case 'table': {
      const cells = (Array.isArray(b.content) ? [] : (b.content?.rows ?? [])).map(r => r.cells)
      const rows = cells.map(r => '| ' + r.map(c => inline(Array.isArray(c) ? c : c.content)).join(' | ') + ' |')
      if (rows.length) rows.splice(1, 0, '|' + ' --- |'.repeat(cells[0].length))
      out = rows.join('\n')
      break
    }
    case 'diagram': {
      let d: Diagram | null = null
      try {
        d = JSON.parse(p.data)
      } catch {}
      out = d ? '```text\n' + diagramToText(d) + '\n```' : ''
      if (p.png) out += `\n\n![Diagram](${p.png})`
      break
    }
    default:
      out = pad + text
  }
  const kids = childBlocks(b.children ?? [], depth + 1)
  return kids ? `${out}\n${kids}` : out
}

function childBlocks(blocks: Block[], depth: number): string {
  let n = 0
  return blocks.map(b => block(b, depth, b.type === 'numberedListItem' ? ++n : (n = 0))).join('\n')
}

export function blocksToMarkdown(blocks: Block[]): string {
  let n = 0
  const parts: string[] = []
  let prev = ''
  for (const b of blocks) {
    const md = block(b, 0, b.type === 'numberedListItem' ? ++n : (n = 0))
    // list items stay tight, everything else separated by a blank line
    if (parts.length && !(/ListItem$/.test(b.type) && /ListItem$/.test(prev))) parts.push('')
    parts.push(md)
    prev = b.type
  }
  return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

// README.md back to what the editor's Markdown parser takes: its title line out, headings a level up (as written),
// outside code blocks. ponytail: a diagram comes back as its text (a code block), not a drawing
export function readmeBody(md: string) {
  let code = false
  return md
    .replace(/\r/g, '')
    .replace(/^#\s+.*\n+/, '')
    .split('\n')
    .map(l => {
      if (/^\s*(```|~~~)/.test(l)) code = !code
      return !code && /^#{2,6}\s/.test(l) ? l.slice(1) : l
    })
    .join('\n')
}

// ---------- README.md changed outside the editor (Laki AI's laki_plan_edit, an agent's edit): back into blocks
// its ```diagram blocks (the diagram as JSON, an agent's way to draw one into the spec) out, a marker line in each one's place
const MARK = 'LAKI-DIAGRAM-'
export function liftDiagrams(md: string): { md: string; diagrams: Diagram[] } {
  const diagrams: Diagram[] = []
  const out = md.replace(/^```diagram[^\n]*\n([\s\S]*?)\n```[ \t]*$/gm, (all, body: string) => {
    try {
      const d = normalizeDiagram(JSON.parse(body))
      if (!d) return all
      diagrams.push(d)
      return `\n${MARK}${diagrams.length - 1}\n`
    } catch {
      return all // not JSON: stays a code block, to be seen and fixed
    }
  })
  return { md: out, diagrams }
}

// what a block is told by: its Markdown (a drawing's: its text, without its picture's line; a code block's without its language)
const keyOf = (b: Block) => {
  const md = block(b, 0, 1).trim()
  return b.type === 'diagram' ? md.split('\n\n![Diagram](')[0].replace(/^```\w*/, '```') : b.type === 'codeBlock' ? md.replace(/^```\w*/, '```') : md
}
// the blocks README.md parsed into, with what Markdown can't carry put back: a block whose text came back the same is
// the old one itself (a drawing with its places, an attachment, its colors), and a marker is its new diagram
export function restoreBlocks(parsed: Block[], old: Block[] = [], diagrams: Diagram[] = []): Block[] {
  const was = new Map<string, Block[]>()
  for (const b of old) was.set(keyOf(b), [...(was.get(keyOf(b)) ?? []), b])
  const out: Block[] = []
  for (let i = 0; i < parsed.length; i++) {
    const b = parsed[i]
    const next = parsed[i + 1]
    const m = b.type === 'paragraph' && new RegExp(`^${MARK}(\\d+)$`).exec(inline(Array.isArray(b.content) ? b.content : undefined).trim())
    const d = m ? diagrams[Number(m[1])] : undefined
    const same = d ? undefined : was.get(keyOf(b))?.shift()
    if (d) out.push({ type: 'diagram', props: { kind: d.kind, data: JSON.stringify(d), png: '' } })
    else out.push(same ?? b)
    // the picture's line under a drawing: the block's own again (a new drawing's old picture: gone)
    const png = d ? /^!\[Diagram\]\(/.test(next ? block(next, 0, 1) : '') : same?.type === 'diagram' && !!same.props?.png && next?.type === 'image' && next.props?.url === same.props.png
    if (png) i++
  }
  return out
}
