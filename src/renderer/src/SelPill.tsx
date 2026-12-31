// Reply under a selection as the mouse lets go, or as ⇧ and the arrows do: a terminal's (Term.tsx, the mouse alone) and an
// answer's in the Reader, a bot's chat and Laki AI's (ReaderReply, U39, U46). ⌥ held: a new workspace's, tab's or Laki
// AI's prompt with it
import { type RefObject, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './ui'
import { pillPos, pillSplit, pillUp, quoteOf } from './text'
import type { SelReply } from '../../shared/nextStep'

export type SelectionUse = 'workspace' | 'tab' | 'ai' | 'agent' // agent: C60's Forward, its menu at the pill
const USES: [SelectionUse, IconName, string][] = [
  ['workspace', 'plus', 'New workspace'],
  ['tab', 'agent', 'New tab here'],
  ['ai', 'ai', 'Ask Laki AI'],
  ['agent', 'send', 'Another agent or bot…'],
]
export const MODS = ['Alt', 'Meta', 'Shift', 'Control', 'CapsLock']
export type Pill = { x: number; y: number; text: string; alt: boolean }
type At = { x: number; y: number }
export type QuickUse = (text: string, reply: string, now: boolean) => void // your quick reply to the words: in the prompt box, or sent (now: ⌥)

export function SelPill({ pill, quick = [], onQuick, onReply, onSelection, onDone }: { pill: Pill; quick?: SelReply[]; onQuick?: QuickUse; onReply?: (text: string, at: At) => void; onSelection?: (text: string, how: SelectionUse) => void; onDone: () => void }) {
  const [alt, setAlt] = useState(pill.alt) // the pill's other uses of the selection
  const [all, setAll] = useState(false) // ⋯: the quick replies it has no room for
  useEffect(() => {
    setAlt(pill.alt)
    setAll(false)
    const on = (e: KeyboardEvent) => setAlt(e.altKey)
    const off = () => setAlt(false) // ⌥ let go in another app: no keyup here
    addEventListener('keydown', on, true)
    addEventListener('keyup', on, true)
    addEventListener('blur', off)
    return () => (removeEventListener('keydown', on, true), removeEventListener('keyup', on, true), removeEventListener('blur', off))
  }, [pill])
  if (!onReply && !(alt && onSelection)) return null
  const { show, more } = pillSplit(onReply && onQuick ? quick : [], innerWidth)
  const at = pillPos(pill.x, pill.y, 0, innerWidth, innerHeight)
  const one = (r: SelReply, i: number) => (
    <button key={i} type="button" data-quick data-tip={`${r.text}\nIn the prompt box with the words quoted · ⌥-click sends it`} onClick={e => (onQuick!(pill.text, r.text, e.altKey), onDone())}>
      {r.icon} <span className="term-reply-text">{r.text}</span>{alt && ' ↵'}
    </button>
  )
  return (
    <span ref={el => void (el && Object.assign(el.style, pillPos(pill.x, pill.y, el.offsetWidth, innerWidth, innerHeight))) /* as wide as its buttons are, never off the window */} className={`term-reply${alt ? ' alt-send' : ''}`} style={at} onMouseDown={e => e.preventDefault() /* the selection stays */}>
      {onReply && (
        <button type="button" data-tip={onSelection && !alt ? 'Hold ⌥ for a new workspace, tab or Laki AI with it' : undefined} onClick={() => (onReply(pill.text, { x: pill.x, y: pill.y }), onDone())}>
          <Icon name="reply" size={12} /> Reply
        </button>
      )}
      {show.map(one)}
      {more.length > 0 && (
        <button type="button" aria-label={`${more.length} more quick replies`} aria-expanded={all} onClick={() => setAll(!all)}>
          ⋯
        </button>
      )}
      {all && more.length > 0 && <span className={`term-reply-more${pillUp(parseFloat(at.top), more.length, innerHeight) ? ' up' : ''}`}>{more.map(one)}</span>}
      {alt &&
        onSelection &&
        USES.map(([how, icon, label]) => (
          <button key={how} type="button" onClick={() => (onSelection(pill.text, how), onDone())}>
            <Icon name={icon} size={12} /> {label}
          </button>
        ))}
    </span>
  )
}

// the words selected in one answer (none of yours, of two messages, or of its buttons), and where. msg: what an answer is
// there; tab: the Reader's agent
export type ReaderSel = At & { tab: string; text: string }
const NOT_WORDS = 'button, summary, input, textarea'
const KEY_MS = 180 // a selection by keys grows a word at a time: shown once it rests
const elOf = (n: Node | null) => (n instanceof Element ? n : n?.parentElement)
function readerSelection(is = '.rd-agent'): ReaderSel | undefined {
  const s = getSelection()
  if (!s || s.isCollapsed || !s.rangeCount) return
  const [a, b] = [elOf(s.anchorNode), elOf(s.focusNode)]
  const msg = a?.closest<HTMLElement>(is)
  if (!msg || !msg.contains(b ?? null) || a!.closest(NOT_WORDS) || b!.closest(NOT_WORDS) || !quoteOf(s.toString())) return
  const tab = msg.closest<HTMLElement>('[data-reader]')?.dataset.reader ?? ''
  const r = s.getRangeAt(0).getBoundingClientRect()
  return { tab, text: s.toString(), x: r.left, y: r.bottom }
}
// the last one, kept while ⌘K is open over it (its box takes the focus): its Reply to the selection (Palette.tsx)
let last: ReaderSel | undefined
export const readerSel = () => last

// answer: what an answer is in it (a chat's: CHAT_ANSWER, its pill over the window it floats in)
export const CHAT_ANSWER = '.ai-answer .ai-body'
export function ReaderReply({ scroll, answer, quick, onQuick, onReply, onSelection }: { scroll: RefObject<HTMLDivElement | null>; answer?: string; quick?: SelReply[]; onQuick?: QuickUse; onReply?: (text: string, at: At) => void; onSelection?: (text: string, how: SelectionUse) => void }) {
  const [pill, setPill] = useState<Pill | null>(null)
  useEffect(() => {
    const box = scroll.current
    if (!box) return
    const here = () => (s => (s && box.contains(elOf(getSelection()!.anchorNode) ?? null) ? s : undefined))(readerSelection(answer))
    let keys = false // the last to change the selection: the keyboard, not the mouse
    let t = 0
    const up = (e: MouseEvent) => {
      if (e.button) return
      setTimeout(() => (s => setPill(s ? { x: e.clientX, y: e.clientY, text: s.text, alt: e.altKey } : null))(here())) // after the click's own end of it
    }
    const hide = () => ((keys = false), setPill(null))
    const key = (e: KeyboardEvent) => !MODS.includes(e.key) && !(e.metaKey && e.key === 'c') && ((keys = true), setPill(null)) // ⌥ alone, ⌘C: it stays
    const moved = () => {
      const s = readerSelection(answer)
      if (!answer && (s || !document.activeElement?.closest('[role="dialog"], .palette'))) last = s
      if (!s) setPill(null)
      clearTimeout(t)
      if (s && keys) t = window.setTimeout(() => (x => x && setPill({ x: x.x, y: x.y, text: x.text, alt: false }))(here()), KEY_MS)
    }
    box.addEventListener('mouseup', up)
    box.addEventListener('mousedown', hide)
    box.addEventListener('wheel', hide, { passive: true })
    addEventListener('keydown', key, true)
    document.addEventListener('selectionchange', moved)
    return () => (clearTimeout(t), box.removeEventListener('mouseup', up), box.removeEventListener('mousedown', hide), box.removeEventListener('wheel', hide), removeEventListener('keydown', key, true), document.removeEventListener('selectionchange', moved), void (answer || (last = undefined)))
  }, [])
  const el = pill && <SelPill pill={pill} quick={quick} onQuick={onQuick} onReply={onReply} onSelection={onSelection && ((text, how) => onSelection(how === 'agent' ? text : quoteOf(text), how))} onDone={() => setPill(null)} />
  return el && answer ? createPortal(<div style={{ position: 'fixed', top: 0, left: 0, zIndex: 'var(--z-pop)' }}>{el}</div>, scroll.current?.closest('dialog') ?? document.querySelector('.app') ?? document.body) : el // a glass panel's blur would hold it in
}
