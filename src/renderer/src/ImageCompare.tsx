// Two pictures against each other, in one frame: a changed image in Changes and Review (Diff.tsx ImageDiff), the
// Preview's before and after on the Proof card. Slider (before on the left, after on the right, cut at the range's value), Side by
// side, Overlay (the after at half over the before), Changes (their difference: black is the same). Two sizes keep
// their scale from the top left corner, never stretched, and both are said. V43: the slider's divider is on the pictures,
// dragged anywhere over them (the range under it says the same, for the keyboard and a screen reader), held at the middle
// with one tap on the trackpad. Keys, with the focus in it: 1-4 a way to compare, ← → 1% (⇧ 10%), Space the middle
import { type KeyboardEvent as Key, type PointerEvent as Pointer, useRef, useState } from 'react'
import './imageCompare.css'
import { haptic } from './haptic'
import { compareAt, compareFade, imageFit, type ImageHow, type ImageSize } from './text'

const HOW: [ImageHow, string][] = [['slider', 'Slider'], ['side', 'Side by side'], ['overlay', 'Overlay'], ['changes', 'Changes']]
const NAMES = ['Before', 'After'] as const
export function ImageCompare({ src, notes, first = 'slider', onZoom }: { src: [string, string]; notes?: [string, string]; first?: ImageHow; onZoom?: (img: HTMLElement, src: string) => void }) {
  const [how, setHow] = useState(first)
  const [x, setX] = useState(50)
  const [sizes, setSizes] = useState<[ImageSize?, ImageSize?]>([])
  const fit = imageFit(sizes[0], sizes[1])
  const drag = useRef<{ x: number; moved: boolean } | null>(null)
  const dragged = useRef(false) // the click a drag ends with isn't one on the picture
  const to = (e: Pointer<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const v = compareAt(((e.clientX - r.left) / Math.max(1, r.width)) * 100)
    if (v === 50 && x !== 50) haptic('alignment')
    setX(v)
  }
  const key = (e: Key<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const way = /^[1-4]$/.test(e.key) && HOW[Number(e.key) - 1][0]
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (way) setHow(way)
    else if (how === 'slider' && by) setX(v => Math.max(0, Math.min(100, Math.round(v) + by * (e.shiftKey ? 10 : 1))))
    else if (how === 'slider' && e.key === ' ' && !(e.target as Element).closest('button, [role=button]')) setX(50)
    else return
    e.preventDefault()
    e.stopPropagation() // not the page's own (a review's, the next file's)
  }
  const [left, right] = compareFade(x)
  const img = (i: 0 | 1) => (
    <img
      src={src[i]}
      alt={NAMES[i]}
      style={how === 'side' ? undefined : { width: `${fit.widths[i]}%` }}
      onLoad={e => ((w, h) => setSizes(s => (i ? [s[0], { w, h }] : [{ w, h }, s[1]])))(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
      {...(onZoom && { role: 'button', tabIndex: 0, 'aria-label': `${NAMES[i]}: show it full size`, onClick: (e: React.MouseEvent<HTMLElement>) => onZoom(e.currentTarget, src[i]), onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => e.key === 'Enter' && onZoom(e.currentTarget, src[i]) })}
    />
  )
  const says = (i: 0 | 1) => [NAMES[i], sizes[i]?.w && `${sizes[i].w}×${sizes[i].h}`, notes?.[i]].filter(Boolean).join(' · ')
  return (
    <div className="img-cmp" tabIndex={0} role="group" aria-label="Two pictures compared" aria-keyshortcuts="1 2 3 4 ArrowLeft ArrowRight Space" onKeyDown={key}>
      <span className="seg" role="group" aria-label="How to compare">
        {HOW.map(([k, words], i) => (
          <button type="button" key={k} className={how === k ? 'on' : ''} aria-pressed={how === k} data-tip={`${words} (${i + 1})`} aria-keyshortcuts={String(i + 1)} onClick={() => setHow(k)}>
            {words}
          </button>
        ))}
      </span>
      {how === 'side' ? (
        <div className="img-cmp-side">
          {img(0)}
          {img(1)}
        </div>
      ) : (
        <div className="img-cmp-stack" data-how={how} style={fit.max ? { maxWidth: fit.max } : undefined}
          {...(how === 'slider' && {
            onPointerDown: (e: Pointer<HTMLDivElement>) => e.button === 0 && ((drag.current = { x: e.clientX, moved: !onZoom }), (dragged.current = false), !onZoom && (e.currentTarget.setPointerCapture(e.pointerId), to(e))),
            onPointerMove: (e: Pointer<HTMLDivElement>) => {
              const d = drag.current
              if (!e.buttons) return void (drag.current = null) // let go off the picture: no up came
              if (!d || (!d.moved && Math.abs(e.clientX - d.x) < 4)) return // a click on it still opens it full size
              if (!d.moved) (d.moved = dragged.current = true), e.currentTarget.setPointerCapture(e.pointerId)
              to(e)
            },
            onPointerUp: () => (drag.current = null),
            onPointerCancel: () => (drag.current = null),
            onClickCapture: (e: React.MouseEvent) => dragged.current && ((dragged.current = false), e.stopPropagation()),
            onDragStart: (e: React.DragEvent) => e.preventDefault(),
          })}>
          <span>{img(0)}</span>
          <span style={how === 'slider' ? { clipPath: `inset(0 0 0 ${x}%)` } : undefined}>{img(1)}</span>
          {how === 'slider' && (
            <>
              <i className="img-cmp-line" aria-hidden style={{ left: `${x}%` }}>
                <b>↔</b>
              </i>
              <i className="img-cmp-name" aria-hidden style={{ opacity: left }}>{NAMES[0]}</i>
              <i className="img-cmp-name end" aria-hidden style={{ opacity: right }}>{NAMES[1]}</i>
            </>
          )}
        </div>
      )}
      {how === 'slider' && <input type="range" min={0} max={100} step="any" value={x} style={fit.max ? { maxWidth: fit.max } : undefined} aria-label="Where they meet: before on its left, after on its right" aria-valuetext={`${Math.round(x)}% before`} onChange={e => setX(Number(e.target.value))} />}
      <span className="img-cmp-says muted small">
        <span>{says(0)}</span>
        <span>{says(1)}</span>
        {fit.differ && <span className="warn">Different sizes: lined up at the top left</span>}
        {how === 'changes' && <span>Black is the same</span>}
      </span>
    </div>
  )
}
