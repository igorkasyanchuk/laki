// F264: your review ended, as GitHub's Finish your review: a summary, and Comment, Approve or Request changes, sent as one
// review with the comments (pr.ts prReview). What's typed is kept, a workspace's, till it's sent; commits pushed since you
// read the diff hold an Approve once, saying how many
import { useEffect, useRef, useState } from 'react'
import type { ReviewEvent } from '../../shared/types'
import { Icon, keep, load } from './ui'

export type Finish = { approve: boolean /* the project's switch */; send: (o: { event: ReviewEvent; body: string; head?: string }) => Promise<{ moved?: { head: string; n?: number } }> }
const WAYS: [ReviewEvent, string, string][] = [
  ['COMMENT', 'Comment', 'What you say, no verdict'],
  ['APPROVE', 'Approve', 'It may merge, as far as you are concerned'],
  ['REQUEST_CHANGES', 'Request changes', 'It may not merge until you approve it'],
]
export function FinishReview({ ws, no: pr, n, mine, head, finish, onSent, onClose }: { ws: string; no: string /* #42 */; n: number; mine: boolean; head?: string /* the commit the diff you read is of; HEAD: the worktree's */; finish: Finish; onSent: () => void; onClose: () => void }) {
  const at = `laki.finishReview:${ws}`
  const [body, setBody] = useState(() => load(at, ''))
  const [event, setEvent] = useState<ReviewEvent>('COMMENT')
  const [said, setSaid] = useState('')
  const [read, setRead] = useState(head)
  const [busy, setBusy] = useState(false)
  useEffect(() => setRead(head), [head]) // the diff read again meanwhile
  const text = useRef<HTMLTextAreaElement>(null)
  useEffect(() => text.current?.focus(), [])
  const type = (v: string) => (setBody(v), keep(at, v))
  const no = (e: ReviewEvent) => (e === 'COMMENT' ? '' : mine ? 'Your own PR takes a comment only' : e === 'APPROVE' && !finish.approve ? "Approving is off for this project: its settings' Pull requests" : '')
  const empty = event !== 'APPROVE' && !n && !body.trim()
  const submit = () => {
    if (busy || empty || no(event)) return
    setBusy(true)
    setSaid('')
    finish
      .send({ event, body: body.trim(), head: read })
      .then(r => (r.moved ? (setRead(r.moved.head), setSaid(`${r.moved.n ? `${r.moved.n} new commit${r.moved.n === 1 ? '' : 's'}` : 'New commits'} since the ones you read: PR ${pr} shows ${r.moved.n === 1 ? 'it' : 'them'}. Submit again to approve all the same`)) : (type(''), onSent())), e => setSaid(String(e?.message ?? e))) // GitHub's no: all of it stays
      .finally(() => setBusy(false))
  }
  return (
    <div
      className="fr-finish"
      role="dialog"
      aria-label="Finish review"
      onKeyDown={e => {
        if (e.key === 'Escape') e.stopPropagation(), onClose()
        else if (e.key === 'Enter' && e.metaKey) e.stopPropagation(), e.preventDefault(), submit()
      }}
    >
      <textarea ref={text} rows={4} value={body} placeholder={event === 'APPROVE' ? 'A summary (optional)' : n ? 'A summary, over the comments (optional)' : 'What you say'} aria-label="Summary" onChange={e => type(e.target.value)} />
      <div className="fr-ways" role="radiogroup" aria-label="Your verdict">
        {WAYS.map(([k, label, tip]) => (
          <label key={k} data-tip={no(k) || tip} aria-disabled={!!no(k)}>
            <input type="radio" name="fr-way" checked={event === k} disabled={!!no(k)} onChange={() => setEvent(k)} /> {label}
          </label>
        ))}
      </div>
      {said && <div className="warn small">{said}</div>}
      <div className="fr-finish-foot">
        <span className="muted small">{n ? `${n} comment${n === 1 ? '' : 's'} go with it` : 'No comments: the summary alone'}</span>
        <button type="button" className="ghost" onClick={onClose}>
          Close
        </button>
        <button type="button" className="primary" disabled={busy || empty || !!no(event)} onClick={submit} data-tip="One review on GitHub, as you · ⌘⏎">
          {busy && <Icon name="refresh" />} Submit
        </button>
      </div>
    </div>
  )
}
