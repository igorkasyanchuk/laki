// Two pictures against each other, in one frame: a changed image in Changes and Review (Diff.tsx ImageDiff), the
// Preview's before and after on the Proof card. Slider (the after over the before, cut at the range's value), Side by
// side, Overlay (the after at half over the before), Changes (their difference: black is the same). Two sizes keep
// their scale from the top left corner, never stretched, and both are said
import { useState } from 'react'
import './imageCompare.css'
import { imageFit, type ImageHow, type ImageSize } from './text'

const HOW: [ImageHow, string][] = [['slider', 'Slider'], ['side', 'Side by side'], ['overlay', 'Overlay'], ['changes', 'Changes']]
const NAMES = ['Before', 'After'] as const
export function ImageCompare({ src, notes, first = 'slider', onZoom }: { src: [string, string]; notes?: [string, string]; first?: ImageHow; onZoom?: (img: HTMLElement, src: string) => void }) {
  const [how, setHow] = useState(first)
  const [x, setX] = useState(50)
  const [sizes, setSizes] = useState<[ImageSize?, ImageSize?]>([])
  const fit = imageFit(sizes[0], sizes[1])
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
    <div className="img-cmp">
      <span className="seg" role="group" aria-label="How to compare">
        {HOW.map(([k, words]) => (
          <button type="button" key={k} className={how === k ? 'on' : ''} aria-pressed={how === k} onClick={() => setHow(k)}>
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
        <div className="img-cmp-stack" data-how={how} style={fit.max ? { maxWidth: fit.max } : undefined}>
          <span>{img(0)}</span>
          <span style={how === 'slider' ? { clipPath: `inset(0 ${100 - x}% 0 0)` } : undefined}>{img(1)}</span>
        </div>
      )}
      {how === 'slider' && <input type="range" min={0} max={100} value={x} aria-label="How much of the after shows, from the left" aria-valuetext={`${x}% after`} onChange={e => setX(Number(e.target.value))} />}
      <span className="img-cmp-says muted small">
        <span>{says(0)}</span>
        <span>{says(1)}</span>
        {fit.differ && <span className="warn">Different sizes: lined up at the top left</span>}
        {how === 'changes' && <span>Black is the same</span>}
      </span>
    </div>
  )
}
