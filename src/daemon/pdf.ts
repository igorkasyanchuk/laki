// #5: a PDF's pages for its big view and its comments (PdfView.tsx): each page drawn by macOS's own PDFKit (through
// osascript's JavaScript, nothing installed), as a JPEG PDF_W wide, with its lines of text and where each sits on the
// page (fractions of it, from the top left), so a box or a selection there can quote them. The first PDF_PAGES only.
// Off a Mac, or one PDFKit can't open (locked, broken): none, its file card as before. The finished ones kept by path,
// time and size, up to PDF_KEEP of them, the oldest out first; two drawn at a time, the rest in line (R108). A page at most 3 times as tall as it's wide is drawn whole (a taller one: narrower). ponytail: a
// rotated page (90, 180 or 270) has no lines, so no words to select there (a box still marks it)
import type { Stats } from 'node:fs'
import { run } from './toolStop.ts'

export type PdfLine = { t: string; x: number; y: number; w: number; h: number }
export type PdfPage = { n: number; w: number; h: number; image: string; lines: PdfLine[] }
export type PdfDoc = { count: number; pages: PdfPage[] }
export const PDF_MAX = 50 << 20 // the file
export const PDF_PAGES = 30
const PDF_W = 1100
const LINES_MAX = 600 // a page's
const PDF_KEEP = 64 << 20 // of finished ones, in characters: their pictures and lines
const PDF_JOBS = 2 // osascripts at once

const SCRIPT = `ObjC.import('Quartz'); ObjC.import('AppKit')
function run(argv) {
  const [path, max, width, most] = [argv[0], Number(argv[1]), Number(argv[2]), Number(argv[3])]
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(path))
  if (doc.isNil()) throw new Error('not a PDF it can read')
  if (doc.isLocked) throw new Error('locked with a password')
  const pages = []
  for (let i = 0; i < Math.min(doc.pageCount, max); i++) {
    const page = doc.pageAtIndex(i)
    const b = page.boundsForBox($.kPDFDisplayBoxCropBox)
    const turned = page.rotation % 180 !== 0, rotated = page.rotation % 360 !== 0
    const W = turned ? b.size.height : b.size.width, H = turned ? b.size.width : b.size.height
    const k = Math.min(width / W, (width * 3) / H)
    const img = page.thumbnailOfSizeForBox($.NSMakeSize(W * k, H * k), $.kPDFDisplayBoxCropBox)
    const jpg = $.NSBitmapImageRep.imageRepWithData(img.TIFFRepresentation).representationUsingTypeProperties($.NSBitmapImageFileTypeJPEG, $({ NSImageCompressionFactor: 0.8 }))
    const lines = []
    const all = page.numberOfCharacters && !rotated ? page.selectionForRange($.NSMakeRange(0, page.numberOfCharacters)) : $()
    if (!all.isNil()) {
      const ls = all.selectionsByLine
      for (let k = 0; k < ls.count && lines.length < most; k++) {
        const s = ls.objectAtIndex(k)
        const t = s.string.js
        if (!t || !t.trim()) continue
        const r = s.boundsForPage(page)
        lines.push({ t, x: (r.origin.x - b.origin.x) / W, y: 1 - (r.origin.y - b.origin.y + r.size.height) / H, w: r.size.width / W, h: r.size.height / H })
      }
    }
    pages.push({ n: i + 1, w: W, h: H, image: 'data:image/jpeg;base64,' + jpg.base64EncodedStringWithOptions(0).js, lines })
  }
  if (!pages.length) throw new Error('not a PDF it can read') // no pages: its file card
  return JSON.stringify({ count: doc.pageCount, pages })
}`

const kept = new Map<string, { doc: PdfDoc; size: number }>()
const pending = new Map<string, Promise<PdfDoc>>() // asked again meanwhile: the same one
let jobs = 0
const line: (() => void)[] = [] // waiting for a place, in order
async function placed<T>(f: () => Promise<T>) {
  if (jobs >= PDF_JOBS) await new Promise<void>(go => line.push(go)) // its place is handed over, never counted twice
  else jobs++
  try {
    return await f()
  } finally {
    const next = line.shift()
    if (next) next()
    else jobs--
  }
}
const draw = (abs: string) => run('osascript', ['-l', 'JavaScript', '-e', SCRIPT, abs, String(PDF_PAGES), String(PDF_W), String(LINES_MAX)], { timeout: 60000, maxBuffer: 128 << 20 }).then(r => String(r.stdout))
const unit = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)
// runner, keep: the tests' own
export function pdfOf(abs: string, st: Pick<Stats, 'mtimeMs' | 'size'>, runner: (abs: string) => Promise<string> = draw, keep = PDF_KEEP): Promise<PdfDoc> {
  const key = `${abs}\n${st.mtimeMs}\n${st.size}`
  const had = kept.get(key)
  if (had) return Promise.resolve(had.doc)
  const same = pending.get(key)
  if (same) return same
  const doc = placed(() => runner(abs))
    .then(r => {
      const d = JSON.parse(r) as PdfDoc
      return {
        count: Number(d.count) || 0,
        pages: (Array.isArray(d.pages) ? d.pages : []).map(p => ({
          n: Number(p.n),
          w: Number(p.w),
          h: Number(p.h),
          image: String(p.image),
          // a line's place clamped to its page (PDFKit's can run past it), its words on one line
          lines: (Array.isArray(p.lines) ? p.lines : []).slice(0, LINES_MAX).map(l => (x => ({ t: String(l.t).replace(/\s+/g, ' ').trim(), x, y: unit(l.y), w: Math.min(unit(l.w), 1 - x), h: unit(l.h) }))(unit(l.x))),
        })),
      }
    })
    .then(doc => {
      const size = doc.pages.reduce((n, p) => p.lines.reduce((m, l) => m + l.t.length, n + p.image.length), 0)
      if (size <= keep) kept.set(key, { doc, size })
      for (let all = [...kept.values()].reduce((n, x) => n + x.size, 0); all > keep; ) {
        const [old, x] = kept.entries().next().value!
        kept.delete(old)
        all -= x.size
      }
      return doc
    })
    .catch(e => {
      throw new Error(/locked with a password|not a PDF it can read/.exec(String((e as { stderr?: unknown }).stderr ?? (e as Error).message))?.[0] ?? "macOS couldn't draw its pages")
    })
    .finally(() => pending.delete(key))
  pending.set(key, doc)
  return doc
}

// F94: its words for an agent (laki_artifacts read), page by page as Markdown: no page drawn. None off a Mac (the file is
// binary there); a locked one or one with no text (a scan) says so. most: stops once it has so many characters
const TEXT = `ObjC.import('Quartz')
function run(argv) {
  const [path, most] = [argv[0], Number(argv[1])]
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(path))
  if (doc.isNil()) throw new Error('not a PDF it can read')
  if (doc.isLocked) throw new Error('locked with a password')
  const pages = []
  let n = 0, i = 0
  for (; i < doc.pageCount && n <= most; i++) {
    const t = doc.pageAtIndex(i).string
    const s = t.isNil() ? '' : t.js.trim()
    if (s) pages.push('## Page ' + (i + 1) + '\\n\\n' + s), (n += s.length)
  }
  return JSON.stringify({ text: pages.join('\\n\\n'), cut: i < doc.pageCount })
}`
export async function pdfText(abs: string, size: number, most: number): Promise<{ text: string; cut?: true } | undefined> {
  if (process.platform !== 'darwin') return
  if (size > PDF_MAX) throw new Error(`over ${PDF_MAX >> 20} MB: its text isn't read`)
  const out = await placed(() => run('osascript', ['-l', 'JavaScript', '-e', TEXT, abs, String(most)], { timeout: 60000, maxBuffer: 32 << 20 })).catch(e => {
    throw new Error(/locked with a password|not a PDF it can read/.exec(String((e as { stderr?: unknown }).stderr ?? (e as Error).message))?.[0] ?? "macOS couldn't read its text")
  })
  const r = JSON.parse(String(out.stdout)) as { text: string; cut: boolean }
  if (!r.text) throw new Error('no text in it (a scan?): only its pages as pictures')
  return { text: r.text, ...(r.cut && { cut: true as const }) }
}
