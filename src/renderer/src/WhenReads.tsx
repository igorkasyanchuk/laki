// A336: how Laki read a time you typed (shared/when.ts parseWhen) and its next runs, or why it can't: under a scheduled
// task's When and a routine's
import { describe, nextRun, type Rule } from '../../shared/when'
import { dayClock } from './text'
import { Icon } from './ui'

export function nextTimes(r: Rule | { error: string }, n = 5): number[] {
  if ('error' in r) return []
  const out: number[] = []
  for (let t = Date.now(); out.length < (r.once ? 1 : n); ) {
    const next = nextRun(r, t)
    if (!next) break
    out.push((t = next))
  }
  return out
}
export const WhenReads = ({ rule, n }: { rule: Rule | { error: string }; n?: number }) =>
  'error' in rule ? (
    <div className="field-err">{rule.error}</div>
  ) : (
    <div className="schedule-preview">
      <Icon name="check" /> {describe(rule)} · next {nextTimes(rule, n).map(t => dayClock(t)).join(', ')}
    </div>
  )
