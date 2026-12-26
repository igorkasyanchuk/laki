// U172: a bot's chat as you left it (for Settings, another page): where you had scrolled to, when not at its end, and its
// box's caret if you were typing. Kept for the window's life, by chat; something new said meanwhile: its New line wins
import { type RefObject, useEffect } from 'react'

type Left = { top?: number; last: string; caret?: [number, number] }
const left = new Map<string, Left>()
export const chatLast = (chat: readonly { text?: string }[]) => `${chat.length}|${chat.at(-1)?.text?.length ?? 0}`
// top: the scroll now; undefined: at its end
export const chatLeft = (chat: string, last: string, top?: number) => void left.set(chat, { ...left.get(chat), last, top })
// where to go back to, once: the same messages, and not at its end
export function chatBack(chat: string, last: string): number | undefined {
  const l = left.get(chat)
  const top = l && l.last === last ? l.top : undefined
  if (l) delete l.top
  return top
}
// the box's caret, kept as its page goes while it had the focus (a click on the rail's Settings takes it a moment before)
export function useCaretBack(chat: string, within: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const box = () => within.current?.querySelector('textarea') ?? undefined
    const was = left.get(chat)?.caret
    const f = was && requestAnimationFrame(() => (el => el && (el.focus({ preventScroll: true }), el.setSelectionRange(...was)))(box()))
    if (was) delete left.get(chat)!.caret
    let at: [number, number] | undefined
    let out = 0
    const on = () => (el => el && el === document.activeElement && ((at = [el.selectionStart, el.selectionEnd]), (out = 0)))(box())
    const off = (e: FocusEvent) => e.target === box() && (out = Date.now())
    document.addEventListener('selectionchange', on)
    document.addEventListener('focusin', on)
    document.addEventListener('focusout', off)
    return () => {
      if (f) cancelAnimationFrame(f)
      document.removeEventListener('selectionchange', on)
      document.removeEventListener('focusin', on)
      document.removeEventListener('focusout', off)
      if (at && (!out || Date.now() - out < 1000)) left.set(chat, { last: '', ...left.get(chat), caret: at })
    }
  }, [chat])
}
