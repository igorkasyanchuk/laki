// C24: a Word document (.docx, .docm) as text for Files and the Artifacts gallery (fileRead's `doc`): the zip and its XML
// read as sheet.ts reads a workbook (its unzip, with the same inflate budget, and its one-pass walk), in the same
// worker. Its headings (by style: a style's name, its outline level), paragraphs, list items and table rows, in order.
// Left out: pictures, macros, links' addresses, comments, headers and footnotes, deleted and moved-away text. Refused:
// an encrypted one, an old .doc, a zip with no word/document.xml. Pure: test/doc.test.ts
import { attr, unxml, unzip, walk } from './sheet.ts'

export type DocBlock = { k: 'h' | 'p' | 'li'; t: string; n?: number /* a heading's level 1 to 6, an item's depth from 0 */ } | { k: 'row'; cells: string[] }
export type Doc = { blocks: DocBlock[]; cut?: true }
export const DOC_MAX = 50 << 20 // the file
export const DOC_BLOCKS = 5000
const DOC_TEXT = 500_000 // characters shown
const CELLS = 60 // a row's

type Style = { h?: number; list?: true; base?: string }
// a style by its id: a heading's level (its name, whatever the document's language says its id is; an outline level), a list's
function stylesOf(xml: string) {
  const out = new Map<string, Style>()
  let cur: Style = {}
  walk(xml, (name, a, kind) => {
    if (name === 'style' && kind === 'open') out.set(attr(a, 'w:styleId'), (cur = {}))
    else if (kind === 'close') return
    else if (name === 'name') {
      const m = /^(?:heading (\d)|(title))$/i.exec(attr(a, 'w:val'))
      if (m) cur.h = m[2] ? 1 : Number(m[1])
    } else if (name === 'basedOn') cur.base = attr(a, 'w:val')
    else if (name === 'outlineLvl') cur.h ??= Number(attr(a, 'w:val')) + 1
    else if (name === 'numId' && attr(a, 'w:val') !== '0') cur.list = true
  })
  return out
}

export function readDoc(buf: Buffer): Doc {
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0xd0cf11e0) throw new Error('An encrypted document (or a .doc): open it in its app') // OLE: what a password-protected .docx is
  const parts = unzip(buf)
  const main = parts.get('word/document.xml')
  if (!main) throw new Error('Not a Word document: nothing to show')
  const styles = stylesOf(parts.get('word/styles.xml')?.().toString('utf8') ?? '')
  const styled = (id: string, k: 'h' | 'list'): number | true | undefined => {
    for (let s = styles.get(id), n = 0; s && n < 10; s = s.base ? styles.get(s.base) : undefined, n++) if (s[k]) return s[k]
  }
  const blocks: DocBlock[] = []
  let size = 0
  let cut = false
  type P = { t: string; style: string; list?: boolean; lvl: number; h?: number }
  const ps: P[] = [] // a text box's paragraphs are inside another's
  let row: string[] | undefined
  let tables = 0
  let skip = '' // inside: text moved away, a box's second copy for an old Word, or a paragraph's settings before a tracked change
  let deep = 0
  let run = 0
  let inT = false
  const put = (b: DocBlock, len: number) => {
    blocks.push(b)
    size += len
    if (blocks.length >= DOC_BLOCKS || size >= DOC_TEXT) return (cut = true), false
  }
  walk(main().toString('utf8'), (name, a, kind, text) => {
    const p = ps.at(-1)
    if (inT && !skip && p) p.t += unxml(text)
    if (name === 't') return void (inT = kind === 'open')
    if (skip) return void (name === skip && kind !== 'self' && (deep += kind === 'open' ? 1 : -1) === 0 && (skip = ''))
    if ((name === 'moveFrom' || name === 'Fallback' || name === 'pPrChange') && kind === 'open') return void ((skip = name), (deep = 1))
    if (name === 'tbl') return void (kind !== 'self' && (tables += kind === 'open' ? 1 : -1))
    if (name === 'tr' && tables === 1) {
      if (kind === 'open') row = []
      else if (row) {
        const cells = row
        row = undefined
        if (cells.some(c => c)) return put({ k: 'row', cells }, cells.reduce((n, c) => n + c.length, 0))
      }
      return
    }
    if (name === 'tc' && tables === 1) return void (kind === 'open' && row && row.length < CELLS && row.push(''))
    if (name === 'p') {
      if (kind === 'open') return void ps.push({ t: '', style: '', lvl: 0 })
      if (kind === 'self') return
      const x = ps.pop()
      const t = x?.t.replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '')
      if (!x || !t?.trim()) return
      if (row) return void (row.length && (row[row.length - 1] += `${row.at(-1) ? '\n' : ''}${t}`)) // a table in a cell: its text
      const h = x.h ?? (styled(x.style, 'h') as number | undefined)
      if (h && h <= 9) return put({ k: 'h', t, n: Math.min(h, 6) }, t.length)
      if (x.list ?? styled(x.style, 'list')) return put({ k: 'li', t, ...(x.lvl && { n: x.lvl }) }, t.length)
      return put({ k: 'p', t }, t.length)
    }
    if (name === 'r') return void (run = kind === 'open' ? 1 : 0)
    if (!p || kind === 'close') return
    if (name === 'pStyle') p.style = attr(a, 'w:val')
    else if (name === 'outlineLvl' && Number(attr(a, 'w:val')) < 9) p.h = Number(attr(a, 'w:val')) + 1
    else if (name === 'ilvl') p.lvl = Math.min(8, Number(attr(a, 'w:val')) || 0)
    else if (name === 'numId') p.list = attr(a, 'w:val') !== '0'
    else if (!run) return // a tab stop of its paragraph's settings, say
    else if (name === 'tab') p.t += '\t'
    else if (name === 'br' || name === 'cr') p.t += '\n'
    else if (name === 'noBreakHyphen') p.t += '-'
  })
  return { blocks, ...((cut as boolean) && { cut: true as const }) }
}
