// #8: a PowerPoint deck as slides (daemon/slides.ts readSlides, fileRead's slides): a deck made here (a zip of its
// parts), a placeholder placed by its layout, runs, theme colors, a picture, a linked and an outside one, a table, a
// chart, a group's child; fileRead: slides, a .ppt and an encrypted one a file card that says why
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { crc32, deflateRawSync } from 'node:zlib'
import { partOf, readSlides } from '../src/daemon/slides.ts'
import { shared } from './helpers.ts'

const world = shared()

function zip(parts: Record<string, string | Buffer>) {
  const local: Buffer[] = []
  const central: Buffer[] = []
  let at = 0
  for (const [name, text] of Object.entries(parts)) {
    const raw = Buffer.from(text)
    const data = deflateRawSync(raw)
    const n = Buffer.from(name)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0)
    head.writeUInt16LE(8, 8)
    head.writeUInt32LE(crc32(raw), 14)
    head.writeUInt32LE(data.length, 18)
    head.writeUInt32LE(raw.length, 22)
    head.writeUInt16LE(n.length, 26)
    const dirent = Buffer.alloc(46)
    dirent.writeUInt32LE(0x02014b50, 0)
    dirent.writeUInt16LE(8, 10)
    dirent.writeUInt32LE(crc32(raw), 16)
    dirent.writeUInt32LE(data.length, 20)
    dirent.writeUInt32LE(raw.length, 24)
    dirent.writeUInt16LE(n.length, 28)
    dirent.writeUInt32LE(at, 42)
    local.push(head, n, data)
    central.push(dirent, n)
    at += 30 + n.length + data.length
  }
  const dir = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(central.length / 2, 8)
  end.writeUInt16LE(central.length / 2, 10)
  end.writeUInt32LE(dir.length, 12)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...local, dir, end])
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const rel = (id: string, type: string, target: string, ext = '') => `<Relationship Id="${id}" Type="http://schemas/${type}" Target="${target}"${ext}/>`
const rels = (...r: string[]) => `<?xml version="1.0"?><Relationships>${r.join('')}</Relationships>`
const xf = (x: number, y: number, w: number, h: number) => `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`
const nv = (id: number, name: string, ph = '') => `<p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr/><p:nvPr>${ph}</p:nvPr></p:nvSpPr>`
const deck = () =>
  zip({
    'ppt/presentation.xml': `<?xml version="1.0"?><p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels(rel('rId2', 'slide', 'slides/slide1.xml'), rel('rId3', 'slide', 'slides/slide2.xml')),
    'ppt/slides/_rels/slide1.xml.rels': rels(rel('rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'), rel('rId2', 'image', '../media/image1.png'), rel('rId3', 'image', 'https://example.com/x.png', ' TargetMode="External"'), rel('rId4', 'image', '../../../../etc/passwd.png')),
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels(rel('rId1', 'slideMaster', '../slideMasters/slideMaster1.xml')),
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels(rel('rId1', 'theme', '../theme/theme1.xml')),
    'ppt/theme/theme1.xml': `<a:theme xmlns:a="a"><a:themeElements><a:clrScheme name="t"><a:dk1><a:sysClr val="windowText" lastClr="111111"/></a:dk1><a:lt1><a:srgbClr val="FAFAFA"/></a:lt1><a:accent1><a:srgbClr val="4472C4"/></a:accent1></a:clrScheme></a:themeElements></a:theme>`,
    'ppt/slideMasters/slideMaster1.xml': `<p:sldMaster xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree/></p:cSld></p:sldMaster>`,
    'ppt/slideLayouts/slideLayout1.xml': `<p:sldLayout xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:sp>${nv(2, 'Title', '<p:ph type="title"/>')}<p:spPr>${xf(100, 200, 8000000, 900000)}</p:spPr></p:sp></p:spTree></p:cSld></p:sldLayout>`,
    'ppt/media/image1.png': PNG,
    'ppt/slides/slide1.xml': `<p:sld xmlns:p="p" xmlns:a="a" xmlns:r="r"><p:cSld><p:spTree>
      <p:sp>${nv(2, 'Title 1', '<p:ph type="title"/>')}<p:spPr/><p:txBody><a:p><a:r><a:t>Q3 &amp; revenue</a:t></a:r></a:p></p:txBody></p:sp>
      <p:sp>${nv(3, 'TextBox 2')}<p:spPr>${xf(500000, 1500000, 4000000, 1000000)}<a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:spPr><p:txBody><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="2400" b="1"><a:solidFill><a:srgbClr val="ff0000"/></a:solidFill></a:rPr><a:t>Up 12%</a:t></a:r><a:br/><a:r><a:rPr i="1"/><a:t>vs Q2</a:t></a:r></a:p></p:txBody></p:sp>
      <p:pic><p:nvPicPr><p:cNvPr id="4" name="Picture 3"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr>${xf(0, 0, 100, 100)}</p:spPr></p:pic>
      <p:pic><p:nvPicPr><p:cNvPr id="5" name="Linked"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:link="rId3"/></p:blipFill><p:spPr>${xf(0, 0, 100, 100)}</p:spPr></p:pic>
      <p:pic><p:nvPicPr><p:cNvPr id="6" name="Outside"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId4"/></p:blipFill><p:spPr>${xf(0, 0, 100, 100)}</p:spPr></p:pic>
      <p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="7" name="Table 6"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="10" y="20"/><a:ext cx="30" cy="40"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas/table"><a:tbl><a:tr><a:tc><a:txBody><a:p><a:r><a:t>Region</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>Sales</a:t></a:r></a:p></a:txBody></a:tc></a:tr><a:tr><a:tc><a:txBody><a:p><a:r><a:t>EU</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>42</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>
      <p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="8" name="Chart 7"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="0" y="0"/><a:ext cx="1" cy="1"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"/></a:graphic></p:graphicFrame>
      <p:grpSp><p:nvGrpSpPr><p:cNvPr id="9" name="Group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="1000" y="1000"/><a:ext cx="2000" cy="2000"/><a:chOff x="0" y="0"/><a:chExt cx="1000" cy="1000"/></a:xfrm></p:grpSpPr>
        <p:sp>${nv(10, 'Inner')}<p:spPr>${xf(100, 100, 500, 500)}<a:prstGeom prst="ellipse"/></p:spPr></p:sp></p:grpSp>
    </p:spTree></p:cSld></p:sld>`,
    'ppt/slides/slide2.xml': `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="000000"/></a:solidFill></p:bgPr></p:bg><p:spTree/></p:cSld></p:sld>`,
  })

test('readSlides: placed, its runs and colors, pictures (its own, a linked one, one outside), a table, a chart, a group', () => {
  const d = readSlides(deck())
  assert.equal(d.w, 9144000)
  assert.equal(d.h, 5143500)
  assert.equal(d.slides.length, 2)
  const [one, two] = d.slides
  assert.equal(one.bg, '#FAFAFA', 'the theme light 1')
  assert.equal(one.ink, '#111111')
  assert.equal(two.bg, '#000000')
  const by = (name: string) => one.els.find(e => e.name === name)!
  assert.deepEqual([by('Title 1').x, by('Title 1').y, by('Title 1').w, by('Title 1').h], [100, 200, 8000000, 900000], "its layout's place")
  assert.deepEqual(by('Title 1').paras, [{ runs: [{ t: 'Q3 & revenue', sz: 40 }] }])
  const box = by('TextBox 2')
  assert.equal(box.fill, '#4472C4')
  assert.deepEqual(box.paras, [{ runs: [{ t: 'Up 12%', sz: 24, b: true, color: '#FF0000' }, { t: '\n' }, { t: 'vs Q2', i: true }], align: 'ctr' }])
  assert.match(by('Picture 3').src!, /^data:image\/png;base64,/)
  assert.equal(by('Linked').label, 'A linked picture: not loaded')
  assert.equal(by('Linked').src, undefined)
  assert.equal(by('Outside').label, 'A picture outside the deck: refused')
  assert.deepEqual(by('Table 6').rows, [['Region', 'Sales'], ['EU', '42']])
  assert.equal(by('Chart 7').kind, 'chart')
  const inner = by('Inner')
  assert.deepEqual([inner.x, inner.y, inner.w, inner.h, inner.geom], [1200, 1200, 1000, 1000, 'ellipse'], "a group's child in the slide's space")
})

test('partOf: inside the deck only', () => {
  assert.equal(partOf('ppt/slides/slide1.xml', '../media/a.png'), 'ppt/media/a.png')
  assert.equal(partOf('ppt/slides/slide1.xml', '/ppt/media/a.png'), 'ppt/media/a.png')
  assert.equal(partOf('ppt/slides/slide1.xml', '../../../x'), null)
  assert.equal(partOf('ppt/slides/slide1.xml', 'file:///etc/passwd'), null)
})

test('fileRead: a deck as slides; a .ppt and an encrypted one a card that says why', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'deck' })
  writeFileSync(join(ws.path, 'deck.pptx'), deck())
  writeFileSync(join(ws.path, 'old.ppt'), Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]))
  writeFileSync(join(ws.path, 'locked.pptx'), Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]))
  const f = await rig.rpc('fileRead', { ws: ws.id, path: 'deck.pptx' })
  assert.equal(f.slides.slides.length, 2)
  assert.match((await rig.rpc('fileRead', { ws: ws.id, path: 'old.ppt' })).why, /save it as \.pptx/)
  assert.match((await rig.rpc('fileRead', { ws: ws.id, path: 'locked.pptx' })).why, /encrypted/)
})
