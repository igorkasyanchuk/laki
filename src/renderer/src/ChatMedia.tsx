// V22: pictures, GIFs and short videos an answer of Laki AI or a bot points at (a paragraph of them alone: markdown.ts
// mediaRefs), drawn in its chat (Ai.tsx Message, through MarkdownView's ChatMedia). The daemon says what a chat may show
// (botWork.ts aiMedia: its roots, realpath'd, by extension, sizes); refused or gone: the paragraph as it was, the link.
// Thumbnails in a row (a click: MediaBig, ← → between them); a GIF plays (reduced motion: its first frame, Play); a
// video is a card that loads nothing before its Play. An SVG is only ever an <img>'s source
import { useEffect, useRef, useState } from 'react'
import { api, bridge } from './api'
import { Modal } from './panels'
import { said } from './text'
import { stepOf } from './mediaStep'
import { BigPic, closeTo, copyImage, Icon, openFrom, zoomOn } from './ui'
import './mediabig.css'

type Media = { kind: 'image' | 'video'; name: string; size: number; path: string; src?: string }
const sizeOf = (n: number) => (n < 1 << 20 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// some: the ones it may show, the rest left out (the pictures an answer names among its words: Ai.tsx); none: fallback
export function MediaRow({ chat, refs, fallback, some }: { chat: string; refs: string[]; fallback: React.ReactNode; some?: boolean }) {
  const [got, setGot] = useState<Media[] | null>()
  useEffect(() => {
    let on = true
    // the card's facts first; a picture's data next (a video's only on its Play)
    void Promise.allSettled(refs.map(path => api.call<Media>('aiMedia', { chat, path, load: /\.(png|jpe?g|webp|gif|svg)$/i.test(path) }))).then(rs => {
      const ok = rs.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []))
      if (on) setGot(ok.length && (some || ok.length === rs.length) ? ok : null) // ponytail: one refused, the paragraph as it was (its links)
    })
    return () => void (on = false)
  }, [chat, refs.join('\n'), some])
  const [big, setBig] = useState<number>()
  if (got === null) return <>{fallback}</>
  if (!got) return <div className="ai-media" aria-busy="true" />
  const pics = got.filter(m => m.kind === 'image' && m.src)
  return (
    <div className="ai-media">
      {got.map((m, i) =>
        m.kind === 'video' ? (
          <VideoCard key={i} chat={chat} m={m} />
        ) : (
          <Pic key={i} m={m} onOpen={el => openFrom(el, () => setBig(pics.indexOf(m)))} />
        ),
      )}
      {big !== undefined && <MediaBig items={pics.map(p => ({ src: p.src!, name: p.name, path: p.path }))} at={big} onClose={() => closeTo(() => setBig(undefined))} />}
    </div>
  )
}

function Pic({ m, onOpen }: { m: Media; onOpen: (el: HTMLElement) => void }) {
  const gif = /\.gif$/i.test(m.name)
  const [play, setPlay] = useState(!gif || !still())
  const frame = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (play || !frame.current) return
    const img = new Image()
    img.onload = () => ((c: HTMLCanvasElement) => (([c.width, c.height] = [img.naturalWidth, img.naturalHeight]), c.getContext('2d')?.drawImage(img, 0, 0)))(frame.current!)
    img.src = m.src!
  }, [play, m.src])
  if (!play)
    return (
      <span className="ai-media-pic">
        <canvas ref={frame} aria-label={m.name} />
        <button type="button" className="ai-media-play" onClick={() => setPlay(true)} aria-label={`Play ${m.name}`}>
          <Icon name="playCircle" size={14} /> Play
        </button>
      </span>
    )
  return (
    <button type="button" className="ai-media-pic" data-tip={`${m.name}: show it big`} onClick={e => onOpen(e.currentTarget)}>
      <img src={m.src} alt={m.name} />
    </button>
  )
}

function VideoCard({ chat, m }: { chat: string; m: Media }) {
  const [src, setSrc] = useState<string>()
  const [big, setBig] = useState(false)
  const load = () => said(api.call<Media>('aiMedia', { chat, path: m.path, load: true }).then(r => setSrc(r.src)), "Couldn't play it")
  return (
    <div className="ai-media-video">
      {src ? (
        <video src={src} controls playsInline preload="metadata" autoPlay />
      ) : (
        <button type="button" className="ai-media-start" onClick={() => void load()} aria-label={`Play ${m.name}`}>
          <Icon name="playCircle" size={18} />
        </button>
      )}
      <div className="ai-media-meta small">
        <span className="ai-media-name">{m.name}</span>
        <span className="muted">{sizeOf(m.size)}</span>
        {src && (
          <button type="button" className="link small" onClick={e => openFrom(e.currentTarget, () => setBig(true))}>
            Big
          </button>
        )}
      </div>
      {big && src && (
        <Modal title={m.name} onClose={() => closeTo(() => setBig(false))} wide loose>
          <video className="ai-media-big" src={src} controls playsInline autoPlay />
        </Modal>
      )}
    </div>
  )
}

// a picture big: ← → Home End and the strip under it, the others of its row (its message's, the Reader's chat's: el, where
// each is there, the one shown last flown back into), its name, Copy image, Show in Finder (one with a path)
export function MediaBig({ items, at, onClose }: { items: { src: string; name: string; path?: string; el?: HTMLElement }[]; at: number; onClose: () => void }) {
  const [i, setI] = useState(Math.max(0, at))
  const it = items[i] ?? items[0]
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || stepOf(0, items.length, e.key) === undefined) return
      e.preventDefault(), e.stopPropagation() // on the way down: an agent's question or the chat behind never hears it
      setI(n => stepOf(n, items.length, e.key)!)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [items.length])
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (it?.el) zoomOn(it.el)
    strip.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [i])
  if (!it) return null
  const copies = /^(data|blob):/.test(it.src) || (URL.canParse(it.src) && new URL(it.src).origin === location.origin) // a web picture in an answer comes from the daemon's /img, another origin: a canvas with it can't be read
  const copy = () => said((async () => { const img = new Image(); img.src = it.src; await img.decode(); await copyImage(img) })(), "Couldn't copy it")
  return (
    <Modal title={items.length > 1 ? `${it.name} · ${i + 1} of ${items.length}` : it.name} onClose={onClose} wide loose>
      <div className="art-big" data-zoom>
        <BigPic key={i} src={it.src} alt={it.name} />
      </div>
      {items.length > 1 && (
        <div className="big-strip" ref={strip} role="group" aria-label="Pictures">
          {items.map((x, n) => <button key={n} type="button" aria-label={`${x.name}, ${n + 1} of ${items.length}`} aria-current={n === i || undefined} onClick={() => setI(n)}><img src={x.src} alt="" loading="lazy" /></button>)}
        </div>
      )}
      <div className="buttons">
        {items.length > 1 && (
          <>
            <button onClick={() => setI(n => (n + items.length - 1) % items.length)} aria-label="Previous">←</button>
            <button onClick={() => setI(n => (n + 1) % items.length)} aria-label="Next">→</button>
          </>
        )}
        {copies && <button onClick={() => void copy()}>Copy image</button>}
        {it.path && bridge?.reveal && <button onClick={() => void bridge!.reveal!(it.path!)}>Show in Finder</button>}
        <button className="primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}
