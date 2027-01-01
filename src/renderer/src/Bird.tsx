// Bird view (settings.birdView, on unless false; the eye beside Help, ⌘K): every live session at once, grouped by
// workspace (tiles in masonry columns), each a card with its screen as it is now (the daemon's `screen`, polled while
// the page is open). A click opens that tab.
import { useEffect, useRef, useState } from 'react'
import { rowsOf, type TabView, type View } from '../../shared/types'
import { Glyph, rollup, rowGlyph } from './Glyph'
import { bgNow, wsShown } from './text'
import { boardKeep } from './boardFilter'
import { NoMatches, PageFilter } from './PageFilter'
import { usePageScroll } from './pageScroll'
import { pagePlaces, placeKeep } from './places'
import { colorVar, Icon, keep, load, Page, TAB_COLORS } from './ui'

export type BirdApi = {
  screen: (tab: string) => Promise<string>
  open: (ws: string, tab: string) => void
  needs: (t: TabView) => boolean // App's needsYou: the Dock count's rule
}

const SHOW = [
  ['all', 'All'],
  ['working', 'Working'],
  ['needs', 'Needs you'],
] as const
type Show = (typeof SHOW)[number][0]
const FILTER = 'laki.birdProject' // U159: the project picked
const LINES = 40
const EVERY = 2500 // ms between screens
// ponytail: one `screen` call per card every EVERY; batch them in one method if someone runs hundreds of tabs

export function BirdPage({ view, api, onClose }: { view: View; api: BirdApi; onClose: () => void }) {
  const [show, setShowNow] = useState<Show>(() => SHOW.find(([k]) => k === pagePlaces.get('bird')?.show)?.[0] ?? 'all') // U159: as you left it
  const setShow = (v: Show) => (setShowNow(v), placeKeep('bird', { show: v }))
  const [q, setQNow] = useState(() => pagePlaces.get('bird')?.q ?? '')
  const setQ = (v: string) => (setQNow(v), placeKeep('bird', { q: v }))
  const [pick, setPick] = useState(() => load<string>(FILTER, ''))
  const at = useRef<HTMLDivElement>(null)
  usePageScroll('bird', at)
  const [screens, setScreens] = useState<Record<string, string>>({})
  const browsers = new Set(view.projects.filter(p => p.kind === 'browsers').map(p => p.id)) // a page, no session
  const project = (id: string) => view.projects.find(p => p.id === id)?.name ?? ''
  const live = view.tabs.filter(t => t.status !== 'exited')
  const test = (s: Show, t: TabView) => (s === 'needs' ? api.needs(t) : s === 'working' ? t.status === 'running' || bgNow(t) : true) // a shell runs while a command does
  // each tile tinted by its group: the workspace's own color, else its sidebar group's, else one per project
  const tint = new Map<string, string>()
  view.projects.forEach((p, i) => {
    let sep: string | undefined
    for (const x of rowsOf(p, view.workspaces)) {
      if (!('path' in x)) sep = x.color
      else tint.set(x.id, [x.color, sep, TAB_COLORS[(6 + i * 3) % TAB_COLORS.length] /* blue first: red reads as an error */].find(c => c && c !== 'none')!)
    }
  })
  const all = view.projects
    .filter(p => !browsers.has(p.id))
    .flatMap(p => view.workspaces.filter(w => w.project === p.id && !w.archived)) // the sidebar's project order
    .map(w => ({ w, tabs: live.filter(t => t.workspace === w.id) }))
    .filter(g => g.tabs.length)
  // U159: its filter, the Board's: a project, and words in a workspace's name, branch, project or a session's name; the counts follow
  const projects = view.projects.filter(p => all.some(g => g.w.project === p.id))
  const fp = projects.some(p => p.id === pick) ? pick : ''
  const groups = all.map(g => ({ ...g, tabs: g.tabs.filter(t => boardKeep({ project: fp, q }, g.w, project(g.w.project), t.name)) })).filter(g => g.tabs.length)
  const shown = groups.map(g => ({ ...g, tabs: g.tabs.filter(t => test(show, t)) })).filter(g => g.tabs.length)
  const ids = shown.flatMap(g => g.tabs.map(t => t.id)).join(' ')

  useEffect(() => {
    if (!ids) return
    let gone = false
    const asked = new Set<string>() // a slow daemon: no second call for a tab before the first answers
    const read = () => {
      if (document.hidden) return
      for (const id of ids.split(' ')) {
        if (asked.has(id)) continue
        asked.add(id)
        api
          .screen(id)
          .then(
            s => !gone && setScreens(m => (m[id] === s ? m : { ...m, [id]: s })),
            () => {}, // a tab closed meanwhile
          )
          .finally(() => asked.delete(id))
      }
    }
    read()
    const t = setInterval(read, EVERY)
    document.addEventListener('visibilitychange', read) // back in sight: now, not at the next tick
    return () => ((gone = true), clearInterval(t), document.removeEventListener('visibilitychange', read))
  }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps

  const count = (s: Show) => groups.reduce((n, g) => n + g.tabs.filter(t => test(s, t)).length, 0)
  return (
    <Page
      title="Bird view"
      head={
        <>
          <b>Bird view</b>
        </>
      }
      onClose={onClose}
      wide
      tools={
        <>
        <PageFilter projects={projects} pick={fp} count={id => all.reduce((n, g) => n + (!id || g.w.project === id ? g.tabs.length : 0), 0)} onPick={id => (setPick(id), keep(FILTER, id))} q={q} onQ={setQ} />
        <div className="bird-show" role="tablist">
          {SHOW.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={show === k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>
              {label} <span className="muted">{count(k)}</span>
            </button>
          ))}
        </div>
        </>
      }
    >
      {q.trim() && !groups.length && all.length > 0 ? <NoMatches q={q} onClear={() => setQ('')} /> : !shown.length && <p className="muted bird-none">{all.length ? 'Nothing here right now.' : 'No live sessions.'}</p>}
      {/* masonry: each workspace a tile in columns, its cards stacked, a card as tall as its screen's text (up to a cap) */}
      <div className="bird" ref={at}>
        {shown.map(({ w, tabs }) => (
          <section key={w.id} className="bird-ws" style={colorVar(tint.get(w.id))}>
            <h3>
              <Glyph s={w.setup ? 'setup' : rowGlyph(tabs)} />
              <span className="bird-ws-name">{wsShown(w)}</span>
              <span className="muted">{project(w.project)}</span>
            </h3>
            <div className="bird-cards">
              {tabs.map(t => {
                const needs = api.needs(t)
                const why = needs ? (t.status === 'waiting' ? ' needs needs-wait' : ' needs needs-done') : '' // waiting: amber, pulsing; done unseen: green
                const text = (screens[t.id] ?? '').replace(/\s+$/, '')
                return (
                  <button key={t.id} type="button" className={`bird-card${why}${t.asleep ? ' asleep' : ''}`} onClick={() => api.open(w.id, t.id)} aria-label={`${t.name}, ${wsShown(w)}${needs ? ', needs you' : ''}`} data-tip={t.asleep ? 'Asleep: a click wakes it' : undefined}>
                    <div className="bird-card-head">
                      <Icon name={t.kind === 'agent' ? 'agent' : 'terminal'} size={14} />
                      <span className="bird-card-name">{t.name}</span>
                      <Glyph s={rollup([t])} /> {/* the sidebar's marks: waiting, done… (the card's border says it needs you) */}
                    </div>
                    <div className="bird-screen">
                      <pre>{text.split('\n').slice(-LINES).join('\n')}</pre>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </Page>
  )
}
