// A failing check's log (Info's and Review's Log), read again each time it opens. V109: all of its failed steps (the daemon's
// prLog { whole }), at the first error (shared/ciLog.ts ciErrors; ↑ ↓ and F8 go between them, none: its end), its colors,
// a path of one of the workspace's files opening it at that line, ⌘F in it. Send to the agent is Let the agent fix's message
// with this check's log only: the short one, as ever. Lazy: its own chunk, with its CSS
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ciErrors } from '../../shared/ciLog'
import { noEsc, sgrParts } from '../../shared/sgr'
import { DiffFind } from './Diff'
import { Modal } from './panels'
import { holdAt } from './places'
import { fileIn, logPaths } from './logPaths'
import { Icon, IconButton } from './ui'
import './ciLog.css'

const CHUNK = 100 // lines drawn together, only once in sight (content-visibility)
type Whole = { text: string; cut?: string }
type Props = { name: string; url?: string; load: () => Promise<string | Whole>; files?: () => Promise<string[]>; onFile?: (path: string, line?: number) => void; onSend: () => Promise<boolean>; onOpen: (url: string) => void; copy: (text: string) => void; onClose: () => void }

function Line({ text, files, onFile }: { text: string; files?: Set<string>; onFile?: Props['onFile'] }) {
  const bare = noEsc(text)
  const refs = files && onFile ? logPaths(bare).flatMap(p => (f => (f ? [{ ...p, file: f }] : []))(fileIn(files, p.path))) : []
  let at = 0 // where this piece starts in the bare line
  return sgrParts(text).map((p, i) => {
    const out = []
    const end = at + p.t.length
    let from = at
    for (const r of refs) {
      // a path in one piece of color: a link (one whose color changes inside it stays words)
      if (r.at < from || r.at + r.len > end) continue
      out.push(p.t.slice(from - at, r.at - at), <button key={r.at} type="button" className="link ci-ref" data-tip={`Open ${r.file}${r.line ? ` at line ${r.line}` : ''}`} onClick={() => onFile!(r.file, r.line)}>{p.t.slice(r.at - at, r.at + r.len - at)}</button>)
      from = r.at + r.len
    }
    out.push(p.t.slice(from - at))
    at = end
    return p.c ? <span key={i} className={p.c}>{out}</span> : <span key={i}>{out}</span>
  })
}

export default function CiLog({ name, url, load, files, onFile, onSend, onOpen, copy, onClose }: Props) {
  const [got, setGot] = useState<Whole | null>(null)
  const [err, setErr] = useState('')
  const [known, setKnown] = useState<Set<string>>()
  const [sending, setSending] = useState(false)
  const [at, setAt] = useState(0) // the error it's at
  const box = useRef<HTMLDivElement>(null)
  const live = useRef(true) // still open: a send that ends after it closed closes nothing opened since
  useEffect(() => {
    live.current = true
    load().then(t => live.current && setGot(typeof t === 'string' ? { text: t } : t), e => live.current && setErr(String(e?.message ?? e).split('\n')[0]))
    files?.().then(l => live.current && setKnown(new Set(l)), e => console.debug(`the log's files: ${(e as Error).message}`)) // its paths stay words
    return () => void (live.current = false)
  }, [])
  const lines = useMemo(() => got?.text.split('\n') ?? [], [got])
  const errors = useMemo(() => ciErrors(lines.map(noEsc)), [lines])
  const show = (i: number) => {
    const b = box.current
    const el = b?.querySelector<HTMLElement>(`[data-l="${errors[i]}"]`)
    if (!b || !el) return
    setAt(i)
    holdAt(b, el, b.clientHeight / 4)
  }
  useLayoutEffect(() => {
    const b = box.current
    if (!b || !got) return
    b.focus({ preventScroll: true })
    if (errors.length) show(0)
    else if (b.lastElementChild) holdAt(b, b.lastElementChild as HTMLElement, -1e6) // no error found: its end
  }, [got])
  const step = (by: 1 | -1) => errors.length && show((at + by + errors.length) % errors.length)
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'F8') return e.preventDefault(), e.stopPropagation(), step(e.shiftKey ? -1 : 1)
    if (e.key.toLowerCase() === 'f' && e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) e.preventDefault(), e.stopPropagation(), box.current?.dispatchEvent(new Event('laki-find'))
  }
  const send = () => (setSending(true), onSend().then(ok => live.current && (ok ? onClose() : setSending(false))))
  const chunks = Array.from({ length: Math.ceil(lines.length / CHUNK) }, (_, i) => i * CHUNK)
  // ponytail: a log line of its own that starts with "▸ " is drawn as a step's name too
  return (
    <Modal title={`Log · ${name}`} onClose={onClose} wide>
      <div className="ci-log-at" onKeyDown={keys}>
        <DiffFind at={box} what="the log" />
        <div className="logs ci-log" ref={box} tabIndex={0} role="region" aria-label="The log" data-find>
          {err ? (
            <span className="warn">{err}</span>
          ) : !got ? (
            <span className="muted">Reading the log…</span>
          ) : !got.text ? (
            <span className="muted">No failed steps' log for it.</span>
          ) : (
            chunks.map(c => (
              <div key={c} className="ci-chunk" style={{ containIntrinsicSize: `auto ${Math.min(CHUNK, lines.length - c) * 1.5}em` }}>
                {lines.slice(c, c + CHUNK).map((l, j) => (
                  <div key={j} data-l={c + j} className={l.startsWith('▸ ') ? 'ci-step' : errors[at] === c + j ? 'ci-err on' : errors.includes(c + j) ? 'ci-err' : undefined}>
                    {l ? <Line text={l} files={known} onFile={onFile} /> : ' '}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
      <div className="row">
        {errors.length > 0 && (
          <span className="ci-go">
            <IconButton icon="arrowUp" title="The error before (⇧F8)" onClick={() => step(-1)} />
            <IconButton icon="arrowDown" title="The next error (F8)" onClick={() => step(1)} />
            <span className="muted small" role="status">{errors.length === 1 ? '1 error' : `error ${at + 1} of ${errors.length}`}</span>
          </span>
        )}
        <span className="muted small grow">{got?.cut ?? 'All of its failed steps'}</span>
        {url && (
          <button onClick={() => onOpen(url)}>
            <Icon name="github" /> Open on GitHub
          </button>
        )}
        <button disabled={!got?.text} onClick={() => copy(lines.map(noEsc).join('\n'))}>
          <Icon name="copy" /> Copy
        </button>
        <button className="primary" disabled={sending} data-tip="Its failed tests, the first error and its end" onClick={send}>
          <Icon name="agent" /> {sending ? 'Sending…' : 'Send to the agent'}
        </button>
      </div>
    </Modal>
  )
}
