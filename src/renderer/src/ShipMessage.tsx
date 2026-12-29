// U189: the Ship sheet's commit message: its subject with a quiet count, and a body behind Add a description. One text for the
// daemon (prTemplate.ts msgParts, msgOf), so what's kept, Laki AI's draft and Restore fill both
import { useRef, useState } from 'react'
import { msgOf, msgParts } from '../../shared/prTemplate'

const [SHOWN, LONG] = [50, 72] // GitHub cuts a longer subject with an ellipsis
// a title's length from 50 characters on, past 72 in the waiting color: advice, it stops nothing
export function TitleCount({ text }: { text: string }) {
  const n = Array.from(text.trim()).length
  return n < SHOWN ? null : <span className="ship-count" data-long={n > LONG || undefined} aria-live="off" data-tip={n > LONG ? `${n} characters: GitHub shows the first ${LONG}` : `${n} characters; up to ${LONG} shows whole on GitHub`}>{n}</span>
}
export function ShipMessage({ msg, onMsg }: { msg: string; onMsg: (msg: string) => void }) {
  const { subject, body } = msgParts(msg)
  const [open, setOpen] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const down = () => (field.current ? field.current.focus() : setOpen(true)) // shown for you: it takes the focus as it comes
  return (
    <>
      <label className="small muted" htmlFor="ship-msg">Commit message</label>
      <span className="ship-title">
        <input
          id="ship-msg"
          autoFocus
          value={subject}
          placeholder="Commit message"
          onChange={e => onMsg(msgOf(e.target.value, body))}
          onKeyDown={e => e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing && (e.preventDefault(), down())}
          onPaste={e => {
            // several lines: the first here, the rest to the body, before what it has
            const text = e.clipboardData.getData('text/plain').trim()
            if (!/[\r\n]/.test(text)) return
            e.preventDefault()
            const { selectionStart: a, selectionEnd: b } = e.currentTarget
            const p = msgParts(`${subject.slice(0, a ?? subject.length)}${text}${subject.slice(b ?? subject.length)}`)
            onMsg(msgOf(p.subject, [p.body, body].filter(Boolean).join('\n\n')))
          }}
        />
        <TitleCount text={subject} />
      </span>
      {open || body ? (
        <textarea ref={field} className="ship-msg-body" autoFocus={open && !body} aria-label="Commit description" placeholder="Why this change" value={body} onChange={e => (setOpen(true), onMsg(msgOf(subject, e.target.value)))} />
      ) : (
        <button type="button" className="link small ship-msg-more" onClick={down}>Add a description</button>
      )}
    </>
  )
}
