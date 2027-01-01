// #5: a PDF shown big (Artifacts' big view, the Files preview): its pages as macOS drew them (the daemon's pdf.ts), each
// with its lines of text laid over it, invisible but selectable. Select text on a page, or switch to Box and drag one,
// then say what to change: each note numbered on its page, all of them to the agent in one message with the page and
// the words quoted or the place (artPick.ts pdfNotes). Marks sit by fractions of the page, so they follow the zoom; where
// you were in each PDF is kept while the window is open. Lazy: its own chunk, with its CSS
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type PdfMark, pdfNotes, pdfQuote, pdfShotPages } from '../../shared/artPick'
import type { PdfDoc, PdfPage } from '../../daemon/pdf'
import { noteKey, notesDrop, notesKeep, notesOf, onPages } from './noteKeep'
import { markedShot } from './noteShot'
import { still } from './motion'
import { pageTyped, shareOf, type Zoom, zoomStep } from './pdfFit'
import { Icon, IconButton } from './ui'
import './pdfView.css'

type Box = { x: number; y: number; w: number; h: number }
type Draft = Omit<PdfMark, 'note'> & { note: string }
let zoomed: Zoom = 'width' // the zoom, for every PDF while the window is open
let listed: boolean | undefined // the pages beside it, as last shown or hidden; unset: shown where there's room (THUMBS_FROM)
const THUMBS_FROM = 900
const scrolled = new Map<string, number>() // a PDF's place, by its noteKey, while the window is open
// the lines a box covers (by their middles), in reading order: what it quotes
const linesIn = (p: PdfPage, b: Box) => p.lines.filter(l => l.x + l.w / 2 >= b.x && l.x + l.w / 2 <= b.x + b.w && l.y + l.h / 2 >= b.y && l.y + l.h / 2 <= b.y + b.h).map(l => l.t).join(' ')

// a page's lines over its picture: each sized to its height and stretched to its width, so a selection lands on the words
function TextLayer({ page }: { page: PdfPage }) {
  const at = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = at.current
    if (!el) return
    const fit = () => el.querySelectorAll<HTMLElement>('span').forEach(s => ((s.style.transform = ''), (k => k > 0 && Number.isFinite(k) && (s.style.transform = `scaleX(${k})`))(Number(s.dataset.w) * el.clientWidth / (s.scrollWidth || 1))))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [page])
  return (
    <div className="pdf-text" ref={at}>
      {page.lines.map((l, i) => (
        <span key={i} data-w={l.w} style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%`, fontSize: `${l.h * (page.h / page.w) * 100 * 0.9}cqw` }}>
          {l.t}
        </span>
      ))}
    </div>
  )
}

// S79: a note's quoted words as they're sent (the same cut), on one line; a click opens them whole, the x drops them and
// keeps the box
function Quote({ text, onDrop }: { text?: string; onDrop: () => void }) {
  const [open, setOpen] = useState(false)
  const q = pdfQuote(text)
  if (!q) return null
  return (
    <span className={`pdf-quote ${open ? 'open' : ''}`}>
      <button type="button" className="art-sel" aria-expanded={open} data-tip={open ? undefined : 'Sent as text from the PDF, apart from your note'} onClick={() => setOpen(o => !o)}>
        “{q}”
      </button>
      <IconButton icon="x" title="Leave the quote out" onClick={onDrop} />
    </span>
  )
}

// keyed by its path where it's shown: another file is another PdfView, its unsent notes taken up again (noteKeep.ts)
export default function PdfView({ ws, path, doc, here, shot, onSend }: { ws: string; path: string; doc: PdfDoc; here: 'storage' | 'workspace'; shot?: (png: string) => Promise<string> /* F59: a page's picture saved: its path */; onSend?: (text: string) => Promise<unknown> }) {
  const key = noteKey(ws, here, path)
  const [was] = useState(() => onPages(notesOf<PdfMark>(key), doc.count))
  const [marks, setMarks] = useState<PdfMark[]>(was.marks)
  const [draft, setDraft] = useState<Draft | null>(was.draft)
  const [mode, setMode] = useState<'text' | 'box'>('text')
  const [zoom, setZoomNow] = useState(zoomed)
  const [room, setRoom] = useState({ w: 0, h: 0, all: 0 }) // the scroller's inside, and the whole view's width
  const [list, setList] = useState(listed)
  const [typed, setTyped] = useState<string>() // the page's number as it's typed; undefined: no field
  const [drag, setDrag] = useState<(Box & { page: number }) | null>(null)
  const [now, setNow] = useState(1)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState('')
  const [lit, setLit] = useState<number>() // U96: the mark a note's number led to, lit for a moment
  const root = useRef<HTMLDivElement>(null)
  const sending = useRef(false)
  const left = useRef(false) // the Esc just now left the note's field, its words kept: the next one takes it out
  const scroll = useRef<HTMLDivElement>(null)
  const from = useRef<{ page: number; x: number; y: number } | null>(null)
  useEffect(() => notesKeep(key, { marks, draft }), [key, marks, draft])
  useEffect(() => {
    // the file changed: notes on pages it no longer has go, the others stay
    const left = onPages({ marks, draft }, doc.count)
    if (left.marks.length < marks.length) setMarks(left.marks)
    if (draft && !left.draft) setDraft(null)
  }, [doc.count])
  useLayoutEffect(() => void (scroll.current && (scroll.current.scrollTop = scrolled.get(key) ?? 0)), [key])
  // shown big (a dialog of its own): its keys work at once; beside a terminal, once you're in it
  useEffect(() => void (root.current?.closest('.modal') && !root.current.contains(document.activeElement) && root.current.focus({ preventScroll: true })), [])
  useEffect(() => {
    if (lit === undefined) return
    const t = setTimeout(() => setLit(undefined), 1200)
    return () => clearTimeout(t)
  }, [lit])
  // a note added, sent or taken out: its field or button had the focus and is gone, so the keys come back here
  const first = useRef(true)
  useEffect(() => {
    if (!first.current && (!document.activeElement || document.activeElement === document.body)) root.current?.focus({ preventScroll: true })
    first.current = false
  }, [marks, draft])
  useLayoutEffect(() => {
    const [s, el] = [scroll.current, root.current]
    if (!s || !el) return
    const look = () => (c => setRoom(r => (n => (n.w === r.w && n.h === r.h && n.all === r.all ? r : n))({ w: s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), h: s.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom), all: el.clientWidth })))(getComputedStyle(s))
    look()
    const ro = new ResizeObserver(look)
    ro.observe(s), ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const last = doc.pages.length
  const thumbs = last > 1 && (list ?? room.all >= THUMBS_FROM)
  const share = shareOf(zoom, room, doc.pages[now - 1] ?? doc.pages[0] ?? room)
  // another zoom: about the same place stays in view
  const setZoom = (z?: Zoom) => {
    const s = scroll.current
    if (z === undefined || !s) return
    placed.current = s.scrollTop / Math.max(1, s.scrollHeight)
    setZoomNow((zoomed = z))
  }
  const placed = useRef<number>(undefined)
  useLayoutEffect(() => {
    const s = scroll.current
    if (s && placed.current !== undefined) s.scrollTop = placed.current * s.scrollHeight
    placed.current = undefined
  }, [zoom])
  const goPage = (n: number) => {
    const s = scroll.current
    const el = s?.querySelector(`.pdf-page[data-n="${n}"]`)
    if (s && el) s.scrollTo({ top: s.scrollTop + el.getBoundingClientRect().top - s.getBoundingClientRect().top - parseFloat(getComputedStyle(s).paddingTop), behavior: still() ? 'auto' : 'smooth' })
  }
  const column = useRef<HTMLElement>(null)
  useEffect(() => {
    // the page in view, kept in sight in the column (its own scroll alone: scrollIntoView would move what's around it)
    const c = column.current
    const el = c?.querySelector<HTMLElement>('[aria-current]')
    if (!c || !el) return
    const [a, b] = [el.getBoundingClientRect(), c.getBoundingClientRect()]
    if (a.top < b.top) c.scrollTop -= b.top - a.top
    else if (a.bottom > b.bottom) c.scrollTop += a.bottom - b.bottom
  }, [now, thumbs])
  const columnKeys = (e: React.KeyboardEvent) => {
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault(), e.stopPropagation()
    const n = Math.min(last, Math.max(1, (Number((e.target as HTMLElement).closest<HTMLElement>('[data-page]')?.dataset.page) || now) + (e.key === 'ArrowUp' ? -1 : 1)))
    goPage(n)
    column.current?.querySelector<HTMLElement>(`[data-page="${n}"]`)?.focus({ preventScroll: true })
  }
  const notesOn = (n: number) => marks.filter(m => m.page === n).length + (draft?.page === n && draft.note.trim() ? 1 : 0)
  const goTo = (n: number) => {
    const s = scroll.current
    const el = s?.querySelector(`[data-mark="${n}"]`)
    if (!s || !el) return
    const [r, box] = [el.getBoundingClientRect(), s.getBoundingClientRect()]
    s.scrollTo({ top: s.scrollTop + r.top - box.top - s.clientHeight / 3, left: s.scrollLeft + r.left - box.left - s.clientWidth / 3, behavior: still() ? 'auto' : 'smooth' })
    setLit(n)
  }
  const next = () => Math.max(0, draft?.n ?? 0, ...marks.map(m => m.n)) + 1
  const keepDraft = () => draft?.note.trim() && setMarks(m => [...m, draft])
  const start = (page: number, b: Box, quote?: string) => (keepDraft(), setSent(''), setDraft({ n: next(), page, ...b, ...(quote && { quote }), note: '' }))
  const frac = (e: { clientX: number; clientY: number }, el: Element) => (r => ({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }))(el.getBoundingClientRect())
  // Text: a selection inside one page, its words and where they sit
  const selected = () => {
    const sel = getSelection()
    const t = sel?.toString().replace(/\s+/g, ' ').trim()
    const pg = sel?.anchorNode?.parentElement?.closest<HTMLElement>('.pdf-page')
    if (!sel || !t || !pg || pg !== sel.focusNode?.parentElement?.closest('.pdf-page')) return
    const r = sel.getRangeAt(0).getBoundingClientRect()
    const p = pg.getBoundingClientRect()
    start(Number(pg.dataset.n), { x: (r.left - p.left) / p.width, y: (r.top - p.top) / p.height, w: r.width / p.width, h: r.height / p.height }, t.slice(0, 1000))
    sel.removeAllRanges()
  }
  const down = (e: React.PointerEvent, page: number) => {
    if (e.button) return
    e.currentTarget.setPointerCapture(e.pointerId)
    from.current = { page, ...frac(e, e.currentTarget) }
    setDrag({ ...from.current, w: 0, h: 0 })
  }
  const boxTo = (e: React.PointerEvent, f = from.current!) => (p => ({ page: f.page, x: Math.min(p.x, f.x), y: Math.min(p.y, f.y), w: Math.abs(p.x - f.x), h: Math.abs(p.y - f.y) }))(frac(e, e.currentTarget))
  const move = (e: React.PointerEvent) => from.current && setDrag(boxTo(e))
  const up = (e: React.PointerEvent, pg: PdfPage) => {
    if (!from.current) return
    const box = boxTo(e) // where it's let go, not the last box drawn: a quick drag's move and release come in one frame, before it's drawn
    from.current = null
    setDrag(null)
    if (box.w < 0.01 && box.h < 0.01) return // a click, no box
    start(pg.n, box, linesIn(pg, box) || undefined)
  }
  const send = async () => {
    const all = draft?.note.trim() ? [...marks, draft] : marks
    if (!all.length || sending.current || !onSend) return
    sending.current = true // a second ⌘⏎ before it's drawn busy sends nothing
    setBusy(true)
    setErr('')
    try {
      const shots: { path: string; ns: number[] }[] = []
      for (const n of shot ? pdfShotPages(all) : []) {
        const img = root.current?.querySelector<HTMLImageElement>(`.pdf-page[data-n="${n}"] > img`)
        if (!img) continue
        await img.decode() // one never scrolled to
        const on = all.filter(m => m.page === n)
        shots.push({ path: await shot!(markedShot(img, on)), ns: on.map(m => m.n) })
      }
      await onSend(pdfNotes(path, here, all, shots))
      notesDrop(key) // also when this view is gone by now
      setMarks([])
      setDraft(null)
      setSent(`Sent ${all.length} note${all.length === 1 ? '' : 's'}`)
    } catch (e) {
      setErr(String((e as Error)?.message ?? e))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  const mark = (m: { n?: number } & Box, cls = '') => <span key={m.n ?? 'drag'} data-mark={m.n} className={`pdf-mark ${cls} ${m.n !== undefined && m.n === lit ? 'lit' : ''}`} style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%`, height: `${m.h * 100}%` }}>{m.n !== undefined && <b className="art-n">{m.n}</b>}</span>
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const s = e.currentTarget
    scrolled.set(key, s.scrollTop)
    const mid = s.getBoundingClientRect().top + s.clientHeight / 3
    const pg = [...s.querySelectorAll<HTMLElement>('.pdf-page')].find(p => p.getBoundingClientRect().bottom > mid)
    if (pg) setNow(Number(pg.dataset.n))
  }
  const count = marks.length + (draft?.note.trim() ? 1 : 0)
  const [less, more] = [zoomStep(share, -1), zoomStep(share, 1)]
  // U96: ⌘⏎ sends, also from the note's field; outside a field t, b: Text, Box, + − 0 9: the zoom, g: a page by its number, Esc: the note being
  // written goes, only right after its own Esc left the field (or with no words yet); any other Esc is the big view's, the
  // note kept (noteKeep.ts)
  const keys = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    const took = () => (e.preventDefault(), e.stopPropagation())
    const again = left.current
    left.current = false
    if (e.key === 'Enter' && e.metaKey && !e.ctrlKey && !e.altKey) return took(), void (!e.repeat && send())
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest('input, textarea, select, [contenteditable]')) return
    if (e.key === 'Escape' && draft && (again || !draft.note.trim())) return took(), setDraft(null)
    const k = e.key.toLowerCase()
    if (onSend && (k === 't' || k === 'b')) return took(), setMode(k === 't' ? 'text' : 'box')
    if (k === '+' || k === '=') return took(), setZoom(more)
    if (k === '-') return took(), setZoom(less)
    if (k === '0') return took(), setZoom('width')
    if (k === '9') return took(), setZoom('page')
    if (k === 'g' && last > 1) return took(), setTyped('')
  }
  return (
    <div className="pdf" ref={root} tabIndex={-1} role="group" aria-label="The PDF" onKeyDown={keys} onPointerDown={() => (left.current = false)}>
      <div className="pdf-bar">
        {last > 1 && <IconButton icon="list" title={thumbs ? 'Hide the pages' : 'Show the pages'} on={thumbs} onClick={() => setList((listed = !thumbs))} />}
        <span className="muted small">
          {typed === undefined ? (
            <button type="button" className="pdf-goto" aria-label="Go to page" data-tip="Go to a page by its number" disabled={last < 2} onClick={() => setTyped('')}>
              page {now} / {doc.count}
            </button>
          ) : (
            <input
              className="pdf-page-no" autoFocus inputMode="numeric" aria-label="Go to page" placeholder={`${now} / ${doc.count}`} value={typed} onChange={e => setTyped(e.target.value)} onBlur={() => setTyped(undefined)}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return
                e.preventDefault(), e.stopPropagation()
                const n = e.key === 'Enter' ? pageTyped(typed, last) : undefined
                setTyped(undefined), root.current?.focus({ preventScroll: true })
                if (n) goPage(n)
              }}
            />
          )}
          {doc.count > last ? ` · the first ${last} shown` : ''}
        </span>
        {onSend && (
          <span className="seg pdf-mode" role="group" aria-label="Comment on">
            <button type="button" className={mode === 'text' ? 'on' : ''} aria-pressed={mode === 'text'} data-tip="Select words on a page to comment on them" onClick={() => setMode('text')}>
              Text
            </button>
            <button type="button" className={mode === 'box' ? 'on' : ''} aria-pressed={mode === 'box'} data-tip="Drag a box on a page to comment on that part" onClick={() => setMode('box')}>
              Box
            </button>
          </span>
        )}
        <span className="grow" />
        <IconButton icon="minus" title="Smaller" disabled={less === undefined} onClick={() => setZoom(less)} />
        <button type="button" className="link small mono" data-tip="Fit the width" onClick={() => setZoom('width')}>
          {Math.round(share * 100)}%
        </button>
        <IconButton icon="plus" title="Bigger" disabled={more === undefined} onClick={() => setZoom(more)} />
        <button type="button" className={`link small${zoom === 'page' ? ' on' : ''}`} aria-pressed={zoom === 'page'} data-tip="The whole page in view" onClick={() => setZoom(zoom === 'page' ? 'width' : 'page')}>
          Fit page
        </button>
      </div>
      <div className="pdf-body">
        {thumbs && (
          <nav className="pdf-thumbs" ref={column} aria-label="Pages" onKeyDown={columnKeys}>
            {doc.pages.map(p => (
              <button key={p.n} type="button" data-page={p.n} aria-current={p.n === now ? 'page' : undefined} aria-label={`Page ${p.n}${(n => (n ? `, ${n} note${n === 1 ? '' : 's'}` : ''))(notesOn(p.n))}`} onClick={() => goPage(p.n)}>
                <img src={p.image} alt="" loading="lazy" decoding="async" draggable={false} style={{ aspectRatio: `${p.w} / ${p.h}` }} />
                <span className="small">{p.n}</span>
                {notesOn(p.n) > 0 && <b className="art-n">{notesOn(p.n)}</b>}
              </button>
            ))}
            {doc.count > last && <span className="muted small">{doc.count - last} more: open it in its app</span>}
          </nav>
        )}
      <div className="pdf-scroll" ref={scroll} onScroll={onScroll} onMouseUp={onSend && mode === 'text' ? selected : undefined}>
        {doc.pages.map(p => (
          <div key={p.n} className="pdf-page" data-n={p.n} style={{ width: `${shareOf(zoom, room, p) * 100}%`, aspectRatio: `${p.w} / ${p.h}` }}>
            <img src={p.image} alt={`Page ${p.n}`} draggable={false} />
            <TextLayer page={p} />
            {onSend && mode === 'box' && <div className="pdf-draw" role="presentation" onPointerDown={e => down(e, p.n)} onPointerMove={move} onPointerUp={e => up(e, p)} onPointerCancel={() => ((from.current = null), setDrag(null))} />}
            {marks.filter(m => m.page === p.n).map(m => mark(m))}
            {draft?.page === p.n && mark(draft, 'draft')}
            {drag?.page === p.n && mark(drag, 'draft')}
          </div>
        ))}
      </div>
      </div>
      {onSend && (
        <>
          <div className="art-notes">
            {!marks.length && !draft && <span className="muted small">{mode === 'text' ? 'Select words on a page' : 'Drag a box on a page'}, then say what to change there. The notes go to the agent in one message, each with its page and the words quoted.</span>}
            {marks.map(m => (
              <div key={m.n} className="art-note">
                <button type="button" className="pdf-goto" data-tip="Show its place on the page" aria-label={`Note ${m.n}, page ${m.page}: show its place`} onClick={() => goTo(m.n)}>
                  <b className="art-n">{m.n}</b>
                  <span className="muted small">p. {m.page}</span>
                </button>
                <Quote text={m.quote} onDrop={() => setMarks(x => x.map(y => (y.n === m.n ? { ...y, quote: undefined } : y)))} />
                <span className="grow">{m.note}</span>
                <IconButton icon="x" title="Take it out" onClick={() => setMarks(x => x.filter(y => y.n !== m.n))} />
              </div>
            ))}
            {draft && (
              <div className="art-note art-draft">
                <b className="art-n">{draft.n}</b>
                <span className="muted small">p. {draft.page}</span>
                <Quote key={draft.n} text={draft.quote} onDrop={() => setDraft({ ...draft, quote: undefined })} />
                <input autoFocus value={draft.note} placeholder="What to change here…" onChange={e => setDraft({ ...draft, note: e.target.value })} onKeyDown={e => (e.key === 'Enter' && !e.metaKey ? (e.preventDefault(), draft.note.trim() && (setMarks(m => [...m, draft]), setDraft(null))) : e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), draft.note.trim() ? (root.current?.focus({ preventScroll: true }), (left.current = true)) : setDraft(null)))} />
                <button type="button" disabled={!draft.note.trim()} onClick={() => (setMarks(m => [...m, draft]), setDraft(null))}>
                  Add
                </button>
              </div>
            )}
            {err && <span className="warn small">{err}</span>}
            {sent && !count && <span className="muted small">{sent}</span>}
          </div>
          <div className="buttons">
            <button className="primary" disabled={!count || busy} onClick={() => void send()} data-tip="Each note with its page and place, the words quoted after them, into the workspace's agent's prompt">
              <Icon name="message" size={12} /> {busy ? 'Sending…' : `Send ${count || ''} note${count === 1 ? '' : 's'}`.replace('  ', ' ')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
