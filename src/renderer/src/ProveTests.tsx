// F112: under a turn's proof, whether the branch's new tests fail on the code before it (prove.ts testProve): asked for with
// a click, then what came of it; tests that prove nothing go to the agent as words in its box. Loaded with Proof.tsx
import { useState } from 'react'
import type { Proved, TabView } from '../../shared/types'
import { api } from './api'
import { Icon } from './ui'

const some = (n: number) => `${n} new test${n === 1 ? '' : 's'}`
const SAYS: Record<Proved['verdict'], (p: Proved) => string> = {
  proved: p => (p.n ? `${some(p.n)} fail${p.n === 1 ? 's' : ''} without the fix` : 'The new tests fail without the fix'),
  same: () => 'The new tests pass on the old code too: they prove nothing',
  red: p => `The new tests fail here${p.why ? `: ${p.why}` : ''}`,
  unsure: p => `Can't say: ${p.why}`,
}
const ASK: Partial<Record<Proved['verdict'], string>> = {
  same: 'These tests pass on the code before this branch too, so they would not catch the bug coming back. Make them fail without the fix:',
  red: 'These tests fail on this branch. Find out why and fix it:',
}

export default function ProveTests({ tab }: { tab: TabView }) {
  const [got, setGot] = useState<Proved | 'run' | { err: string }>()
  const run = () => (setGot('run'), void api.call('testProve', { ws: tab.workspace }).then(setGot, e => setGot({ err: (e as Error).message })))
  if (got === undefined || got === 'run')
    return (
      <button type="button" className="proof-line link" disabled={got === 'run'} data-tip="Runs the test files this branch adds or changes on the code it started from, then here: 5 minutes each at most" onClick={run}>
        {got ? 'Trying the new tests on the old code…' : 'Do the new tests fail without the fix?'}
      </button>
    )
  if ('err' in got) return <div className="proof-line muted" role="status">{got.err}</div>
  const ask = ASK[got.verdict]
  return (
    <div className={`proof-line ${got.verdict === 'proved' ? 'proof-ok' : got.verdict === 'red' ? 'proof-bad' : ''}`} role="status">
      <Icon name={got.verdict === 'proved' ? 'check' : got.verdict === 'red' ? 'x' : 'alertCircle'} size={12} />
      <span data-tip={got.files.join('\n')}>{SAYS[got.verdict](got)}</span>
      {ask && (
        <button type="button" className="link" onClick={() => dispatchEvent(new CustomEvent('laki-step-ask', { detail: { tab: tab.id, text: `${ask}\n${got.files.map(f => `- ${f}`).join('\n')}` } }))}>
          Tell the agent
        </button>
      )}
      <button type="button" className="link" onClick={run}>Again</button>
    </div>
  )
}
