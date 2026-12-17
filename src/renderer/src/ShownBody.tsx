// F34, F35, A45: what a popup shows besides its words (Shown.tsx; daemon/showWhat.ts finds it): its files, each in the
// viewer its kind has (a picture that zooms, two compared, a video, a page or Markdown in the artifact viewer, a card for
// the rest), the UI kit's table or controls, a form. Loaded as the first one opens. A live page's answer (laki.answer,
// shared/showBridge.ts) is only a proposal: it shows here, in Laki's own frame, and goes as you click Send
import { useEffect, useRef, useState } from 'react'
import { elicitContent, fieldStart } from '../../shared/elicit'
import { pageQuery } from '../../shared/pageTheme'
import { showAnswer } from '../../shared/showBridge'
import type { ShowRef } from '../../shared/showQueue'
import { api, bridge } from './api'
import { ArtifactPane, type ArtifactProps } from './Artifacts'
import { hexOf } from './color'
import { ElicitFields } from './Elicit'
import { ImageCompare } from './ImageCompare'
import { Markdown } from './MarkdownView'
import type { ShownWin } from './Shown'
import type { FileContent } from './SidePanel'
import { said } from './text'
import { BigPic, Icon } from './ui'
import { UiBlock } from './UiBlock'
import './shown.css'

// the app's: a file's viewer (none: not one it can open here), and its path on this Mac (Quick Look, Finder)
export type ShownHost = { pane: (f: ShowRef) => Omit<ArtifactProps, 'onClose'> | undefined; abs: (f: ShowRef) => string | undefined }
const NOT_SENT = "Couldn't send it"
type Send = (p: { values?: unknown; value?: unknown; action?: string }) => Promise<unknown>
type Got = (FileContent & { src?: string }) | { error: string } | null

const sizeOf = (n: number) => (n < 1 << 20 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)
function useFile(id: string, n: number): Got {
  const [got, setGot] = useState<Got>(null)
  useEffect(() => {
    let on = true
    setGot(null)
    api.call<FileContent>('popupFile', { id, n, media: true }).then(c => on && setGot(c), (e: Error) => on && setGot({ error: e.message }))
    return () => void (on = false)
  }, [id, n])
  return got
}

export default function ShownBody({ s, host, send }: { s: ShownWin; host?: ShownHost; send: Send }) {
  return (
    <div className="shown-body">
      {s.files && (s.compare ? <Pair id={s.id!} files={s.files} /> : <Files s={s} files={s.files} host={host} send={send} />)}
      {s.ui && (
        <div className="shown-ui">
          <UiBlock json={s.ui} {...(s.waits && { onRun: (action, value) => said(send({ action, value }), NOT_SENT), onSend: text => void said(send({ action: 'send', value: text }), NOT_SENT) })} />
        </div>
      )}
      {s.form && <Form s={s} send={send} />}
    </div>
  )
}

function Pair({ id, files }: { id: string; files: ShowRef[] }) {
  const got = [useFile(id, 0), useFile(id, 1)]
  const bad = got.find(g => g && 'error' in g) as { error: string } | undefined
  const src = got.map(g => (g && 'image' in g ? g.image : undefined))
  if (bad) return <p className="warn small">{bad.error}</p>
  if (got.every(g => g) && !(src[0] && src[1])) return <p className="warn small">Over 10 MB: too big to compare here</p>
  return <div className="shown-pair">{src[0] && src[1] && <ImageCompare src={[src[0], src[1]]} notes={[files[0].name, files[1].name]} />}</div>
}

function Files({ s, files, host, send }: { s: ShownWin; files: ShowRef[]; host?: ShownHost; send: Send }) {
  const [at, setAt] = useState(0)
  const n = Math.min(at, files.length - 1)
  const step = (by: number) => setAt(i => (i + by + files.length) % files.length)
  useEffect(() => {
    if (files.length < 2) return
    const f = (e: KeyboardEvent) => (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.metaKey && !(e.target as Element | null)?.closest?.('input, textarea, select, video') && (e.preventDefault(), step(e.key === 'ArrowLeft' ? -1 : 1))
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [files.length])
  return (
    <>
      {files.length > 1 && (
        <div className="shown-names" role="tablist" aria-label="Files">
          {files.map((f, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === n} className={i === n ? 'on' : ''} data-tip={f.path ?? f.name} onClick={() => setAt(i)}>
              {f.name}
            </button>
          ))}
        </div>
      )}
      <One key={n} s={s} f={files[n]} n={n} host={host} send={send} />
    </>
  )
}

function One({ s, f, n, host, send }: { s: ShownWin; f: ShowRef; n: number; host?: ShownHost; send: Send }) {
  const pane = f.kind === 'page' || f.kind === 'md' ? host?.pane(f) : undefined
  if (pane) return <Page s={s} f={f} pane={pane} send={send} />
  return <Plain id={s.id!} f={f} n={n} abs={host?.abs(f)} />
}

function Plain({ id, f, n, abs }: { id: string; f: ShowRef; n: number; abs?: string }) {
  const got = useFile(id, n)
  const open = abs && (
    <div className="shown-file-do">
      {bridge?.quickLook && <button onClick={() => bridge!.quickLook!(abs)}>Quick Look</button>}
      {bridge?.openPath && <button onClick={() => void bridge!.openPath!(abs)}>Open</button>}
      {bridge?.reveal && <button onClick={() => void bridge!.reveal!(abs)}>Show in Finder</button>}
    </div>
  )
  if (!got) return <div className="shown-file" aria-busy="true" />
  if ('error' in got) return <p className="warn small">{got.error}</p>
  if (got.image)
    return (
      <div className="art-big" data-zoom>
        <BigPic src={got.image} alt={f.name} />
      </div>
    )
  if (got.src && f.kind === 'video') return <video className="shown-video" src={got.src} controls playsInline />
  if (typeof got.text === 'string' && f.kind === 'md') return <div className="shown-md"><Markdown src={got.text} /></div>
  if (typeof got.text === 'string' && f.kind !== 'page') return <pre className="shown-text mono">{got.text}{got.cut && '\n…'}</pre>
  return (
    <div className="shown-file">
      <Icon name={f.kind === 'video' ? 'film' : 'file'} size={34} />
      <b>{f.name}</b>
      <span className="muted small">{sizeOf(f.size)}</span>
      {open || <span className="muted small">{f.kind === 'page' ? (f.ws ? 'A page of the worktree opens on the Mac itself' : 'Laki shows the pages of a workspace: open this one in your browser') : 'Laki has no view of its own for it'}</span>}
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
  const [got, setGot] = useState<{ json: string } | { error: string }>()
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
          <span className="small muted">The page's answer: it goes to {s.name} only when you click Send.</span>
          <pre className="mono">{json}</pre>
          {err && <span className="warn small">{err}</span>}
          <div className="shown-answer-do">
            <button type="button" onClick={() => setGot(undefined)}>
              Discard
            </button>
            <button type="button" className="primary" disabled={read !== json} onClick={() => void send({ value: JSON.parse(json) as unknown }).catch((e: Error) => setErr(e.message))}>
              Send
            </button>
          </div>
        </>
      )}
    </div>
  )
  return <ArtifactPane {...pane} {...(pane.page && { page: `${pane.page}${theme}&show=1` })} bare frame={frame} extra={extra} onClose={() => {}} />
}

// the form: Send (the window's foot) is its submit; what won't do is said here and the window stays
function Form({ s, send }: { s: ShownWin; send: Send }) {
  const fields = s.form!
  const [vs, setVs] = useState<Record<string, string | boolean>>(() => Object.fromEntries(fields.map(f => [f.name, fieldStart(f)])))
  const [err, setErr] = useState('')
  const set = (k: string, v: string | boolean) => (setVs(o => ({ ...o, [k]: v })), setErr(''))
  return (
    <form
      id="shown-form"
      className="shown-form elicit-strip secret-strip"
      autoComplete="off"
      onSubmit={e => {
        e.preventDefault()
        const c = elicitContent(fields, vs)
        if (c.error) return setErr(c.error)
        send({ values: vs }).catch((x: Error) => setErr(x.message))
      }}
    >
      <ElicitFields
        fields={fields}
        vs={vs}
        set={set}
        card={f =>
          f.cards && (
            <fieldset key={f.name} className="shown-cards">
              <legend>
                {f.title}
                {f.required && ' *'}
              </legend>
              {f.cards.map(c => (
                <label key={c.value} className={`shown-card${vs[f.name] === c.value ? ' on' : ''}`}>
                  {typeof c.image === 'number' && <CardPic id={s.id!} n={c.image} alt={c.label} />}
                  <span className="shown-card-name">
                    <input type="radio" name={f.name} value={c.value} checked={vs[f.name] === c.value} onChange={() => set(f.name, c.value)} /> {c.label}
                  </span>
                  {c.text && <span className="small muted">{c.text}</span>}
                </label>
              ))}
            </fieldset>
          )
        }
      />
      {err && <div className="need-err small" role="alert">{err}</div>}
    </form>
  )
}
function CardPic({ id, n, alt }: { id: string; n: number; alt: string }) {
  const got = useFile(id, n)
  return got && 'image' in got && got.image ? <img src={got.image} alt={alt} /> : null
}
