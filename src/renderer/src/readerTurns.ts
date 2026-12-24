// The Reader's turns, pure: a message on its way to the chat (U132). test/reader.test.ts
import type { Img } from './PromptInput'
import type { ReaderLine } from './text'

// U132: a message sent from the box, drawn at the chat's end till its transcript has it. after: how many messages the chat
// had then (the ones above the window counted): only a later one is it. shows: what you typed, without the lines Laki adds.
// steered: typed into its turn: Delivered, never read (its chat having it is: ReaderLine.mid's Read).
// words: text without its pictures' paths, when some went with it: the agent takes those out as it reads the pictures in
export type OnWay = { key: string; tab: string; text: string; words?: string; shows: string; pics: Img[]; after: number; state: 'sending' | 'sent' | 'steered' }
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
// the ones the chat hasn't got yet: each in turn takes the next line of yours that holds its words (a note or another
// agent's files may be round them; a very long one goes by its start; pictures alone: the next one, whatever it says)
export function landed<T extends Pick<OnWay, 'text' | 'words' | 'after'>>(list: T[], said: Pick<ReaderLine, 'who' | 'text'>[], earlier = 0): T[] {
  let from = 0
  return list.filter(m => {
    const words = flat(m.words ?? m.text).slice(0, 300)
    const at = said.findIndex((x, i) => i >= from && earlier + i >= m.after && x.who === 'you' && flat(x.text).includes(words))
    if (at < 0) return true
    from = at + 1
    return false
  })
}
export const wayWords = (state: OnWay['state'], agent: string) => (state === 'sending' ? 'Sending…' : state === 'sent' ? 'Sent' : `Delivered: ${agent} gets to it later`)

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

// V90: what a finished turn folded (its lines from to to): how long from the line before it (your message) to the one after
// (the answer), its steps, how many failed and the first run with one. None of the times known: no ms
export type Work = { ms?: number; steps: number; failed: number; fail?: number }
export function workOf(said: ReaderLine[], from: number, to: number): Work {
  const run = said.slice(from, to + 1)
  const tools = run.filter(x => x.who === 'tool' && !x.kid)
  const fail = run.findIndex(x => x.who === 'tool' && !!x.fail)
  const start = said[from - 1]?.end ?? said[from - 1]?.at
  const next = said[to + 1]
  const end = (next?.who === 'you' || next?.who === 'new' ? undefined : next?.at) ?? said[to].end ?? said[to].at // no answer: its last step's
  return {
    ...(start && end && end > start && { ms: end - start }),
    steps: tools.reduce((n, x) => n + x.text.split('\n').length, 0),
    failed: tools.reduce((n, x) => n + (x.fail ?? 0), 0),
    ...(fail >= 0 && { fail: from + fail }),
  }
}
// Worked 4 min · 38 steps; no times: 38 steps
export function workWords({ ms, steps }: Work) {
  const s = Math.round((ms ?? 0) / 1000)
  const min = Math.round(s / 60)
  const took = !s ? '' : s < 60 ? `${s} s` : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
  return [took && `Worked ${took}`, steps && `${steps} ${steps === 1 ? 'step' : 'steps'}`].filter(Boolean).join(' · ') || 'Worked'
}

// U136: what an open file of the turn card shows: words when it has no lines to (deleted, binary, too big), else its first
// PEEK lines and how many are left
export const PEEK = 40
export const peekSay = (status: string, lines?: number): { say?: string; lines: number; more: number } =>
  status === 'D' ? { say: 'Deleted', lines: 0, more: 0 } : !lines ? { say: 'No lines to show: binary, empty or too big', lines: 0, more: 0 } : { lines: Math.min(lines, PEEK), more: Math.max(0, lines - PEEK) }
