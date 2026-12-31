// Notes (settings.notes, on unless false; the rail's Notes, ⌘K; App's dialog { note: id ('': the first) }): your own notes,
// one list for every project (daemon/notes.ts). The list on the left: search (every word, its title or text), a color to
// show only those, pinned first, then the newest edit, each its title, a preview of its text and when; a right click pins,
// colors or deletes one. The open one on the right: its title, color, pin, and the editor (SpecEditor: BlockNote, as
// specs have it: headings, lists, checklists, tables, code, images, diagrams), saved 600 ms after a change and as it
// closes. Loaded only as it opens (App's lazy import), BlockNote with it. App.tsx passes a NotesApi.
// R32: another's change (Laki AI's or a bot's laki_notes: a notes event) reads the list again, and the open note's loads
// at once when nothing of yours waits; otherwise TodoList.tsx' StaleBar asks (Reload latest, Keep my edits). Its text
// and title saves say the note's at they were made on (expectedAt): one made on an older note is refused, the bar asks
import type { Call } from '../../shared/api'
import { useEffect, useRef, useState } from 'react'
import type { Msg } from './api'
import { ago } from './Info'
import { SpecEditor } from './SpecEditor'
import { isStale, StaleBar } from './TodoList'
import { keyTip, Ghosts, ask, colorVar, Edge, Icon, IconButton, keep, load as stored, type MenuItem, Page, TAB_COLORS, useMenu, usePageSide, ScrollEdge } from './ui'

const SIDE_W = 'laki.notesW' // the list's width
const SIDE_INIT = 290

// the daemon's own (T14: its noteGet has no preview, which this page's copy of the type said it had)
import type { Note, NoteItem as Item } from '../../daemon/notes'
import './notes.css'
import './pagetitle.css'
type Head = Omit<Item, 'preview'> // a list row's or an open note's: what a menu or a delete needs
export type NotesApi = { call: Call; undo?: (text: string, undo: () => void) => void; on?: (f: (m: Msg) => void) => () => void } // undo: App's toast with Undo (a daemon that keeps a trash)
type Change = { title?: string; blocks?: unknown[]; md?: string; color?: string | null; pinned?: boolean }

const fileData = (f: File) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader()
    r.onload = () => done(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => fail(r.error)
    r.readAsDataURL(f)
  })
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
const named = (n: { title: string }) => n.title || 'Untitled'
const order = (l: Item[]) => [...l].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.at - a.at) // as note.list's

export default function NotesPage({ id, api, onOpen, onClose }: { id: string; api: NotesApi; onOpen: (id: string) => void; onClose: () => void }) {
  const [list, setList] = useState<Item[] | null>(null)
  const [q, setQ] = useState('')
  const [only, setOnly] = useState<string | null>(null) // a color: only those
  const [err, setErr] = useState('')
  const [sideW, setSideW] = useState(() => stored(SIDE_W, SIDE_INIT))
  const [side, sideBtn] = usePageSide('notes')
  const [menu, openMenu] = useMenu()
  const qNow = useRef(q)
  qNow.current = q
  const load = () => api.call('note.list', { q: qNow.current }).then(l => (setList(l), setErr('')), e => setErr((e as Error).message))
  useEffect(() => {
    const t = setTimeout(load, q ? 150 : 0)
    return () => clearTimeout(t)
  }, [q])
  const shown = (list ?? []).filter(n => !only || n.color === only)
  const open = id || (!q && !only ? list?.[0]?.id : undefined) // none asked for: the first
  const now = useRef({ id, open })
  now.current = { id, open }
  // another's change: the list again (the open note's own: NoteEdit, which reads it again as it loads it); the one shown
  // as the first stays open (a new note would be the first now)
  useEffect(
    () =>
      api.on?.(m => {
        if (m.ev !== 'notes' || (m.id === now.current.open && !m.gone)) return
        if (!now.current.id && now.current.open && m.id !== now.current.open) onOpen(now.current.open)
        void load()
      }),
    [],
  )
  const colors = TAB_COLORS.filter(c => list?.some(n => n.color === c))
  const make = () => api.call('note.new', { color: only ?? undefined }).then(n => (q ? setQ('') : void load(), onOpen(n.id)), e => setErr((e as Error).message)) // a search typed: clearing it loads
  // a save's item in the list as it is now, not the whole list read again (a search's match: at the next one)
  const saved = (it: Item) => setList(l => l && order(l.map(x => (x.id === it.id ? it : x))))
  const save = (nid: string, c: Change) => api.call('note.save', { id: nid, ...c }).then(saved)
  const remove = (n: Head) =>
    void ask(`Delete ${named(n)}?`, { text: api.undo ? 'The note and the files in it go to the trash: Undo brings them back, and after 30 days they go for good.' : 'The note and the files in it go for good.', ok: 'Delete', danger: true }).then(y => {
      if (!y) return
      const next = shown[shown.findIndex(x => x.id === n.id) + 1] ?? shown[shown.findIndex(x => x.id === n.id) - 1]
      api.call('note.rm', { id: n.id }).then(
        () => {
          setList(l => l && l.filter(x => x.id !== n.id)) // out of the list at once: the first open next isn't it
          if (n.id === open) onOpen(next?.id ?? '')
          api.undo?.(`Deleted ${named(n)}`, () => void api.call('note.restore', { id: n.id }).then(() => (void load(), onOpen(n.id)), e => setErr((e as Error).message)))
        },
        e => setErr((e as Error).message),
      )
    })
  const colorItems = (n: Head, set: (c: string | null) => void): MenuItem[] => [{ colors: TAB_COLORS, value: n.color, pick: c => set(c === 'none' ? null : c) }, ...(n.color ? [{ label: 'No color', icon: 'x', run: () => set(null) } as MenuItem] : [])]
  const rowMenu = (e: React.MouseEvent, n: Item) => (
    e.preventDefault(),
    openMenu(e, [
      { label: n.pinned ? 'Unpin' : 'Pin to the top', icon: 'pin', run: () => void save(n.id, { pinned: !n.pinned }) },
      null,
      ...colorItems(n, c => void save(n.id, { color: c })),
      null,
      { label: 'Delete…', icon: 'trash', danger: true, run: () => remove(n) },
    ])
  )
  // a note's row: the list's, and the empty list's samples (B6)
  const row = (n: Item) => (
              <button key={n.id} type="button" className={`note-row ${n.id === open ? 'on' : ''}`} aria-current={n.id === open ? 'true' : undefined} style={colorVar(n.color)} onClick={() => onOpen(n.id)} onContextMenu={e => rowMenu(e, n)}>
                <span className="note-row-head">
                  <b>{named(n)}</b>
                  {n.pinned && <Icon name="pin" size={11} />}
                </span>
                {n.preview && <span className="note-prev">{n.preview}</span>}
                <span className="note-when">{ago(n.at) || day(n.at)}</span>
              </button>
  )
  return (
    <Page
      title="Notes"
      head={
        <>
          {sideBtn}
          <b className="page-title-s">Notes</b>
        </>
      }
      big
      wide
      esc={false} /* a page to stay on, as the rail's others: Esc never closes it (the editor's own Esc) */
      onClose={onClose}
      tools={
        <button type="button" className="primary" onClick={make}>
          <Icon name="plus" size={12} /> New note
        </button>
      }
    >
      {menu}
      <div className="notes">
        <aside className="notes-side" hidden={!side} style={{ width: sideW }}>
          <div className="notes-find find-field">
            <Icon name="search" size={13} />
            <input data-page-find value={q} placeholder={keyTip('Search notes', 'find')} aria-label="Search notes" spellCheck={false} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Escape' && q && (e.preventDefault(), setQ(''))} />
            {q && <IconButton icon="x" title="Clear" onClick={() => setQ('')} />}
          </div>
          {colors.length > 0 && (
            <div className="notes-colors" role="group" aria-label="Only this color">
              {colors.map(c => (
                <button key={c} type="button" className={`notes-dot ${only === c ? 'on' : ''}`} style={colorVar(c)} aria-pressed={only === c} aria-label={`Only ${c} notes`} data-tip={only === c ? 'Show every color' : `Only ${c}`} onClick={() => setOnly(o => (o === c ? null : c))} />
              ))}
            </div>
          )}
          <div className="notes-list">
            <ScrollEdge glass />
            {err && <p className="warn small">{err}</p>}
            {list && !shown.length && !q && !only && <Ghosts>{([['Release checklist', 'Tests, notes, tag', 'green', true], ['Ideas', 'What to build next', 'yellow', false], ['Standup', 'Yesterday, today, blocked', undefined, false]] as const).map(([title, preview, color, pinned], i) => row({ id: `sample-${i}`, title, preview, color, pinned, created: Date.now(), at: Date.now() - i * 3_600_000 }))}</Ghosts>}
            {list && !shown.length && <p className="muted small notes-none">{q || only ? 'No note matches.' : 'No notes yet: New note writes one.'}</p>}
            {shown.map(row)}
          </div>
        </aside>
        {side && <Edge x={{ left: sideW }} to={(x, box) => setSideW(Math.round(Math.max(200, Math.min(x - box.left, 560, box.width - 360))))} done={() => keep(SIDE_W, sideW)} reset={() => (setSideW(SIDE_INIT), keep(SIDE_W, SIDE_INIT))} init={SIDE_INIT} />}
        {open ? (
          <NoteEdit key={open} id={open} meta={list?.find(x => x.id === open)} api={api} onSaved={saved} onLoaded={() => void load()} colorItems={colorItems} onRemove={remove} openMenu={openMenu} />
        ) : (
          <div className="note-empty">
            <Icon name="note" size={28} />
            <b>{list?.length ? 'Pick a note' : 'Your notes'}</b>
            <p className="muted small">Notes for you, about any project: written like a Notion page, with headings, checklists, tables, code, images and diagrams (type / for them).</p>
            <button type="button" className="primary" onClick={make}>
              <Icon name="plus" size={12} /> New note
            </button>
          </div>
        )}
      </div>
    </Page>
  )
}

// the open note: its title, color, pin, the editor; a change saved 600 ms later, and as it closes
function NoteEdit({ id, meta, api, onSaved, onLoaded, colorItems, onRemove, openMenu }: { id: string; meta?: Item; api: NotesApi; onSaved: (it: Item) => void; onLoaded: () => void; colorItems: (n: Head, set: (c: string | null) => void) => MenuItem[]; onRemove: (n: Head) => void; openMenu: (e: React.MouseEvent, items: MenuItem[]) => void }) {
  const [n, setN] = useState<Note | null>(null)
  const [err, setErr] = useState('')
  const [stale, setStale] = useState(false)
  const [gen, setGen] = useState(0) // the editor made again on a reload
  const pending = useRef<Change | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const loadedAt = useRef(0) // the note's at as this page has it
  const saving = useRef(0) // its own saves in flight: each one's event comes before its answer, not another's change
  const heard = useRef(0) // the newest at heard meanwhile: past what its answers brought, another's
  const get = (again = false) =>
    api.call('note.get', { id }).then(
      x => ((loadedAt.current = x.at), (pending.current = null), setN(x), setStale(false), again && (setGen(g => g + 1), onLoaded())),
      e => setErr((e as Error).message),
    )
  const theirs = () => (pending.current ? setStale(true) : void get(true)) // another's change: loaded, or with yours waiting, asked
  const send = (p: Change, keep = false) => {
    saving.current++
    const full = p.blocks !== undefined || p.title !== undefined // a color or a pin moves no at: never refused
    return api
      .call('note.save', { id, ...p, ...(full && !keep && { expectedAt: loadedAt.current }) })
      .then(
        // only a full save's at is this page's: a pin's answer may carry another's change it never loaded
        it => (full && (loadedAt.current = Math.max(loadedAt.current, it.at)), setStale(false), onSaved(it)),
        e => (isStale(e) ? ((pending.current = { ...p, ...pending.current }), setStale(true)) : setErr((e as Error).message)),
      )
      .finally(() => --saving.current || (heard.current > loadedAt.current && theirs(), (heard.current = 0)))
  }
  useEffect(() => {
    void get()
    return api.on?.(m => {
      if (m.ev !== 'notes' || m.id !== id || m.gone || !(Number(m.at) > loadedAt.current)) return
      if (saving.current) heard.current = Math.max(heard.current, Number(m.at))
      else theirs()
    })
  }, [])
  const flush = () => {
    clearTimeout(timer.current)
    const p = pending.current
    pending.current = null
    if (p) return send(p)
  }
  const keepMine = () => (p => (clearTimeout(timer.current), (pending.current = null), p ? void send(p, true) : setStale(false)))(pending.current)
  useEffect(() => () => void flush(), []) // leaving it (another note, the page closed) saves
  // a row's right click pins or colors it too: the list's item, as it changes
  useEffect(() => void (meta && setN(x => x && { ...x, color: meta.color, pinned: meta.pinned })), [meta?.color, meta?.pinned])
  const later = (c: Change) => {
    pending.current = { ...pending.current, ...c }
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 600)
  }
  const now = (c: Change) => (setN(x => x && { ...x, ...c, color: c.color === null ? undefined : (c.color ?? x.color) }), send(c))
  if (err) return <div className="note-edit"><p className="warn small">{err}</p></div>
  if (!n) return <div className="note-edit muted small">Loading…</div>
  const { color, pinned } = n
  return (
    <div className="note-edit">
      <div className="note-page">
        <div className="note-head">
          <input className="note-title" value={n.title} placeholder="Untitled" autoFocus={!n.title && !n.md} aria-label="Title" onChange={e => (setN({ ...n, title: e.target.value }), later({ title: e.target.value }))} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), document.querySelector<HTMLElement>('.note-edit .bn-editor')?.focus())} />
          <button type="button" className={`note-color ${color ? 'set' : ''}`} style={colorVar(color)} data-tip={color ? `Color: ${color}` : 'A color'} aria-label="Color" onClick={e => openMenu(e, colorItems({ ...n, color }, c => void now({ color: c })))} />
          <IconButton icon="pin" title={pinned ? 'Unpin' : 'Pin to the top of the list'} on={!!pinned} onClick={() => void now({ pinned: !pinned })} />
          <IconButton icon="trash" title="Delete this note" onClick={() => (void flush(), onRemove(n))} />
        </div>
        <div className="muted small note-meta">
          Edited {ago(n.at) || day(n.at)} · created {day(n.created)}
        </div>
        {stale && <StaleBar onReload={() => void get(true)} onKeep={keepMine} />}
        <SpecEditor
          key={gen}
          initial={{ blocks: n.blocks }}
          files={{
            upload: f => fileData(f).then(data => api.call('note.upload', { id, name: f.name, data }).then(r => r.path)),
            resolve: path => api.call('note.file', { id, path }).then(r => r.image ?? path),
          }}
          onChange={(blocks, md) => later({ blocks, md })}
        />
      </div>
    </div>
  )
}
