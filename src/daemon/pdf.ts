// #5: a PDF's pages for its big view and its comments (PdfView.tsx): each page drawn by macOS's own PDFKit (through
// osascript's JavaScript, nothing installed), as a JPEG PDF_W wide, with its lines of text and where each sits on the
// page (fractions of it, from the top left), so a box or a selection there can quote them. The first PDF_PAGES only.
// Off a Mac, or one PDFKit can't open (locked, broken): none, its file card as before. The last few kept by path,
// time and size. A page at most 3 times as tall as it's wide is drawn whole (a taller one: narrower). ponytail: a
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

const SCRIPT = `ObjC.import('Quartz'); ObjC.import('AppKit')
function run(argv) {
  const [path, max, width] = [argv[0], Number(argv[1]), Number(argv[2])]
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
      for (let k = 0; k < ls.count; k++) {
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

const kept = new Map<string, Promise<PdfDoc>>()
const unit = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)
export function pdfOf(abs: string, st: Stats): Promise<PdfDoc> {
  const key = `${abs}\n${st.mtimeMs}\n${st.size}`
  const had = kept.get(key)
  if (had) return had
  const doc = run('osascript', ['-l', 'JavaScript', '-e', SCRIPT, abs, String(PDF_PAGES), String(PDF_W)], { timeout: 60000, maxBuffer: 128 << 20 })
    .then(r => {
      const d = JSON.parse(String(r.stdout)) as PdfDoc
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
    .catch(e => {
      kept.delete(key)
      throw new Error(/locked with a password|not a PDF it can read/.exec(String((e as { stderr?: unknown }).stderr ?? (e as Error).message))?.[0] ?? "macOS couldn't draw its pages")
    })
  kept.set(key, doc)
  if (kept.size > 4) kept.delete(kept.keys().next().value!)
  return doc
}
