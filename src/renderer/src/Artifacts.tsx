// the status bar's Artifacts (ArtifactsBar: a strip of previews, a file big, the gallery), and the viewer of one HTML or
// Markdown page (ArtifactView; ArtifactPane inside a popup: ShownBody.tsx). Out of panels.tsx: loaded as one opens
import { Fragment, lazy, type MouseEvent, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { counted } from '../../shared/storage'
import { type ArtBlocked, artHostOk, artSay } from '../../shared/artHosts'
import { AutoPages, autoPages, AutoThumb } from './AutoPages'
import { type ArtMark, artNotes, pickOf } from '../../shared/artPick'
import { itemMark } from '../../shared/docList'
import { ago } from '../../shared/widget'
import type { Doc } from '../../daemon/doc'
import type { Deck } from '../../daemon/slides'
import type { PdfDoc } from '../../daemon/pdf'
import { fileOf, openKeptLink } from './api'
import { agentsOwn, type ArtChip, artMarkCard, artNewer, artPick, artStale, CHIPS, csvHead, inSight, lakiRows } from './artChips'
import { recentGroups } from './fold'
import { DocPage } from './docPage'
import { Markdown, outlineItems } from './MarkdownView'
import { Modal, VIEWED } from './panels'
import { pinched, unpinched } from './pinch'
import { useTextNotes } from './TextNotes'
import './pinch.css'
import { BigPic, closeTo, type FileAct, FileCard, Icon, IconButton, type MenuItem, openFrom, useMenu } from './ui'
import { sizeText } from '../../shared/small'
const MediaNotes = lazy(() => import('./MediaNotes').then(m => ({ default: m.MediaNotes }))) // #7: loads as Comment is pressed (npm run size)
const DocView = lazy(() => import('./DocView')) // C24
const SlidesView = lazy(() => import('./SlidesView')) // #8: a deck's slides, shown big
const PdfView = lazy(() => import('./PdfView')) // #5: a PDF's pages, to comment on

// the status bar's Artifacts, in the app: a strip of the storage folder's files over the status bar (newest first, a
// preview each), a click shows it big, ← → (or the keys) go through the others. Its folders come first: a click goes in,
// the head's path (or ←) back out. n: their count, a change reloads them
export type Artifact = { path: string; size: number; at: number; important?: true }
// reveal: its folder in Finder ('' the whole storage folder); files: the side panel's Files, on the Artifacts
// menu: a file's right click (Open, Finder, Copy…); copy: text to the clipboard (a link's URL)
export type ArtifactsApi = {
  remove?: (paths: string[]) => Promise<boolean> /* U190: deleted, with Undo; true: gone */
  mark?: (o: { path?: string; url?: string; important: boolean }) => Promise<unknown> /* F171 */; comment?: (text: string) => Promise<unknown> /* #3: notes on an HTML one's parts, into the agent's prompt */; shot?: (png: string) => Promise<string> /* #7: a frame with its marks, saved: its path */; list: () => Promise<Artifact[]>; stat?: (path: string) => Promise<{ size: number; at?: number }>; read: (path: string, media?: boolean) => Promise<{ size: number; text?: string; image?: string; media?: string; src?: string; cut?: boolean; pdf?: PdfDoc }>; open?: (path: string) => void; editor?: (path: string) => void; reveal?: (path: string) => void; files?: () => void; menu?: (path: string) => MenuItem[]; copy?: (text: string) => void; page?: (path: string) => string | undefined; external?: (path: string) => void; unlink?: (url: string) => Promise<unknown>; drag?: (path: string) => void
  canvas?: (path: string) => void /* U152: To Canvas, an HTML page's */; quick?: (path: string) => void /* Space on a card: macOS's Quick Look (U14) */; proof?: () => void /* U26: the Proof card (its tab) */; brief?: (id: string) => void /* its Brief page */ } // unlink: a kept link taken off; page: an HTML one's address for the app's viewer (Settings: in Laki); external: in the default browser
const host = (url: string) => (fileOf(url) ? fileOf(url).split('/').pop()! : url.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0]) // a file:/// link: its file's name
type Seen = { size: number; text?: string; image?: string; media?: string; cut?: boolean; slides?: Deck /* #8 */; doc?: Doc /* C24 */; pdf?: PdfDoc /* #5 */ } | { error: string }
const HTML = /\.html?$/i
const still1 = (page?: string) => page && `${page}${page.includes('?') ? '&' : '?'}still=1` // R158: a card's page: a picture a few seconds after it loaded
const PDF = /\.pdf$/i // #5

// an HTML or Markdown artifact in the app (Settings › General › Storage: Open artifacts in Laki): HTML in a sandboxed
// frame (the daemon's /artifact/…: its CSS, scripts and pictures beside it load), Markdown rendered
// a file's size and time (stat), looked at once and then every ms while the page shows: a change calls onChange
// (an artifact written again while it's open)
function useChanged(stat: (() => Promise<{ size: number; at?: number }>) | undefined, key: unknown, ms: number, onChange: () => void) {
  const on = useRef(onChange)
  on.current = onChange
  useEffect(() => {
    if (!stat || key === null) return
    let was = ''
    const look = () => document.visibilityState === 'visible' && stat().then(s => (k => (was && k !== was && on.current(), (was = k)))(`${s.size}@${s.at}`), () => {})
    look()
    const t = setInterval(look, ms)
    return () => clearInterval(t)
  }, [key])
}

// stamp: its size and time, looked at every 1.5 s while it's open: a change (an agent writes it again) reads it again, a
// page loads again
// wt: View as page, a worktree's HTML file: said so, Back instead of Close, and Reload (stamp is the HTML file's: a
// change to its CSS or script alone loads nothing again). A Markdown one: Outline, its headings
// hosts, allow (S18): what its CSP blocked (the daemon's artifactHosts), a bar with Allow for this report, Always allow
// and Keep blocked; an allow loads it again
// #3: Comment on an HTML artifact (the viewer's and the gallery's): the page again with the picker (?pick=1, the daemon's:
// shared/artPick.ts); a click on a part of it is a numbered mark here with your note, all of them sent to the agent in
// one message (artNotes). page: an HTML page's address, else none (no Comment)
function useArtComment(path: string, page: string | undefined, onComment?: (text: string) => Promise<unknown>, wt = false) {
  const [commenting, setCommenting] = useState(false)
  const [marks, setMarks] = useState<ArtMark[]>([])
  const [draft, setDraft] = useState<(Omit<ArtMark, 'note'> & { note: string }) | null>(null)
  const [sending, setSending] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    if (!commenting) return
    // a new pick: the last one's note, if it has words, kept as a mark (else its number taken off the page)
    const f = (e: MessageEvent) => (p => p && e.source === frame.current?.contentWindow && (keepDraft(), setDraft({ ...p, note: '' })))(pickOf(e.data))
    window.addEventListener('message', f)
    return () => window.removeEventListener('message', f)
  }, [commenting])
  const unmark = (n: number) => frame.current?.contentWindow?.postMessage({ laki: 'artUnmark', n }, '*')
  // the page loaded again (its file changed, the agent still at it): its numbers go on from the notes' last, none twice
  // and a page with no pinch script (one its own link went to: the daemon adds it to the viewer's page) is as large as it is
  const hi = useRef(false)
  const load = () => {
    setTimeout(() => (hi.current || (frame.current && unpinched(frame.current)), (hi.current = false)), 200) // its word may come just after the load
    if (commenting) frame.current?.contentWindow?.postMessage({ laki: 'artBase', n: Math.max(0, draft?.n ?? 0, ...marks.map(m => m.n)) }, '*')
  }
  const addDraft = () => draft?.note.trim() && (setMarks(m => [...m, draft]), setDraft(null))
  const draftNow = useRef(draft)
  draftNow.current = draft
  const keepDraft = () => (d => d && (d.note.trim() ? setMarks(m => [...m, d]) : unmark(d.n)))(draftNow.current)
  const send = () => {
    const all = draft?.note.trim() ? [...marks, draft] : marks // a note typed and not added yet goes too
    if (!onComment || !all.length || sending) return
    setSending(true)
    onComment(artNotes(path, all, wt)).then(() => (setMarks([]), setDraft(null), setCommenting(false)), () => {}).finally(() => setSending(false))
  }
  const pageNow = page && `${page}${page.includes('?') ? '&' : '?'}pinch=1${commenting ? '&pick=1' : ''}`
  useEffect(() => {
    const f = (e: MessageEvent) => e.data?.laki === 'artPinch' && frame.current && e.source === frame.current.contentWindow && (e.data.hi ? (hi.current = true) : pinched(frame.current, e.data))
    window.addEventListener('message', f)
    return () => window.removeEventListener('message', f)
  }, [])
  useEffect(() => (setCommenting(false), setMarks([]), setDraft(null)), [path])
  const notes = commenting && (
    <div className="art-notes">
      {!marks.length && !draft && <span className="muted small">Click a part of the page, then say what to change there. Add as many as you like; they go to the agent in one message.</span>}
      {marks.map(m => (
        <div key={m.n} className="art-note">
          <b className="art-n">{m.n}</b>
          <code className="art-sel" data-tip={m.html}>{m.selector}</code>
          <span className="grow">{m.note}</span>
          <IconButton icon="x" title="Take it out" onClick={() => (unmark(m.n), setMarks(x => x.filter(y => y.n !== m.n)))} />
        </div>
      ))}
      {draft && (
        <div className="art-note art-draft">
          <b className="art-n">{draft.n}</b>
          <code className="art-sel" data-tip={draft.html}>{draft.selector}</code>
          <input autoFocus value={draft.note} placeholder={`What to change in ${draft.text ? `"${draft.text.slice(0, 40)}"` : 'it'}…`} onChange={e => setDraft({ ...draft, note: e.target.value })} onKeyDown={e => (e.key === 'Enter' ? (e.preventDefault(), addDraft()) : e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), unmark(draft.n), setDraft(null)))} />
          <button type="button" disabled={!draft.note.trim()} onClick={addDraft}>
            Add
          </button>
        </div>
      )}
    </div>
  )
  const buttons = page && onComment && (commenting ? (
      <>
        <button className="primary" disabled={(!marks.length && !draft?.note.trim()) || sending} onClick={send} data-tip="Each note with its part's selector and markup, into the workspace's agent's prompt">
          {sending ? 'Sending…' : `Send to the agent${marks.length ? ` (${marks.length})` : ''}`}
        </button>
        <button onClick={() => (setCommenting(false), setMarks([]), setDraft(null))}>Stop commenting</button>
      </>
    ) : (
      <button onClick={() => setCommenting(true)} data-tip="Click parts of the page and write a note on each: one message to the agent with where each one is">
        Comment
      </button>
    ))
  return { on: commenting, src: pageNow, frame, load, notes, buttons }
}

export type ArtifactProps = { ws?: string /* U134: whose, for its notes not sent yet */; onComment?: (text: string) => Promise<unknown>; path: string; page?: string; wt?: boolean; read: () => Promise<{ text?: string }>; stamp?: () => Promise<{ size: number; at?: number }>; hosts?: () => Promise<{ blocked: ArtBlocked[] }>; allow?: (hosts: string[], always: boolean) => Promise<unknown>; onExternal?: () => void; onFile?: () => void; onReveal?: () => void; onSource?: () => void; onClose: () => void; onCanvas?: () => void; frame?: { current: HTMLIFrameElement | null } /* F35: its window's */; extra?: ReactNode /* under the page */; bare?: boolean /* in another window: no Close of its own */ }
const ART_SIZES: Record<string, number> = { Tablet: 768, Mobile: 390 } // the canvas's frames' (Canvas.tsx FRAME_SIZES); Desktop: as wide as it is
const SIZES = ['', ...Object.keys(ART_SIZES)]
// U152: an HTML page's tools, the same in the viewer and in the strip's big view: how wide, Comment, what's said between
// (children), Reload (newer: the agent wrote it again since: a dot, never a reload by itself, a note may be half typed), To Canvas
function HtmlTools({ size, onSize, comment, onReload, onCanvas, newer, children }: { size: string; onSize: (s: string) => void; comment: React.ReactNode; onReload: () => void; onCanvas?: () => void; newer?: boolean; children?: React.ReactNode }) {
  return (
    <>
      <span className="seg" role="group" aria-label="As on">
        {SIZES.map(k => (
          <button key={k} type="button" className={size === k ? 'on' : ''} aria-pressed={size === k} data-tip={k ? `${ART_SIZES[k]} px wide` : 'As wide as the window'} onClick={() => onSize(k)}>
            {k || 'Desktop'}
          </button>
        ))}
      </span>
      {comment}
      {children}
      <button onClick={onReload} className={newer ? 'art-newer' : undefined} aria-label={newer ? 'Reload: a newer version' : undefined} data-tip={newer ? 'The agent wrote a newer version' : 'Loads the page again: after a change to its CSS or script'}>Reload</button>
      {onCanvas && <button onClick={onCanvas} data-tip="A copy on the workspace's canvas, beside its other designs">To Canvas</button>}
    </>
  )
}
export const ArtifactView = (p: ArtifactProps) => (
  <Modal title={p.path} onClose={p.onClose} wide loose>
    <ArtifactPane {...p} />
  </Modal>
)
const MD = /\.(md|markdown)$/i
export function ArtifactPane({ ws, path, page, read, stamp, wt, hosts, allow, onExternal, onFile, onReveal, onSource, onComment, onClose, onCanvas, frame, extra, bare }: ArtifactProps) {
  const [md, setMd] = useState<string | { error: string } | null>(null)
  const [n, setN] = useState(0) // the times it changed while open
  const html = HTML.test(path)
  useEffect(() => void (!html && read().then(c => setMd(c.text ?? { error: "It isn't text" }), e => setMd({ error: String(e?.message ?? e) }))), [path, n])
  const [blocked, setBlocked] = useState<ArtBlocked[]>([])
  const [kept, setKept] = useState(false) // Keep blocked: the bar gone while it's open
  const [allowing, setAllowing] = useState(false)
  useEffect(() => void (html && page && hosts?.().then(r => setBlocked(r.blocked), () => setBlocked([]))), [path, n, !!page])
  const [allowErr, setAllowErr] = useState('')
  // an address or a local name can't be allowed (artHostOk: the daemon refuses them): only the others are sent
  const can = blocked.filter(b => artHostOk(b.host))
  const cant = blocked.filter(b => !artHostOk(b.host))
  const allowIt = (always: boolean) => {
    if (!allow || allowing || !can.length) return
    setAllowing(true)
    setAllowErr('')
    allow(can.map(b => b.host), always).then(() => setN(x => x + 1), e => setAllowErr(String(e?.message ?? e))).finally(() => setAllowing(false))
  }
  useChanged(stamp, path, 1500, () => setN(x => x + 1))
  const [menu, openMenu] = useMenu()
  const cm = useArtComment(path, html ? page : undefined, onComment, wt)
  const tn = useTextNotes({ ws: ws ?? '', here: wt ? 'workspace' : 'storage', path }, !html && MD.test(path) && typeof md === 'string', onComment) // U134
  const [size, setSize] = useState('')
  return (
    <>
      {menu}
      {html && page && blocked.length > 0 && !kept && (
        <div className="art-hosts small" role="status">
          <span className="grow">This page wants to load from the network: {artSay(blocked)}</span>
          {cant.length > 0 && <span className="muted">An address or a local name can't be allowed: {cant.map(b => b.host).join(', ')}</span>}
          {allowErr && <span className="warn">{allowErr}</span>}
          {allow && can.length > 0 && (
            <>
              <button type="button" className="primary" disabled={allowing} onClick={() => allowIt(false)}>
                Allow for this report
              </button>
              <button type="button" disabled={allowing} onClick={() => allowIt(true)} data-tip="Every report may load from it: Settings › General › Storage lists it">
                {can.length === 1 ? `Always allow ${can[0].host}` : 'Always allow these'}
              </button>
            </>
          )}
          <button type="button" onClick={() => setKept(true)}>
            Keep blocked
          </button>
        </div>
      )}
      <div className="art-big">
        {html ? (
          cm.src ? <iframe key={`${n}:${cm.on}`} ref={el => { cm.frame.current = el; if (frame) frame.current = el }} onLoad={cm.load} className="art-frame" style={size ? { maxWidth: ART_SIZES[size] } : undefined} title={path} sandbox="allow-scripts" src={cm.src} /> : <span className="muted small">Loading…</span>
        ) : md === null ? (
          <span className="muted small">Loading…</span>
        ) : typeof md === 'string' ? (
          <DocPage>
            <div ref={tn.box} className={`art-md${tn.on ? ' text-noted' : ''}`}>
              <Markdown src={md} />
              {tn.over}
            </div>
          </DocPage>
        ) : (
          <span className="warn small">{md.error}</span>
        )}
      </div>
      {cm.notes}
      {tn.notes}
      {extra}
      <div className={`buttons${html ? '' : ' doc-foot'}`}>
        {html ? (
          <HtmlTools size={size} onSize={setSize} comment={cm.buttons} onReload={() => setN(x => x + 1)} onCanvas={onCanvas}>
            <span className="muted small grow">{wt ? 'The file as it is in the worktree now: a commit’s or the PR’s may differ. Sandboxed: its scripts run; it can’t read Laki or your files' : html ? 'Sandboxed: its scripts run; it can’t read Laki or your files' : ''}</span>
          </HtmlTools>
        ) : (
          <>
            {tn.buttons}
            <span className="muted small grow">{wt ? 'The file as it is in the worktree now: a commit’s or the PR’s may differ. Sandboxed: its scripts run; it can’t read Laki or your files' : html ? 'Sandboxed: its scripts run; it can’t read Laki or your files' : ''}</span>
          </>
        )}
        {!html && typeof md === 'string' && <button className="doc-outline" data-tip="Go to heading…" onClick={e => openMenu(e, outlineItems(e.currentTarget.closest('.modal')))}>Outline</button>}
        {onSource && <button onClick={onSource} data-tip="Its text in the side panel's preview">Source</button>}
        {onReveal && <button onClick={onReveal}>Show in Finder</button>}
        {onExternal && <button onClick={onExternal}>Open in the browser</button>}
        {onFile && (
          <button onClick={onFile} data-tip="The file itself (file://) in your browser: it reads the files beside it, and its scripts can read your other files">
            Open file
          </button>
        )}
        {!bare && (
          <button className="primary" onClick={onClose}>
            {wt ? 'Back' : 'Close'}
          </button>
        )}
      </div>
    </>
  )
}
// U26: the strip's chip, per workspace (this window's, as the page's other view choices)
const chipStore = (ws: string, v?: string) => {
  try {
    if (v === undefined) return localStorage.getItem(`laki.artChip.${ws}`)
    localStorage.setItem(`laki.artChip.${ws}`, v)
  } catch {}
  return null
}
// a Data card: a .csv's or .tsv's first lines as a table, its rows' count once read whole
const DataHead = ({ path, text, whole }: { path: string; text: string; whole: boolean }) => {
  const { rows, total } = csvHead(text, /\.tsv$/i.test(path))
  return (
    <span className="art-data">
      <table>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => (i ? <td key={j}>{c}</td> : <th key={j}>{c}</th>))}</tr>
          ))}
        </tbody>
      </table>
      {whole && <span className="art-rows">{total} {total === 1 ? 'row' : 'rows'}</span>}
    </span>
  )
}
// links: what its agents published (the daemon's links file): first in the folder itself, a click opens them in the
// browser, a right click takes one off
// start: one shown big at once (M17: a file sent to this phone)
export function ArtifactsBar({ ws, n, links = [], api: a, onClose, start }: { start?: string; ws: string; n: number; links?: { path: string; url: string; title: string; at: number; pin?: boolean }[]; api: ArtifactsApi; onClose: () => void }) {
  const linkOf = (path: string) => links.find(l => l.path === path)
  const isMarked = (path: string) => artMarkCard(files ?? [], links, path) // F171
  const [menu, openMenu] = useMenu()
  const [files, setFiles] = useState<Artifact[] | null>(null)
  const [err, setErr] = useState('')
  const [big, setBig] = useState<string | null>(start ?? null) // the file shown big, by path: a reload (a new one first) keeps it
  const [gallery, setGallery] = useState(false) // Larger: every one here big, with its details; the big view over it, back to it as that closes
  const [dir, setDir] = useState('') // the folder shown, '' the storage folder itself
  const [seen, setSeen] = useState<Record<string, Seen>>({}) // each file's content, by path and time: read once, let go of past 60 (R159)
  const [auto] = useState(autoPages) // U128: a page runs by itself (not on a phone)
  const asked = useRef(new Set<string>()) // the last used last
  const sight = useRef(new Map<string, number>()) // the cards in view, by file: the strip's and Larger's
  const api = useRef(a)
  api.current = a
  useEffect(() => void api.current.list().then(f => (setFiles(f), setErr('')), e => setErr(String(e?.message ?? e))), [ws, n])
  // one shown big: its size and time every 2 s (stat); written anew, the list again, so it's read again (seen's key by
  // its time) and shown
  useChanged(api.current.stat && big !== null ? () => api.current.stat!(big) : undefined, big === null ? null : `${ws}/${big}`, 2000, () => void api.current.list().then(f => setFiles(f), () => {}))
  // U26: a kind (its chip, kept per workspace) or the filter's words: every match in the whole folder, flat; All:
  // today's folders and files, Laki's own (proof/, briefs/, flows/, the canvas) under From Laki instead
  const [chipNow, setChipNow] = useState<ArtChip>('all')
  const [filter, setFilter] = useState('')
  useEffect(() => (setDir(start?.includes('/') ? start.slice(0, start.lastIndexOf('/')) : ''), setFilter(''), setChipNow(start ? 'all' : (v => (CHIPS.some(([c]) => c === v) ? (v as ArtChip) : 'all'))(chipStore(ws)))), [ws])
  const pick = useMemo(() => {
    if (!files) return null
    const r = artPick(files, links, chipNow, filter)
    const chips = CHIPS.filter(([c]) => r.counts[c])
    // one kind only: the head as it was (no chips); only Laki's own: theirs
    const on = chips.length > 2 || !!r.counts.laki
    const chip: ArtChip = on && r.counts[chipNow] ? chipNow : r.counts.all || !r.counts.laki ? 'all' : 'laki'
    return { ...(chip === chipNow ? r : artPick(files, links, chip, filter)), chip, chips: on ? chips : [] }
  }, [files, links, chipNow, filter])
  const chip = pick?.chip ?? 'all'
  const flat = chip !== 'all' || !!pick?.words.length
  const own = useMemo(() => files?.filter(f => agentsOwn(f.path)) ?? null, [files])
  const setChip = (c: ArtChip) => (setChipNow(c), chipStore(ws, c), setDir(''), setBig(null))
  // dir's own files (links first, newest first, as listed) and its folders (each with its files' count, the newest first)
  const under = (f: Artifact) => !dir || f.path.startsWith(`${dir}/`)
  const rest = (f: Artifact) => (dir ? f.path.slice(dir.length + 1) : f.path)
  const here = useMemo(() => (!own || !pick ? null : flat ? pick.cards : [...(dir ? [] : pick.cards.filter(f => isMarked(f.path) || linkOf(f.path))), ...own.filter(f => under(f) && !rest(f).includes('/') && (!!dir || !f.important))]), [own, pick, flat, dir, links])
  const folders = useMemo(() => {
    const m = new Map<string, { n: number; at: number }>()
    for (const f of flat ? [] : (own ?? [])) {
      const r = rest(f)
      if (!under(f) || !r.includes('/')) continue
      const name = r.slice(0, r.indexOf('/'))
      const x = m.get(name)
      m.set(name, { n: (x?.n ?? 0) + 1, at: Math.max(x?.at ?? 0, f.at) })
    }
    return [...m].sort((a, b) => b[1].at - a[1].at)
  }, [own, flat, dir])
  useEffect(() => void (own && dir && !own.some(under) && setDir(dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '')), [files, dir]) // emptied: a level up
  const into = (name: string) => (setDir(dir ? `${dir}/${name}` : name), setBig(null))
  const key = (f: Artifact) => `${f.path}@${f.at}`
  const need = (f: Artifact) => {
    const k = key(f)
    const had = asked.current.delete(k)
    asked.current.add(k)
    const put = (c: Seen) => asked.current.has(k) && setSeen(s => ({ ...s, [k]: c })) // let go of meanwhile: not kept
    if (!had) api.current.read(f.path).then(put, e => put({ error: String(e?.message ?? e) }))
  }
  // a preview of one of 2 MB or less (a picture comes whole), read as its card comes in sight (AutoThumb); the rest as they're opened
  // a PDF's read draws its pages (the daemon's pdf.ts): only as it's shown big, its first page the card's picture then
  const peek = (f: Artifact) => void (f.size <= 2 << 20 && !linkOf(f.path) && !PDF.test(f.path) && need(f))
  const peekOf = (f: Artifact) => (on: boolean) => (inSight(sight.current, key(f), on), on && peek(f))
  const i = here && big !== null ? here.findIndex(f => f.path === big) : -1
  const at = here && i >= 0 ? here[i] : null
  const step = (d: number) => here?.length && i >= 0 && setBig(here[(i + d + here.length) % here.length].path)
  const cm = useArtComment(at?.path ?? '', at && HTML.test(at.path) && !linkOf(at.path) ? a.page?.(at.path) : undefined, a.comment) // #3
  // U152: the page as it was opened or last reloaded: written again since, Reload says so (artNewer)
  const [size, setSize] = useState('')
  const [shown, setShown] = useState({ path: '', at: 0, n: 0 })
  if (at && shown.path !== at.path) setShown({ path: at.path, at: at.at, n: 0 })
  const page1 = !!at && !linkOf(at.path) && HTML.test(at.path) && !!a.page?.(at.path)
  const atWords = !!at && !linkOf(at.path) && (MD.test(at.path) || /\.docx$/i.test(at.path))
  const tn = useTextNotes({ ws, here: 'storage', path: at?.path ?? '' }, atWords, a.comment) // U134: Markdown and Word: notes on their words
  // #7: Comment on a picture or a video (MediaNotes): its marks over it instead of the plain view, until sent or stopped
  const [mc, setMc] = useState<{ src: string; video: boolean } | null>(null) // its source as Comment was pressed: a rewrite meanwhile keeps the notes
  useEffect(() => setMc(null), [at?.path])
  useEffect(() => void (at && !linkOf(at.path) && need(at)), [at])
  useEffect(() => {
    if (!files) return
    const gone = artStale(asked.current, new Set(files.map(key)), new Set([...sight.current.keys(), ...(at ? [key(at)] : [])]))
    if (!gone.length) return
    for (const k of gone) asked.current.delete(k)
    setSeen(s => Object.fromEntries(Object.entries(s).filter(([k]) => !gone.includes(k))))
  }, [files, seen])
  // audio or video shown big: its data URL, asked for then (the strip's previews never carry it); one at a time
  const [play, setPlay] = useState<{ key: string; src?: string; done?: boolean; err?: string } | null>(null)
  const atSeen = at ? seen[key(at)] : undefined
  useEffect(() => {
    if (!at || !atSeen || 'error' in atSeen || !atSeen.media || play?.key === key(at)) return
    const k = key(at)
    setPlay({ key: k })
    const end = (src?: string, err?: string) => setPlay(p => (p?.key === k ? { key: k, src, done: true, err } : p))
    api.current.read(at.path, true).then(c => end(c.src), e => end(undefined, `couldn't read it: ${e?.message ?? e}`))
  }, [at, atSeen])
  useEffect(() => {
    if (big === null) return void (size && setSize('')) // opened again: Desktop
    const f = (e: KeyboardEvent) => {
      const wide = page1 && !e.metaKey && !e.ctrlKey && !e.altKey ? SIZES[Number(e.key) - 1] : undefined // U152: 1, 2, 3
      const del = (e.metaKey || e.ctrlKey) && e.key === 'Backspace'
      if (!del && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && wide === undefined) return
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return // a note being typed (a PDF's, a page's) keeps its caret
      if (del) return void (at && rmKey(e, at.path))
      if (wide !== undefined) return e.preventDefault(), setSize(wide)
      e.preventDefault()
      step(e.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  })
  // U190: deleted: the files again; the one shown big gone (its menu's Delete too): the next one's in its place
  const canRm = (path: string) => !!a.remove && !linkOf(path) && counted(path)
  const removing = useRef(false)
  const rm = (paths: string[]) => {
    if (removing.current || !a.remove) return
    removing.current = true
    void a.remove(paths).then(y => void (y && (setPicked([]), api.current.list().then(setFiles, e => setErr((e as Error).message))))).finally(() => (removing.current = false))
  }
  const lastAt = useRef(0)
  if (i >= 0) lastAt.current = i
  useEffect(() => void (big !== null && files && here && i < 0 && shown.path === big && !files.some(f => f.path === big) && setBig(here.length ? here[Math.min(lastAt.current, here.length - 1)].path : null)), [files])
  const rmKey = (e: { metaKey: boolean; ctrlKey: boolean; key: string; repeat: boolean; preventDefault: () => void }, path: string) => (e.metaKey || e.ctrlKey) && e.key === 'Backspace' && canRm(path) && (e.preventDefault(), e.repeat || rm(big === null ? theseOf(path) : [path]), true) // held: once
  // several in Larger: ⌘-click one, ⇧-click to there
  const [picks, setPicked] = useState<string[]>([])
  const picked = picks.filter(p => files?.some(f => f.path === p)) // one gone meanwhile: not among them
  const theseOf = (path: string) => (picked.includes(path) ? picked : [path])
  const pickOne = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }, f: Artifact) => {
    if (!canRm(f.path) || !(e.metaKey || e.ctrlKey || e.shiftKey)) return false
    const all = (here ?? []).map(x => x.path).filter(canRm)
    const [from, to] = [all.indexOf(picked.at(-1) ?? f.path), all.indexOf(f.path)]
    setPicked(l => (e.shiftKey ? [...new Set([...l.filter(x => x !== f.path), ...all.slice(Math.min(from < 0 ? to : from, to), Math.max(from, to) + 1)])] : l.includes(f.path) ? l.filter(x => x !== f.path) : [...l, f.path]))
    return true
  }
  const go = (url: string) => void openKeptLink(url).catch(e => setErr((e as Error).message)) // a link's: its file gone, said
  // a right click: a link's Open and Copy link, a file's the app's menu
  const rightClick = (e: MouseEvent, f: Artifact) => {
    const l = linkOf(f.path)
    const items: MenuItem[] = l ? [{ label: 'Open in the browser', icon: 'globe', run: () => go(l.url) }, ...(a.copy ? [{ label: 'Copy link', icon: 'copy', key: 'c', run: () => a.copy!(l.url) } as MenuItem] : []), ...(a.unlink ? [null, { label: 'Remove the link', icon: 'trash', danger: true, run: () => void a.unlink!(l.url).catch(e => setErr(String(e?.message ?? e))) } as MenuItem] : [])] : (a.menu?.(f.path) ?? [])
    if (a.mark) items.unshift({ label: isMarked(f.path) ? 'Not important' : 'Mark as important', icon: 'pin', run: () => void a.mark!({ ...(l ? { url: l.url } : { path: f.path }), important: !isMarked(f.path) }).then(() => api.current.list()).then(setFiles).catch(e => setErr(String(e?.message ?? e))) }, null)
    if (!items.length) return
    e.preventDefault()
    const n = big === null ? theseOf(f.path).length : 1
    openMenu(e, n > 1 ? items.map(x => (x && 'icon' in x && x.icon === 'trash' ? { label: `Delete ${n}`, icon: 'trash', key: 'd', danger: true, run: () => rm(picked) } : x)) : items)
  }
  // #7: a picture's or a video's source, once read (a video's whole: play's), for MediaNotes; else none
  const mediaOf = (f: Artifact) => (c => (!c || 'error' in c || linkOf(f.path) ? undefined : c.image ? { src: c.image, video: false } : c.media === 'video' && play?.key === key(f) && play.src ? { src: play.src, video: true } : undefined))(seen[key(f)])
  // shown big as a FileCard (audio, video, a kind it can't draw): the card has Show in Finder
  const card = (f: Artifact) => (c => !!c && !('error' in c) && c.text === undefined && !c.image && !c.slides && !c.doc && !c.pdf && !(HTML.test(f.path) && a.page?.(f.path)))(seen[key(f)])
  const look = (f: Artifact, full = false) => {
    const l = linkOf(f.path)
    if (l)
      return (
        <span className="art-link">
          <Icon name="globe" size={full ? 28 : 18} />
          <span className="art-host">{host(l.url)}</span>
          {full && (
            <button className="primary" onClick={() => go(l.url)}>
              Open {l.url.length > 60 ? `${l.url.slice(0, 60)}…` : l.url}
            </button>
          )}
        </span>
      )
    if (full && HTML.test(f.path) && a.page?.(f.path)) return <iframe key={`${f.path}:${shown.at}:${shown.n}:${cm.on}`} ref={cm.frame} onLoad={cm.load} className="art-frame" style={size ? { maxWidth: ART_SIZES[size] } : undefined} title={f.path} sandbox="allow-scripts" src={cm.src ?? a.page(f.path)} />
    const c = seen[key(f)]
    if (!c) return full || (f.size <= 2 << 20 && !PDF.test(f.path)) ? <span className="muted small">Loading…</span> : <span className="art-ext">{f.path.includes('.') ? f.path.split('.').pop() : 'file'}</span>
    if ('error' in c) return <span className="warn small">{c.error}</span>
    if (c.image) return full ? <BigPic key={f.path} src={c.image} alt={f.path} /> : <img src={c.image} alt={f.path} />
    if (c.text !== undefined && !full && /\.(csv|tsv)$/i.test(f.path)) return <DataHead path={f.path} text={c.text} whole={!c.cut} />
    if (c.text !== undefined) return full && MD.test(f.path) ? <DocPage key={f.path}><div ref={tn.box} className={`art-md${tn.on ? ' text-noted' : ''}`}><Markdown src={c.text} html />{tn.over}</div></DocPage> : <pre>{full ? c.text : c.text.split('\n').slice(0, 12).join('\n')}</pre>
    if (c.pdf?.pages.length && !full) return <img src={c.pdf.pages[0].image} alt={f.path} /> // its first page
    if (full && c.pdf?.pages.length)
      return (
        <div className="art-md">
          <Suspense fallback={null}>
            <PdfView key={f.path} ws={ws} path={f.path} doc={c.pdf} here="storage" shot={a.shot} onSend={a.comment} />
          </Suspense>
        </div>
      )
    if (c.doc && !full) return <pre>{c.doc.blocks.slice(0, 12).map(b => (b.k === 'row' ? b.cells.join('  ') : b.k === 'li' ? `${'  '.repeat(b.n ?? 0)}${itemMark(b)} ${b.t}` : b.t)).join('\n')}</pre>
    if (c.doc)
      return (
        <DocPage key={f.path}>
          <div ref={tn.box} className={`art-md${tn.on ? ' text-noted' : ''}`}>
            <Suspense fallback={null}>
              <DocView key={f.path} doc={c.doc} onOpen={a.open && (() => a.open!(f.path))} />
            </Suspense>
            {tn.over}
          </div>
        </DocPage>
      )
    if (full && c.slides)
      return (
        <div className="art-md">
          <Suspense fallback={null}>
            <SlidesView key={f.path} deck={c.slides} onNote={a.comment && ((n, el, body) => import('./SlidesView').then(m => a.comment!(`About ${f.path}, slide ${n}, ${m.elLabel(el)}: \`${(m.elText(el) || m.elLabel(el)).replace(/\s+/g, ' ').replace(/`/g, "'").slice(0, 300)}\`\n\n${body}`)))} />
          </Suspense>
        </div>
      )
    if (full)
      return (
        <FileCard
          path={f.path}
          meta={sizeText(f.size)}
          media={c.media}
          src={play?.key === key(f) ? play.src : undefined}
          big={play?.key === key(f) && !!play.done && !play.src && (play.err ?? true)}
          acts={[...(a.open ? [{ label: 'Open', icon: 'file', run: () => a.open!(f.path), primary: true } as FileAct] : []), ...(a.editor ? [{ label: 'Open in editor', icon: 'code', run: () => a.editor!(f.path) } as FileAct] : []), ...(a.reveal ? [{ label: 'Show in Finder', icon: 'folder', run: () => a.reveal!(f.path) } as FileAct] : [])]}
        />
      )
    if (c.media)
      return (
        <span className="art-link">
          <Icon name={c.media === 'audio' ? 'music' : 'film'} size={20} />
          <span className="art-host">{f.path.split('.').pop()}</span>
        </span>
      )
    return <span className="art-ext">{f.path.includes('.') ? f.path.split('.').pop() : 'file'}</span>
  }
  // a page live, scaled down, no clicks, while its card is in sight (U128: AutoPages, each runs its scripts), again as it's
  // written anew. ponytail: the strip's 8 at once and Larger's 24 by count, not by what each page costs
  const live = (f: Artifact, on: boolean) => (page => page && <iframe key={`${f.path}:${f.at}`} className="art-gframe" onLoad={e => e.currentTarget.classList.add('painted')} title={f.path} sandbox="allow-scripts" tabIndex={-1} loading="lazy" src={page} />)(on && pageOf(f) ? still1(a.page?.(f.path)) : undefined)
  const pageOf = (f: Artifact) => auto && !linkOf(f.path) && HTML.test(f.path) && !!a.page
  // Larger's previews: a page live, more of a text's lines
  const wideLook = (f: Artifact, on: boolean) => {
    const page = live(f, on)
    if (page) return page
    const c = seen[key(f)]
    return c && !('error' in c) && c.text !== undefined && !linkOf(f.path) && !/\.(csv|tsv)$/i.test(f.path) ? <pre>{c.text.split('\n').slice(0, 40).join('\n')}</pre> : look(f)
  }
  const details = (f: Artifact) => {
    const l = linkOf(f.path)
    if (l) return `Link · ${host(l.url)} · kept ${ago(l.at)}`
    const c = seen[key(f)]
    const n = c && !('error' in c) && c.text !== undefined ? c.text.split('\n').length - (c.text.endsWith('\n') ? 1 : 0) : -1
    const lines = n < 0 ? '' : `${n} line${n === 1 ? '' : 's'}`
    return [flat && folderOf(f.path), f.path.includes('.') ? f.path.split('.').pop()!.toUpperCase() : 'File', sizeText(f.size), lines, ago(f.at)].filter(Boolean).join(' · ')
  }
  const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')
  const stripCard = (f: Artifact) => {
    const open = (el: HTMLElement) => (linkOf(f.path) ? go(linkOf(f.path)!.url) : openFrom(el, () => setBig(f.path)))
    return (
      // a div: a page's live preview is an iframe, which a button can't hold (Enter opens it, Space too or Quick Look)
      <div
        key={f.path}
        role="button"
        tabIndex={0}
        className={`art-card ${linkOf(f.path) ? 'link' : ''}`}
        data-tip={linkOf(f.path) ? `${linkOf(f.path)!.url} · open in the browser` : `${f.path} · ${sizeText(f.size)} · ${new Date(f.at).toLocaleString()}${a.quick ? ' · Space: Quick Look' : ''}`}
        onClick={e => open(e.currentTarget)}
        onContextMenu={e => rightClick(e, f)}
        onKeyDown={e => rmKey(e, f.path) || (e.key === ' ' && a.quick && !linkOf(f.path) ? (e.preventDefault(), a.quick(f.path)) : (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(e.currentTarget)))}
        {...(a.drag && !linkOf(f.path) && { draggable: true, onDragStart: (e: React.DragEvent) => (e.preventDefault(), a.drag!(f.path)) })}
      >
        <AutoThumb key={`${f.at}`} page={pageOf(f)} onSeen={peekOf(f)}>{on => live(f, on) || look(f)}</AutoThumb>
        <span className="art-name">{isMarked(f.path) && '★ '}{linkOf(f.path)?.title ?? f.path.split('/').pop()}</span>
        {(flat || isMarked(f.path)) && folderOf(f.path) && <span className="art-dir">{folderOf(f.path)}</span>}
      </div>
    )
  }
  // U26: the chips (a tablist: ← → move and pick) and the filter (from 12 artifacts up; Esc empties it first)
  const tools = pick && (pick.chips.length > 0 || (pick.counts.all ?? 0) >= 12 || filter) && (
    <>
      {pick.chips.length > 0 && (
        <span className="art-chips" role="tablist" aria-label="Kinds">
          {pick.chips.map(([c, label]) => (
            <button
              key={c}
              type="button"
              role="tab"
              className="art-chip"
              aria-selected={chip === c}
              tabIndex={chip === c ? 0 : -1}
              onClick={() => setChip(c)}
              onKeyDown={e => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
                e.preventDefault()
                e.stopPropagation()
                const k = (pick.chips.findIndex(x => x[0] === c) + (e.key === 'ArrowLeft' ? -1 : 1) + pick.chips.length) % pick.chips.length
                setChip(pick.chips[k][0])
                ;(e.currentTarget.parentElement?.children[k] as HTMLElement | undefined)?.focus()
              }}
            >
              {label} <span className="muted">{pick.counts[c]}</span>
            </button>
          ))}
        </span>
      )}
      {((pick.counts.all ?? 0) >= 12 || filter) && (
        <input
          type="search"
          className="art-filter"
          placeholder="Filter by name"
          aria-label="Filter by name"
          value={filter}
          onChange={e => (setFilter(e.target.value), setBig(null))}
          onKeyDown={e => e.key === 'Escape' && filter && (e.preventDefault(), e.stopPropagation(), setFilter(''))}
        />
      )}
    </>
  )
  // From Laki: rows, each opening what the app has for it (the Proof card, the Brief page; else the newest file big)
  const newest = (prefix: string) => (f => f && setBig(f.path))(here?.find(f => f.path.startsWith(prefix)))
  const lakiList = (r: ReturnType<typeof lakiRows>) => (
    <div className="art-laki">
      {r.proof > 0 && (
        <button type="button" className="art-lrow" onClick={() => (a.proof ? a.proof() : newest('proof/'))}>
          <Icon name="check" size={14} /> Proof <span className="muted">{r.proof} {r.proof === 1 ? 'turn' : 'turns'}</span>
        </button>
      )}
      {r.briefs.map(id => (
        <button key={id} type="button" className="art-lrow" onClick={() => (a.brief ? a.brief(id) : newest(`briefs/${id}/`))}>
          <Icon name="fileText" size={14} /> Brief <span className="muted">{id}</span>
        </button>
      ))}
      {r.flows > 0 && (
        <button type="button" className="art-lrow" onClick={() => newest('flows/')}>
          <Icon name="film" size={14} /> Recorded flows <span className="muted">{r.flows}</span>
        </button>
      )}
      {r.canvas && (
        <button type="button" className="art-lrow" onClick={() => setBig('canvas.html')}>
          <Icon name="image" size={14} /> Canvas export
        </button>
      )}
      {!r.proof && !r.briefs.length && !r.flows && !r.canvas && <span className="muted small">None matches</span>}
    </div>
  )
  const openOne = (f: Artifact) => (l => (l ? go(l.url) : setBig(f.path)))(linkOf(f.path))
  return (
    <div className="artifacts">
      <div className="art-head">
        <Icon name="folder" size={12} />
        {dir && !flat ? (
          <>
            <IconButton icon="back" title="Back: the folder above" onClick={() => setDir(dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '')} />
            <button className="art-crumb" onClick={() => setDir('')}>
              Artifacts
            </button>
            {dir.split('/').map((name, k, all) => (
              <span key={k} className="art-crumbs">
                <span className="muted">/</span>
                <button className="art-crumb" disabled={k === all.length - 1} onClick={() => setDir(all.slice(0, k + 1).join('/'))}>
                  {name}
                </button>
              </span>
            ))}
          </>
        ) : (
          'Artifacts'
        )}{' '}
        <span className="muted">{own && here ? (flat ? here.length : own.filter(under).length + (dir ? 0 : links.length)) : ''}</span>
        {tools}
        <span className="grow" />
        {!!(here?.length || folders.length) && <IconButton icon="expand" title="Larger: every artifact here big, with its details" onClick={() => setGallery(true)} />}
        {(a.reveal || a.files) && (
          <IconButton
            icon="more"
            title="Open in Finder or Files"
            onClick={e =>
              openMenu(e, [
                ...(a.reveal ? [{ label: 'Show in Finder', icon: 'folder', run: () => a.reveal!(dir && `${dir}/`) } as MenuItem] : []),
                ...(a.files ? [{ label: 'Open in Files', icon: 'panel', sub: "The side panel's Files, on its Artifacts", run: a.files } as MenuItem] : []),
              ], 'right')
            }
          />
        )}
        <IconButton icon="x" title="Close" onClick={onClose} />
      </div>
      <AutoPages max={8}>
      <div className="art-strip">
        {err && <span className="warn small">{err}</span>}
        {files && !files.length && !links.length && <span className="muted small">Nothing kept yet</span>}
        {files && (files.length > 0 || links.length > 0) && here && !here.length && !folders.length && chip !== 'laki' && <span className="muted small">{flat ? 'None matches' : 'Nothing kept yet'}</span>}
        {chip === 'laki' && here && lakiList(lakiRows(here))}
        {chip !== 'laki' && here?.filter(f => isMarked(f.path)).map(stripCard)}
        {chip !== 'laki' && folders.map(([name, x]) => (
          <button
            key={`dir:${name}`}
            className="art-card dir"
            data-tip={`${dir ? `${dir}/` : ''}${name} · ${x.n} ${x.n === 1 ? 'file' : 'files'} · ${new Date(x.at).toLocaleString()}`}
            onClick={() => into(name)}
            onContextMenu={e => a.reveal && (e.preventDefault(), openMenu(e, [{ label: 'Open', icon: 'folder', run: () => into(name) }, { label: 'Show in Finder', icon: 'folder', run: () => a.reveal!(`${dir ? `${dir}/` : ''}${name}/`) }]))}
          >
            <span className="art-thumb">
              <span className="art-link">
                <Icon name="folder" size={22} />
                <span className="art-host">
                  {x.n} {x.n === 1 ? 'file' : 'files'}
                </span>
              </span>
            </span>
            <span className="art-name">{name}</span>
          </button>
        ))}
        {chip !== 'laki' && here?.filter(f => !isMarked(f.path)).map(stripCard)}
      </div>
      </AutoPages>
      {gallery && !at && here && (
        <Modal title={`Artifacts${dir && !flat ? ` / ${dir}` : ''} · ${here.length + folders.length}`} onClose={() => setGallery(false)} wide loose>
          {tools && <div className="art-tools">{tools}</div>}
          {picked.length > 0 && (
            <div className="row art-picked">
              <span className="small grow">{picked.length} picked</span>
              <button type="button" className="danger small" onClick={() => rm(picked)}>Delete</button>
              <IconButton icon="x" title="Pick none" onClick={() => setPicked([])} />
            </div>
          )}
          <AutoPages max={24}>
          <div className="art-gallery">
            {dir && !flat && (
              <button type="button" className="art-gcard dir" onClick={() => setDir(dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '')}>
                <span className="art-thumb"><span className="art-link"><Icon name="back" size={28} /></span></span>
                <span className="art-gname">Back</span>
                <span className="art-gmeta">the folder above</span>
              </button>
            )}
            {folders.map(([name, x]) => (
              <button key={`dir:${name}`} type="button" className="art-gcard dir" data-tip={new Date(x.at).toLocaleString()} onClick={() => into(name)}>
                <span className="art-thumb"><span className="art-link"><Icon name="folder" size={36} /></span></span>
                <span className="art-gname">{name}</span>
                <span className="art-gmeta">Folder · {x.n} {x.n === 1 ? 'file' : 'files'} · {ago(x.at)}</span>
              </button>
            ))}
            {/* by day (the sidebar's Recent groups) */}
            {[{ id: 'important', label: '★ Important', ws: here.filter(f => isMarked(f.path)) }, ...recentGroups(here.filter(f => !isMarked(f.path)), f => f.at, () => false)].filter(g => g.ws.length).map(g => (
              <Fragment key={g.id}>
                <h4 className="art-day">{g.label}</h4>
                {g.ws.map(f => (
              // a div: a page's preview is an iframe, which a button can't hold
              <div key={f.path} role="button" tabIndex={0} className="art-gcard" aria-selected={picked.includes(f.path) || undefined} data-tip={linkOf(f.path) ? linkOf(f.path)!.url : `${f.path} · ${new Date(f.at).toLocaleString()}${canRm(f.path) ? ' · ⌘-click picks it' : ''}`} onClick={e => pickOne(e, f) || openOne(f)} onKeyDown={e => rmKey(e, f.path) || ((e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openOne(f)))} onContextMenu={e => rightClick(e, f)}>
                <AutoThumb key={`${f.at}`} page={pageOf(f)} onSeen={peekOf(f)}>{on => wideLook(f, on)}</AutoThumb>
                <span className="art-gname">{linkOf(f.path)?.title ?? f.path.split('/').pop()}</span>
                <span className="art-gmeta">{details(f)}</span>
              </div>
                ))}
              </Fragment>
            ))}
          </div>
          </AutoPages>
        </Modal>
      )}
      {at && here && (
        <Modal title={`${linkOf(at.path)?.title ?? at.path} · ${i + 1} of ${here.length}`} onClose={() => closeTo(() => setBig(null))} wide loose>
          {mc ? (
            <Suspense fallback={<span className="muted small">Loading…</span>}>
              <MediaNotes key={at.path} ws={ws} path={at.path} src={mc.src} video={mc.video} shot={a.shot} onSend={t => a.comment!(t)} onStop={() => setMc(null)} />
            </Suspense>
          ) : (
            <div className="art-big" data-zoom onContextMenu={e => rightClick(e, at)}>
              {look(at, true)}
            </div>
          )}
          {cm.notes}
          {tn.notes}
          <div className={`buttons art-foot${atWords ? ' doc-foot' : ''}`}>
            {(l =>
              l ? (
                // a kept link: no file to show in Finder or Files
                <>
                  <span className="muted small grow">{l.url} · {new Date(at.at).toLocaleString()}</span>
                  <button onClick={() => go(l.url)}>Open in the browser</button>
                </>
              ) : (
                <>
                  {page1 ? <HtmlTools size={size} onSize={setSize} comment={cm.buttons} onReload={() => setShown(x => ({ path: at.path, at: at.at, n: x.n + 1 }))} newer={artNewer(at, shown)} onCanvas={a.canvas && (() => a.canvas!(at.path))} /> : cm.buttons}
                  {tn.buttons}
                  {a.comment && mediaOf(at) && !mc && (
                    <button onClick={() => setMc(mediaOf(at)!)} data-tip={mediaOf(at)!.video ? 'Pause it, mark a spot or a box on the frame and write a note on each: one message to the agent with the times, places and frames' : 'Mark spots or boxes on the picture and write a note on each: one message to the agent with where each one is'}>
                      Comment
                    </button>
                  )}
                  <span className="muted small grow">{sizeText(at.size)} · {new Date(at.at).toLocaleString()}</span>
                  {atWords && <button className="doc-outline" data-tip="Go to heading…" onClick={e => openMenu(e, outlineItems(e.currentTarget.closest('.modal')))}>Outline</button>}
                  {a.external && VIEWED.test(at.path) && <button onClick={() => a.external!(at.path)}>Open in the browser</button>}
                  {a.reveal && !card(at) && <button onClick={() => a.reveal!(at.path)}>Show in Finder</button>}
                  {a.files && <button onClick={() => (setBig(null), a.files!())}>Open in Files</button>}
                </>
              ))(linkOf(at.path))}
            <button aria-label="Previous" disabled={here.length < 2} onClick={() => step(-1)}>
              <Icon name="back" />
            </button>
            <button aria-label="Next" disabled={here.length < 2} onClick={() => step(1)}>
              <Icon name="forward" />
            </button>
          </div>
        </Modal>
      )}
      {menu}
    </div>
  )
}
