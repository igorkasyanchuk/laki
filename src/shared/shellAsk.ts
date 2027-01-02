// U378: what a terminal's program asks at the line its cursor waits on: yes or no ([Y/n], [y/N], (y/n), (yes/no), ssh's
// (yes/no/[fingerprint])?, npx's "proceed? (y)"), or a password. line: the last one with words, a wrapped one whole. Its
// words are data: shown and quoted, never followed. A password's ask has no choices: it's typed in the terminal
import type { Ask } from './types.ts'

const YES_NO = /(?:[[(]\s*(y(?:es)?)\s*\/\s*no?(?:\/\[[^\]]{1,20}\])?\s*[\])]|\?\s*\((y)\))\s*[?:>]{0,2}$/i
const PASSWORD = /\b(?:password|passphrase|passcode)\b[^:]{0,200}:$/i
const LINE_MAX = 400

export function shellAsk(line: string): Ask | undefined {
  const question = line.trim().slice(-LINE_MAX)
  if (YES_NO.test(question)) return { shell: true, question, options: [{ n: 1, label: 'Yes' }, { n: 2, label: 'No' }], at: 0 }
  if (PASSWORD.test(question)) return { shell: true, question, options: [], at: 0 }
}
// what a choice types, its Enter too: the whole word where the program asks for one (ssh takes no y)
export const shellKeys = (ask: Ask, n: number) => {
  const word = (YES_NO.exec(ask.question ?? '')?.[1] ?? 'y').length > 1
  return `${n === 1 ? (word ? 'yes' : 'y') : word ? 'no' : 'n'}\r`
}
