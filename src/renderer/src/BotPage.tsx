// X18: a bot's HTML page (one of its artifacts) live in the app: the daemon's GET /bot-page/<key>/<bot>/<path> (botWork.ts
// botPage gives its address to the window alone), in a frame with sandbox="allow-scripts" only (an opaque origin: no
// cookies, no storage, no token of the app's) and a CSP that lets nothing out. No postMessage bridge: the app sends the
// page nothing and listens to nothing from it. In a bot's chat a line that is only its path is a card; its frame is made
// at Run, never by itself (a page in an old message or one a wake-up brought runs nothing)
import { createContext, useContext, useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { api, bridge, daemonBase } from './api'
import { Icon, IconButton, useEscape } from './ui'

export type PageInfo = { src: string; name: string; path: string; size: number; web: boolean }
const PAGE = /\.html?$/i
export const isPage = (ref: string) => PAGE.test(ref.replace(/[?#].*$/, ''))

// the page's address with the daemon's (the window's port), or undefined: not a page of this bot's
export function usePage(bot: string, path: string | undefined) {
  const [info, setInfo] = useState<PageInfo | null>()
  useEffect(() => {
    let live = true
    setInfo(undefined)
    if (!path) return
    void Promise.all([api.call<PageInfo>('botPage', { id: bot, path }), daemonBase()]).then(
      ([p, base]) => live && setInfo({ ...p, src: base + p.src }),
      () => live && setInfo(null), // not its page (a link elsewhere, a file gone): the line as text
    )
    return () => void (live = false)
  }, [bot, path])
  return info
}

// in .app itself (Watch.tsx's way): from inside the Bots page its fixed box sat under the page's head and the rail, the
// bar with its × out of sight
export function BotPageModal({ info, onClose }: { info: PageInfo; onClose: () => void }) {
  useEscape(onClose)
  return createPortal(
    <div className="bot-page-modal" role="dialog" aria-label={info.name}>
      <div className="bot-page-bar">
        <span className="eyebrow">{info.name}</span>
        <span className="hint">no requests out · Esc closes</span>
        <span className="grow" />
        <IconButton icon="x" title="Close (Esc)" onClick={onClose} />
      </div>
      <iframe className="bot-page-frame big" title={info.name} src={info.src} sandbox="allow-scripts" referrerPolicy="no-referrer" />
    </div>,
    document.querySelector('.app') ?? document.body,
  )
}

// at most RUNS frames live in a thread: a third Run stops the oldest (back to its Run button).
// ponytail: by count, not by what each page costs (a heavy one counts as one)
const RUNS = 2
const Runs = createContext<{ on: string[]; run: (k: string) => void; stop: (k: string) => void } | undefined>(undefined)
export function PageRuns({ children }: { children: React.ReactNode }) {
  const [on, setOn] = useState<string[]>([])
  const run = (k: string) => setOn(o => [...o.filter(x => x !== k), k].slice(-RUNS))
  const stop = (k: string) => setOn(o => o.filter(x => x !== k))
  return <Runs.Provider value={{ on, run, stop }}>{children}</Runs.Provider>
}

const folder = (p: string) => p.replace(/\/[^/]*$/, '')
export function PageCard({ bot, path, fallback }: { bot: string; path: string; fallback: React.ReactNode }) {
  const info = usePage(bot, path)
  const runs = useContext(Runs)
  const k = useId()
  const [big, setBig] = useState(false)
  if (!info) return <>{fallback}</>
  const on = !!runs?.on.includes(k)
  return (
    <div className="bot-page-card">
      <div className="bot-page-head">
        <Icon name="globe" size={13} />
        <b>{info.name}</b>
        <span className="muted small">page · no network</span>
        <span className="grow" />
        {on && <IconButton icon="stop" title="Stop the page" onClick={() => runs?.stop(k)} />}
        <button type="button" className="small" onClick={() => setBig(true)}>
          Open
        </button>
        {bridge?.openPath && <IconButton icon="folder" title="Show in Finder" onClick={() => void bridge!.openPath!(folder(info.path))} />}
      </div>
      {info.web && <p className="warn small bot-page-web">This page asked for the web; pages here run offline</p>}
      {on ? (
        <iframe className="bot-page-frame" title={info.name} src={info.src} sandbox="allow-scripts" referrerPolicy="no-referrer" loading="lazy" />
      ) : (
        <button type="button" className="bot-page-run" onClick={() => runs?.run(k)} aria-label={`Run ${info.name}`}>
          <Icon name="run" size={14} /> Run
        </button>
      )}
      {big && <BotPageModal info={info} onClose={() => setBig(false)} />}
    </div>
  )
}
