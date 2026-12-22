// C24: a Word document as text (daemon/doc.ts readDoc, fileRead's doc), one made here (test/zip.ts)
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DOC_BLOCKS, readDoc } from '../src/daemon/doc.ts'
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
      { k: 'li', t: 'first' },
      { k: 'h', t: 'Restyled', n: 1 },
      { k: 'li', t: 'nested', n: 1 },
      { k: 'row', cells: ['Region', 'Sales\nnet'] },
      { k: 'row', cells: ['EU', '4\n2'] },
      { k: 'p', t: 'In a box' },
      { k: 'p', t: 'a link' },
    ],
  })
  const long = readDoc(doc(p('x').repeat(DOC_BLOCKS + 5)))
  assert.deepEqual([long.blocks.length, long.cut], [DOC_BLOCKS, true])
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
