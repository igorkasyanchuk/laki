// F23: a diagram as Mermaid, read back by Mermaid's own parser, and as an SVG that stands alone
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { diagramToMermaid, diagramToSvg, type Palette, wrap } from '../src/renderer/src/diagramExport.ts'
import type { Diagram } from '../src/renderer/src/specmd.ts'

let parse: (s: string) => Promise<{ diagramType: string }>
before(async () => {
  const { default: purify } = await import('dompurify' as string) // no DOM here: Mermaid's parser wants it there only
  Object.assign(purify, { addHook: () => {}, sanitize: (s: string) => s })
  const { default: mermaid } = await import('mermaid')
  parse = s => mermaid.parse(s) as Promise<{ diagramType: string }>
})
const bad = 'say "hi" <b>&amp;</b> #1; `x` 50%\nend]'
const flow: Diagram = {
  kind: 'flowchart',
  nodes: [
    { id: 'end', shape: 'terminal', label: 'Start' }, { id: 'a b', shape: 'decision', label: bad }, { id: 'db', shape: 'database', label: 'Users', tag: 'DB' },
    { id: 'z', shape: 'zone', label: 'Cloud "A"', x: 0, y: 0, w: 400, h: 400 }, { id: 'q', shape: 'queue', label: 'Jobs', in: 'z' }, { id: 'n', shape: 'note', label: '' },
  ],
  edges: [
    { from: 'end', to: 'a b' }, { from: 'a b', to: 'db', label: 'yes | "no"', dashed: true }, { from: 'db', to: 'q', accent: true }, { from: 'q', to: 'n', toEnd: 'none' },
    { from: 'q', to: 'end', fromEnd: 'arrow', toEnd: 'none' }, { from: 'q', to: 'db', fromEnd: 'arrow' }, { from: 'q', to: 'db', fromEnd: 'circle', toEnd: 'arrow' }, { from: 'z', to: 'q' }, { from: 'gone', to: 'q' },
  ],
}
const P: Palette = { paper: '#ffffff', ink: '#111111', soft: '#777777', fill: '#f5f5f5', stroke: '#888888', edge: '#666666', accent: '#0055ff', accentFill: '#dde6ff', zoneFill: '#fafafa', zoneStroke: '#cccccc', fills: { red: '#ff0000' } }

test('F23: a flowchart as Mermaid: ids of its own, words in quotes, boxes as subgraphs, each end as it is', async () => {
  const m = diagramToMermaid(flow)
  assert.equal((await parse(m)).diagramType, 'flowchart-v2', m)
  const lines = m.split('\n')
  assert.equal(lines[0], 'flowchart LR')
  assert.ok(lines.includes('  n1(["Start"])') && lines.includes('  subgraph n4["Cloud #quot;A#quot;"]') && lines.includes('    n5[["Jobs"]]'))
  assert.ok(lines.includes('  n2{"say #quot;hi#quot; #lt;b#gt;#amp;amp#59;#lt;/b#gt; #35;1#59; #96;x#96; 50#37;<br/>end]"}'), m)
  assert.deepEqual(lines.filter(l => /^  n\d .*n\d$/.test(l)), ['  n1 --> n2', '  n2 -.->|"yes | #quot;no#quot;"| n3', '  n3 ==> n5', '  n5 --- n6', '  n1 --> n5', '  n5 <--> n3', '  n5 --> n3'], 'a box to what it holds and an arrow to nothing left out')
  assert.equal(diagramToMermaid({ ...flow, dir: 'down' }).split('\n')[0], 'flowchart TD')
  for (const kind of ['tree', 'architecture', 'state', 'er', 'class', 'swimlane', 'roadmap', 'matrix', 'screenflow']) await parse(diagramToMermaid({ ...flow, kind }))
  await parse(diagramToMermaid({ kind: 'flowchart', nodes: [], edges: [] }))
})

test('F23: a sequence and a mind map as Mermaid', async () => {
  const seq = diagramToMermaid({ kind: 'sequence', nodes: [{ id: 'u', shape: 'participant', label: 'User; #1' }, { id: 'a', shape: 'participant', label: 'App' }, { id: 'n', shape: 'note', label: bad }], edges: [{ from: 'u', to: 'a', label: 'log in: now' }, { from: 'a', to: 'u', dashed: true }, { from: 'a', to: 'a', label: bad }, { from: 'n', to: 'a' }] })
  assert.equal((await parse(seq)).diagramType, 'sequence', seq)
  assert.ok(seq.includes('participant n1 as User#59; #35;1\n') && seq.includes('  n1->>n2: log in: now\n  n2-->>n1:  \n  n2->>n2: say'), seq)
  const mind = diagramToMermaid({ kind: 'mindmap', nodes: [{ id: 'b', shape: 'branch', label: 'One' }, { id: 't', shape: 'topic', label: 'Idea' }, { id: 'c', shape: 'idea', label: bad }, { id: 'lone', shape: 'note', label: 'Alone' }], edges: [{ from: 't', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'b' }] })
  assert.equal((await parse(mind)).diagramType, 'mindmap', mind)
  assert.deepEqual(mind.split('\n').map(l => l.replace(/\[.*/, '')), ['mindmap', '  n2(("Idea"))', '    n1', '      n3', '    n4'], 'a ring of arrows once; what hangs on nothing hangs on the idea')
})

test('F23: the SVG stands alone: XML, escaped, every color its own, around all of it', () => {
  const shapes = ['terminal', 'process', 'decision', 'io', 'note', 'service', 'database', 'queue', 'zone', 'initial', 'state', 'final', 'entity', 'lane', 'screen', 'participant', 'class', 'interface', 'topic', 'column', 'quadrant', 'window']
  const nodes = shapes.map((shape, i) => ({ id: `${i}`, shape, label: `<${shape}> & "x"\u0001`, sub: 'a: int\n--\nb(): void', tag: 'T', x: i * 200 - 300, y: i * 10, w: 180, h: 120, ...(i === 1 && { fill: 'red', accent: false }), ...(i === 2 && { accent: true }) }))
  const ends = ['arrow', 'open', 'diamond', 'filled', 'circle', 'one', 'many', 'none']
  const svg = diagramToSvg(nodes, ends.map((toEnd, i) => ({ from: `${i}`, to: `${i + 1}`, toEnd, fromEnd: toEnd, label: `</text><script>${i}`, accent: i === 1, dashed: i === 2, line: ['step', 'straight', 'curve'][i % 3] })), P)
  assert.ok(!/var\(|color-mix|class=|<script|undefined|NaN|&quot;|\u0001/.test(svg), 'nothing of the app, nothing unescaped')
  const open: string[] = []
  for (const [, close, name, self] of svg.matchAll(/<(\/?)([a-z]+)(?:\s+[\w:-]+="[^"<]*")*\s*(\/?)>/gi)) close ? assert.equal(open.pop(), name) : self || open.push(name)
  assert.deepEqual(open, [], 'every tag closed')
  assert.equal(svg.replace(/<\/?[a-z]+(?:\s+[\w:-]+="[^"<]*")*\s*\/?>/gi, '').search(/[<>]/), -1, 'all of it tags and text')
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="-340 -40 /)
  assert.ok(svg.includes('fill="#ffbdbd"'), 'a fill by name, tinted into the paper')
  for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(svg.includes(`<marker id="${id}"`), id)
  assert.match(diagramToSvg([], [], P), /viewBox="-40 -40 80 80"/)
  // a sequence's messages, one under the other
  const seq = diagramToSvg([{ id: 'a', shape: 'participant', label: 'A', x: 0, y: 0, w: 100, h: 200 }, { id: 'b', shape: 'participant', label: 'B', x: 200, y: 0, w: 100, h: 200 }], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }], P)
  assert.ok(seq.includes('d="M50 74L250 74"') && seq.includes('d="M250 118L50 118"'))
})

test('F23: text cut into lines', () => {
  assert.deepEqual(wrap('one two three', 70, 10), ['one two', 'three'])
  assert.deepEqual(wrap('abcdefghij kl', 50, 10), ['abcde', 'fghij', 'kl'])
  assert.deepEqual(wrap('a\n\nb', 50, 10), ['a', '', 'b'])
})
