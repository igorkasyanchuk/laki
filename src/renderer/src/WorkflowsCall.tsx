// A run's call block on the canvas, opened (W21): the steps of the workflow it runs, in its order (a call's inside it
// too), each with how it went (shared/workflow.ts callSteps), its breakpoint's dot and a click that shows its decisions
import { BAD_EXITS, BLOCK_NAMES, type CallStep } from '../../shared/workflow'
import { type Brk, KIND_COLOR } from './Workflows'

const SAYS = { running: 'running', waiting: 'asks you', done: 'ok', failed: 'error', skipped: 'skipped' } as const
// every step shown under a call, its own calls' under them: what the canvas makes room for
export const stepsIn = (steps: Record<string, CallStep[]>, call: string): (CallStep & { depth: number })[] => (steps[call] ?? []).flatMap(s => [{ ...s, depth: call.split('/').length - 1 }, ...stepsIn(steps, s.id)])

export function CallSteps({ steps, call, sel, brk, onPick }: { steps: Record<string, CallStep[]>; call: string; sel?: string | null; brk?: Brk; onPick?: (id: string) => void }) {
  return (
    <div className="wf-steps" role="group" aria-label={`The steps of ${call}`} onPointerDown={e => e.stopPropagation() /* a press on one never drags the block */}>
      {stepsIn(steps, call).map(s => {
        const on = !!brk?.on.includes(s.id)
        const name = s.name.split(' › ').at(-1)!
        return (
          <div key={s.id} className={`wf-step ${sel === s.id ? 'sel' : ''}`} data-state={s.state} style={{ ['--kc' as string]: `var(--tc-${KIND_COLOR[s.kind]})`, ['--in' as string]: s.depth }}>
            {brk && s.kind !== 'start' ? (
              <button type="button" className={`wf-brk ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`Breakpoint before ${s.id}`} data-tip={on ? 'Breakpoint: the run pauses before this step. A click takes it off' : 'A breakpoint: the run pauses before this step'} onClick={() => brk.toggle(s.id)} />
            ) : <span className="wf-step-gap" />}
            <button type="button" className="wf-step-go" data-tip={[BLOCK_NAMES[s.kind], s.why].filter(Boolean).join(' · ').slice(0, 200)} onClick={() => onPick?.(s.id)}>{name}</button>
            {s.state && <span className="wf-step-state">{s.state === 'done' && s.exit && !BAD_EXITS.includes(s.exit) && s.exit !== 'next' ? s.exit.slice(0, 18) : SAYS[s.state]}</span>}
          </div>
        )
      })}
    </div>
  )
}
