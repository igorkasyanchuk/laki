// X18: a bot's HTML page (one of its artifacts) live in the app: the daemon's GET /bot-page/<key>/<bot>/<path> (botWork.ts
// botPage gives its address to the window alone), in a frame with sandbox="allow-scripts" only (an opaque origin: no
// cookies, no storage, no token of the app's) and a CSP that lets nothing out. No postMessage bridge: the app sends the
// page nothing and listens to nothing from it. In a bot's chat a line that is only its path is a card; its frame is made
// by itself while the card is in sight, a few at most (U128: AutoPages.tsx, pageAuto.ts), so one in an old message or a
// wake-up's runs only as you look at it, with what's above to hold it. On a phone, or with reduced data, at its Run
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { api, bridge, daemonBase } from './api'
import { AutoPages, autoPages, useAutoPage } from './AutoPages'
import { hexOf } from './color'
import { pageQuery } from '../../shared/pageTheme'
import { type PageRun, type RunAsk, RUNS, runInstead, runOrAsk, stopPick, themeStale } from './pageRuns'
import { Modal } from './panels'
import { popoverCollapse, popoverExpand } from './spring'
import { Icon, IconButton, useEscape } from './ui'
import './popBig.css'

export type PageInfo = { src: string; name: string; path: string; size: number; web: boolean }
const PAGE = /\.html?$/i
export const isPage = (ref: string) => PAGE.test(ref.replace(/[?#].*$/, ''))

// the page's address with the daemon's (the window's port)
export const pageInfo = (bot: string, path: string) => Promise.all([api.call<PageInfo>('botPage', { id: bot, path }), daemonBase()]).then(([p, base]) => ({ ...p, src: base + p.src }))
// a page and its Reload: read again (its size, whether it asks for the web now), its frame made anew (rev is its key; the
// daemon sends it no-store). One that fails (the file gone) still makes the frame anew, which says so
function useReload(bot: string, at: PageInfo | null | undefined) {
  const [now, setNow] = useState<{ at: PageInfo; info: PageInfo }>()
  const [rev, setRev] = useState(0)
  const info = at && now?.at === at ? now.info : at // its own: not the one read for another path
  const reload = () => void (at && pageInfo(bot, at.path).then(p => setNow({ at, info: p }), () => undefined).then(() => setRev(n => n + 1)))
  return { info, rev, reload }
}
// undefined: being read; null: not a page of this bot's
function usePage(bot: string, path: string) {
  const [info, setInfo] = useState<PageInfo | null>()
  useEffect(() => {
    let live = true
    setInfo(undefined)
    void pageInfo(bot, path).then(
      p => live && setInfo(p),
      () => live && setInfo(null), // a link elsewhere, a file gone: the line as text
    )
    return () => void (live = false)
  }, [bot, path])
  return info
}
// V26: the theme's colors as hex, for the page's address (shared/pageTheme.ts): as the frame is made, so a theme picked
// meanwhile shows at its Reload, never by reloading a page in use
function colorsNow() {
  const cs = getComputedStyle(document.documentElement)
  const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  if (!x) return ''
  const bg = cs.getPropertyValue('--bg').trim()
  const c = (k: string) => hexOf(x, bg, cs.getPropertyValue(k).trim())
  return pageQuery({ bg: c('--bg'), panel: c('--panel'), fg: c('--fg'), muted: c('--muted'), accent: c('--accent'), border: c('--line'), scheme: cs.colorScheme.includes('dark') ? 'dark' : 'light' })
}
// U69: the window's theme as a page gets it, read again (a little after) as the root's theme attributes change; on: only
// while a frame runs
function useThemeNow(on = true) {
  const [now, setNow] = useState<string>()
  useEffect(() => {
    if (!on) return
    setNow(colorsNow())
    let t: ReturnType<typeof setTimeout> | undefined
    const o = new MutationObserver(() => (clearTimeout(t), (t = setTimeout(() => setNow(colorsNow()), 300)))) // a look's own CSS loads after its attribute
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-look', 'data-theme'] })
    return () => (o.disconnect(), clearTimeout(t))
  }, [on])
  return now
}
const Stale = ({ on, reload }: { on: boolean; reload: () => void }) =>
  on ? (
    <button type="button" className="small bot-page-stale" onClick={reload} title="The app's theme changed since this page started: Reload shows it">
      Theme changed · Reload
    </button>
  ) : null
function Frame({ info, className = '', onTheme }: { info: PageInfo; className?: string; onTheme?: (t: string) => void }) {
  const [theme] = useState(colorsNow)
  useEffect(() => onTheme?.(theme), [theme])
  return <iframe className={`bot-page-frame ${className}`} title={info.name} src={info.src + theme} sandbox="allow-scripts" referrerPolicy="no-referrer" />
}
const Web = ({ info }: { info: PageInfo }) => (info.web ? <p className="warn small bot-page-web">This page asked for the web; pages here run offline</p> : null)

// a page from its Artifacts tab, over the whole window: U69: the shared Modal (aria-modal, the top layer, the window
// under it inert; Esc and the focus it came from back as it closes), the keyboard on its Close
export function BotPageModal({ bot, info: at, onClose }: { bot: string; info: PageInfo; onClose: () => void }) {
  const { info, rev, reload } = useReload(bot, at)
  const [made, setMade] = useState<string>()
  const now = useThemeNow()
  return (
    <Modal title={at.name} onClose={onClose} chromeless className="bot-page-modal">
      <div className="bot-page-bar">
        <span className="eyebrow">{at.name}</span>
        <span className="hint">no requests out · Esc closes</span>
        <span className="grow" />
        <Stale on={themeStale(made, now)} reload={reload} />
        <IconButton icon="refresh" title="Reload the page" onClick={reload} />
        <IconButton icon="x" title="Close (Esc)" onClick={onClose} autoFocus />
      </div>
      <Web info={info!} />
      <Frame key={rev} info={info!} className="big" onTheme={setMade} />
    </Modal>
  )
}

// at most RUNS frames live in a thread (pageRuns.ts): a third Run asks which of the two to stop (R77); a phone's: with a
// mouse they run by themselves (AutoPages)
type RunsCtx = { on: PageRun[]; run: (r: PageRun) => PageRun[] | undefined; instead: (stop: string, r: PageRun) => void; stop: (k: string) => void }
const Runs = createContext<RunsCtx | undefined>(undefined)
export function PageRuns({ children }: { children: React.ReactNode }) {
  const [on, setOn] = useState<PageRun[]>([])
  const run = (r: PageRun) => (x => ('ask' in x ? x.ask : void setOn(x.on)))(runOrAsk(on, r))
  const instead = (stop: string, r: PageRun) => setOn(o => runInstead(o, stop, r))
  const stop = (k: string) => setOn(o => o.filter(x => x.k !== k))
  return <Runs.Provider value={{ on, run, instead, stop }}><AutoPages>{children}</AutoPages></Runs.Provider>
}

const folder = (p: string) => p.replace(/\/[^/]*$/, '')
// Esc only while it's over the window: each useEscape takes the key from everything else
const OnEscape = ({ run }: { run: () => void }) => (useEscape(run), null)
// Run: its frame in the chat, as tall as you drag it. Open: the same card over the window, its frame never made anew (a
// moved iframe loads again), so what you did in the page stays; the top layer (a popover) gets it past the Bots page's
// own stacking and scroll
export function PageCard({ bot, path, fallback }: { bot: string; path: string; fallback: React.ReactNode }) {
  const { info, rev, reload } = useReload(bot, usePage(bot, path))
  const runs = useContext(Runs)
  const k = useId()
  const card = useRef<HTMLDivElement>(null)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const setCard = useCallback((x: HTMLDivElement | null) => ((card.current = x), setEl(x)), [])
  const [auto] = useState(autoPages)
  const own = useAutoPage(el, auto)
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState<RunAsk>() // R77: the running ones, one to stop for this; U77: and whether Open asked
  const on = auto ? own.live : !!runs?.on.some(x => x.k === k)
  const [made, setMade] = useState<string>() // U69: its frame's theme, and the window's now
  const themeNow = useThemeNow(on)
  const me = { k, name: info?.name ?? path }
  const run = (open = false) => auto ? (own.run(), open && setOpen(true)) : (x => (x ? setAsk({ list: x, open }) : (setAsk(undefined), open && setOpen(true))))(runs?.run(me))
  const big = on && open
  const was = useRef<DOMRect>(undefined) // V36: where it was as Open was pressed: it grows from there, and back
  useLayoutEffect(() => {
    if (!big || !card.current) return
    popoverExpand(card.current, was.current)
    card.current.focus() // Esc is the window's, not a page's that had the keys
  }, [big])
  const close = () => popoverCollapse(card.current, () => flushSync(() => setOpen(false)))
  if (!info) return <>{fallback}</>
  return (
    <div ref={setCard} className={`bot-page-card pop-big ${big ? 'big' : ''}`} popover={big ? 'manual' : undefined} role={big ? 'dialog' : undefined} aria-label={big ? info.name : undefined} tabIndex={-1}>
      {big && <OnEscape run={close} />}
      <div className="bot-page-head">
        <Icon name="globe" size={13} />
        <b>{info.name}</b>
        <span className="muted small">{big ? 'no requests out · Esc goes back to the chat' : 'page · no network'}</span>
        <span className="grow" />
        <Stale on={on && themeStale(made, themeNow)} reload={reload} />
        {on && <IconButton icon="refresh" title="Reload the page" onClick={reload} />}
        {on && !big && <IconButton icon="stop" title="Stop the page" onClick={() => (auto ? own.stop() : runs?.stop(k))} />}
        {!big && (
          <button type="button" className="small" onClick={() => ((was.current = card.current?.getBoundingClientRect()), on && !auto ? setOpen(true) : run(true))}>
            Open
          </button>
        )}
        {bridge?.openPath && <IconButton icon="folder" title="Show in Finder" onClick={() => void bridge!.openPath!(folder(info.path))} />}
        {big && <IconButton icon="x" title="Back to the chat (Esc)" onClick={close} />}
      </div>
      <Web info={info} />
      {on ? (
        <div className="bot-page-box">
          <Frame key={rev} info={info} onTheme={setMade} />
        </div>
      ) : ask ? (
        <div className="bot-page-run bot-page-ask" role="group" aria-label={`Stop a page to run ${info.name}`}>
          <span>{RUNS} pages run already: stop one to run this</span>
          <div className="row">
            {ask.list.map((x, i) => (
              <button type="button" className="small" key={x.k} autoFocus={i === 0} onClick={() => (runs?.instead(x.k, me), stopPick(ask, x).open && setOpen(true), setAsk(undefined))}>
                {stopPick(ask, x).label}
              </button>
            ))}
            <button type="button" className="small link" onClick={() => setAsk(undefined)}>
              Cancel
            </button>
          </div>
        </div>
      ) : auto && !own.stopped ? (
        <div className="bot-page-run waits" aria-hidden />
      ) : (
        <button type="button" className="bot-page-run" onClick={() => (setOpen(false), run())} aria-label={`Run ${info.name}`}>
          <Icon name="run" size={14} /> Run
        </button>
      )}
    </div>
  )
}
