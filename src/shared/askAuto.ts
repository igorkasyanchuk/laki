// A184: a bot's question that says what it does with no answer (AiAsk.auto): the words for its card, the same everywhere
import type { AiAsk } from './types.ts'

export type AskAuto = { n: number /* the option */; at: number; held?: string /* its time came: why it waits */; done?: number /* when it went with it */; slept?: 'mac' | 'laki' /* A347: its time passed while the Mac slept, or Laki wasn't running: at is ten minutes past the wake, once */ }
const hm = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
// on the option itself: "release-2 · at 10:00"
export const autoOn = (a: AskAuto | undefined, n: number) => (a && a.n === n && !a.done && !a.held ? ` · at ${hm(a.at)}` : '')
export const autoSays = (o: Pick<AiAsk, 'options' | 'auto'>) =>
  (a => (!a ? '' : a.done ? `No answer by ${hm(a.at)}: went with ${o.options[a.n]}` : a.held ? `Would go with ${o.options[a.n]} now, but ${a.held}` : `Goes with ${o.options[a.n]} at ${hm(a.at)}${a.slept ? ` · ${a.slept === 'mac' ? 'the Mac was asleep' : 'Laki wasn’t running'}` : ''}`))(o.auto)
