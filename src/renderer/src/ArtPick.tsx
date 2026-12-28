// ＋ › Artifacts… (a prompt box's): a searchable list of the artifacts on this Mac (artifacts.ts artifactPick: this
// workspace's first, then the other workspaces', then deleted workspaces'), the ticked ones given back to attach as
// files: their paths, which the agent reads (on this Mac: never a host's)
import { Fragment, useEffect, useState } from 'react'
import type { ArtPick } from '../../shared/types'
import { bytes } from '../../shared/widget'
import { Modal } from './panels'

const HEAD = { important: '★ Important', here: 'This workspace', other: 'Other workspaces', deleted: 'Deleted workspaces' }
const group = (a: ArtPick) => (a.important ? 'important' : a.where) // F171
export function ArtPicker({ load, onPick, onClose }: { load: () => Promise<ArtPick[]>; onPick: (l: ArtPick[]) => void; onClose: () => void }) {
  const [list, setList] = useState<ArtPick[] | string>()
  const [q, setQ] = useState('')
  const [on, setOn] = useState<Set<string>>(() => new Set())
  useEffect(() => void load().then(setList, e => setList((e as Error).message)), [])
  const all = typeof list === 'object' ? list : []
  const words = q.trim().toLowerCase()
  const shown = all.filter(a => !words || `${a.name} ${a.from}`.toLowerCase().includes(words))
  const flip = (path: string) => setOn(s => (n => (n.has(path) ? n.delete(path) : n.add(path), n))(new Set(s)))
  return (
    <Modal title="Add artifacts to the prompt" onClose={onClose}>
      <div className="art-pick">
        <input autoFocus type="search" placeholder="Search by name or workspace" aria-label="Search artifacts" value={q} onChange={e => setQ(e.target.value)} />
        {typeof list === 'string' ? (
          <p className="field-err">{list}</p>
        ) : !list ? (
          <p className="muted small">Reading the artifacts…</p>
        ) : !shown.length ? (
          <p className="muted small">{all.length ? 'None match.' : 'No artifacts yet: the files agents keep in $LAKI_STORAGE_FOLDER show here.'}</p>
        ) : (
          <div className="art-pick-list" role="group" aria-label="Artifacts">
            {shown.map((a, i) => (
              <Fragment key={a.path}>
                {group(a) !== (shown[i - 1] && group(shown[i - 1])) && <div className="art-pick-head">{HEAD[group(a)]}</div>}
                <label className="art-pick-row" data-tip={a.path}>
                  <input type="checkbox" checked={on.has(a.path)} onChange={() => flip(a.path)} />
                  <span className="art-pick-name">{a.name}</span>
                  <span className="muted small">{[a.where === 'here' ? '' : a.from, bytes(a.size)].filter(Boolean).join(' · ')}</span>
                </label>
              </Fragment>
            ))}
          </div>
        )}
        <div className="buttons">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!on.size} onClick={() => onPick(all.filter(a => on.has(a.path)))}>
            {on.size ? `Add ${on.size}` : 'Add'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
