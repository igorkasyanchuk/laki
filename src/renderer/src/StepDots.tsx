// F46: an agent's plan as a row of dots (laki_progress steps, claude's to-do list, codex's plan): done, under way, to do,
// skipped; each one's title on hover. A click asks about it: "About step N (its title): " in the Reader's prompt box
// (onPick there; elsewhere a laki-step-ask event its Reader takes, if it's drawn; U79: else the window's, App.tsx: to the
// tab, its Reader, the words in its box). Components.css draws them
import type { TabPlan } from '../../shared/todos'

const WORD = { done: 'done', now: 'under way', todo: 'to do', skip: 'skipped' } as const
const SHOWN = 12
export const stepAsk = (n: number, title: string) => `About step ${n} (${title}): `
export const readersUp = new Map<string, number>() // U79: the tabs whose Reader is drawn (how many): theirs takes a dot's ask
export function StepDots({ plan, tab, onPick }: { plan?: TabPlan; tab?: string; onPick?: (text: string) => void }) {
  if (!plan?.items.length || plan.stale) return null
  const done = plan.items.filter(s => s.state === 'done').length
  const pick = (text: string) => (onPick ? onPick(text) : tab && dispatchEvent(new CustomEvent('laki-step-ask', { detail: { tab, text } })))
  return (
    <span className="step-dots" aria-label={`Its plan: ${done} of ${plan.items.length} done`}>
      {plan.items.slice(0, SHOWN).map((s, i) => (
        <button key={i} type="button" className={`step-dot ${s.state}`} data-tip={`${i + 1}. ${s.text} (${WORD[s.state]})`} aria-label={`Step ${i + 1}, ${WORD[s.state]}: ${s.text}. Ask about it`} onPointerDown={e => e.stopPropagation()} onClick={e => (e.stopPropagation(), pick(stepAsk(i + 1, s.text)))} />
      ))}
      {plan.items.length > SHOWN && <span className="muted small">+{plan.items.length - SHOWN}</span>}
    </span>
  )
}
