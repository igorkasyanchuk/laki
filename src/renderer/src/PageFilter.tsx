// U159: the Board's and Bird view's filter in the page's tools: a chip for each project (All first) with its count, and
// words (⌘F's box); and what stands for an empty page when the words hide everything. What matches: boardFilter.ts boardKeep
import { keyTip } from './ui'
import './pageFilter.css'

export function PageFilter({ projects, pick, count, onPick, q, onQ }: { projects: { id: string; name: string }[]; pick: string; count: (project: string /* '' all */) => number; onPick: (id: string) => void; q: string; onQ: (q: string) => void }) {
  return (
    <div className="board-filter" role="group" aria-label="Filter">
      {projects.length > 1 &&
        [{ id: '', name: 'All' }, ...projects].map(p => (
          <button key={p.id} type="button" className={`board-chip small ${pick === p.id ? 'on' : ''}`} aria-pressed={pick === p.id} onClick={() => onPick(p.id)}>
            {p.name} <span className="muted">{count(p.id)}</span>
          </button>
        ))}
      <input type="search" data-page-find className="board-q" value={q} placeholder={keyTip('Filter', 'find')} aria-label="Filter workspaces by name" onChange={e => onQ(e.target.value)} onKeyDown={e => e.key === 'Escape' && q && (e.stopPropagation(), onQ(''))} />
    </div>
  )
}
export const NoMatches = ({ q, onClear }: { q: string; onClear: () => void }) => (
  <div className="board-none muted small" role="status">
    No matches for “{q.trim()}”{' '}
    <button type="button" className="link small" onClick={onClear}>
      Clear filter
    </button>
  </div>
)
