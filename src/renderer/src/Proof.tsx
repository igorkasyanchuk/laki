// The Proof card (verify.ts): what Laki saw of a checked turn itself, a line each: its scripts with their end (a click
// opens the output Laki kept), the Preview's pictures (before and after), git's facts on what the turn touched. Never
// the agent's words. Under the Reader's last turn and on Needs you's finish card, for that tab's turn only
import { useEffect, useState } from 'react'
import type { Proof, TabView } from '../../shared/types'
import { ImageCompare } from './ImageCompare'
import ProveTests from './ProveTests'
import { SpendSection } from './Spend'
import type { SpendView } from './Spend'
import { Icon } from './ui'

const TOUCHED = [
  ['tests', 'tests'],
  ['ci', 'CI config'],
  ['migrations', 'migrations'],
  ['lockfiles', 'lockfiles'],
] as const

// spend: its workspace's Where it went (wsSpend), its cost's line: read when clicked; image: a picture of its storage
// folder as a data URL (fileRead's), for Compare
// prove: the tab whose branch's new tests can be tried on the old code (F112): Reader's
export default function ProofList({ p, open, spend, image, prove }: { prove?: TabView; p: Proof; open: (path: string) => void; spend?: () => Promise<SpendView>; image?: (path: string) => Promise<string | undefined> }) {
  const touched = TOUCHED.filter(([k]) => p.facts[k]).map(([, w]) => w)
  const [cmp, setCmp] = useState(false)
  return (
    <div className="proof small" onClick={e => e.stopPropagation()}>
      <div className="muted">Laki saw</div>
      {p.checks.map(c => (
        <button type="button" key={c.name} className={`proof-line ${c.ok ? 'proof-ok' : c.flaky || c.known ? '' : 'proof-bad'}`} disabled={!c.file} data-tip={c.file ? 'Its output, as Laki kept it' : undefined} onClick={() => c.file && open(c.file)}>
          <Icon name={c.ok ? 'check' : 'x'} size={12} />
          <span className="mono">{c.name}</span>
          <span className="muted">{c.summary}{c.flaky && ': flaky, it passed the second time'}{c.known && ': its failed tests fail on the base too'}</span>
        </button>
      ))}
      {p.shots.after && (
        <div className="proof-line">
          <Icon name="image" size={12} />
          {p.shots.before && (
            <button type="button" className="link" onClick={() => open(p.shots.before!)}>
              Before
            </button>
          )}
          <button type="button" className="link" onClick={() => open(p.shots.after!)}>
            {p.shots.before ? 'After' : 'Screenshot'}
          </button>
          {p.shots.before && image && (
            <button type="button" className="link" aria-expanded={cmp} onClick={() => setCmp(!cmp)}>
              Compare
            </button>
          )}
          {p.shots.diff !== undefined && <span className="tag" data-tip="The share of the picture's pixels that changed">{p.shots.diff}% changed</span>}
        </div>
      )}
      {cmp && p.shots.before && p.shots.after && image && <Compare before={p.shots.before} after={p.shots.after} image={image} />}
      <div className="proof-line muted">
        <Icon name="file" size={12} />
        {p.facts.files} file{p.facts.files === 1 ? '' : 's'} changed{touched.length ? `, with ${touched.join(', ')}` : ''}
      </div>
      {!!p.facts.weakened && (
        <div className="proof-line warn" data-tip="A test skipped, a test file deleted or assertions taken out on this branch: Ship's sheet names them">
          <Icon name="alertCircle" size={12} />
          Passed with {p.facts.weakened} weakened test{p.facts.weakened === 1 ? '' : 's'}
        </div>
      )}
      {prove && p.facts.tests && <ProveTests tab={prove} />}
      {spend && <SpendSection load={spend} title="Where its tokens went" />}
    </div>
  )
}

// the Preview's two pictures read, then ImageCompare
function Compare({ before, after, image }: { before: string; after: string; image: (path: string) => Promise<string | undefined> }) {
  const [src, setSrc] = useState<[string, string] | null | false>(null)
  useEffect(() => {
    let on = true
    void Promise.all([image(before), image(after)]).then(([a, b]) => on && setSrc(a && b ? [a, b] : false), () => on && setSrc(false))
    return () => void (on = false)
  }, [before, after])
  return src ? <ImageCompare src={src} /> : <div className="muted">{src === false ? 'The pictures can’t be read' : 'Loading the pictures…'}</div>
}
