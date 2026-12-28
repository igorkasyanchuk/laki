// U345: a line comment not sent yet with its box closed: a small mark in the line's gutter (a click opens it), or over the
// file's diff once its line is no longer there. lineDraft.ts has them, Diff.tsx useLineBox opens and drops them
import type { LineDraft } from './lineDraft'
import { Icon } from './ui'
import './lineDrafts.css'

const where = (d: LineDraft) => (d.from ? `lines ${d.from}-${d.line}` : `line ${d.line}`)
export default function LineDrafts({ d, onOpen, onDrop }: { d: LineDraft; onOpen?: () => void; onDrop: () => void }) {
  if (onOpen)
    return (
      <div className="ld-at">
        <button type="button" className="ld-mark" aria-label={`A comment on ${where(d)}, not sent yet`} data-tip={`Not sent yet: ${d.text.trim().slice(0, 60)}`} onClick={onOpen}>
          <Icon name="message" size={10} />
        </button>
      </div>
    )
  return (
    <div className="ld-lost small">
      <span className="muted">Not sent yet, on {where(d)}, which this diff no longer has:</span> <span className="ld-text">{d.text}</span>{' '}
      <button type="button" className="link" onClick={() => void navigator.clipboard.writeText(d.text)}>
        Copy
      </button>{' '}
      <button type="button" className="link" onClick={onDrop}>
        Drop
      </button>
    </div>
  )
}
