// the smallest Office files the readers take, made here (zip.ts): a Word document, an Excel workbook, a PowerPoint deck;
// locked: a compound file's head, as an encrypted one of the three has
import { zip } from './zip.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const wp = (t: string, style = '') => `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}<w:r><w:t>${esc(t)}</w:t></w:r></w:p>`
// a line starting '# ' is a heading; a list of rows a table
export const docx = (...blocks: (string | string[][])[]) =>
  zip({
    'word/document.xml': `<w:document xmlns:w="w"><w:body>${blocks.map(b => (typeof b === 'string' ? wp(b.replace(/^# /, ''), b.startsWith('# ') ? 'Heading1' : '') : `<w:tbl>${b.map(r => `<w:tr>${r.map(c => `<w:tc>${wp(c)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`)).join('')}</w:body></w:document>`,
    'word/styles.xml': '<w:styles><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>',
  })
export const xlsx = (sheets: Record<string, string[][]>) =>
  zip({
    'xl/workbook.xml': `<workbook xmlns:r="r"><sheets>${Object.keys(sheets).map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${Object.keys(sheets).map((_, i) => `<Relationship Id="rId${i + 1}" Type="ws" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    ...Object.fromEntries(Object.values(sheets).map((rows, i) => [`xl/worksheets/sheet${i + 1}.xml`, `<worksheet><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => `<c r="${String.fromCharCode(65 + x)}${y + 1}" t="inlineStr"><is><t>${esc(c)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`])),
  })
export const pptx = (...slides: string[][]) =>
  zip({
    'ppt/presentation.xml': `<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': `<Relationships>${slides.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas/slide" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>`,
    ...Object.fromEntries(slides.map((lines, i) => [`ppt/slides/slide${i + 1}.xml`, `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree>${lines.map((t, k) => `<p:sp><p:nvSpPr><p:cNvPr id="${k + 2}" name="Text ${k + 1}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="${k * 900000}"/><a:ext cx="8000000" cy="800000"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>${esc(t)}</a:t></a:r></a:p></p:txBody></p:sp>`).join('')}</p:spTree></p:cSld></p:sld>`])),
  })
export const locked = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(504)])
