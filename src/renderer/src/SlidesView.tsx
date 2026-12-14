// #8: a PowerPoint deck's slides (fileRead's slides, daemon/slides.ts): each slide drawn to the panel's width, its
// shapes where they sit, text sized to the slide (cqw: the slide is a size container). A click picks a text box, shape,
// table or picture; its note goes to the agent with where it is (onNote). Lazy: its own chunk
import { useState } from 'react'
import { act } from './ui'
import type { Deck, Para, SlideEl } from '../../daemon/slides'
import './slides.css'

const KIND: Record<SlideEl['kind'], string> = { shape: 'shape', table: 'table', picture: 'picture', chart: 'chart', smartart: 'SmartArt', object: 'object' }
export const elText = (e: SlideEl) => (e.paras?.map(p => p.runs.map(r => r.t).join('')).join('\n') ?? e.rows?.map(r => r.join(' | ')).join('\n') ?? e.label ?? '').trim()
export const elLabel = (e: SlideEl) => `${e.name || KIND[e.kind]} (${e.ph ? (/title/i.test(e.ph) ? 'title' : 'placeholder') : e.paras && (!e.geom || e.geom === 'rect') ? 'text box' : KIND[e.kind]})`
const pct = (n: number, of: number) => `${(n / of) * 100}%`

function Text({ paras, wPt, ink }: { paras: Para[]; wPt: number; ink?: string }) {
  return (
    <div className="sl-text">
      {paras.map((p, i) => (
        <p key={i} className={p.bullet ? 'sl-bullet' : undefined} style={{ textAlign: p.align === 'ctr' ? 'center' : p.align === 'r' ? 'right' : p.align === 'just' ? 'justify' : undefined, paddingLeft: p.lvl ? `${p.lvl * 4}cqw` : undefined }}>
          {p.runs.map((r, j) =>
            r.t === '\n' ? (
              <br key={j} />
            ) : (
              <span key={j} style={{ fontSize: `${((r.sz ?? 18) / wPt) * 100}cqw`, fontWeight: r.b ? 700 : undefined, fontStyle: r.i ? 'italic' : undefined, textDecoration: r.u ? 'underline' : undefined, color: r.color ?? ink }}>
                {r.t}
              </span>
            ),
          )}
          {!p.runs.length && <span style={{ fontSize: `${(18 / wPt) * 100}cqw` }}> </span>}
        </p>
      ))}
    </div>
  )
}

export default function SlidesView({ deck, onNote }: { deck: Deck; onNote?: (n: number, el: SlideEl, note: string) => Promise<unknown> }) {
  const [at, setAt] = useState<{ n: number; i: number } | null>(null) // a slide's element by its place: ids may repeat
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState('')
  const wPt = deck.w / 12700 // EMU to points
  const picked = at && deck.slides.find(s => s.n === at.n)?.els[at.i]
  const pick = (n: number, i: number) => onNote && (setAt(a => (a?.n === n && a.i === i ? null : { n, i })), setErr(''), setSent(''))
  const send = () => {
    if (!picked || !at || !note.trim() || !onNote) return
    setBusy(true)
    onNote(at.n, picked, note.trim()).then(
      () => (setBusy(false), setNote(''), setSent(`Sent: slide ${at.n}, ${elLabel(picked)}`), setAt(null)),
      (e: Error) => (setBusy(false), setErr(e.message)),
    )
  }
  return (
    <div className="slides">
      <div className="muted small sl-sum">
        {deck.slides.length} slide{deck.slides.length === 1 ? '' : 's'}
        {deck.cut ? ' (the first 100)' : ''}
        {onNote && ' · click a text box, shape or table to leave a note for the agent'}
        {sent && <span className="sl-sent"> · {sent}</span>}
      </div>
      {deck.slides.map(s => (
        <div key={s.n} className="sl-wrap">
          <div className="muted small">{s.n}</div>
          <div className="sl-slide" style={{ aspectRatio: `${deck.w} / ${deck.h}`, background: s.bg ?? '#fff', color: s.ink ?? '#000' }} aria-label={`Slide ${s.n}`}>
            {s.els.map((e, i) => (
              <div
                key={i}
                className={`sl-el sl-${e.kind}${e.label ? ' sl-boxed' : ''}${e.geom === 'ellipse' ? ' sl-ellipse' : ''}${at?.n === s.n && at.i === i ? ' on' : ''}${onNote ? ' pickable' : ''}`}
                style={{ left: pct(e.x, deck.w), top: pct(e.y, deck.h), width: pct(e.w, deck.w), height: pct(e.h, deck.h), background: e.fill, borderColor: e.line }}
                data-tip={onNote ? elLabel(e) : undefined}
                aria-label={onNote ? elLabel(e) : undefined}
                {...act(!!onNote && (ev => (ev.stopPropagation(), pick(s.n, i))))}
              >
                {e.src ? <img src={e.src} alt={e.name} draggable={false} /> : e.rows ? (
                  <table>
                    <tbody>
                      {e.rows.map((r, i) => (
                        <tr key={i}>
                          {r.map((c, j) => (
                            <td key={j} style={{ fontSize: `${(12 / wPt) * 100}cqw` }}>
                              {c}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : e.paras ? <Text paras={e.paras} wPt={wPt} ink={s.ink} /> : e.label ? <span className="sl-label">{e.label}</span> : null}
              </div>
            ))}
          </div>
          {picked && at?.n === s.n && (
            <div className="sl-note">
              <div className="small">
                Note on slide {s.n}, <b>{elLabel(picked)}</b>
                {elText(picked) && <span className="muted"> “{elText(picked).slice(0, 120)}”</span>}
              </div>
              <textarea autoFocus rows={3} value={note} placeholder="What should change here?" onChange={ev => setNote(ev.target.value)} onKeyDown={ev => ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey) && (ev.preventDefault(), send())} />
              {err && <div className="err small">{err}</div>}
              <div className="row-buttons">
                <button type="button" className="primary" disabled={busy || !note.trim()} data-tip="⌘↩" onClick={send}>
                  {busy ? 'Sending…' : 'Send to the agent'}
                </button>
                <button type="button" onClick={() => setAt(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
