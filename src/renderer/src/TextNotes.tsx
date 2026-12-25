// U134: notes on the words of a Markdown or Word file as it's drawn: select some, Comment, say what to change; all of them
// go to the workspace's agent in one message (artPick.ts docNotes). The words are marked by the CSS Custom Highlight API,
// their numbers drawn over the text: nothing of the file's own nodes is touched, so they're found again after it changed.
// Ones not sent yet are kept as the PDF's are (noteKeep.ts). Lazy: the artifacts' views, the side panel's preview
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { docNotes, type DocNote, pdfQuote, quoteAt } from '../../shared/artPick'
import { noteKey, notesDrop, notesKeep, notesOf } from './noteKeep'
import { pillPos } from './text'
import { Icon, IconButton } from './ui'
import './textNotes.css'

const NAME = 'laki-notes'
type Where = { ws: string; here: 'storage' | 'workspace'; path: string }
const HEADS = 'h1, h2, h3, h4, h5, h6, .doc-h'
const elOf = (n: Node | null) => (n instanceof Element ? n : n?.parentElement)
// the drawn text and where each letter of it is
function textOf(box: HTMLElement) {
  const nodes: { node: Text; at: number }[] = []
  let text = ''
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, n => (elOf(n)?.closest('.text-notes-over') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT))
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) nodes.push({ node: n, at: text.length }), (text += n.data)
  const place = (i: number, end = false) => {
    const x = nodes.findLast(y => (end ? y.at < i : y.at <= i)) ?? nodes[0]
    return x && { node: x.node, offset: Math.min(i - x.at, x.node.length) }
  }
  return { text, place }
}
const rangeOf = (box: HTMLElement, m: DocNote) => {
  const t = textOf(box)
  const at = quoteAt(t.text, m.quote, m.heading)
  const [a, b] = at ? [t.place(at.from), t.place(at.to, true)] : []
  if (!a || !b) return
  const r = document.createRange()
  r.setStart(a.node, a.offset)
  r.setEnd(b.node, b.offset)
  return r
}

export function useTextNotes({ ws, here, path }: Where, on: boolean, onComment?: (text: string) => Promise<unknown>) {
  const key = noteKey(ws, here, path)
  const box = useRef<HTMLDivElement>(null)
  const [{ marks, draft }, setNotes] = useState(() => notesOf<DocNote>(key))
  const [editing, setEditing] = useState(false) // the draft's field open; Esc closes it and keeps what's in it
  const [pill, setPill] = useState<{ x: number; y: number; quote: string; heading?: string } | null>(null)
  const [spots, setSpots] = useState<{ n: number; x: number; y: number }[]>([])
  const [sending, setSending] = useState(false)
  const was = useRef(key)
  if (was.current !== key) (was.current = key), setNotes(notesOf<DocNote>(key)), setEditing(false), setPill(null)
  const live = on && !!onComment
  const put = (n: { marks: DocNote[]; draft: DocNote | null }) => (setNotes(n), notesKeep(key, n))
  // the words picked in the text: a Comment button by them, as the mouse or the keys let go
  useEffect(() => {
    if (!live) return
    const look = (x?: number, y?: number) => {
      const s = getSelection()
      const quote = pdfQuote(s?.toString())
      const b = box.current
      if (!s || s.isCollapsed || !quote || !b?.contains(s.anchorNode) || !b.contains(s.focusNode)) return setPill(null)
      const r = s.getRangeAt(0)
      const end = r.getBoundingClientRect()
      const heads = [...b.querySelectorAll<HTMLElement>(HEADS)].filter(h => h.compareDocumentPosition(r.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING || h.contains(r.startContainer))
      setPill({ x: x ?? end.right, y: y ?? end.bottom, quote, ...(heads.length && { heading: heads.at(-1)!.textContent?.trim() || undefined }) })
    }
    const up = (e: MouseEvent) => void (box.current?.contains(e.target as Node) && setTimeout(() => look(e.clientX, e.clientY)))
    const keys = (e: KeyboardEvent) => void (e.shiftKey || e.key === 'Shift' ? box.current?.contains(getSelection()?.anchorNode ?? null) && look() : undefined)
    const down = (e: MouseEvent) => void ((e.target as Element).closest?.('.text-notes-pill') || setPill(null))
    addEventListener('mouseup', up)
    addEventListener('keyup', keys)
    addEventListener('mousedown', down)
    return () => (removeEventListener('mouseup', up), removeEventListener('keyup', keys), removeEventListener('mousedown', down))
  }, [live, key])
  // the marks: the words lit, a number at their last line's end; words the file lost keep their note, unmarked
  const draw = useCallback(() => {
    const b = box.current
    const all = b && live ? [...marks, ...(draft ? [draft] : [])].flatMap(m => (r => (r ? [{ m, r }] : []))(rangeOf(b, m))) : []
    if (typeof Highlight !== 'undefined') all.length ? CSS.highlights?.set(NAME, new Highlight(...all.map(x => x.r))) : CSS.highlights?.delete(NAME)
    const o = b?.getBoundingClientRect()
    const next = all.flatMap(({ m, r }) => (e => (e && o ? [{ n: m.n, x: e.right - o.left, y: e.top - o.top }] : []))([...r.getClientRects()].at(-1)))
    setSpots(s => (JSON.stringify(s) === JSON.stringify(next) ? s : next))
  }, [marks, draft, live])
  useLayoutEffect(() => {
    draw()
    const b = box.current
    if (!b || !live) return
    // the text comes after its first paint (Markdown's pictures and diagrams, a lazy DocView), and wraps anew as it's resized
    const seen = new MutationObserver(() => draw())
    seen.observe(b, { childList: true, subtree: true, characterData: true })
    const size = new ResizeObserver(() => draw())
    size.observe(b)
    return () => (seen.disconnect(), size.disconnect(), void CSS.highlights?.delete(NAME))
  }, [draw, live])
  const next = Math.max(0, draft?.n ?? 0, ...marks.map(m => m.n)) + 1
  const start = () => {
    if (!pill) return
    put({ marks: draft?.note.trim() ? [...marks, draft] : marks, draft: { n: draft && !draft.note.trim() ? draft.n : next, quote: pill.quote, ...(pill.heading && { heading: pill.heading }), note: '' } }) // one half written: kept as a note
    setEditing(true)
    setPill(null)
  }
  const add = () => draft?.note.trim() && (put({ marks: [...marks, draft], draft: null }), setEditing(false))
  const send = () => {
    const all = draft?.note.trim() ? [...marks, draft] : marks
    if (!onComment || !all.length || sending) return
    setSending(true)
    onComment(docNotes(path, here, all)).then(() => (notesDrop(key), was.current === key && (setNotes({ marks: [], draft: null }), setEditing(false))) /* another file's shown by now: its own notes stay */, () => {}).finally(() => setSending(false)) // not sent: they stay (the send's own toast says why)
  }
  const words = (m: DocNote) => <span className="art-sel" data-tip={m.quote}>“{m.quote}”</span>
  const list = live && (marks.length > 0 || !!draft) && (
    <div className="art-notes">
      {marks.map(m => (
        <div key={m.n} className="art-note">
          <b className="art-n">{m.n}</b>
          {words(m)}
          <span className="grow">{m.note}</span>
          <IconButton icon="x" title="Take it out" onClick={() => put({ marks: marks.filter(x => x.n !== m.n), draft })} />
        </div>
      ))}
      {draft && (
        <div className="art-note art-draft">
          <b className="art-n">{draft.n}</b>
          {words(draft)}
          {editing ? (
            <input
              autoFocus
              aria-label="Your note"
              value={draft.note}
              placeholder="What to change here…"
              onChange={e => put({ marks, draft: { ...draft, note: e.target.value } })}
              onKeyDown={e => {
                if (e.key === 'Escape') e.preventDefault(), e.stopPropagation(), setEditing(false), draft.note.trim() || put({ marks, draft: null })
                else if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault(), add()
              }}
            />
          ) : (
            <button type="button" className="link grow" data-tip="Go on writing it" onClick={() => setEditing(true)}>{draft.note || 'What to change here…'}</button>
          )}
          <button type="button" disabled={!draft.note.trim()} data-tip="⏎" onClick={add}>Add</button>
        </div>
      )}
    </div>
  )
  const n = marks.length + (draft?.note.trim() ? 1 : 0)
  const buttons = live && (n ? (
    <button type="button" className="primary" disabled={sending} onClick={send} data-tip="Each note with the words it's on, one message to the workspace's agent">
      {sending ? 'Sending…' : `Send to the agent (${n})`}
    </button>
  ) : (
    <span className="muted small text-notes-hint">Select words to comment on them</span>
  ))
  const over = live && (
    <>
      {spots.length > 0 && (
        <span className="text-notes-over" aria-hidden>
          {spots.map(s => <b key={s.n} className="art-n" style={{ left: s.x, top: s.y }}>{s.n}</b>)}
        </span>
      )}
      {pill && createPortal(
        <span className="term-reply text-notes-pill" style={pillPos(pill.x, pill.y, 110, innerWidth, innerHeight)}>
          <button type="button" onClick={start}><Icon name="review" size={12} /> Comment</button>
        </span>,
        document.body,
      )}
    </>
  )
  return { box, over, notes: list, buttons, on: live }
}
// the side panel's: the text with its notes and Send under it
export default function TextNoted({ where, onComment, children }: { where: Where; onComment: (text: string) => Promise<unknown>; children: ReactNode }) {
  const t = useTextNotes(where, true, onComment)
  return (
    <>
      <div ref={t.box} className="text-noted">{children}{t.over}</div>
      {t.notes && <div className="text-notes-foot">{t.notes}<div className="buttons">{t.buttons}</div></div>}
    </>
  )
}
