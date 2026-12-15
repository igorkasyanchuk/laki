// U11: several clarifying questions on one card (laki_ask's questions, ai.ts aiQuestion): checked, put in words for the
// model's history and Telegram, and answered as one message. Never an act: each of those is asked on a card of its own.
// Pure: test/bot-powers.test.ts
import type { AiAsk } from '../shared/types.ts'

export type AskQs = NonNullable<AiAsk['questions']>
export type AskPicks = (number | null)[] // an option of each question, null: skipped
const Q_MAX = 300
const OPT_MAX = 100
const line = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

export function batchOf(v: unknown, act?: unknown): AskQs {
  const given = Array.isArray(v) ? (v as Record<string, unknown>[]) : []
  if (act || given.some(q => q?.act)) throw new Error('several questions on one card only clear things up: a merge, a ship, an archive, a delete, a message or a secret is asked on its own')
  if (given.length < 2 || given.length > 4) throw new Error('questions: 2 to 4 of them (one: question and options)')
  return given.map((q, i) => {
    const text = line(q?.text ?? q?.question)
    if (!text || text.length > Q_MAX) throw new Error(`question ${i + 1}: ${text ? `${Q_MAX} characters at most` : 'no question'}`)
    const options = [...new Set((Array.isArray(q.options) ? q.options : []).map(line).filter(Boolean))]
    if (options.length < 2 || options.length > 4) throw new Error(`question ${i + 1}: 2 to 4 different options`)
    if (options.some(o => o.length > OPT_MAX)) throw new Error(`question ${i + 1}: short options, ${OPT_MAX} characters at most`)
    return { text, options }
  })
}
const letter = (n: number) => 'ABCD'[n]
export const batchText = (qs: AskQs) => qs.map((q, i) => `${i + 1}. ${q.text}\n${q.options.map((o, n) => `   - ${letter(n)}. ${o}`).join('\n')}`).join('\n')
export function batchPicks(qs: AskQs, v: unknown): AskPicks {
  if (!Array.isArray(v) || v.length !== qs.length || !v.every((n, i) => n === null || (Number.isInteger(n) && qs[i].options[n as number] !== undefined))) throw new Error('an option, or a skip, for each question')
  return v as AskPicks
}
export const batchReply = (picks: AskPicks) => picks.map((n, i) => `${i + 1}: ${n === null ? 'skipped' : letter(n)}.`).join(' ')
