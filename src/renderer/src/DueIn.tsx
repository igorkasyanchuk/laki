// A342: a day and a time, the browser's own field once its button is clicked: ⏎ or a click away takes it, Esc doesn't;
// emptied: none (0). A bot's task's due (BotTabs.tsx), its overdue row's Move… (Needs.tsx)
import { type ReactNode, useState } from 'react'

const local = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
export function DueIn({ children, className, tip, at, set }: { children: ReactNode; className?: string; tip?: string; at?: number; set: (due: number) => void }) {
  const [on, setOn] = useState(false)
  if (!on)
    return (
      <button type="button" className={className} data-tip={tip} aria-label={tip} onClick={() => setOn(true)}>
        {children}
      </button>
    )
  const was = at ? local(at) : ''
  const take = (v: string) => (setOn(false), v !== was && set(v ? new Date(v).getTime() : 0))
  return <input type="datetime-local" className="due-in" style={{ flex: 'none', width: 'auto' }} autoFocus aria-label="Due" defaultValue={was} onBlur={e => (e.target.validity.badInput ? setOn(false) /* half typed: as it was */ : take(e.target.value))} onKeyDown={e => (e.key === 'Enter' ? (e.preventDefault(), e.currentTarget.blur()) : e.key === 'Escape' && (e.stopPropagation(), setOn(false)))} />
}
