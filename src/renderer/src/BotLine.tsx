// U167: a bot's one line (shared/botDoing.ts botLine): what it does now, did last or waits for, its clock ticking with the
// window's one. Its tip: the last three, each with how it went. The clock is no news to a screen reader: hidden from it
import { botLine, type BotLine as Line, doingTip, type DoingView, workingLine } from '../../shared/botDoing'
import type { BotView } from '../../shared/types'
import { plainLine } from '../../shared/island'
import { Elapsed } from './ui'

const ago = (at: number, s = Math.max(0, Math.round((Date.now() - at) / 1000))) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`)

export function BotLine({ b, view, rest, thread, card, className = 'muted small' }: { b: BotView; view: DoingView; rest?: string; card?: boolean /* the Board's, over its last answer: only at work or waiting */; thread?: string /* its chat's working line: that chat's own action alone ('': the main one) */; className?: string }) {
  const l: Line = thread === undefined ? botLine(b, view, s => plainLine(s), rest) : (workingLine(b, view, thread) ?? { kind: 'working', text: 'Working…' })
  if (card && l.kind !== 'doing' && l.kind !== 'working' && l.kind !== 'waiting') return null
  return (
    <span className={`${className} bot-line`} data-kind={l.kind} data-tip={doingTip(b, view, at => `${ago(at)} ago`) || undefined}>
      {l.text}
      {(l.since ?? l.ago) !== undefined && (
        <span aria-hidden>
          {' · '}
          <Elapsed since={(l.since ?? l.ago)!} />
          {l.ago !== undefined && ' ago'}
        </span>
      )}
    </span>
  )
}
