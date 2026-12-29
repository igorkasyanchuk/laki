// The Ship sheet's Base (U188): a button that opens the branches, origin's first since a PR needs one, or any by its name;
// under it, that a base you picked isn't on the remote (the sheet then holds Open PR), before anything is committed;
// the draft's own, left as it is, only falls back to the repo's default branch (ship.ts)
import type { MouseEvent } from 'react'
import { baseState } from './shipPick'
import { askText, Icon, type MenuItem, useMenu } from './ui'

export type Bases = { local: string[]; remote: string[] }
export function ShipBase({ base, own, first, stacked, lists, sure, onBase, onSure }: { base: string; own?: string /* this workspace's branch: no PR against itself */; first: string /* the draft's */; stacked?: boolean; lists?: Bases; sure: boolean; onBase: (b: string) => void; onSure: () => void }) {
  const [menu, openMenu] = useMenu()
  const far = (lists?.remote ?? []).map(b => b.replace(/^origin\//, '')).filter(b => b !== own)
  const near = (lists?.local ?? []).filter(b => !far.includes(b))
  const row = (b: string, hint?: string): MenuItem => ({ label: b, icon: 'gitBranch', mono: true, hint: [b === first && 'default', hint].filter(Boolean).join(' · ') || undefined, run: () => onBase(b) })
  const open = (e: MouseEvent<HTMLButtonElement>) =>
    openMenu(e.currentTarget.getBoundingClientRect(), [
      ...(far.length + near.length > 8 ? [{ filter: 'Type to filter…' } as MenuItem] : []),
      ...far.sort((a, b) => Number(b === first) - Number(a === first)).map(b => row(b)),
      ...near.map(b => row(b, 'only here')),
      { label: 'Another branch by name…', icon: 'pencil', foot: true, run: () => void askText('Open the PR against which branch?', { placeholder: 'release/2.0', value: base }).then(b => b?.trim() && onBase(b.trim())) },
    ])
  const at = baseState(base, lists)
  const off = at === 'local' || at === 'unknown'
  return (
    <div className="ship-base">
      <button type="button" className="mono small" aria-haspopup="menu" aria-label={`Base: ${base}`} disabled={!first} onClick={open}>
        <Icon name="gitBranch" size={12} /> <span>{base || '…'}</span> <Icon name="chevron" size={12} />
      </button>
      {stacked && base === first && <span className="muted small">What this workspace is stacked on</span>}
      {off && base === first && <span className="muted small">Not on the remote: the PR opens against the repo's default branch</span>}
      {off && base !== first && !sure && (
        <span className="warn small" role="status">
          {at === 'local' ? `${base} isn't on the remote yet: push it first, or pick another` : `No branch ${base} on the remote`}, as of the last fetch: a PR can't open against it.{' '}
          <button type="button" className="link small" onClick={onSure}>It's there</button>
        </span>
      )}
      {menu}
    </div>
  )
}
