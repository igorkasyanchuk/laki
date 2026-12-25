// F34, F35, A45: what a popup shows besides its words (Shown.tsx; daemon/showWhat.ts finds it): its files, each in the
// viewer its kind has (a picture that zooms, two compared, a video, a page or Markdown in the artifact viewer, a card for
// the rest), the UI kit's table or controls, a form. Loaded as the first one opens. A live page's answer (laki.answer,
// shared/showBridge.ts) is only a proposal: it shows here, in Laki's own frame, and goes as you click Send
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { elicitContent, fieldStart } from '../../shared/elicit'
import { secretsInValue, secretsSwapped } from '../../shared/secrets'
import { pageQuery } from '../../shared/pageTheme'
import { showAnswer } from '../../shared/showBridge'
import { fitShowBox, type ShowRef } from '../../shared/showQueue'
import { api, bridge } from './api'
import { ArtifactPane, type ArtifactProps } from './Artifacts'
import { hexOf } from './color'
import { ElicitFields } from './Elicit'
import { ImageCompare } from './ImageCompare'
import { Markdown } from './MarkdownView'
import { keepSecret, secretHintOn } from './secretHint'
import type { ShownWin } from './Shown'
import { shownIcon, shownView } from './shownView'
import type { FileContent } from './SidePanel'
import { said } from './text'
import { BigPic, Icon } from './ui'
import { UiBlock } from './UiBlock'
import './shown.css'
// F67: a document's viewers, as Artifacts' own
const PdfView = lazy(() => import('./PdfView'))
const DocView = lazy(() => import('./DocView'))
const SlidesView = lazy(() => import('./SlidesView'))

// the app's: a file's viewer (none: not one it can open here), and its path on this Mac (Quick Look, Finder)
// tab: the one that showed it, while it's open: to go there, or to send it your words
export type ShownHost = { phone: (f: ShowRef) => (() => Promise<unknown>) | undefined /* U61: to your Telegram or Slack */; tab: (id: string) => { name: string; go: () => void; say: (text: string) => Promise<unknown>; draw?: (png: string) => Promise<boolean> /* F38: its picture (a PNG data URL) in the app's editor, then in its agent's prompt; false: closed without */ } | undefined; pane: (f: ShowRef) => Omit<ArtifactProps, 'onClose'> | undefined; abs: (f: ShowRef) => string | undefined }
const NOT_SENT = "Couldn't send it"
type Send = (p: { values?: unknown; value?: unknown; action?: string }) => Promise<unknown>
type Got = (FileContent & { src?: string }) | { error: string } | null

// S55: a secret in what you're about to send: it's said before it goes (the kind only), and a second click sends it.
// Pass as a secret puts a file's path in its place (secretHint.tsx'); a bot's window has no workspace to keep it for
const secretKind = (v: unknown) => (secretHintOn() ? secretsInValue(v)[0]?.kind : undefined)
function SecretAsk<T>({ v, s, onKept, children }: { v: T; s: ShownWin; onKept: (v: T) => void; children?: ReactNode }) {
  const [busy, setBusy] = useState(false)
  const kind = secretKind(v)
  if (!kind) return null
  const ws = s.ws ?? s.files?.[0]?.ws
  const keep = () => {
    setBusy(true)
    void said(Promise.all(secretsInValue(v).map(x => keepSecret(x.value, x.kind, ws))).then(swap => onKept(secretsSwapped(v, swap))), "Couldn't keep it").finally(() => setBusy(false))
  }
  return (
    <div className="secret-hint small" role="alert">
      <Icon name="key" size={13} />
      <span className="secret-hint-what">{kind}: the agent will read it</span>
      {ws && (
        <button type="button" className="link" disabled={busy} data-tip="Into a file only you and the agent can read; the agent gets its path" onClick={keep}>
          Pass as a secret
        </button>
      )}
      {children}
    </div>
  )
}

const sizeOf = (n: number) => (n < 1 << 20 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)
// read once while its window is up (a thumbnail and the picture itself are one read); off: not yet
const read = new Map<string, Promise<FileContent>>()
const forget = (id: string) => [...read.keys()].forEach(k => k.startsWith(`${id}\0`) && read.delete(k))
// stamp: the file's path and time: another once its agent changed the window (A46)
const stampOf = (f?: ShowRef) => (f ? `${f.path ?? f.name} ${f.at}` : '')
function useFile(id: string, n: number, stamp = '', off = false): Got {
  const [got, setGot] = useState<Got>(null)
  useEffect(() => {
    if (off) return
    let on = true
    const key = `${id}\0${n}\0${stamp}`
    const file = read.get(key) ?? api.call<FileContent>('popupFile', { id, n, media: true })
    read.set(key, file)
    file.then(c => on && setGot(c), (e: Error) => (read.delete(key), on && setGot({ error: e.message })))
    return () => void (on = false)
  }, [id, n, off, stamp]) // what it had stays till the new one is here: no jump
  return got
}

type Vals = Record<string, string | boolean>
type Props = { s: ShownWin; host?: ShownHost; send: Send; vals?: Vals /* the form's, once you changed one */; setVals: (v: Vals) => void; onAsk: (on: boolean) => void /* the form's Send is Send anyway */; at: number; setAt: (n: number) => void }
export default function ShownBody({ s, host, send, vals, setVals, onAsk, at, setAt }: Props) {
  // a ui control's value with a secret in it waits here for its Send anyway
  const [held, setHeld] = useState<{ action: string; value: unknown }>()
  useEffect(() => () => forget(s.id ?? ''), [s.id])
  const run = (p: { action: string; value: unknown }) => (secretKind(p.value) ? setHeld(p) : void said(send(p), NOT_SENT))
  return (
    <div className="shown-body">
      {s.files && (s.compare ? <Pair id={s.id!} files={s.files} /> : <Suspense fallback={null}><Files s={s} files={s.files} host={host} send={send} at={at} setAt={setAt} /></Suspense>)}
      {s.ui && (
        <div className="shown-ui">
          <UiBlock json={s.ui} {...(s.waits && { onRun: async (action, value) => run({ action, value }), onSend: text => run({ action: 'send', value: text }) })} />
          {held && (
            <SecretAsk v={held.value} s={s} onKept={value => void said(send({ ...held, value }), NOT_SENT)}>
              <button type="button" className="link" onClick={() => void said(send(held), NOT_SENT)}>
                Send anyway
              </button>
            </SecretAsk>
          )}
        </div>
      )}
      {s.form && <Form s={s} send={send} onAsk={onAsk} vals={vals} setVals={setVals} />}
    </div>
  )
}

function Pair({ id, files }: { id: string; files: ShowRef[] }) {
  const got = [useFile(id, 0, stampOf(files[0])), useFile(id, 1, stampOf(files[1]))]
  const bad = got.find(g => g && 'error' in g) as { error: string } | undefined
  const src = got.map(g => (g && 'image' in g ? g.image : undefined))
  if (bad) return <p className="warn small">{bad.error}</p>
  if (got.every(g => g) && !(src[0] && src[1])) return <p className="warn small">Over 10 MB: too big to compare here</p>
  return <div className="shown-pair">{src[0] && src[1] && <ImageCompare src={[src[0], src[1]]} notes={[files[0].name, files[1].name]} />}</div>
}

function Files({ s, files, host, send, at, setAt }: { s: ShownWin; files: ShowRef[]; host?: ShownHost; send: Send; at: number; setAt: (n: number) => void }) {
  const n = Math.min(at, files.length - 1)
  const step = (by: number) => setAt((n + by + files.length) % files.length)
  useEffect(() => {
    if (files.length < 2) return
    const f = (e: KeyboardEvent) => (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.metaKey && !(e.target as Element | null)?.closest?.('input, textarea, select, video') && (e.preventDefault(), step(e.key === 'ArrowLeft' ? -1 : 1))
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [files.length, n])
  // the one shown in sight, the keyboard on it when it was on another
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = strip.current?.children[n] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (el && strip.current!.contains(document.activeElement)) el.focus({ preventScroll: true })
  }, [n])
  return (
    <>
      {files.length > 1 && (
        <div className="shown-strip">
          <div className="shown-thumbs" role="tablist" aria-label="Files" ref={strip}>
            {files.map((f, i) => (
              <button key={i} type="button" role="tab" aria-selected={i === n} aria-label={f.name} tabIndex={i === n ? 0 : -1} data-tip={f.path ?? f.name} onClick={() => setAt(i)}>
                <Thumb id={s.id!} f={f} n={i} />
              </button>
            ))}
          </div>
          <span className="small muted shown-strip-name">{`${files[n].name} · ${n + 1} of ${files.length}`}</span>
        </div>
      )}
      <One key={n} s={s} f={files[n]} n={n} host={host} send={send} />
    </>
  )
}

// a file's 56px square in the strip: a picture's own once the strip's drawn (a big one: its icon, never read for this)
const THUMB_MAX = 4 << 20
function Thumb({ id, f, n }: { id: string; f: ShowRef; n: number }) {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setIdle(true), 60 * n) // the one shown first
    return () => clearTimeout(t)
  }, [])
  const got = useFile(id, n, stampOf(f), !idle || f.kind !== 'image' || f.size > THUMB_MAX)
  return got && 'image' in got && got.image ? <img src={got.image} alt="" /> : <Icon name={shownIcon(f.kind, f.name)} size={22} />
}

function One({ s, f, n, host, send }: { s: ShownWin; f: ShowRef; n: number; host?: ShownHost; send: Send }) {
  const pane = f.kind === 'page' || f.kind === 'md' ? host?.pane(f) : undefined
  if (pane) return <Page s={s} f={f} pane={pane} send={send} />
  return <Plain s={s} f={f} n={n} abs={host?.abs(f)} say={s.tab ? host?.tab(s.tab)?.say : undefined} />
}

// an Excel workbook's sheets, a tab each; long ones as the daemon cut them
function Sheets({ sheets }: { sheets: NonNullable<FileContent['sheets']> }) {
  const [picked, setAt] = useState(0)
  const at = Math.min(picked, sheets.length - 1) // shown again with fewer sheets
  const [head, ...rows] = sheets[at].rows
  return (
    <div className="shown-sheets">
      {sheets.length > 1 && (
        <div className="seg" role="tablist" aria-label="Sheets">
          {sheets.map((x, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === at} className={i === at ? 'on' : ''} onClick={() => setAt(i)}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      <div className="md shown-sheet">
        {head ? (
          <table>
            <thead><tr>{head.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        ) : (
          <p className="muted small">{sheets[at].name} is empty.</p>
        )}
        {sheets[at].cut && <p className="muted small">The start of this sheet: open it in its app for the rest.</p>}
      </div>
    </div>
  )
}

// say: its agent's tab, still open: a PDF's notes go there
function Plain({ s, f, n, abs, say }: { s: ShownWin; f: ShowRef; n: number; abs?: string; say?: (text: string) => Promise<unknown> }) {
  const got = useFile(s.id!, n, stampOf(f))
  // V48: alone in its window: the window its size (shown.css .fit), in the px it shows at
  const at = useRef<HTMLDivElement>(null)
  const fit = (w: number, h: number) => {
    const m = at.current?.closest<HTMLElement>('.shown-modal.fit')
    const b = m && fitShowBox(w, h, innerWidth, innerHeight)
    if (b) m.style.setProperty('--show-w', `${b.width}px`), m.style.setProperty('--show-h', `${b.height}px`)
  }
  const pic = got && 'image' in got ? got.image : undefined
  useEffect(() => {
    if (!pic) return
    const img = new Image()
    img.onload = () => fit(img.naturalWidth, img.naturalHeight)
    img.src = pic
    return () => void (img.onload = null)
  }, [pic])
  const open = abs && (
    <div className="shown-file-do">
      {bridge?.quickLook && <button onClick={() => bridge!.quickLook!(abs)}>Quick Look</button>}
      {bridge?.openPath && <button onClick={() => void bridge!.openPath!(abs)}>Open</button>}
      {bridge?.reveal && <button onClick={() => void bridge!.reveal!(abs)}>Show in Finder</button>}
    </div>
  )
  if (!got) return <div className="shown-file" aria-busy="true" />
  if ('error' in got) return <p className="warn small">{got.error}</p>
  const view = shownView(f.kind, got)
  const ws = f.ws ?? s.ws
  if (got.image)
    return (
      <div className="art-big" data-zoom ref={at}>
        <BigPic src={got.image} alt={f.name} />
      </div>
    )
  if (got.src && f.kind === 'video') return <div className="shown-video" ref={at}><video src={got.src} controls playsInline onLoadedMetadata={e => fit(e.currentTarget.videoWidth, e.currentTarget.videoHeight)} /></div>
  if (view === 'audio') return <div className="shown-file"><Icon name="music" size={34} /><b>{f.name}</b><audio src={got.src} controls /></div>
  if (view === 'pdf') return <PdfView ws={ws ?? ''} path={f.path ?? f.name} doc={got.pdf!} here={f.wt ? 'workspace' : 'storage'} shot={ws ? png => api.call<string>('imageSave', { data: png, ext: 'png', ws }) : undefined} onSend={say} />
  if (view === 'doc') return <div className="shown-doc"><DocView doc={got.doc!} onOpen={abs && bridge?.openPath ? () => void bridge!.openPath!(abs) : undefined} /></div>
  if (view === 'slides') return <div className="shown-doc"><SlidesView deck={got.slides!} /></div>
  if (view === 'sheets') return <Sheets sheets={got.sheets!} />
  if (view === 'md') return <div className="shown-md"><Markdown src={got.text!} /></div>
  if (view === 'text') return <pre className="shown-text mono">{got.text}{got.cut && '\n…'}</pre>
  return (
    <div className="shown-file">
      <Icon name={shownIcon(f.kind, f.name)} size={34} />
      <b>{f.name}</b>
      <span className="muted small">{sizeOf(f.size)}</span>
      {got.why && <span className="small">{got.why}</span>}
      {open || got.why || <span className="muted small">{f.kind === 'page' ? (f.ws ? 'A page of the worktree opens on the Mac itself' : 'Laki shows the pages of a workspace: open this one in your browser') : 'Laki has no view of its own for it'}</span>}
    </div>
  )
}

// the theme's colors for the page's address, as it opens (shared/pageTheme.ts; a bot's page has its own: BotPage.tsx)
function colors() {
  const cs = getComputedStyle(document.documentElement)
  const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const bg = cs.getPropertyValue('--bg').trim()
  const c = (k: string) => (x ? hexOf(x, bg, cs.getPropertyValue(k).trim()) : '')
  return pageQuery({ bg: c('--bg'), panel: c('--panel'), fg: c('--fg'), muted: c('--muted'), accent: c('--accent'), border: c('--line'), scheme: cs.colorScheme.includes('dark') ? 'dark' : 'light' })
}
function Page({ s, f, pane, send }: { s: ShownWin; f: ShowRef; pane: Omit<ArtifactProps, 'onClose'>; send: Send }) {
  const frame = useRef<HTMLIFrameElement | null>(null)
  const [theme] = useState(colors)
  const [got, setGot] = useState<{ json: string; action?: string } | { error: string }>()
  const [read, setRead] = useState('') // the answer you've had time to see
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!f.live) return
    const on = (e: MessageEvent) => (a => a && setGot(a))(showAnswer(e, frame.current?.contentWindow, true))
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on) // closed: what it still says goes nowhere
  }, [f.live])
  const json = got && 'json' in got ? got.json : ''
  // one swapped as you reach for Send: the button waits half a second for you to see it
  useEffect(() => {
    setErr('')
    const t = setTimeout(() => setRead(json), 500)
    return () => clearTimeout(t)
  }, [json])
  const extra = f.live && got && (
    <div className="shown-answer" role="region" aria-label="The page's answer">
      {'error' in got ? (
        <span className="warn small">The page answered, and it can't be sent: {got.error}</span>
      ) : (
        <>
          <span className="small muted">The page's {'action' in got && got.action ? `${got.action}` : 'answer'}: it goes to {s.name} only when you click Send.</span>
          <pre className="mono">{json}</pre>
          {err && <span className="warn small">{err}</span>}
          <SecretAsk v={JSON.parse(json) as unknown} s={s} onKept={v => setGot({ json: JSON.stringify(v, null, 2) })} />
          <div className="shown-answer-do">
            <button type="button" onClick={() => setGot(undefined)}>
              Discard
            </button>
            <button type="button" className="primary" disabled={read !== json || !!s.updating} onClick={() => void send({ value: JSON.parse(json) as unknown, ...('action' in got && got.action && { action: got.action }) }).then(() => setGot(undefined)).catch((e: Error) => setErr(e.message))}>
              {secretKind(JSON.parse(json)) ? 'Send anyway' : 'Send'}
            </button>
          </div>
        </>
      )}
    </div>
  )
  return <ArtifactPane {...pane} {...(pane.page && { page: `${pane.page}${theme}&show=1&at=${Math.round(f.at)}` /* at: written anew by its agent, read anew */ })} bare frame={frame} extra={extra} onClose={() => {}} />
}

// the form: Send (the window's foot) is its submit; what won't do is said here and the window stays
function Form({ s, send, onAsk, vals, setVals }: Pick<Props, 's' | 'send' | 'onAsk' | 'vals' | 'setVals'>) {
  const fields = s.form!
  const vs: Vals = { ...Object.fromEntries(fields.map(f => [f.name, fieldStart(f)])), ...vals }
  const [err, setErr] = useState('')
  const [ask, setAsk] = useState(false) // a secret in it, said: the next Send sends it
  useEffect(() => onAsk(ask), [ask])
  const set = (k: string, v: string | boolean) => (setVals({ ...vs, [k]: v }), setErr(''), setAsk(false))
  return (
    <form
      id="shown-form"
      className="shown-form shown-fields"
      autoComplete="off"
      onSubmit={e => {
        e.preventDefault()
        const c = elicitContent(fields, vs)
        if (c.error) return setErr(c.error)
        if (!ask && secretKind(c.content)) return setAsk(true)
        send({ values: vs }).catch((x: Error) => setErr(x.message))
      }}
    >
      <ElicitFields
        fields={fields}
        vs={vs}
        set={set}
        layout="group"
        card={f =>
          f.cards && (
            <fieldset key={f.name} className="shown-cards">
              <legend>
                {f.title}
                {f.required && <span className="small muted"> required</span>}
              </legend>
              {f.cards.map(c => (
                <label key={c.value} className={`shown-card${vs[f.name] === c.value ? ' on' : ''}`}>
                  {typeof c.image === 'number' && <CardPic id={s.id!} n={c.image} alt={c.label} />}
                  <span className="shown-card-name">
                    <input type="radio" className="shown-radio" name={f.name} value={c.value} checked={vs[f.name] === c.value} onChange={() => set(f.name, c.value)} /> {c.label}
                  </span>
                  {c.text && <span className="small muted">{c.text}</span>}
                </label>
              ))}
            </fieldset>
          )
        }
      />
      {ask && <SecretAsk v={vs} s={s} onKept={v => (setVals(v), setAsk(false))} />}
      {err && <div className="need-err small" role="alert">{err}</div>}
    </form>
  )
}
function CardPic({ id, n, alt }: { id: string; n: number; alt: string }) {
  const got = useFile(id, n)
  return got && 'image' in got && got.image ? <img src={got.image} alt={alt} /> : null
}
