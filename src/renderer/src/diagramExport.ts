// F23: a diagram out of Laki: as Mermaid (GitHub, Notion and most wikis draw it) and as an SVG that stands alone (Figma, a
// slide). Both from the model, never the page: no theme variable, class or id of the app's in them. Pure:
// test/diagram-export.test.ts, which reads the Mermaid back with Mermaid's own parser. Copied by diagram.tsx
import { getBezierPath, getSmoothStepPath, getStraightPath, type Position } from '@xyflow/react'
import { containerOf, CONTAINERS, type Diagram, type DiagramEdge, type DiagramNode, SEQ } from './specmd.ts'

// ---------- Mermaid ----------
// its words in quotes; what would end them, be a tag or be Mermaid's own (#, a backtick's Markdown) as its entities
const CODE: Record<string, string> = { '"': '#quot;', '#': '#35;', '<': '#lt;', '>': '#gt;', '&': '#amp;', '`': '#96;', ';': '#59;', '%': '#37;', '\\': '#92;' }
const words = (s: string) => s.replace(/["#<>&`;%\\]/g, c => CODE[c]).replace(/\s*\r?\n\s*/g, '<br/>').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
const said = (n: DiagramNode) => words([n.tag && !n.label ? n.tag : '', n.label, n.sub?.replace(/^\s*--\s*$/gm, '')].filter(Boolean).join('\n')) || ' '
// a flowchart's shapes, around the quoted words
const AROUND: Record<string, [string, string]> = {
  terminal: ['([', '])'], decision: ['{', '}'], io: ['[/', '/]'], database: ['[(', ')]'], db: ['[(', ')]'], queue: ['[[', ']]'], initial: ['((', '))'], final: ['(((', ')))'],
  state: ['(', ')'], topic: ['((', '))'], branch: ['(', ')'], idea: ['(', ')'], goal: ['([', '])'], action: ['>', ']'],
}
const boxed = (n: DiagramNode) => ((([a, b]) => `${a}"${said(n)}"${b}`)(Object.hasOwn(AROUND, n.shape) ? AROUND[n.shape] : ['[', ']']))

export function diagramToMermaid(d: Diagram): string {
  const ids = new Map(d.nodes.map((n, i) => [n.id, `n${i + 1}`])) // never its own id: `end` and the like are Mermaid's words
  const id = (n: string) => ids.get(n)!
  const edges = d.edges.filter(e => ids.has(e.from) && ids.has(e.to))
  if (d.kind === 'sequence') {
    const who = d.nodes.filter(n => n.shape === 'participant')
    const in_ = new Set(who.map(n => n.id))
    const at = who.map(n => id(n.id))
    return (
      'sequenceDiagram\n' +
      [
        ...who.map(n => `  participant ${id(n.id)} as ${said(n)}`),
        ...(at.length ? d.nodes.filter(n => n.shape === 'note').map(n => `  Note over ${at.length > 1 ? `${at[0]},${at.at(-1)}` : at[0]}: ${said(n)}`) : []),
        ...edges.filter(e => in_.has(e.from) && in_.has(e.to)).map(e => `  ${id(e.from)}${e.dashed ? '-' : ''}->>${id(e.to)}: ${words(e.label ?? '') || ' '}`),
      ].join('\n')
    )
  }
  if (d.kind === 'mindmap' && d.nodes.length) {
    // one root: the main idea; what hangs on nothing hangs on it
    const kids = new Map<string, DiagramNode[]>()
    const under = new Set(edges.map(e => e.to))
    const root = d.nodes.find(n => n.shape === 'topic') ?? d.nodes.find(n => !under.has(n.id)) ?? d.nodes[0]
    const byId = new Map(d.nodes.map(n => [n.id, n]))
    for (const e of edges) kids.set(e.from, [...(kids.get(e.from) ?? []), byId.get(e.to)!])
    const out: string[] = []
    const seen = new Set<string>()
    const put = (n: DiagramNode, deep: number) => {
      if (seen.has(n.id)) return
      seen.add(n.id)
      out.push(`${'  '.repeat(deep)}${id(n.id)}${n === root ? `(("${said(n)}"))` : `["${said(n)}"]`}`)
      for (const k of kids.get(n.id) ?? []) put(k, deep + 1)
    }
    put(root, 1)
    for (const n of [...d.nodes.filter(n => !under.has(n.id)), ...d.nodes]) put(n, 2)
    return `mindmap\n${out.join('\n')}`
  }
  // all the rest: a flowchart, a lane, zone, column or quadrant a subgraph
  const holds = containerOf(d)
  const boxes = d.nodes.filter(n => CONTAINERS.includes(n.shape))
  const free = d.nodes.filter(n => !CONTAINERS.includes(n.shape))
  const row = (n: DiagramNode) => `${id(n.id)}${boxed(n)}`
  const link = (e: DiagramEdge) => {
    const [from = 'none', to = 'arrow'] = [e.fromEnd, e.toEnd]
    const back = from !== 'none' && to === 'none' // Mermaid has no head at the start alone: turned around
    const [a, b, x, y] = back ? [e.to, e.from, to, from] : [e.from, e.to, from, to]
    const tip = (k: string, l: boolean) => (k === 'none' ? '' : k === 'circle' ? 'o' : k === 'one' || k === 'many' ? '' : l ? '<' : '>')
    const [l, r] = [tip(x, true), tip(y, false)]
    const both = l && r && (l === 'o') === (r === 'o') // the same at both ends, or the end's alone
    const line = e.dashed ? `-.-${r}` : e.accent ? (r ? `==${r}` : '===') : r ? `--${r}` : '---'
    return `  ${id(a)} ${both ? l : ''}${line}${e.label?.trim() ? `|"${words(e.label)}"|` : ''} ${id(b)}`
  }
  const notes = free.filter(n => n.shape === 'note').map(n => id(n.id))
  return (
    `flowchart ${d.dir === 'down' || d.kind === 'tree' ? 'TD' : 'LR'}\n` +
    [
      ...boxes.flatMap(b => [`  subgraph ${id(b.id)}["${said(b)}"]`, ...free.filter(n => holds.get(n.id) === b.id).map(n => `    ${row(n)}`), '  end']),
      ...free.filter(n => !holds.has(n.id)).map(n => `  ${row(n)}`),
      ...edges.filter(e => holds.get(e.from) !== e.to && holds.get(e.to) !== e.from).map(link), // a box to what's in it: Mermaid can't draw it
      ...(notes.length ? ['  classDef note stroke-dasharray: 4 3', `  class ${notes.join(',')} note`] : []),
    ].join('\n')
  )
}

// ---------- SVG ----------
// every color a #rrggbb (diagram.tsx reads them off the theme): another app has none of Laki's variables. fills: a node's, by name
export type Palette = { paper: string; ink: string; soft: string; fill: string; stroke: string; edge: string; accent: string; accentFill: string; zoneFill: string; zoneStroke: string; fills: Record<string, string> }
const esc = (s: unknown) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const r1 = (n: number) => Math.round(n * 10) / 10
const mix = (a: string, b: string, k: number) => {
  const at = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) || 0
  return `#${[0, 1, 2].map(i => Math.round(at(a, i) * k + at(b, i) * (1 - k)).toString(16).padStart(2, '0')).join('')}`
}
const PAD = 40
const LABEL = 7.1 // a 12 px mono character's width; a 10 px one's: SUB
const SUB = 6
// SVG text doesn't wrap: cut into lines as wide as its node, a word too long for one by its characters
export function wrap(s: string, width: number, char: number): string[] {
  const n = Math.max(3, Math.floor(width / char))
  return s.split(/\r?\n/).flatMap(l => {
    const out: string[] = ['']
    for (const w of l.trimEnd().split(/(?<=\s)/).flatMap(w => w.match(new RegExp(`.{1,${n}}`, 'gsu')) ?? [])) {
      if ((out.at(-1)! + w.trimEnd()).length > n && out.at(-1)) out.push(w)
      else out[out.length - 1] += w
    }
    return out.map(x => x.trimEnd())
  })
}
const HEADS: Record<string, string> = {
  arrow: '<path d="M1 1.5L10 5L1 8.5z" fill="C" stroke="none"/>', open: '<path d="M1 1L10 5L1 9z" fill="P" stroke="C"/>', diamond: '<path d="M1 5L5.5 1.5L10 5L5.5 8.5z" fill="P" stroke="C"/>',
  filled: '<path d="M1 5L5.5 1.5L10 5L5.5 8.5z" fill="C" stroke="C"/>', circle: '<circle cx="6.5" cy="5" r="3" fill="P" stroke="C"/>', one: '<path d="M6 1V9" fill="none" stroke="C"/>', many: '<path d="M10 1L2 5L10 9" fill="none" stroke="C"/>',
}
const ROUND: Record<string, number> = { terminal: 999, action: 999, topic: 999, branch: 999, state: 14, idea: 14, goal: 14, phone: 14 }
const LISTS = ['entity', 'class', 'interface', 'enum', 'screen', 'phone'] // a head, and its lines under it
const SIDES: Record<string, [string, number, number]> = { r: ['right', 1, 0.5], l: ['left', 0, 0.5], t: ['top', 0.5, 0], b: ['bottom', 0.5, 1] }

// nodes: placed and sized (diagram.tsx fromFlow)
export function diagramToSvg(nodes: DiagramNode[], edges: DiagramEdge[], p: Palette): string {
  const at = (n: DiagramNode) => ({ x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? 160, h: n.h ?? 56 })
  const byId = new Map(nodes.map(n => [n.id, n]))
  const heads = new Map<string, string>()
  const ends = (k: string | undefined, accent?: boolean) => {
    if (!k || !Object.hasOwn(HEADS, k)) return ''
    const id = `h-${k}${accent ? '-a' : ''}`
    heads.set(id, `<marker id="${id}" viewBox="0 0 11 10" markerWidth="11" markerHeight="10" refX="10" refY="5" orient="auto-start-reverse" markerUnits="userSpaceOnUse">${HEADS[k].replace(/"C"/g, `"${accent ? p.accent : p.edge}"`).replace('"P"', `"${p.paper}"`)}</marker>`)
    return `url(#${id})`
  }
  const text = (lines: string[], x: number, y: number, o: { size: number; color: string; anchor?: string; step: number; bold?: boolean }) =>
    lines.map((l, i) => (l ? `<text x="${r1(x)}" y="${r1(y + i * o.step)}" font-size="${o.size}" fill="${o.color}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.bold ? ' font-weight="500"' : ''} xml:space="preserve">${esc(l)}</text>` : '')).join('')
  const box = (n: DiagramNode) => {
    const { x, y, w, h } = at(n)
    const holds = CONTAINERS.includes(n.shape)
    const note = n.shape === 'note'
    const fill = n.accent ? p.accentFill : n.fill && Object.hasOwn(p.fills, n.fill) ? mix(p.fills[n.fill], p.paper, 0.26) : holds || note ? p.zoneFill : p.fill
    const look = `fill="${fill}" stroke="${n.accent ? p.accent : holds ? p.zoneStroke : p.stroke}"${holds || note ? ' stroke-dasharray="4 3"' : ''}`
    const rect = (r = Object.hasOwn(ROUND, n.shape) ? Math.min(ROUND[n.shape], h / 2, w / 2) : n.shape === 'lane' ? 0 : 6, tall = h) => `<rect x="${x}" y="${y}" width="${w}" height="${tall}" rx="${r1(r)}" ${look}/>`
    const label = (lines: string[], cx: number, top: number, anchor?: string) => text(lines, cx, top + 12, { size: 12, color: p.ink, step: 16, anchor, bold: !note })
    if (n.shape === 'initial') return `<circle cx="${r1(x + w / 2)}" cy="${r1(y + h / 2)}" r="${r1(Math.min(w, h) / 2)}" fill="${p.ink}"/>`
    if (n.shape === 'final') return `<circle cx="${r1(x + w / 2)}" cy="${r1(y + h / 2)}" r="${r1(Math.min(w, h) / 2)}" fill="none" stroke="${p.ink}"/><circle cx="${r1(x + w / 2)}" cy="${r1(y + h / 2)}" r="${r1(Math.min(w, h) / 2 - 5)}" fill="${p.ink}"/>`
    if (n.shape === 'participant') return `<path d="M${r1(x + w / 2)} ${y + SEQ.head}V${y + h}" fill="none" stroke="${p.zoneStroke}" stroke-dasharray="5 4"/>${rect(6, SEQ.head)}${label(wrap(n.label, w - 16, LABEL).slice(0, 2), x + w / 2, y + SEQ.head / 2 - (wrap(n.label, w - 16, LABEL).length > 1 ? 15 : 8), 'middle')}`
    if (holds) return `${rect()}${label(wrap(n.label, w - 20, LABEL), x + 10, y + 8)}${n.sub ? text(wrap(n.sub, w - 20, SUB), x + 10, y + 38, { size: 10, color: p.soft, step: 14 }) : ''}`
    if (LISTS.includes(n.shape)) {
      const top = n.tag ? 12 : 0
      const rows = (n.sub ?? '').split(/\r?\n/)
      let down = y + top + 46
      const list = rows.map(r => {
        if (/^\s*--\s*$/.test(r)) return `<path d="M${x} ${r1((down += 8) - 14)}h${w}" stroke="${p.stroke}"/>`
        const s = text([r.slice(0, Math.max(3, Math.floor((w - 16) / SUB)))], x + 10, down, { size: 10, color: p.soft, step: 0 })
        down += 17
        return s
      })
      return `${rect()}<path d="M${x} ${y + top + 30}h${w}" stroke="${p.stroke}"/>${n.tag ? text([`«${n.tag}»`], x + w / 2, y + 12, { size: 8, color: p.soft, step: 0, anchor: 'middle' }) : ''}${label([n.label.split('\n')[0].slice(0, Math.max(3, Math.floor((w - 16) / LABEL)))], x + w / 2, y + top + 7, 'middle')}${list.join('')}`
    }
    const shape =
      n.shape === 'decision' ? `<path d="M${r1(x + w / 2)} ${y}L${x + w} ${r1(y + h / 2)}L${r1(x + w / 2)} ${y + h}L${x} ${r1(y + h / 2)}z" ${look}/>`
      : n.shape === 'io' ? `<path d="M${r1(x + w * 0.12)} ${y}H${x + w}L${r1(x + w * 0.88)} ${y + h}H${x}z" ${look}/>`
      : n.shape === 'database' || n.shape === 'db' ? ((r, b) => `<path d="M${x} ${b}a${r1(w / 2)} ${r} 0 0 0 ${w} 0a${r1(w / 2)} ${r} 0 0 0 ${-w} 0V${r1(y + h - r)}a${r1(w / 2)} ${r} 0 0 0 ${w} 0V${b}" ${look}/>`)(r1(h * 0.09), r1(y + h * 0.1))
      : `${rect()}${n.shape === 'queue' ? `<path d="M${x + 8} ${y}v${h}M${x + w - 8} ${y}v${h}" fill="none" stroke="${p.stroke}"/>` : ''}`
    const inside = w - (n.shape === 'decision' ? w * 0.4 : n.shape === 'io' ? w * 0.28 : 20)
    const [big, small] = [wrap(n.label, inside, LABEL), n.sub ? wrap(n.sub, inside, SUB) : []]
    const tall = big.length * 16 + small.length * 14
    const mid = y + h / 2 - tall / 2 + (/^(database|db)$/.test(n.shape) ? h * 0.07 : 0)
    const [tx, anchor] = note ? [x + 12, undefined] : [x + w / 2, 'middle']
    return `${shape}${n.tag ? text([n.tag.toUpperCase().slice(0, 12)], x + 8, y + 12, { size: 8, color: p.soft, step: 0 }) : ''}${label(big, tx, mid, anchor)}${text(small, tx, mid + big.length * 16 + 9, { size: 10, color: p.soft, step: 14, anchor })}`
  }
  const spots: { x: number; y: number }[] = []
  const line = (e: DiagramEdge, i: number) => {
    const [a, b] = [byId.get(e.from), byId.get(e.to)]
    if (!a || !b) return ['', '']
    const [A, B] = [at(a), at(b)]
    let path: string, x: number, y: number
    if (a.shape === 'participant' && b.shape === 'participant') { // a message: diagram.tsx LabelEdge's, by its place in the order
      const [x1, x2, down] = [A.x + A.w / 2, B.x + B.w / 2, Math.min(A.y, B.y) + SEQ.head + SEQ.step * (i + 0.5)]
      ;[path, x, y] = a === b ? [`M${x1} ${down}h44v20h-44`, x1 + 92, down + 10] : [`M${x1} ${down}L${x2} ${down}`, (x1 + x2) / 2, down - 10]
      spots.push({ x: x1 + (a === b ? 130 : 0), y: down + 20 })
    } else {
      const dx = B.x + B.w / 2 - A.x - A.w / 2, dy = B.y + B.h / 2 - A.y - A.h / 2
      const near = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'b' : 't'
      const s = SIDES[e.fromSide ?? near] ?? SIDES.r, t = SIDES[e.toSide ?? { r: 'l', l: 'r', t: 'b', b: 't' }[near]!] ?? SIDES.l
      const o = { sourceX: A.x + A.w * s[1], sourceY: A.y + A.h * s[2], sourcePosition: s[0] as Position, targetX: B.x + B.w * t[1], targetY: B.y + B.h * t[2], targetPosition: t[0] as Position }
      ;[path, x, y] = e.line === 'straight' ? getStraightPath(o) : e.line === 'curve' ? getBezierPath(o)
        : getSmoothStepPath({ ...o, borderRadius: 6, ...(e.bend && { centerX: (o.sourceX + o.targetX) / 2 + e.bend[0], centerY: (o.sourceY + o.targetY) / 2 + e.bend[1] }) })
      spots.push({ x, y })
    }
    const [m0, m1] = [ends(e.fromEnd, e.accent), ends(e.toEnd ?? 'arrow', e.accent)]
    const color = e.accent ? p.accent : p.edge
    const words = e.label?.trim().replace(/\s+/g, ' ').slice(0, 120)
    return [
      `<path d="${path}" fill="none" stroke="${color}" stroke-width="${e.accent ? 1.6 : 1.2}"${e.dashed ? ' stroke-dasharray="5 4"' : ''}${m0 && ` marker-start="${m0}"`}${m1 && ` marker-end="${m1}"`}/>`,
      words ? `<rect x="${r1(x - (words.length * SUB) / 2 - 4)}" y="${r1(y - 8)}" width="${r1(words.length * SUB + 8)}" height="16" rx="3" fill="${p.paper}"/>${text([words], x, y + 3.5, { size: 10, color: e.accent ? p.accent : p.soft, step: 0, anchor: 'middle' })}` : '',
    ]
  }
  const lines = edges.map(line)
  const drawn = [...nodes].sort((a, b) => (a.z ?? 0) - (b.z ?? 0)) // what's behind first; the lines over those, under the rest
  const back = drawn.filter(n => (n.z ?? 0) < 0 || CONTAINERS.includes(n.shape) || n.shape === 'participant')
  const all = [...nodes.map(at), ...spots.map(s => ({ ...s, w: 0, h: 0 }))]
  if (!all.length) all.push({ x: 0, y: 0, w: 0, h: 0 })
  const left = Math.min(...all.map(b => b.x)), top = Math.min(...all.map(b => b.y))
  const [w, h] = [Math.max(...all.map(b => b.x + b.w)) - left + PAD * 2, Math.max(...all.map(b => b.y + b.h)) - top + PAD * 2]
  const body = back.map(box).join('') + lines.map(l => l[0]).join('') + drawn.filter(n => !back.includes(n)).map(box).join('') + lines.map(l => l[1]).join('')
  const view = [left - PAD, top - PAD, w, h].map(r1)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" width="${view[2]}" height="${view[3]}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace">${heads.size ? `<defs>${[...heads.values()].join('')}</defs>` : ''}<rect x="${view[0]}" y="${view[1]}" width="${view[2]}" height="${view[3]}" fill="${p.paper}"/>${body}</svg>`
}
