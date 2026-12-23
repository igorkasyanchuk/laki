// V32: the Preview's Compare sizes: the page at up to three sizes side by side (text.ts fitSizes), one scale for all.
// The Preview's own page is one of them, the main one (Pick, the screenshots, its history); the others are here, live, at
// the same address, and a click on one gives it the main one's place (the two change sizes, so neither loads again).
// Mounted only while it's on and in sight: no page is left running behind it
import { type RefObject, useEffect, useRef } from 'react'
import type { WebviewTag } from 'electron'
import { isDevUrl } from '../../shared/cert'
import { bridge } from './api'
import { pinchWebview } from './pinch'
import './pinch.css'
import type { Fitted } from './text'
import './compareFrames.css'

const CAP_H = 22 // a caption's height, over its frame (SidePanel.tsx' too)

// U52: every size in one picture, side by side from the top at one scale, each with its width over it
const GAP = 24
const LABEL = 40
async function compose(shots: { png: string; w: number; h: number }[]): Promise<string> {
  const pics = await Promise.all(shots.map(async s => {
    const img = new Image()
    img.src = `data:image/png;base64,${s.png}`
    await img.decode()
    return { ...s, img }
  }))
  const c = document.createElement('canvas')
  c.width = pics.reduce((n, p) => n + p.w + GAP, GAP)
  c.height = Math.max(...pics.map(p => p.h)) + LABEL + GAP
  const x = c.getContext('2d')!
  x.fillStyle = '#f1f2f4'
  x.fillRect(0, 0, c.width, c.height)
  x.font = '600 20px system-ui'
  x.textBaseline = 'middle'
  let at = GAP
  for (const p of pics) {
    x.fillStyle = '#24272e'
    x.fillText(`${p.w}`, at, LABEL / 2)
    x.drawImage(p.img, at, LABEL, p.w, p.h)
    x.strokeStyle = '#c9ccd3'
    x.strokeRect(at - 0.5, LABEL - 0.5, p.w + 1, p.h + 1)
    at += p.w + GAP
  }
  return c.toDataURL('image/png').split(',')[1]
}
export type ShotAll = (mainId: number) => Promise<string>

export default function CompareFrames({ fits, main, url, first, again, onMain, shotAll }: { shotAll: RefObject<ShotAll | undefined> /* every frame in one PNG: the toolbar's */; fits: Fitted[]; main: number; url: string; first: string /* the dev server's: main lets a page of this Mac attach alone, then it goes on */; again: number /* the toolbar's Reload */; onMain: (i: number) => void }) {
  const views = useRef<(WebviewTag | null)[]>([]) // the others', by their place
  useEffect(() => {
    shotAll.current = async mainId => {
      const ids = fits.map((_, i) => (i === main ? mainId : views.current[others.findIndex(x => x.i === i)]?.getWebContentsId()))
      return compose(await Promise.all(fits.map(async (f, i) => ({ w: f.w, h: f.h, png: await bridge!.capture!(ids[i]!) }))))
    }
    return () => void (shotAll.current = undefined)
  })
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
          <Other url={url} first={first} again={again} at={v => void (views.current[n] = v)} />
          <button type="button" className="web-other-pick" aria-label={`Use ${f.name}`} onClick={() => onMain(i)} />
        </div>
      ))}
    </>
  )
}

function Other({ url, first, again, at }: { url: string; first: string; again: number; at: (v: WebviewTag | null) => void }) {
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
    v.setAttribute('src', isDevUrl(want.current) ? want.current : first)
    v.setAttribute('partition', 'persist:preview')
    v.className = 'web-view'
    pinchWebview(v)
    v.addEventListener('dom-ready', () => {
      if (ready.current) return
      ready.current = true
      v.setAudioMuted(true) // the sound once, the main one's
      go()
    })
    host.current.appendChild(v)
    view.current = v
    at(v)
    return () => {
      v.remove()
      view.current = null
      at(null)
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
