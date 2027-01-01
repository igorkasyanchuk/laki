// C24: a Word document as text (daemon/doc.ts readDoc, fileRead's doc), one made here (test/zip.ts)
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DOC_BLOCKS, readDoc } from '../src/daemon/doc.ts'
import { headingsOf } from '../src/renderer/src/headings.ts'
import { itemMark, listsOf } from '../src/shared/docList.ts'
import { shared } from './helpers.ts'
import { zip } from './zip.ts'

const world = shared()
const p = (text: string, pr = '') => `<w:p>${pr && `<w:pPr>${pr}</w:pPr>`}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
const style = (id: string) => `<w:pStyle w:val="${id}"/>`
const doc = (body: string) => zip({ 'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}<w:sectPr/></w:body></w:document>`, 'word/styles.xml': `<w:styles><w:style w:type="paragraph" w:styleId="1"><w:name w:val="heading 1"/></w:style><w:style w:styleId="Sub"><w:name w:val="My sub"/><w:basedOn w:val="1"/></w:style><w:style w:styleId="Third"><w:name w:val="Third"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr></w:style><w:style w:styleId="Bul"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:numId w:val="4"/></w:numPr></w:pPr></w:style></w:styles>`, 'word/vbaProject.bin': 'macro' })

test('readDoc: headings by style, paragraphs, items, table rows; markup in the text is text; deleted, moved and doubled text left out', () => {
  const d = readDoc(
    doc(
      p('План &amp; terms', style('1')) +
        p('Based on it', style('Sub')) +
        p('By its level', style('Third')) +
        '<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr><w:r><w:t>One</w:t><w:tab/><w:t>two</w:t><w:br/><w:t>&lt;b&gt;bold&lt;/b&gt;</w:t></w:r><w:del><w:r><w:delText>gone</w:delText></w:r></w:del><w:ins><w:r><w:t>!</w:t></w:r></w:ins></w:p>' +
        '<w:p/><w:p><w:r><w:t>  </w:t></w:r></w:p>' +
        p('first', style('Bul')) +
        p('Restyled', `${style('1')}<w:pPrChange w:id="1" w:author="A"><w:pPr>${style('Bul')}<w:outlineLvl w:val="4"/></w:pPr></w:pPrChange>`) + // tracked: what it was before
        p('nested', '<w:numPr><w:ilvl w:val="1"/><w:numId w:val="2"/></w:numPr>') +
        '<w:moveFrom><w:r><w:t>moved</w:t></w:r></w:moveFrom>' +
        `<w:tbl><w:tr><w:tc>${p('Region')}</w:tc><w:tc>${p('Sales')}${p('net')}</w:tc></w:tr><w:tr><w:tc>${p('EU')}</w:tc><w:tc><w:tbl><w:tr><w:tc>${p('4')}</w:tc><w:tc>${p('2')}</w:tc></w:tr></w:tbl></w:tc></w:tr></w:tbl>` +
        `<w:p><w:r><mc:AlternateContent><mc:Choice><w:txbxContent>${p('In a box')}</w:txbxContent></mc:Choice><mc:Fallback><w:txbxContent>${p('In a box')}</w:txbxContent></mc:Fallback></mc:AlternateContent></w:r><w:hyperlink r:id="rId9"><w:r><w:t>a link</w:t></w:r></w:hyperlink></w:p>`,
    ),
  )
  assert.deepEqual(d, {
    blocks: [
      { k: 'h', t: 'План & terms', n: 1 },
      { k: 'h', t: 'Based on it', n: 1 },
      { k: 'h', t: 'By its level', n: 3 },
      { k: 'p', t: 'One\ttwo\n<b>bold</b>!' },
      { k: 'li', t: 'first', kind: 'bullet' },
      { k: 'h', t: 'Restyled', n: 1 },
      { k: 'li', t: 'nested', n: 1, kind: 'bullet' }, // no numbering.xml: which list it is isn't known
      { k: 'row', cells: ['Region', 'Sales\nnet'], head: true },
      { k: 'row', cells: ['EU', '4\n2'] },
      { k: 'p', t: 'In a box' },
      { k: 'p', t: 'a link' },
    ],
  })
  const long = readDoc(doc(p('x').repeat(DOC_BLOCKS + 5)))
  assert.deepEqual([long.blocks.length, long.cut], [DOC_BLOCKS, true])
})

test('V83: items keep their numbers, nested ones theirs; a header row by its mark, else the first', () => {
  const lvl = (i: number, fmt: string, start = 1) => `<w:lvl w:ilvl="${i}"><w:start w:val="${start}"/><w:numFmt w:val="${fmt}"/></w:lvl>`
  const numbering = `<w:numbering><w:abstractNum w:abstractNumId="0">${lvl(0, 'decimal')}${lvl(1, 'lowerLetter')}${lvl(2, 'upperRoman')}</w:abstractNum><w:abstractNum w:abstractNumId="1">${lvl(0, 'bullet')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="3"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="4"/></w:lvlOverride></w:num></w:numbering>`
  const li = (t: string, num: number, l = 0) => p(t, `<w:numPr><w:ilvl w:val="${l}"/><w:numId w:val="${num}"/></w:numPr>`)
  const row = (t: string, pr = '') => `<w:tr>${pr && `<w:trPr>${pr}</w:trPr>`}<w:tc>${p(t)}</w:tc></w:tr>`
  const body =
    li('one', 1) + li('two', 1) + li('two a', 1, 1) + li('two b', 1, 1) + li('deep', 1, 2) + li('three', 1) + li('three a', 1, 1) + p('between') + li('four', 1) +
    li('dot', 2) + li('dash', 2) + li('fourth', 3) + li('', 3) + li('sixth', 3) + p('Styled', style('Num')) + li('on', 3) + p('Neither', style('Plain')) + p('Top', style('Top')) + p('Not one', `${style('Num')}<w:numPr><w:numId w:val="0"/></w:numPr>`) +
    `<w:tbl>${row('Name')}${row('Ann')}</w:tbl><w:p/><w:tbl>${row('Title')}${row('City', '<w:tblHeader/>')}${row('Kyiv', '<w:tblHeader w:val="0"/>')}</w:tbl>`
  const { blocks } = readDoc(zip({ 'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>`, 'word/numbering.xml': numbering, 'word/styles.xml': '<w:styles><w:style w:styleId="Num"><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style><w:style w:styleId="Plain"><w:basedOn w:val="Num"/><w:pPr><w:numPr><w:numId w:val="0"/></w:numPr></w:pPr></w:style><w:style w:styleId="Deep"><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="2"/></w:numPr></w:pPr></w:style><w:style w:styleId="Top"><w:basedOn w:val="Deep"/><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr></w:style></w:styles>' }))
  const items = blocks.filter(b => b.k === 'li')
  assert.deepEqual(items.map(b => `${' '.repeat(b.n ?? 0)}${itemMark(b)} ${b.t}`), ['1. one', '2. two', ' a. two a', ' b. two b', '  I. deep', '3. three', ' a. three a', '4. four', '• dot', '• dash', '4. fourth', '6. sixth', '7. Styled', '8. on', '• Top'])
  assert.deepEqual(blocks.filter(b => b.k === 'row').map(b => [b.cells[0], !!b.head]), [['Name', true], ['Ann', false], ['Title', false], ['City', true], ['Kyiv', false]])
  for (const t of ['Not one', 'Neither']) assert.equal(blocks.find(b => b.k !== 'row' && b.t === t)?.k, 'p', t)
  // as the page draws them: a list in its item, and a new list where the numbers jump
  assert.deepEqual(listsOf(items.slice(0, 7)), [
    { kind: 'decimal', start: 1, depth: 0, items: [
      { t: 'one', in: [] },
      { t: 'two', in: [{ kind: 'letter', start: 1, depth: 1, items: [{ t: 'two a', in: [] }, { t: 'two b', in: [{ kind: 'roman', up: true, start: 1, depth: 2, items: [{ t: 'deep', in: [] }] }] }] }] },
      { t: 'three', in: [{ kind: 'letter', start: 1, depth: 1, items: [{ t: 'three a', in: [] }] }] },
    ] },
  ])
  assert.deepEqual(listsOf(items.slice(7)).map(l => [l.kind, l.start, l.items.length]), [['decimal', 4, 1], ['bullet', 1, 2], ['decimal', 4, 1], ['decimal', 6, 3], ['bullet', 1, 1]])
  // a daemon from before the numbers sends no kind: bullets, never a loop with no end
  const old = [{ k: 'li', t: 'a' }, { k: 'li', t: 'b', n: 1 }, { k: 'li', t: 'c' }] as never as Parameters<typeof listsOf>[0]
  assert.deepEqual(listsOf(old), [{ kind: 'bullet', start: 1, depth: 0, items: [{ t: 'a', in: [{ kind: 'bullet', start: 1, depth: 1, items: [{ t: 'b', in: [] }] }] }, { t: 'c', in: [] }] }])
  assert.equal(itemMark(old[0]), '•')
  assert.deepEqual([itemMark({ kind: 'letter', i: 28 }), itemMark({ kind: 'roman', i: 1994 }), itemMark({ kind: 'letter', i: 0 })], ['ab.', 'mcmxciv.', '0.'])
})

test('fileRead: a .docx as text; a .doc, an encrypted one, a zip bomb, a zip without the part and no zip at all: a card that says why', async t => {
  const rig = await world(t)
  const pr = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: pr.id, preset: 'shell', name: 'doc' })
  const read = (name: string, data: Buffer) => (writeFileSync(join(ws.path, name), data), rig.rpc('fileRead', { ws: ws.id, path: name }))
  assert.deepEqual((await read('plan.docx', doc(p('Hello', style('1'))))).doc, { blocks: [{ k: 'h', t: 'Hello', n: 1 }] })
  const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])
  assert.match((await read('old.doc', ole)).why, /save it as \.docx/)
  assert.match((await read('locked.docx', ole)).why, /encrypted/)
  assert.match((await read('other.docx', zip({ 'word/other.xml': 'x' }))).why, /Not a Word document/)
  assert.match((await read('text.docx', Buffer.from('just text'))).why, /Not a Word document/)
  assert.equal((await read('bomb.docx', zip({ 'word/document.xml': Buffer.alloc(80 << 20, 32) }))).why, 'Too big to show here')
})

test('V95: a drawn page’s headings in order, their levels from the shallowest there is; an empty one left out; none: none', () => {
  const root = (...hs: [string, string][]) => ({ querySelectorAll: () => hs.map(([tagName, textContent]) => ({ tagName, textContent })) }) as never
  const of = (...hs: [string, string][]) => headingsOf(root(...hs)).map(h => [h.level, h.text])
  assert.deepEqual(of(['H2', ' Plan '], ['H4', 'Steps'], ['H3', '  '], ['H2', 'Risks']), [[0, 'Plan'], [2, 'Steps'], [0, 'Risks']])
  assert.deepEqual([of(), headingsOf(null)], [[], []])
})
