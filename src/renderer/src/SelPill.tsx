// Reply under a selection as the mouse lets go: a terminal's (Term.tsx) and a chat's in the Reader (ReaderReply, U39).
// ⌥ held: a new workspace's, tab's or Laki AI's prompt with it
import { type RefObject, useEffect, useState } from 'react'
import { Icon, type IconName } from './ui'
import { quoteOf } from './text'
import type { SelReply } from '../../shared/nextStep'

export type SelectionUse = 'workspace' | 'tab' | 'ai'
const USES: [SelectionUse, IconName, string][] = [
  ['workspace', 'plus', 'New workspace'],
  ['tab', 'agent', 'New tab here'],
  ['ai', 'ai', 'Ask Laki AI'],
]
export const MODS = ['Alt', 'Meta', 'Shift', 'Control', 'CapsLock']
export type Pill = { x: number; y: number; text: string; alt: boolean }
type At = { x: number; y: number }
export type QuickUse = (text: string, reply: string, now: boolean) => void // your quick reply to the words: in the prompt box, or sent (now: ⌥)

export function SelPill({ pill, quick = [], onQuick, onReply, onSelection, onDone }: { pill: Pill; quick?: SelReply[]; onQuick?: QuickUse; onReply?: (text: string, at: At) => void; onSelection?: (text: string, how: SelectionUse) => void; onDone: () => void }) {
  const [alt, setAlt] = useState(pill.alt) // the pill's other uses of the selection
  useEffect(() => {
    setAlt(pill.alt)
    const on = (e: KeyboardEvent) => setAlt(e.altKey)
    const off = () => setAlt(false) // ⌥ let go in another app: no keyup here
    addEventListener('keydown', on, true)
    addEventListener('keyup', on, true)
    addEventListener('blur', off)
    return () => (removeEventListener('keydown', on, true), removeEventListener('keyup', on, true), removeEventListener('blur', off))
  }, [pill])
  if (!onReply && !(alt && onSelection)) return null
  const mine = onReply && onQuick ? quick : []
  return (
    <span ref={el => void (el && (el.style.left = `${Math.max(8, Math.min(pill.x + 6, innerWidth - el.offsetWidth - 8))}px`)) /* as wide as its buttons are, never off the window */} className="term-reply" style={{ left: pill.x + 6, top: Math.min(pill.y + 10, innerHeight - 34) }} onMouseDown={e => e.preventDefault() /* the selection stays */}>
      {onReply && (
        <button type="button" data-tip={onSelection && !alt ? 'Hold ⌥ for a new workspace, tab or Laki AI with it' : undefined} onClick={() => (onReply(pill.text, { x: pill.x, y: pill.y }), onDone())}>
          <Icon name="reply" size={12} /> Reply
        </button>
      )}
      {mine.map((r, i) => (
        <button key={i} type="button" data-tip={`${r.text}\nIn the prompt box with the words quoted · ⌥-click sends it`} onClick={e => (onQuick!(pill.text, r.text, e.altKey), onDone())}>
          {r.icon} <span className="term-reply-text">{r.text}</span>
        </button>
      ))}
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

// the words selected in one message of an agent's (none of yours, of two messages, or of its buttons), and where
export type ReaderSel = At & { tab: string; text: string }
const elOf = (n: Node | null) => (n instanceof Element ? n : n?.parentElement)
function readerSelection(): ReaderSel | undefined {
  const s = getSelection()
  if (!s || s.isCollapsed || !s.rangeCount) return
  const [a, b] = [elOf(s.anchorNode), elOf(s.focusNode)]
  const msg = a?.closest<HTMLElement>('.rd-agent')
  const tab = msg?.closest<HTMLElement>('[data-reader]')?.dataset.reader
  if (!msg || !tab || !msg.contains(b ?? null) || a!.closest('button, summary, input, textarea') || !quoteOf(s.toString())) return
  const r = s.getRangeAt(0).getBoundingClientRect()
  return { tab, text: s.toString(), x: r.left, y: r.bottom }
}
// the last one, kept while ⌘K is open over it (its box takes the focus): its Reply to the selection (Palette.tsx)
let last: ReaderSel | undefined
export const readerSel = () => last

export function ReaderReply({ scroll, quick, onQuick, onReply, onSelection }: { scroll: RefObject<HTMLDivElement | null>; quick?: SelReply[]; onQuick?: QuickUse; onReply?: (text: string, at: At) => void; onSelection?: (text: string, how: SelectionUse) => void }) {
  const [pill, setPill] = useState<Pill | null>(null)
  useEffect(() => {
    const box = scroll.current
    if (!box) return
    const up = (e: MouseEvent) => {
      if (e.button) return
      setTimeout(() => (s => setPill(s && box.contains(elOf(getSelection()!.anchorNode) ?? null) ? { x: e.clientX, y: e.clientY, text: s.text, alt: e.altKey } : null))(readerSelection())) // after the click's own end of it
    }
    const hide = () => setPill(null)
    const key = (e: KeyboardEvent) => !MODS.includes(e.key) && !(e.metaKey && e.key === 'c') && setPill(null) // ⌥ alone, ⌘C: it stays
    const moved = () => {
      const s = readerSelection()
      if (s || !document.activeElement?.closest('[role="dialog"], .palette')) last = s
      if (!s) setPill(null)
    }
    box.addEventListener('mouseup', up)
    box.addEventListener('mousedown', hide)
    box.addEventListener('wheel', hide, { passive: true })
    addEventListener('keydown', key, true)
    document.addEventListener('selectionchange', moved)
    return () => (box.removeEventListener('mouseup', up), box.removeEventListener('mousedown', hide), box.removeEventListener('wheel', hide), removeEventListener('keydown', key, true), document.removeEventListener('selectionchange', moved), (last = undefined))
  }, [])
  return pill && <SelPill pill={pill} quick={quick} onQuick={onQuick} onReply={onReply} onSelection={onSelection && ((text, how) => onSelection(quoteOf(text), how))} onDone={() => setPill(null)} />
}
