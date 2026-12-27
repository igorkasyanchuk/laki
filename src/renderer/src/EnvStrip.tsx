// F119: over the box: a key the workspace's .env lacks against the repo's example file (daemon/envMissing.ts), one at a time
import type { EnvMissing } from '../../shared/types'
import { said } from './text'
import { askTextOr, Icon } from './ui'

export function EnvStrip({ list, act }: { list: EnvMissing[]; act: (o: { act: 'add' | 'skip' | 'copy'; file: string; key?: string; value?: string; checkout?: boolean }) => Promise<unknown> }) {
  const m = list[0]
  if (!m) return null
  const key = m.keys[0]
  const more = list.reduce((n, x) => n + (x.none ? 1 : x.keys.length), 0) - 1
  const go = (p: Promise<unknown>) => void said(p, m.none ? 'Not copied' : 'Not saved')
  const add = async () => {
    const r = await askTextOr(`Add ${key}`, { text: `Its value goes into ${m.file} only: no agent, log or message gets it.`, placeholder: 'Its value', secret: true, ok: 'Add here', or: 'Add here and in the checkout' })
    if (r?.value.trim()) go(act({ act: 'add', file: m.file, key, value: r.value.trim(), ...(r.or && { checkout: true }) }))
  }
  return (
    <div className="queue-strip show-strip branch-strip" data-dock="bottom" role="region" aria-label="Keys its .env lacks">
      <div className="queue-head">
        <Icon name="key" size={13} />
        <span className="queue-what" data-tip={m.none ? `${m.example} names ${m.keys.length} key${m.keys.length === 1 ? '' : 's'} with no value: ${m.keys.join(', ')}` : `${m.example} has it, with no default${more ? `. Missing too: ${list.flatMap(x => x.keys).slice(1, 20).join(', ')}` : ''}`}>
          {m.none ? <>No {m.file} here: the repo has {m.example}</> : <>{m.file} has no <b>{key}</b>{more > 0 && ` (${more} more)`}</>}
        </span>
        {m.none ? (
          <button onClick={() => go(act({ act: 'copy', file: m.file }))}>Copy the example</button>
        ) : (
          <>
            <button onClick={() => void add()}>Add…</button>
            <button className="ghost" data-tip="This project doesn't need it: not said again, in any of its workspaces" onClick={() => go(act({ act: 'skip', file: m.file, key }))}>Not needed</button>
          </>
        )}
      </div>
    </div>
  )
}
