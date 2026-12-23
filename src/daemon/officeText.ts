// F71: an Office file's words as Markdown, for an agent or a bot to read (artifacts.ts artifactRead) and for the check a
// file gets before it leaves this Mac (phoneFile.ts): a Word document's headings, lists and tables, a workbook's sheets, a
// deck's slides. Read by the same worker as Files' (sheetsOf: 3 s, 256 MB of heap); one past its limits, locked or broken
// throws why. The three to Markdown are pure
import { itemMark } from '../shared/docList.ts'
import { type Doc, DOC_MAX } from './doc.ts'
import { sheetsOf } from './files.ts'
import { type Sheet, SHEET_MAX, TOO_BIG } from './sheet.ts'
import { type Deck, SLIDES_MAX } from './slides.ts'

const cell = (s: string) => s.replace(/\s*\n\s*/g, ' ').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').trim()
function table(rows: string[][]) {
  const cols = rows.reduce((n, r) => Math.max(n, r.length), 0)
  if (!cols) return ''
  const line = (r: string[]) => `| ${Array.from({ length: cols }, (_, i) => cell(r[i] ?? '')).join(' | ')} |`
  return [line(rows[0]), `|${' --- |'.repeat(cols)}`, ...rows.slice(1).map(line)].join('\n')
}

export function docMd(d: Doc) {
  const out: string[] = []
  for (let i = 0; i < d.blocks.length; ) {
    const b = d.blocks[i]
    if (b.k === 'row') {
      const rows: string[][] = []
      // a head row after another's rows starts the next table
      for (let x = d.blocks[i]; x?.k === 'row' && !(x.head && rows.length && !headBefore(d, i)); x = d.blocks[++i]) rows.push(x.cells)
      out.push(table(rows))
    } else if (b.k === 'li') {
      const items: string[] = []
      for (let x = d.blocks[i]; x?.k === 'li'; x = d.blocks[++i]) items.push(`${'  '.repeat(x.n ?? 0)}${x.kind === 'bullet' ? '-' : itemMark(x)} ${x.t}`)
      out.push(items.join('\n'))
    } else {
      if (b.t.trim()) out.push(b.k === 'h' ? `${'#'.repeat(b.n ?? 1)} ${b.t}` : b.t)
      i++
    }
  }
  return out.join('\n\n')
}
const headBefore = (d: Doc, i: number) => (b => b?.k === 'row' && !!b.head)(d.blocks[i - 1])
export const sheetsMd = (sheets: Sheet[]) => sheets.map(s => [`## ${s.name}`, table(s.rows), ...(s.cut ? ['(only the start of this sheet)'] : [])].filter(Boolean).join('\n\n')).join('\n\n')
export const deckMd = (d: Deck) =>
  d.slides
    .map(s =>
      [`## Slide ${s.n}`, ...s.els.map(e => e.paras?.map(p => `${p.bullet ? `${'  '.repeat(p.lvl ?? 0)}- ` : ''}${p.runs.map(r => r.t).join('')}`).filter(x => x.trim()).join('\n') ?? (e.rows ? table(e.rows) : e.label ? `(${e.label})` : ''))]
        .filter(Boolean)
        .join('\n\n'),
    )
    .join('\n\n')

/** Its text, and whether it's only the start of it; undefined: not an Office file Laki reads. */
export async function officeText(path: string, size: number): Promise<{ text: string; cut?: true } | undefined> {
  const kind = /\.doc[xm]$/i.test(path) ? 'doc' : /\.xls[xm]$/i.test(path) ? 'sheets' : /\.pptx$/i.test(path) ? 'slides' : undefined
  if (!kind) return undefined
  try {
    if (size > { doc: DOC_MAX, sheets: SHEET_MAX, slides: SLIDES_MAX }[kind]) throw new Error(TOO_BIG)
    const [text, cut] =
      kind === 'doc' ? await sheetsOf(path, 'doc').then(d => [docMd(d), d.cut] as const)
        : kind === 'slides' ? await sheetsOf(path, 'slides').then(d => [deckMd(d), d.cut ?? d.slides.some(s => s.cut)] as const)
          : await sheetsOf(path).then(s => [sheetsMd(s), s.some(x => x.cut)] as const)
    return { text, ...(cut && { cut: true as const }) }
  } catch (e) {
    const m = (e as Error).message
    throw new Error(m === TOO_BIG ? 'too big to read' : m === 'not a zip' ? `not a ${kind === 'doc' ? 'Word document' : kind === 'slides' ? 'PowerPoint deck' : 'workbook'}, whatever its name says` : m)
  }
}
