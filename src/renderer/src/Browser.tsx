// A Browsers workspace's page, in the main area instead of terminals: any website in a <webview> of its own session
// (main's persist:browser: sign-ins kept between runs, few permissions, a popup opens here), with back, forward,
// reload and an address bar (text.ts browserUrl: a site, or a search). The page it's on and its title go to the
// workspace (onPage: wsSet's browser and name), so the sidebar names it and a restart opens it again. A right click
// is main's pageMenu (link, image, text, back, forward, reload, Inspect Element); the code button opens DevTools.
// While the page has the focus it gets the ⌘ keys but Laki's for getting around, ⌘W and ⌘T (main's before-input-event
// sends them as browser-key: App's keys, as if typed there; shared/keys.ts guestKey). The camera: what's
// in sight or the whole page (main's page-shot), copied or saved in Downloads.
import type { WebviewTag } from 'electron'
import { navTry } from './pageNav'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { bridge } from './api'
import { loadSays } from '../../shared/cert'
import { pinchWebview } from './pinch'
import './pinch.css'
import { browserUrl, untilSay } from './text'
import type { DevServer } from './text'
import { Icon, IconButton, useMenu } from './ui'

const shown = (u: string) => (u === 'about:blank' ? '' : u)
const SignIns = lazy(() => import('./SignIns').then(m => ({ default: m.SignIns }))) // #2: loaded as it opens

// #9: a new, empty page lists the dev servers running in your workspaces (text.ts devServers); a click opens one here
function DevServers({ list, go }: { list: DevServer[]; go: (port: number) => void }) {
  const groups = [...new Set(list.map(x => x.project))].sort((a, b) => a.localeCompare(b))
  return (
    <div className="web-servers">
      <h3>Running dev servers</h3>
      {groups.map(g => (
        <section key={g}>
          <div className="muted small">{g}</div>
          {list.filter(x => x.project === g).map(x => (
            <button key={`${x.ws}:${x.port}`} type="button" className="web-server" data-tip={`Open http://localhost:${x.port} here`} onClick={() => go(x.port)}>
              <span className="mono">localhost:{x.port}</span>
              {x.name && <span className="port-name">{x.name}</span>}
              <span className="muted small">{x.wsName}{x.proc ? ` · ${x.proc}` : ''}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  )
}

// Lend to agent: this tab (your sign-ins in it) driven by one workspace's laki browser (main's browser-lend), a row while
// it is, Take back; agents: the workspaces with an agent, to: the one it's lent to (the view's lends)
type LendTo = { browser: string; to?: { ws: string; label: string; until?: 'turn' | 'none' | number }; agents: { ws: string; label: string }[] }
// S61: how long a lend lasts, the menu's and the row's words
const FOR = [['turn', 'For its turn'], ['time', 'For 30 minutes'], ['none', 'Until I take it back']] as const
export function BrowserPane({ url, hidden, onPage, onOpen, onShot, onGuest, servers, lend, onErr }: { lend?: LendTo; onErr?: (m: string) => void; servers?: DevServer[]; onGuest?: (id: number | null) => void; url: string; hidden: boolean; onPage: (url: string, title: string) => void; onOpen: (url: string) => void; onShot?: (r: { path?: string; error?: string }) => void }) {
  const [addr, setAddr] = useState(shown(url))
  const [blank, setBlank] = useState(!shown(url)) // nothing loaded yet: the dev servers instead
  const [menu, openMenu] = useMenu()
  const [signIns, setSignIns] = useState(false)
  const shot = (whole: boolean, save: boolean) => {
    const id = on(v => v.getWebContentsId()) as number | undefined
    if (!id || !bridge?.pageShot) return onShot?.({ error: 'Nothing loaded yet' })
    bridge.pageShot(id, whole, save).then(path => onShot?.({ path: path || undefined }), e => onShot?.({ error: String((e as Error).message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') }))
  }
  const [err, setErr] = useState('')
  const [gone, setGone] = useState<'crash' | 'memory'>() // R377: its process ended under it: the card, not a blank page
  const last = useRef(url) // the address it was on
  const [google, setGoogle] = useState(false) // Google turned down its sign-in here: main opened it in your browser
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<WebviewTag | null>(null) // the webview element
  const input = useRef<HTMLInputElement>(null)
  const page = useRef(onPage)
  page.current = onPage
  const guest = useRef(onGuest)
  guest.current = onGuest
  // its methods throw until it's attached and ready
  const on = <T,>(f: (v: WebviewTag) => T): T | undefined => {
    try {
      return view.current ? f(view.current) : undefined
    } catch {}
  }
  useEffect(() => {
    if (!bridge || !host.current) return
    const v = document.createElement('webview') as WebviewTag
    v.setAttribute('src', url || 'about:blank')
    v.setAttribute('partition', 'persist:browser')
    v.setAttribute('allowpopups', '') // main opens a popup's page here
    v.className = 'web-view'
    pinchWebview(v)
    let title = ''
    const at = (e: { url: string }) => {
      setGone(undefined), (last.current = e.url)
      setErr('')
      setGoogle(/^https:\/\/accounts\.google\.com\/(v\d\/)?signin\/rejected/.test(e.url))
      setAddr(shown(e.url))
      if (/^https?:\/\//.test(e.url)) setBlank(false), page.current(e.url, title)
    }
    v.addEventListener('dom-ready', () => on(x => guest.current?.(x.getWebContentsId()))) // the memory budget's handle on it
    v.addEventListener('did-navigate', e => ((title = ''), at(e))) // a new page: its title comes after (page-title-updated)
    v.addEventListener('did-navigate-in-page', e => e.isMainFrame && at(e))
    v.addEventListener('page-title-updated', e => {
      title = e.title
      const u = on(x => x.getURL()) as string | undefined
      if (u && /^https?:\/\//.test(u)) page.current(u, title)
    })
    v.addEventListener('did-fail-load', e => e.isMainFrame && e.errorCode !== -3 && setErr(loadSays(e.errorDescription) || 'It didn’t load'))
    v.addEventListener('render-process-gone', e => e.details.reason !== 'clean-exit' && setGone(/oom|memory/.test(e.details.reason) ? 'memory' : 'crash')) // closed or unloaded: the tag goes first, so nothing is heard
    host.current.appendChild(v)
    view.current = v
    if (!url || url === 'about:blank') setTimeout(() => input.current?.focus(), 50) // a new one: type where to
    return () => {
      v.remove()
      view.current = null
      guest.current?.(null)
    }
  }, [])
  const load = (u: string) => {
    setErr(''), setGone(undefined)
    setBlank(false)
    if (on(v => navTry(v, () => v.loadURL(u).catch(() => {}))) === undefined) view.current?.setAttribute('src', u) // a failure comes as did-fail-load
  }
  const go = () => (u => u && load(u))(browserUrl(addr))
  const list = blank ? (servers ?? []) : []
  return (
    <div className={`browser-pane ${hidden ? 'hidden' : ''}`}>
      <div className="sp-tools web-tools">
        <IconButton icon="back" title="Back" onClick={() => on(v => navTry(v, () => v.goBack()))} />
        <IconButton icon="forward" title="Forward" onClick={() => on(v => navTry(v, () => v.goForward()))} />
        <IconButton icon="refresh" title="Reload" onClick={() => (gone ? load(last.current) : (setErr(''), on(v => navTry(v, () => v.reload()))))} />
        <input ref={input} value={addr} spellCheck={false} placeholder="Search, or type an address" onChange={e => setAddr(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} onFocus={e => e.target.select()} />
        <IconButton icon="link" title="Open in your browser" onClick={() => addr && onOpen(browserUrl(addr))} />
        {bridge?.pageShot && (
          <IconButton
            icon="camera"
            title="Screenshot: what's in sight, or the whole page"
            onClick={e =>
              openMenu(e, [
                { head: 'What’s in sight' },
                { label: 'Copy', icon: 'copy', key: 'c', run: () => shot(false, false) },
                { label: 'Save to Downloads', icon: 'download', key: 's', run: () => shot(false, true) },
                null,
                { head: 'The whole page' },
                { label: 'Copy', icon: 'copy', key: 'w', run: () => shot(true, false) },
                { label: 'Save to Downloads', icon: 'download', key: 'd', run: () => shot(true, true) },
              ])
            }
          />
        )}
        {bridge && <IconButton icon="code" title="Developer tools (or right click › Inspect Element)" onClick={() => on(v => (v.isDevToolsOpened() ? v.closeDevTools() : v.openDevTools()))} />}
        {bridge?.browserLend && lend && (
          <button type="button" className={`small ${lend.to ? 'on' : ''}`} aria-haspopup="menu" data-tip="Hand this tab, signed in as you, to one agent: its laki browser drives it until you take it back" onClick={e =>
            openMenu(e, lend.agents.length ? [{ head: 'Lend this tab to' }, ...lend.agents.map(a => ({ label: a.label, icon: 'agent' as const, ...(lend.to?.ws === a.ws && { hint: '✓' }), items: FOR.map(([until, label]) => ({ label, run: () => (id => (id ? void bridge!.browserLend!(a.ws, id, lend.browser, until).then(ok => ok || onErr?.("It can't be lent: a website's page only"), (e: Error) => onErr?.(e.message)) : onErr?.('Nothing loaded yet')))(on(v => v.getWebContentsId()) as number | undefined) })) }))] : [{ head: 'No agent to lend it to: start one in a workspace' }])
          }>
            {lend.to ? 'Lent' : 'Lend to agent'} ▾
          </button>
        )}
        {bridge?.cookieImport && <IconButton icon="more" title="More" onClick={e => openMenu(e, [{ label: 'Import sign-ins from your browser…', icon: 'download', key: 'i', run: () => setSignIns(true) }])} />}
      </div>
      {menu}
      {lend?.to && (
        <div className="web-lent small" role="status">
          <span className="grow">{lend.to.label} is using this tab {untilSay(lend.to.until)}</span>
          <button type="button" className="small" onClick={() => void bridge?.browserLend?.(lend.to!.ws, null, lend.browser).catch((e: Error) => onErr?.(e.message))}>Take back</button>
        </div>
      )}
      {signIns && <Suspense fallback={null}><SignIns onClose={() => setSignIns(false)} /></Suspense>}
      {err && <div className="warn small pad">{err}</div>}
      {google && <div className="warn small pad">Google won’t sign in inside Laki’s browser: it opened in your own browser instead.</div>}
      {!bridge && <div className="muted small pad">The browser runs in the app. <button className="small" onClick={() => addr && onOpen(browserUrl(addr))}>Open it in this browser</button></div>}
      {list.length > 0 && <DevServers list={list} go={port => (u => (setAddr(u), load(u)))(`http://localhost:${port}`)} />}
      {gone && (
        <div className="note-empty" role="alert">
          <Icon name="alertCircle" size={28} />
          <b>{gone === 'memory' ? 'This page ran out of memory' : 'This page crashed'}</b>
          <p className="muted small">What you typed on it may be gone.</p>
          <button type="button" onClick={() => load(last.current)}>Reload</button>
        </div>
      )}
      <div className={`web-body ${list.length || gone ? 'gone' : ''}`} data-lent={lend?.to ? '' : undefined} ref={host} />
    </div>
  )
}
