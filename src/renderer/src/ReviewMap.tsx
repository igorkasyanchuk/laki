// V30: the review's map, at its diff's right edge, when it has several files: a segment each, as tall as its share of the
// lines (text.ts reviewMap: a small one is still there), how much of it is added and deleted, what to read with care
// (riskOf's), comments, find's matches, and the part in view. A press goes to that file, further down a long one; held, it
// follows, a tap on the trackpad as it crosses into the next (haptic.ts). Over it, a callout to its left names the file
// there and what it has (V42). One file alone: the change map by lines (Diff.tsx ChangeMap). For the eye: the file list has it all in words
import { type RefObject, useEffect, useRef, useState } from 'react'
import { capture } from './Diff'
import { haptic } from './haptic'
import { type ReviewSeg, reviewSegSays } from './text'

const TIP_H = 44 // the callout's two lines

export function ReviewMap({ at, segs, go }: { at: RefObject<HTMLElement | null>; segs: ReviewSeg[]; go: (path: string) => void }) {
  const [box, setBox] = useState<{ left: number; top: number; h: number; from: number; to: number } | null>(null)
  const now = useRef(segs)
  now.current = segs
  const drag = useRef('') // the file held, while a press lasts
  const [over, setOver] = useState<{ y: number; path: string } | null>(null)
  const key = segs.map(s => `${s.path}${s.height}`).join()
  useEffect(() => {
    const el = at.current
    if (!el) return
    let raf = 0
    const section = (path: string) => el.querySelector<HTMLElement>(`[data-file="${CSS.escape(path)}"]`)?.parentElement
    const measure = () => {
      raf = 0
      const h = el.clientHeight
      if (el.scrollHeight <= h + 1 || innerWidth < 600 || matchMedia('(pointer: coarse)').matches) return setBox(null), el.classList.remove('cmap-on')
      el.classList.add('cmap-on')
      const top = el.getBoundingClientRect().top
      // where the view's first and last rows are, in the map: how far into which file
      const place = (y: number) => {
        let last = 0
        for (const s of now.current) {
          const r = section(s.path)?.getBoundingClientRect()
          if (!r) continue
          if (y < r.top) return last
          if (y <= r.bottom) return s.top + (r.height ? (y - r.top) / r.height : 0) * s.height
          last = s.top + s.height
        }
        return last
      }
      setBox({ left: el.offsetLeft + el.clientLeft + el.clientWidth, top: el.offsetTop + el.clientTop, h, from: place(top + 1), to: place(top + h - 1) })
    }
    const soon = () => void (raf ||= requestAnimationFrame(measure))
    const ro = new ResizeObserver(soon)
    ro.observe(el)
    const mo = new MutationObserver(soon)
    mo.observe(el, { childList: true, subtree: true })
    el.addEventListener('scroll', soon, { passive: true })
    soon()
    return () => (cancelAnimationFrame(raf), ro.disconnect(), mo.disconnect(), el.removeEventListener('scroll', soon), el.classList.remove('cmap-on'))
  }, [at, key])
  if (!box) return null
  const under = (e: { clientY: number; currentTarget: HTMLElement }) => {
    const y = (e.clientY - e.currentTarget.getBoundingClientRect().top) / box.h
    const s = segs.find(s => y < s.top + s.height) ?? segs.at(-1)
    return s && { y, s }
  }
  const press = (e: { clientY: number; currentTarget: HTMLElement }) => {
    const u = under(e)
    const el = at.current
    if (!u || !el) return
    const { y, s } = u
    if (drag.current && drag.current !== s.path) haptic('alignment') // into the next file
    drag.current = s.path
    go(s.path)
    const tall = el.querySelector(`[data-file="${CSS.escape(s.path)}"]`)?.parentElement?.getBoundingClientRect().height ?? 0
    if (tall > el.clientHeight) el.scrollTop += Math.max(0, (y - s.top) / s.height) * (tall - el.clientHeight / 2) // a long file: that far into it
  }
  const tip = over && segs.find(s => s.path === over.path)
  const says = tip && reviewSegSays(tip)
  return (
    <>
    <div
      className="fr-map"
      aria-hidden
      style={{ left: box.left, top: box.top, height: box.h }}
      onPointerDown={e => (capture(e.currentTarget, e.pointerId), press(e))}
      onPointerMove={e => (setOver((u => u ? { y: Math.max(0, Math.min(box.h - TIP_H, u.y * box.h - TIP_H / 2)), path: u.s.path } : null)(under(e))), drag.current && press(e))}
      onPointerUp={() => (drag.current = '')}
      onPointerCancel={() => (drag.current = '')}
      onPointerLeave={() => !drag.current && setOver(null)}
      onLostPointerCapture={() => ((drag.current = ''), setOver(null))}
    >
      {segs.map(s => (
        <i key={s.path} className={over?.path === s.path ? 'on' : undefined} style={{ top: `${s.top * 100}%`, height: `${s.height * 100}%` }}>
          <s style={{ opacity: 0.35 + 0.65 * s.dense, background: `linear-gradient(var(--add) ${s.add * 100}%, var(--del) ${s.add * 100}%)` }} />
          {s.risk && <u className="risk" />}
          {s.comments > 0 && <u className="note" />}
          {s.hits > 0 && <u className="hit" />}
        </i>
      ))}
      <b style={{ top: `${box.from * 100}%`, height: `${Math.max(0, box.to - box.from) * 100}%` }} />
    </div>
    {tip && says && (
      <div className="fr-map-tip" aria-hidden style={{ left: box.left, top: box.top + over.y }}>
        <b>{tip.path.split('/').pop()}</b>
        <span>
          <span className="muted">{says.lines}</span>
          {says.marks && <span className={tip.risk ? 'warn' : 'muted'}> · {says.marks}</span>}
        </span>
      </div>
    )}
    </>
  )
}
