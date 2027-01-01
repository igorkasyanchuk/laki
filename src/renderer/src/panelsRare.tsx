// panels.tsx' dialogs you open now and then (F271): the first look round, About, the videos and memes, Add project, the
// imports. A chunk of its own, loaded as one opens (Dialogs.tsx, Sidebar.tsx: lazyPart); what every window draws stays there
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { version } from '../../../package.json'
import { docUrl, AGENT_NAMES } from '../../shared/types'
import { still } from './motion'
import { bridge, fileOf, openExternal } from './api'
import icon from './icon.svg'
import { ago } from '../../shared/widget'
import { preview, THEMES } from './themes'
import { hc } from './text'
import { copyImage, Icon, IconButton, useMenu } from './ui'
import { Modal, STEPS, MORE_STEPS, CopyDiagnostics, type Step, type Meme, type OutsideChat } from './panels'

const SITE = 'https://laki.sh'

// the sidebar's video, to watch while you work: a YouTube embed with its own controls (main gives it a Referer: a
// file:// page has none, and YouTube refuses to play without one). Sandboxed: it can't take the window anywhere.
// Minimized: only its bar, the video playing on
export function Video({ src, min, onMin, onChange, onClose }: { src: string; min?: boolean; onMin: (min: boolean) => void; onChange: () => void; onClose: () => void }) {
  return (
    <div className="video">
      <div className="video-head">
        <Icon name="youtube" size={13} />
        <span className="muted small">YouTube</span>
        <span className="spacer" />
        <IconButton icon={min ? 'chevronUp' : 'chevron'} title={min ? 'Show the video' : 'Minimize: it plays on'} onClick={() => onMin(!min)} />
        <IconButton icon="pencil" title="Another video" onClick={onChange} />
        <IconButton icon="x" title="Close the video" onClick={onClose} />
      </div>
      <iframe
        hidden={min}
        src={src}
        title="YouTube video"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
      />
    </div>
  )
}

export function Onboarding({ done, onGo, onTick, onSkip, onOff, theme, onTheme, auto, onAuto, more = MORE_STEPS }: { auto?: boolean; onAuto?: (on: boolean) => void; more?: Step[]; done: Set<string>; onGo: (id: string) => void; onTick: (id: string) => void; onSkip: () => void; onOff: () => void; theme: string; onTheme: (id: string) => void }) {
  const n = STEPS.filter(x => done.has(x.id)).length
  const next = STEPS.find(x => !done.has(x.id))?.id // the one step in the accent: the rest wait their turn
  const [explore, setExplore] = useState(false)
  const step = (x: Step, main: boolean) => (
    <div key={x.id} className={`ob-step ${done.has(x.id) ? 'done' : ''}`}>
      <button className="ob-tick" aria-pressed={done.has(x.id)} disabled={done.has(x.id)} data-tip={done.has(x.id) ? 'Done' : 'Mark it done'} aria-label={`${x.title}: ${done.has(x.id) ? 'done' : 'mark it done'}`} onClick={() => onTick(x.id)}>
        {done.has(x.id) && <Icon name="check" size={12} />}
      </button>
      <div className="ob-what">
        <b>{x.title}</b>
        <span className="muted small">{x.hint}</span>
      </div>
      <button className={main && x.id === next ? 'primary' : ''} onClick={() => onGo(x.id)}>
        {x.go}
      </button>
    </div>
  )
  return (
    <Modal title="Get started with Laki" onClose={onSkip} wide>
      <div className="onboard">
        <div className="ob-bar" style={{ '--p': `${(n / STEPS.length) * 100}%` } as CSSProperties} />
        <p className="muted small">{n === STEPS.length ? 'The loop is yours: a task, its answers, its changes, shipped. Explore more below.' : `${n} of ${STEPS.length}: the loop, a task from start to shipped. A step ticks itself as you do it; click its circle to tick it yourself.`}</p>
        <div className="ob-steps">{STEPS.map(x => step(x, true))}</div>
        <button type="button" className="ob-more-head" aria-expanded={explore} onClick={() => setExplore(o => !o)}>
          <Icon name={explore ? 'chevron' : 'chevronRight'} size={12} /> Explore more <span className="muted small">{more.filter(x => done.has(x.id)).length} of {more.length}, not counted</span>
        </button>
        {explore && <div className="ob-steps ob-more">{more.map(x => step(x, false))}</div>}
        <ThemeRow theme={theme} onTheme={onTheme} auto={auto} onAuto={onAuto} />
        <div className="row">
          <button onClick={onOff}>Don't show again</button>
          <span className="grow" />
          <button className={next ? '' : 'primary'} onClick={onSkip}>
            {n === STEPS.length ? 'Close' : 'Skip for now'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// Get started's theme step: the real themes as cards in a row, dark or light; a click (or ← → in the row) paints Laki
// with it at once, ‹ › scroll a page
function ThemeRow({ theme, onTheme, auto, onAuto }: { theme: string; onTheme: (id: string) => void; auto?: boolean; onAuto?: (on: boolean) => void }) {
  const cur = THEMES.find(t => t.id === theme) ?? THEMES[0]
  const [light, setLight] = useState(!!cur.light)
  const list = THEMES.filter(t => !!t.light === light).sort((a, b) => +b.id.startsWith('laki') - +a.id.startsWith('laki')) // B2: Laki's own pair first
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    row.current?.querySelector<HTMLElement>('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [theme, light])
  const page = (d: number) => row.current?.scrollBy({ left: d * row.current.clientWidth * 0.8, behavior: still() ? 'auto' : 'smooth' })
  const step = (d: number) => (i => onTheme(list[Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i + d)))].id))(list.findIndex(t => t.id === theme))
  return (
    <div className="ob-step ob-theme">
      <div className="row ob-theme-head">
        <Icon name="palette" />
        <div className="ob-what">
          <b>Make it feel like home</b>
          <span className="muted small">A click paints Laki at once; Settings › Theme & type has them all, with fonts and glass</span>
        </div>
        <span className="seg">
          {onAuto && (
            <button className={auto ? 'on' : ''} aria-pressed={!!auto} data-tip="Light while macOS is light, dark while it's dark (Settings › Theme & type picks the two themes)" onClick={() => onAuto(!auto)}>
              Match the system
            </button>
          )}
          {([['Dark', false], ['Light', true]] as const).map(([w, l]) => (
            <button key={w} className={light === l ? 'on' : ''} aria-pressed={light === l} onClick={() => setLight(l)}>
              {w}
            </button>
          ))}
        </span>
        <IconButton icon="chevronLeft" title="Earlier themes" onClick={() => page(-1)} />
        <IconButton icon="chevronRight" title="More themes" onClick={() => page(1)} />
      </div>
      <div className="ob-themes" ref={row} role="listbox" aria-label="Themes" tabIndex={0} onKeyDown={e => (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && (e.preventDefault(), step(e.key === 'ArrowRight' ? 1 : -1))}>
        {list.map(t => {
          const [bg, panel, fg, accent, ...ansi] = preview(t)
          const on = t.id === theme
          return (
            <button key={t.id} role="option" aria-selected={on} tabIndex={-1} className={`theme ${on ? 'on' : ''}`} style={{ background: bg, color: fg }} onClick={() => onTheme(t.id)}>
              <span className="theme-bar" style={{ background: panel }}>
                <span style={{ background: accent }} />
                {on && (
                  <b className="theme-check" style={{ background: fg, color: bg }}>
                    <Icon name="check" size={10} />
                  </b>
                )}
              </span>
              <span className="theme-dots">
                {ansi.slice(0, 6).map((c, i) => (
                  <span key={i} style={{ background: c }} />
                ))}
              </span>
              <span className="theme-name">{t.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Fun({ load, onClose }: { load: () => Promise<Meme>; onClose: () => void }) {
  const [m, setM] = useState<Meme | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(true)
  const [copied, setCopied] = useState(false)
  const [menu, openMenu] = useMenu()
  const img = useRef<HTMLImageElement>(null)
  const next = () => {
    setBusy(true)
    setErr('')
    load()
      .then(setM, e => setErr((e as Error).message))
      .finally(() => setBusy(false))
  }
  useEffect(next, [])
  const copy = () =>
    void copyImage(img.current!).then(
      () => (setCopied(true), setTimeout(() => setCopied(false), 1500)),
      e => setErr((e as Error).message),
    )
  // saved where the browser saves (the app asks where), named after its title
  const download = () => {
    if (!m) return
    const a = document.createElement('a')
    a.href = m.image
    a.download = `${m.title.replace(/[^\w ,.'-]+/g, '').trim().slice(0, 60) || 'meme'}.${m.image.slice(11, m.image.indexOf(';')).replace('jpeg', 'jpg')}`
    a.click()
  }
  // → or N: the next one
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (busy || e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.key !== 'ArrowRight' && e.key.toLowerCase() !== 'n')) return
      e.preventDefault()
      next()
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [busy])
  return (
    <Modal title="A little break" onClose={onClose} wide>
      <div className="fun">
        {m && (
          <>
            <a className="fun-title" href={m.link} onClick={e => (e.preventDefault(), openExternal(m.link))} data-tip="Open it on Reddit">
              {m.title}
            </a>
            <img
              ref={img}
              src={m.image}
              alt={m.title}
              className={busy ? 'dim' : ''}
              onContextMenu={e =>
                openMenu(e, [
                  { label: 'Copy image', icon: 'copy', key: 'c', run: copy },
                  { label: 'Download image', icon: 'import', key: 'd', run: download },
                  { label: 'Open on Reddit', icon: 'link', key: 'o', run: () => openExternal(m.link) },
                  null,
                  { label: 'Next', icon: 'arrowRight', key: 'n', run: next },
                ])
              }
            />
          </>
        )}
        {!m && busy && <div className="muted pad">Finding one…</div>}
        {err && <div className="warn small">{err}</div>}
        <div className="buttons">
          <span className="muted small">{copied ? 'Copied' : [m?.by && `u/${m.by}`, `r/${m?.sub ?? 'memes'}`].filter(Boolean).join(' · ')}</span>
          <span className="spacer" />
          <button onClick={onClose}>Back to work</button>
          <button className="primary" onClick={next} disabled={busy} autoFocus data-tip="→ or N">
            {busy ? 'Loading…' : 'Next'} <Icon name="arrowRight" />
          </button>
        </div>
      </div>
      {menu}
    </Modal>
  )
}

// About (the app menu's, ⌘K): the version, when it was built and the website
declare const __BUILT__: string

 // electron.vite.config.ts' define
// the build's THIRD_PARTY_NOTICES.txt (electron.vite.config.ts' notices), beside the app's page: opened in TextEdit;
// from the dev server or a browser elsewhere, the summary on GitHub
const NOTICES = docUrl('THIRD_PARTY_LICENSES.md')

const TRUST = docUrl('docs/trust.md')

 // M3: what stays, every host, verify the build
const openNotices = () => {
  const path = fileOf(new URL('THIRD_PARTY_NOTICES.txt', location.href).href)
  if (path && bridge?.openPath) void bridge.openPath(path).then(r => r === 'missing' && openExternal(NOTICES))
  else openExternal(NOTICES)
}

export function About({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="About Laki" onClose={onClose}>
      <div className="about">
        <img src={icon} width={72} height={72} alt="" />
        <b className="about-name">Laki</b>
        <span className="muted small">Version {version}</span>
        {typeof __BUILT__ === 'string' /* dev:web's plain vite has none */ && <span className="muted small">Built {new Date(__BUILT__).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short', ...hc() })}</span>}
        <p>Coding agents side by side, each task in its own git worktree.</p>
        <a href={SITE} onClick={e => (e.preventDefault(), openExternal(SITE))}>
          {SITE.replace('https://', '')}
        </a>
        <a className="small" href={TRUST} onClick={e => (e.preventDefault(), openExternal(TRUST))}>
          No account, no telemetry: what Laki sends
        </a>
        <a className="small" href={NOTICES} onClick={e => (e.preventDefault(), openNotices())}>
          Open-source licenses
        </a>
        <CopyDiagnostics className="ghost sm" />
      </div>
    </Modal>
  )
}

// a folder's path here, or host:path over SSH (a ~/.ssh/config name or user@host)
export function AddProject({ onClose, onAdd }: { onClose: () => void; onAdd: (path: string) => Promise<void> }) {
  const [path, setPath] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Add project" onClose={onClose} sheet>
      <form
        className="form"
        onSubmit={e => {
          e.preventDefault()
          setBusy(true)
          onAdd(path.trim())
            .catch(() => {})
            .finally(() => setBusy(false))
        }}
      >
        <label>
          Folder
          <input value={path} autoFocus placeholder="/Users/you/code/app or devbox:~/code/app" onChange={e => setPath(e.target.value)} />
        </label>
        <div className="muted small">
          Over SSH: <code>host:path</code>, a host from ~/.ssh/config or user@host. Laki signs in with your SSH keys or agent; git, gh and the agents run there.
        </div>
        <div className="buttons">
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!path.trim() || busy}>
            {busy ? 'Connecting…' : 'Add'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// picks: selects under the field (a group's default template and agent), their values given with the text ('' none)
// a project's ⋯ › Import worktrees…: the worktrees made outside Laki (worktreeList), the ones ticked made workspaces
export function ImportWorktrees({ name, load, onClose, onImport }: { name: string; load: () => Promise<{ path: string; branch: string }[]>; onClose: () => void; onImport: (paths: string[]) => Promise<unknown> }) {
  const [list, setList] = useState<{ path: string; branch: string }[] | null>(null)
  useEffect(() => void load().then(setList, () => setList([])), [])
  const [on, setOn] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  return (
    <Modal title={`Import worktrees · ${name}`} onClose={onClose} sheet>
      <form
        className="form"
        onSubmit={e => {
          e.preventDefault()
          if (!on.length || busy) return
          setBusy(true)
          onImport(on).catch(() => setBusy(false))
        }}
      >
        <div className="muted small">Worktrees of this repo made outside Laki. Each one you tick becomes a workspace as it is (no setup script, nothing copied). Laki then treats it as its own: archiving or deleting it removes the folder.</div>
        {list === null ? (
          <div className="muted">Looking…</div>
        ) : !list.length ? (
          <div className="muted">None: every worktree of this repo is in Laki already.</div>
        ) : (
          <div className="wt-list">
            {list.map(x => (
              <label key={x.path} className="wt-row">
                <input type="checkbox" checked={on.includes(x.path)} onChange={e => setOn(o => (e.target.checked ? [...o, x.path] : o.filter(y => y !== x.path)))} />
                <b>{x.branch}</b>
                <span className="muted mono small">{x.path}</span>
              </label>
            ))}
          </div>
        )}
        <div className="buttons">
          {!!list?.length && (
            <button type="button" className="ghost" onClick={() => setOn(on.length === list.length ? [] : list.map(x => x.path))}>
              {on.length === list.length ? 'None' : 'All'}
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!on.length || busy}>
            {busy ? <span className="btn-spin" /> : null} Import{on.length > 1 ? ` ${on.length}` : ''}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ImportChats({ name, wsName, load, onClose, onImport }: { name: string; wsName: (id?: string) => string; load: () => Promise<OutsideChat[]>; onClose: () => void; onImport: (ids: string[]) => Promise<unknown> }) {
  const [list, setList] = useState<OutsideChat[] | null>(null)
  useEffect(() => void load().then(setList, () => setList([])), [])
  const [on, setOn] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  return (
    <Modal title={`Import chats · ${name}`} onClose={onClose} sheet>
      <form
        className="form"
        onSubmit={e => {
          e.preventDefault()
          if (!on.length || busy) return
          setBusy(true)
          onImport(on).catch(() => setBusy(false))
        }}
      >
        <div className="muted small">Claude Code and Codex chats in this project's folders that no tab of Laki has open: ones you ran in a plain terminal, or a closed tab's. Each one you tick opens as a tab that picks the chat up where it was: in the workspace it ran in, else the project's own folder.</div>
        {list === null ? (
          <div className="muted">Looking…</div>
        ) : !list.length ? (
          <div className="muted">None: no chat of this project's folders that isn't in Laki already.</div>
        ) : (
          <div className="wt-list">
            {list.map(x => (
              <label key={x.id} className="wt-row chat-row" title={x.title}>
                <input type="checkbox" checked={on.includes(x.id)} onChange={e => setOn(o => (e.target.checked ? [...o, x.id] : o.filter(y => y !== x.id)))} />
                <b>{AGENT_NAMES[x.agent as keyof typeof AGENT_NAMES] ?? x.agent}</b>
                <span className="cut">{x.title}</span>
                <span className="muted small">
                  {wsName(x.ws)} · {ago(x.at)}
                </span>
              </label>
            ))}
          </div>
        )}
        <div className="buttons">
          {!!list?.length && (
            <button type="button" className="ghost" onClick={() => setOn(on.length === list.length ? [] : list.map(x => x.id))}>
              {on.length === list.length ? 'None' : 'All'}
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!on.length || busy}>
            {busy ? <span className="btn-spin" /> : null} Import{on.length > 1 ? ` ${on.length}` : ''}
          </button>
        </div>
      </form>
    </Modal>
  )
}
