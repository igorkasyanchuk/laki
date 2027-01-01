// F283: Glance (Labs, settings.glance; the rail's Glance, ⌘K, laki://glance; App's dialog 'glance'): the cards bots and
// agents keep (daemon/glance.ts), by project, the project with the newest card first, pinned ones on top. A card shows its
// start; its title opens the whole card and takes off its new mark. The steps tick from either. A card's words are untrusted:
// Markdown and laki-ui as in chats (nothing loads, no scripts), a link's site beside its words. at: the view's, when the
// cards last changed: read again then. Loaded only as it opens
import { useEffect, useRef, useState } from 'react'
import type { Call } from '../../shared/api'
import type { GlanceCard } from '../../shared/types'
import { openExternal } from './api'
import { ago } from './Info'
import { Markdown, UiBlocks } from './MarkdownView'
import { UiBlock } from './UiBlock'
import { Ghosts, Icon, Page } from './ui'
import './glance.css'

const drawUi = (json: string) => <UiBlock json={json} />
const site = (url: string) => (url.startsWith('laki:') ? 'in Laki' : new URL(url).host)
const isNew = (c: GlanceCard) => !c.seen || c.seen < c.at
type Mark = { tick?: { text: string; on: boolean }; pin?: boolean; seen?: true; back?: true }
type Group = { id: string; name: string; cards: GlanceCard[] }

function Card({ c, open, onOpen, mark, remove }: { c: GlanceCard; open: boolean; onOpen: () => void; mark: (m: Mark) => void; remove: () => void }) {
  const done = c.checks?.filter(k => k.on).length ?? 0
  return (
    <article className={`gl-card${open ? ' open' : ''}`}>
      <header>
        {isNew(c) && <span className="gl-new">new</span>}
        <button type="button" className="link gl-title" aria-expanded={open} onClick={onOpen}>{c.title}</button>
        <button type="button" className={`icon${c.pin ? ' on' : ''}`} aria-pressed={!!c.pin} aria-label={c.pin ? 'Unpin' : 'Pin'} data-tip={c.pin ? 'Unpin' : 'Pin to the top'} onClick={() => mark({ pin: !c.pin })}><Icon name="pin" size={13} /></button>
        <button type="button" className="icon" aria-label={`Remove ${c.title}`} data-tip="Remove" onClick={remove}><Icon name="x" size={13} /></button>
      </header>
      {c.md && (open ? <UiBlocks.Provider value={drawUi}><Markdown src={c.md} /></UiBlocks.Provider> : <div className="gl-start"><Markdown src={c.md.slice(0, 1500)} /></div>)}
      {open && c.ui && <UiBlock json={c.ui} />}
      {!!c.checks?.length && (
        <div className="gl-checks">
          {(open ? c.checks : c.checks.slice(0, 5)).map(k => (
            <label key={k.text} className={k.on ? 'done' : undefined}>
              <input type="checkbox" checked={!!k.on} onChange={e => mark({ tick: { text: k.text, on: e.target.checked } })} />
              <span>{k.text}</span>
            </label>
          ))}
        </div>
      )}
      {open && c.links?.map(l => (
        <button key={l.url} type="button" className="link gl-link" data-tip={l.url} onClick={() => openExternal(l.url)}>
          <Icon name="externalLink" size={12} /> {l.label ?? l.url} <span className="muted">{site(l.url)}</span>
        </button>
      ))}
      <footer className="muted small">
        {c.byName} · {ago(c.at)}
        {!!c.checks?.length && ` · ${done} of ${c.checks.length} ticked`}
        {!open && c.ui && ' · a chart or table inside'}
      </footer>
    </article>
  )
}

export function GlancePage({ api, at, projects, undo, onClose }: { api: { call: Call }; at: number; projects: { id: string; name: string }[]; undo: (text: string, back: () => void) => void; onClose: () => void }) {
  const [cards, setCards] = useState<GlanceCard[]>()
  const [err, setErr] = useState('')
  const [open, setOpen] = useState('')
  const asked = useRef(0) // the newest read: an older one's answer that comes late is dropped
  useEffect(() => {
    const n = ++asked.current
    api.call('glanceList').then(r => n === asked.current && (setCards(r.cards), setErr('')), (e: Error) => n === asked.current && setErr(e.message))
  }, [at])
  const failed = (e: Error) => setErr(e.message)
  const mark = (c: GlanceCard, m: Mark) => void api.call('glanceMark', { id: c.id, ...m }).catch(failed)
  const flip = (c: GlanceCard) => (setOpen(o => (o === c.id ? '' : c.id)), isNew(c) && mark(c, { seen: true }))
  const remove = (c: GlanceCard) => void api.call('glanceRemove', { id: c.id }).then(() => undo(`Removed ${c.title}`, () => mark(c, { back: true })), failed)
  const groups: Group[] = []
  for (const c of cards ?? []) {
    const p = projects.find(x => x.id === c.project)
    const g = groups.find(x => x.id === (p?.id ?? ''))
    g ? g.cards.push(c) : groups.push({ id: p?.id ?? '', name: p?.name ?? 'No project', cards: [c] })
  }
  const fresh = cards?.filter(isNew).length ?? 0
  return (
    <Page title="Glance" onClose={onClose} tools={fresh > 0 && <span className="muted small">{fresh} new</span>}>
      <div className="glance">
        {err && <p className="warn small">{err}</p>}
        {!cards ? !err && <Ghosts loading={3} /> : !cards.length ? (
          <div className="note-empty">
            <Icon name="grid" size={28} />
            <b>No cards yet</b>
            <p className="muted small">Bots and agents keep cards here: what is new, where long work stands. Ask one: “Keep a Glance card for this release”.</p>
          </div>
        ) : groups.map(g => (
          <section key={g.id}>
            <h3>{g.name}</h3>
            <div className="gl-grid">
              {[...g.cards.filter(c => c.pin), ...g.cards.filter(c => !c.pin)].map(c => <Card key={c.id} c={c} open={open === c.id} onOpen={() => flip(c)} mark={m => mark(c, m)} remove={() => remove(c)} />)}
            </div>
          </section>
        ))}
      </div>
    </Page>
  )
}
