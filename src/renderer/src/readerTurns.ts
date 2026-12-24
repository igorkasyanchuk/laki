// The Reader's turns, pure: a message on its way to the chat (U132). test/reader.test.ts
import type { Img } from './PromptInput'
import type { ReaderLine } from './text'

// U132: a message sent from the box, drawn at the chat's end till its transcript has it. after: how many messages the chat
// had then (the ones above the window counted): only a later one is it. shows: what you typed, without the lines Laki adds
export type OnWay = { key: string; tab: string; text: string; shows: string; pics: Img[]; after: number; state: 'sending' | 'sent' | 'steered' }
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
// the ones the chat hasn't got yet: each in turn takes the next line of yours that holds its words (a note or another
// agent's files may be round them; a very long one goes by its start)
export function landed<T extends Pick<OnWay, 'text' | 'after'>>(list: T[], said: Pick<ReaderLine, 'who' | 'text'>[], earlier = 0): T[] {
  let from = 0
  return list.filter(m => {
    const words = flat(m.text).slice(0, 300)
    const at = said.findIndex((x, i) => i >= from && earlier + i >= m.after && x.who === 'you' && flat(x.text).includes(words))
    if (at < 0) return true
    from = at + 1
    return false
  })
}
export const wayWords = (state: OnWay['state'], agent: string) => (state === 'sending' ? 'Sending…' : state === 'sent' ? 'Sent' : `${agent} reads it at its next step`)

// U133: where you are in an answer taller than the pane (from 1.3 of its heights), by its box and the view's: 'start', the
// chat's end is in sight and its first line isn't (screens: how long it is); 'middle', you read inside it, its end below
// (at: 0 to 1). None: it fits, its start is in sight, or it's behind you
export type Reading = { is: 'start'; screens: number } | { is: 'middle'; at: number }
export const TALL = 1.3
export function readingAt(a: { top: number; bottom: number; viewTop: number; viewHeight: number; end: boolean }): Reading | undefined {
  const h = a.bottom - a.top
  if (!(a.viewHeight > 0) || h < TALL * a.viewHeight || a.top >= a.viewTop - 1 || a.bottom <= a.viewTop) return undefined
  if (a.end) return { is: 'start', screens: Math.round((h / a.viewHeight) * 2) / 2 }
  if (a.bottom <= a.viewTop + a.viewHeight) return undefined
  return { is: 'middle', at: Math.round(Math.min(1, (a.viewTop - a.top) / (h - a.viewHeight)) * 200) / 200 }
}
