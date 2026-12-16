// V32: the Preview's Compare sizes: the page at up to three sizes side by side (text.ts fitSizes), one scale for all.
// The Preview's own page is one of them, the main one (Pick, the screenshots, its history); the others are here, live, at
// the same address, and a click on one gives it the main one's place (the two change sizes, so neither loads again).
// Mounted only while it's on and in sight: no page is left running behind it
import { useEffect, useRef } from 'react'
import type { WebviewTag } from 'electron'
import { bridge } from './api'
import type { Fitted } from './text'
import './compareFrames.css'

const CAP_H = 22 // a caption's height, over its frame (SidePanel.tsx' too)

export default function CompareFrames({ fits, main, url, first, again, onMain }: { fits: Fitted[]; main: number; url: string; first: string /* the dev server's: main lets a page of this Mac attach alone, then it goes on */; again: number /* the toolbar's Reload */; onMain: (i: number) => void }) {
  const others = fits.map((f, i) => ({ f, i })).filter(x => x.i !== main)
  return (
    <>
      {fits.map((f, i) => (
        <button key={f.name} type="button" className={`web-cap${i === main ? ' on' : ''}`} aria-pressed={i === main} style={{ left: f.x, width: f.w * f.k, height: CAP_H }} data-tip={i === main ? 'Pick and Screenshot take this one' : 'Make it the one Pick and Screenshot take'} onClick={() => onMain(i)}>
          <b>{f.name}</b> <span className="muted">{`${f.w} × ${f.h}`}</span>
        </button>
      ))}
      {others.map(({ f, i }, n) => (
        <div key={n /* by its place, not its size: its page stays as the sizes change hands */} className="web-other" style={{ left: f.x, top: CAP_H, width: f.w, height: f.h, transform: `scale(${f.k})` }}>
          <Other url={url} first={first} again={again} />
          <button type="button" className="web-other-pick" aria-label={`Use ${f.name}`} onClick={() => onMain(i)} />
        </div>
      ))}
    </>
  )
}

function Other({ url, first, again }: { url: string; first: string; again: number }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<WebviewTag | null>(null)
  const want = useRef(url)
  want.current = url
  const ready = useRef(false)
  const go = () => {
    const v = view.current
    if (v && ready.current && v.getURL() !== want.current) void v.loadURL(want.current).catch(() => undefined) // its own failure shows in it, and the main one says why
  }
  useEffect(() => {
    if (!bridge || !host.current) return
    const v = document.createElement('webview') as WebviewTag
    v.setAttribute('src', /^http:\/\/((?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(want.current) ? want.current : first)
    v.setAttribute('partition', 'persist:preview')
    v.className = 'web-view'
    v.addEventListener('dom-ready', () => {
      if (ready.current) return
      ready.current = true
      v.setAudioMuted(true) // the sound once, the main one's
      go()
    })
    host.current.appendChild(v)
    view.current = v
    return () => {
      v.remove()
      view.current = null
      ready.current = false
    }
  }, [])
  useEffect(go, [url])
  const was = useRef(again)
  useEffect(() => {
    if (was.current !== again && ready.current) view.current?.reload()
    was.current = again
  }, [again])
  return <div className="web-host" ref={host}>{!bridge && <iframe key={again} className="web-view" src={url} title="Preview" />}</div>
}
