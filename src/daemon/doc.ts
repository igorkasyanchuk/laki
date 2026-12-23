// C24: a Word document (.docx, .docm) as text for Files and the Artifacts gallery (fileRead's `doc`): the zip and its XML
// read as sheet.ts reads a workbook (its unzip, with the same inflate budget, and its one-pass walk), in the same
// worker. Its headings (by style: a style's name, its outline level), paragraphs, list items (V83: each with its number,
// from word/numbering.xml) and table rows, in order.
// Left out: pictures, macros, links' addresses, comments, headers and footnotes, deleted and moved-away text. Refused:
// an encrypted one, an old .doc, a zip with no word/document.xml. Pure: test/doc.test.ts
import type { Item, ListKind } from '../shared/docList.ts'
import { attr, unxml, unzip, walk } from './sheet.ts'

export type DocBlock = { k: 'h' | 'p'; t: string; n?: number /* a heading's level 1 to 6 */ } | ({ k: 'li' } & Item) | { k: 'row'; cells: string[]; head?: true }
export type Doc = { blocks: DocBlock[]; cut?: true }
export const DOC_MAX = 50 << 20 // the file
export const DOC_BLOCKS = 5000
const DOC_TEXT = 500_000 // characters shown
const CELLS = 60 // a row's

type Style = { h?: number; list?: string /* its numId; 0: none, whatever its base says */; lvl?: number; base?: string }
// a style by its id: a heading's level (its name, whatever the document's language says its id is; an outline level), its list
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
    else if (name === 'ilvl') cur.lvl = levelOf(a)
    else if (name === 'numId') cur.list = attr(a, 'w:val')
  })
  return out
}
const levelOf = (a: string) => Math.min(8, Number(attr(a, 'w:val')) || 0)

type Level = { kind: ListKind; up?: true; start: number }
const FORMATS: Record<string, Omit<Level, 'start'>> = { bullet: { kind: 'bullet' }, none: { kind: 'bullet' }, lowerLetter: { kind: 'letter' }, upperLetter: { kind: 'letter', up: true }, lowerRoman: { kind: 'roman' }, upperRoman: { kind: 'roman', up: true } }
// V83: each list's levels, by numId: its abstract list's, with its own changes over them. ponytail: a format past these
// (ordinal, 01, words) counts as 1, 2, 3; a list that takes its levels from a style (numStyleLink) stays bullets
type Num = { abs: string; levels: Level[]; over: Set<number> /* its levels that start anew (startOverride) */ }
function listsIn(xml: string) {
  const abstract = new Map<string, Level[]>()
  const nums = new Map<string, Num>()
  let num: Num | undefined
  let ilvl = 0
  let levels: Level[] = []
  let at: Level | undefined
  walk(xml, (name, a, kind) => {
    if (kind === 'close') return
    if (name === 'abstractNum') abstract.set(attr(a, 'w:abstractNumId'), (levels = []))
    else if (name === 'num') nums.set(attr(a, 'w:numId'), (num = { abs: '', levels: (levels = []), over: new Set() }))
    else if (name === 'abstractNumId' && num) (num.abs = attr(a, 'w:val')), levels.push(...(abstract.get(attr(a, 'w:val')) ?? []).map(l => ({ ...l })))
    else if (name === 'lvl' || name === 'lvlOverride') at = levels[(ilvl = Math.min(8, Number(attr(a, 'w:ilvl')) || 0))] ??= { kind: 'decimal', start: 0 }
    else if (!at) return
    else if (name === 'start' || name === 'startOverride') (at.start = Number(attr(a, 'w:val')) || 0), name === 'startOverride' && num?.over.add(ilvl)
    else if (name === 'numFmt') Object.assign(at, { up: undefined }, FORMATS[attr(a, 'w:val')] ?? { kind: 'decimal' })
  })
  return nums
}

export function readDoc(buf: Buffer): Doc {
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0xd0cf11e0) throw new Error('An encrypted document (or a .doc): open it in its app') // OLE: what a password-protected .docx is
  const parts = unzip(buf)
  const main = parts.get('word/document.xml')
  if (!main) throw new Error('Not a Word document: nothing to show')
  const styles = stylesOf(parts.get('word/styles.xml')?.().toString('utf8') ?? '')
  const styled = <K extends 'h' | 'list' | 'lvl'>(id: string, k: K): Style[K] => {
    for (let s = styles.get(id), n = 0; s && n < 10; s = s.base ? styles.get(s.base) : undefined, n++) if (s[k] !== undefined) return s[k]
  }
  const lists = listsIn(parts.get('word/numbering.xml')?.().toString('utf8') ?? '')
  const counts = new Map<string, number[]>() // by abstract list, its number at each level so far: lists of one go on counting, as Word does
  // an item's mark: the next number at its level, the deeper ones starting over
  const next = (num: string, lvl: number): Pick<Item, 'kind' | 'up' | 'i'> => {
    const of = lists.get(num)
    const l = of?.levels[lvl]
    if (!l || l.kind === 'bullet') return { kind: 'bullet' }
    const c = counts.get(of!.abs) ?? []
    counts.set(of!.abs, c)
    c[lvl] = of!.over.delete(lvl) || c[lvl] === undefined ? l.start : c[lvl] + 1 // over: once, at its first item
    c.length = lvl + 1
    return { kind: l.kind, ...(l.up && { up: l.up }), i: c[lvl] }
  }
  const blocks: DocBlock[] = []
  let size = 0
  let cut = false
  type P = { t: string; style: string; list?: string /* its numId; 0: none, whatever its style says */; lvl?: number; h?: number }
  const ps: P[] = [] // a text box's paragraphs are inside another's
  let row: string[] | undefined
  let tables = 0
  let head = false // this row says it's a header
  let top: { head?: true } | undefined // the table's first row: its header, until a row says it is one
  let rows = 0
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
    if (name === 'tbl') {
      if (kind !== 'self') tables += kind === 'open' ? 1 : -1
      return void (tables === 1 && kind === 'open' && ((rows = 0), (top = undefined)))
    }
    if (name === 'tblHeader' && tables === 1 && kind !== 'close') return void (head = !/^(0|false|off)$/.test(attr(a, 'w:val')))
    if (name === 'tr' && tables === 1) {
      if (kind === 'open') (row = []), (head = false)
      else if (row) {
        const cells = row
        row = undefined
        if (!cells.some(c => c)) return
        const first = !rows++
        if (head) (delete top?.head, (top = undefined))
        const b: DocBlock = { k: 'row', cells, ...((head || first) && { head: true as const }) }
        if (first && !head) top = b
        return put(b, cells.reduce((n, c) => n + c.length, 0))
      }
      return
    }
    if (name === 'tc' && tables === 1) return void (kind === 'open' && row && row.length < CELLS && row.push(''))
    if (name === 'p') {
      if (kind === 'open') return void ps.push({ t: '', style: '' })
      if (kind === 'self') return
      const x = ps.pop()
      const num = x && (x.list ?? styled(x.style, 'list'))
      const lvl = (x && (x.lvl ?? styled(x.style, 'lvl'))) ?? 0
      const mark = num && num !== '0' ? next(num, lvl) : undefined // an empty item, one in a table, takes its number too
      const t = x?.t.replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '')
      if (!x || !t?.trim()) return
      if (row) return void (row.length && (row[row.length - 1] += `${row.at(-1) ? '\n' : ''}${t}`)) // a table in a cell: its text
      const h = x.h ?? styled(x.style, 'h')
      if (h && h <= 9) return put({ k: 'h', t, n: Math.min(h, 6) }, t.length)
      if (mark) return put({ k: 'li', t, ...(lvl && { n: lvl }), ...mark }, t.length)
      return put({ k: 'p', t }, t.length)
    }
    if (name === 'r') return void (run = kind === 'open' ? 1 : 0)
    if (!p || kind === 'close') return
    if (name === 'pStyle') p.style = attr(a, 'w:val')
    else if (name === 'outlineLvl' && Number(attr(a, 'w:val')) < 9) p.h = Number(attr(a, 'w:val')) + 1
    else if (name === 'ilvl') p.lvl = levelOf(a)
    else if (name === 'numId') p.list = attr(a, 'w:val')
    else if (!run) return // a tab stop of its paragraph's settings, say
    else if (name === 'tab') p.t += '\t'
    else if (name === 'br' || name === 'cr') p.t += '\n'
    else if (name === 'noBreakHyphen') p.t += '-'
  })
  return { blocks, ...((cut as boolean) && { cut: true as const }) }
}
