// U343: New workspace's first tasks for a project with no workspace yet, under its empty box (panels.tsx loads it then only)
import { FIRST_TASKS } from '../../shared/firstTasks'

export default function FirstTasks({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="row small nw-first" role="group" aria-label="A first task to try">
      <span className="muted">A first task to try:</span>
      {FIRST_TASKS.map(t => (
        <button type="button" className="chip" key={t.label} data-tip={`Puts it in the box, for you to edit and send: ${t.text}`} onClick={() => onPick(t.text)}>
          {t.label}
        </button>
      ))}
    </div>
  )
}
