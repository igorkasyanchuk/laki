// U60: ⌘K › Recently shown, a tab's menu too: the last 20 things agents opened in Laki's window (laki_show), opened
// again only to look at (showWhat.ts showAgain: no choice to pick, nothing is sent)
import { useEffect, useState } from 'react'
import type { ShowItem, ShowKind } from '../../shared/showQueue'
import { api } from './api'
import { ago } from './Info'
import { Modal } from './panels'
import { Icon, type IconName } from './ui'
import './drafts.css'

type Past = { id: string; title: string; name: string; at: number; files: string[]; kind?: ShowKind; tab?: string; ws?: string }
const ICON: Partial<Record<ShowKind, IconName>> = { image: 'image', video: 'film', page: 'globe' }

export function RecentShown({ tab, onShow, onGone, onClose }: { tab?: { id: string; name: string } /* its own alone */; onShow: (w: Omit<ShowItem, 'key'>) => void; onGone: (files: string[]) => void; onClose: () => void }) {
  const [list, setList] = useState<Past[]>()
  const [err, setErr] = useState('')
  useEffect(() => {
    api.call<Past[]>('showsRecent').then(l => setList(tab ? l.filter(x => x.tab === tab.id) : l), (e: Error) => setErr(e.message))
  }, [tab?.id])
  const open = (id: string) =>
    void api.call<Omit<ShowItem, 'key' | 'run'> & { gone?: string[] }>('showAgain', { id }).then(({ gone, ...w }) => (onClose(), onShow({ ...w, run: '' }), gone?.length && onGone(gone)), (e: Error) => setErr(e.message))
  return (
    <Modal title={tab ? `Shown by ${tab.name}` : 'Recently shown'} onClose={onClose}>
      <div className="drafts">
        <p className="muted small">The last 20 things agents opened here, to look at again: nothing you do there is sent. Restarting Laki forgets them.</p>
        {err && <p className="need-err small" role="alert">{err}</p>}
        {list && !list.length && <p className="muted">Nothing yet.</p>}
        {list?.map(x => (
          <div key={x.id} className="draft-row">
            <Icon name={(x.kind && ICON[x.kind]) || 'file'} size={14} />
            <div className="grow">
              <div className="small recent-text">{x.title}</div>
              <div className="muted small">{[x.name, ago(x.at), x.files.length > 1 && `${x.files.length} files`].filter(Boolean).join(' · ')}</div>
            </div>
            <button type="button" aria-label={`Open ${x.title} again`} onClick={() => open(x.id)}>
              Open
            </button>
          </div>
        ))}
      </div>
    </Modal>
  )
}
