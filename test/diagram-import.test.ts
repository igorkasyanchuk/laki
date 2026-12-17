// F32: a Mermaid flowchart read into a diagram (diagramImport.ts), and back: what diagramToMermaid wrote reads the same
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { diagramToMermaid } from '../src/renderer/src/diagramExport.ts'
import { isMermaid, MERMAID_MAX, mermaidToDiagram } from '../src/renderer/src/diagramImport.ts'
import type { Diagram } from '../src/renderer/src/specmd.ts'

const read = (text: string) => {
  const r = mermaidToDiagram(text)
  assert.ok('diagram' in r, 'why' in r ? r.why : '')
  return { ...r.diagram, skipped: r.skipped }
}
const nodes = (d: Diagram) => d.nodes.map(n => [n.id, n.shape, n.label])
const arrows = (d: Diagram) => d.edges.map(({ from, to, ...look }) => [from, to, look])

test('F32: shapes and their words, in one chain or line by line', () => {
  const d = read('flowchart LR\n  a([Start]) --> b{"Is it [ok]?"}\n  b --> c[(Users)] & d[/In/]\n  e[[Jobs]]; f((Hub)); g(((End))); h(Round); i{{Six}}; j>Flag]\n  k["two<br/>lines #quot;x#quot; #35;1 &amp; <b>bold</b>"]\n  l')
  assert.deepEqual(nodes(d), [['a', 'terminal', 'Start'], ['b', 'decision', 'Is it [ok]?'], ['c', 'database', 'Users'], ['d', 'io', 'In'], ['e', 'queue', 'Jobs'], ['f', 'terminal', 'Hub'], ['g', 'final', 'End'], ['h', 'process', 'Round'], ['i', 'process', 'Six'], ['j', 'note', 'Flag'], ['k', 'process', 'two\nlines "x" #1 & bold'], ['l', 'process', 'l']])
  assert.deepEqual([d.dir, d.edges.length, d.skipped], ['right', 3, 0])
})
test('F32: arrows: thick, dashed, both ways, no head, a circle, words either way', () => {
  const d = read('graph TD\na-->b\na---b\na-.->b\na-.-b\na==>b\na<-->b\na--ob\na-->|yes|b\na -- no way --> b\na -. maybe .-> b\na == "must -- now" ==> b\na ----> b\na ~~~ b\nmy-node.x --> b')
  assert.deepEqual(arrows(d), [
    ['a', 'b', {}], ['a', 'b', { toEnd: 'none' }], ['a', 'b', { dashed: true }], ['a', 'b', { dashed: true, toEnd: 'none' }], ['a', 'b', { accent: true }], ['a', 'b', { fromEnd: 'arrow' }], ['a', 'b', { toEnd: 'circle' }],
    ['a', 'b', { label: 'yes' }], ['a', 'b', { label: 'no way' }], ['a', 'b', { dashed: true, label: 'maybe' }], ['a', 'b', { accent: true, label: 'must -- now' }], ['a', 'b', {}], ['my-node.x', 'b', {}],
  ])
  assert.equal(d.dir, 'down')
  for (const [w, dir] of [['TB', 'down'], ['BT', 'down'], ['RL', 'right'], ['LR', 'right']]) assert.equal(read(`graph ${w}\na`).dir, dir)
})
test('F32: subgraphs are zones; what it can’t read is left out whole and counted; hostile text breaks nothing', () => {
  const d = read('%% a note\nflowchart TB\nsubgraph one [The cloud]\n  direction LR\n  a --> b\nend\nsubgraph Two words\n c\nend\na --> c\none --> c\nclassDef red fill:#f00\nstyle a fill:#f00\na --> \nwhat is this\nend')
  assert.deepEqual(d.nodes.map(n => [n.id, n.shape, n.in]), [['one', 'zone', undefined], ['a', 'process', 'one'], ['b', 'process', 'one'], ['Two words', 'zone', undefined], ['c', 'process', 'Two words']])
  assert.deepEqual([d.nodes[0].label, d.edges.length, d.skipped], ['The cloud', 3, 5])
  assert.deepEqual(nodes(read('graph LR\n__proto__ --> constructor')), [['__proto__', 'process', '__proto__'], ['constructor', 'process', 'constructor']])
  assert.equal(read('graph LR\na["never shut\nb --> c').skipped, 1)
  for (const bad of ['', 'sequenceDiagram\nA->>B: hi', 'hello', 'x'.repeat(MERMAID_MAX + 1)]) assert.ok('why' in mermaidToDiagram(bad), bad.slice(0, 20))
  const many = (p: string, n: number) => Array.from({ length: n }, (_, i) => p + i).join('&')
  assert.deepEqual((d => [d.nodes.length, d.edges.length, d.skipped])(read(`graph LR\n${many('a', 9000)} --> ${many('b', 9000)}\na --> b`)), [2, 1, 1], 'every pair of a long & line: left out before its arrows are made')
  assert.ok(read(`graph LR\n${Array(40).fill(`${many('a', 20)} --> ${many('b', 20)}`).join('\n')}`).edges.length <= 2000)
  const t = Date.now()
  mermaidToDiagram(`graph LR\n${'a-- '.repeat(40_000)}`)
  assert.ok(Date.now() - t < 2000, 'a long line of half arrows is quick')
})
test('F32: a paste that is Mermaid, fenced or with its front matter; any other text is not', () => {
  for (const y of ['flowchart LR\na-->b', '```mermaid\ngraph TD\na\n```', '---\ntitle: x\n---\nflowchart TB\na', '%% c\ngraph\na']) assert.ok(isMermaid(y) && 'diagram' in mermaidToDiagram(y), y)
  for (const n of ['graph theory is fun', 'a flowchart LR', 'sequenceDiagram', '']) assert.ok(!isMermaid(n), n)
})
test('F32: what Copy Mermaid wrote reads back the same', () => {
  const flow: Diagram = {
    kind: 'flowchart', dir: 'down',
    nodes: [
      { id: 'z', shape: 'zone', label: 'Cloud "A"', x: 0, y: 0, w: 400, h: 400 }, { id: 'q', shape: 'queue', label: 'Jobs', in: 'z' },
      { id: 's', shape: 'terminal', label: 'Start' }, { id: 'p', shape: 'process', label: 'say "hi" <b>; 50% `x` #1' }, { id: 'd', shape: 'decision', label: 'two\nlines?' }, { id: 'i', shape: 'io', label: 'In' }, { id: 'db', shape: 'database', label: 'Users' }, { id: 'n', shape: 'note', label: 'Mind it' },
    ],
    edges: [{ from: 's', to: 'p' }, { from: 'p', to: 'd', label: 'yes | "no"', dashed: true }, { from: 'd', to: 'q', accent: true }, { from: 'q', to: 'i', toEnd: 'none' }, { from: 'i', to: 'db', fromEnd: 'arrow' }, { from: 'z', to: 'n' }],
  }
  const back = read(diagramToMermaid(flow))
  const id = new Map(flow.nodes.map((n, i) => [n.id, `n${i + 1}`]))
  assert.equal(back.skipped, 1, 'its classDef line alone')
  assert.deepEqual(back.nodes.map(n => [n.shape, n.label, n.in]), flow.nodes.map(n => [n.shape, n.label, n.in && id.get(n.in)]))
  assert.deepEqual(arrows(back), flow.edges.map(({ from, to, ...look }) => [id.get(from), id.get(to), look]))
  assert.equal(back.dir, 'down')
  assert.equal(diagramToMermaid({ ...back, kind: 'flowchart' }), diagramToMermaid(flow))
})
