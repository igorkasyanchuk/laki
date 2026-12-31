// A workflow's Show you block (daemon/workflow.ts' popup): a window over the app with what the run shows you, read and
// closed (Esc, Close). HTML goes in a sandboxed frame: no scripts, nothing it loads but pictures, links open in the
// browser (main's window-open handler); anything else is Markdown.
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react'
import { api } from './api'
import type { Digest, DigestRow } from '../../shared/types'
import { secretsIn } from '../../shared/secrets'
import { CARDS_UP, type ShowAnswer, showCards, showReply, type ShowItem, type Shows, showSaid } from '../../shared/showQueue'
import { hhmm } from '../../shared/tray'
import { Folded, Markdown } from './MarkdownView'
import { Modal } from './panels'
import type { ShownHost } from './ShownBody'
import { secretHintOn } from './secretHint'
import { said } from './text'
import { Icon, IconButton, useFlip } from './ui'

const ShownBody = lazy(() => import('./ShownBody')) // F34: files, a live page, a form: loaded as the first one opens

// A20: a popup's (laki_show) too: no run, its id and choices (popupAnswer)
export type ShownWin = Omit<ShowItem, 'key'> & { key?: number }
// its answer; true: nothing waits for it any more (R65: its time ran out, Laki restarted, answered in another window)
const popupAnswer = (id: string, p: ShowAnswer = {}) => api.call<{ gone?: boolean }>('popupAnswer', { id, ...p }).then(r => !!r?.gone)
const letGo = (id: string) => void popupAnswer(id).catch(e => console.warn(`popup ${id}: ${(e as Error).message}`)) // ×: gone here either way

// U56: where you were before one of these took the keyboard (its window, or a click on its card): back there once it goes
let before: HTMLElement | null = null
if (typeof window !== 'undefined') window.addEventListener('focusin', e => (t => !t.closest?.('.shown-pops, .shown-modal') && (before = t))(e.target as HTMLElement))
const refocus = () => requestAnimationFrame(() => document.activeElement === document.body && before?.isConnected && before.focus({ preventScroll: true }))

const EARLY_MS = 400 // a window up for less than this takes no answer and doesn't close
// the frame's page: the app's colors and fonts as they are now
function page(body: string) {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string) => cs.getPropertyValue(n).trim()
  const csp = "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src https: data:"
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>
body { margin: 0; padding: 16px 18px; font: 14px/1.55 ${v('--ui-font')}; color: ${v('--fg')}; background: ${v('--panel')}; overflow-wrap: anywhere; }
a { color: ${v('--accent')}; } pre, code { font-family: ${v('--mono')}; font-size: 12.5px; } pre { overflow-x: auto; }
img { max-width: 100%; } table { border-collapse: collapse; } td, th { border: 1px solid ${v('--line')}; padding: 4px 8px; } hr { border: none; border-top: 1px solid ${v('--line')}; }
</style></head><body>${body}</body></html>`
}

// host: the app's (its files' viewers, the tab that showed it); onTouched: you typed in its form (showQueue.ts' dirty)
// onAside: it waits on as a card
const typedIn = new Map<string, Record<string, string | boolean>>() // what you typed in each one's form, while it's a card
const CAPSULE_MAX = 18 // V58: a choice's letters at most for the capsule

export function ShownDialog({ s, left, host, onOpenRun, onTouched, onAside, onClose }: { s: ShownWin; left?: number; host?: ShownHost; onOpenRun?: () => void; onTouched?: () => void; onAside?: () => void; onClose: () => void }) {
  const closed = useCallback(() => (typedIn.delete(s.id ?? ''), onClose()), [s.id, onClose])
  // it came up under the pointer (the next one in turn takes the same place): a double-click's second press, or a click
  // meant for what was there, neither answers it nor closes it
  const since = useRef(0)
  useLayoutEffect(() => void (since.current = performance.now()), [s.key])
  const early = () => performance.now() - since.current < EARLY_MS
  // a popup's: Close answers it (none)
  const close = useCallback(() => void (early() || (s.id && !s.stale && letGo(s.id), closed())), [s.id, s.stale, closed])
  // U56: the keyboard on the window itself, never on a choice: a ⏎ meant for a terminal picks nothing. The next one in
  // turn takes the same window, so the focus still goes back where it was once the last closes (panels.tsx Modal)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.closest<HTMLElement>('.modal')?.focus({ preventScroll: true }), [s.key])
  useEffect(() => () => void refocus(), [])
  const rich = !!(s.files || s.ui || s.form)
  return (
    <Modal title={s.title} chromeless of={s.key} className={`widget-modal shown-modal${lone(s) ? ' fit' : s.files ? ' l' : ''}${rich ? ' rich' : ''}`} onClose={close}>
      <ShownIn key={s.key} s={s} box={box} left={left} host={host} early={early} onOpenRun={onOpenRun} onTouched={onTouched} onAside={onAside} onClose={close} closed={closed} />
    </Modal>
  )
}
// any picture as a PNG the editor opens (an SVG or a WebP too)
async function pngOf(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight })
  c.getContext('2d')!.drawImage(img, 0, 0)
  return c.toDataURL('image/png')
}
// V48: one picture or video and nothing beside it: its window is as big as it is (ShownBody's Plain says how big)
const lone = (s: ShownWin) => s.files?.length === 1 && /^(image|video)$/.test(s.files[0].kind) && !s.body && !s.ui && !s.form
// what one of them has: its state goes with it as the next comes up
const CHANGED_MS = 500 // A46: its choices changed under the pointer: none taken for this long
function ShownIn({ s, box, left, host, early, onOpenRun, onTouched, onAside, onClose, closed }: { s: ShownWin; box: RefObject<HTMLDivElement | null>; left?: number; host?: ShownHost; early: () => boolean; onOpenRun?: () => void; onTouched?: () => void; onAside?: () => void; onClose: () => void; closed: () => void }) {
  const [ask, setAsk] = useState(false) // S55: there's a secret in it: its Send says so
  const [busy, setBusy] = useState(false) // an answer on its way
  const [sending, setSending] = useState(false) // a file on its way to the phone: the answer needn't wait for it
  const [err, setErr] = useState('')
  const [lost, setLost] = useState<ShowAnswer>() // the answer nothing waited for
  const [vals, setVals] = useState(() => typedIn.get(s.id ?? '')) // its form's, once you changed one
  const [at, setAt] = useState(0) // the file you look at
  const tab = s.tab ? host?.tab(s.tab) : undefined
  // a choice, a form's values, a page's value: the daemon checks them, and what it refuses keeps the window
  const send = async (p: ShowAnswer) => {
    // R80: refused, not dropped: what asked (a page's Send, a form) keeps its answer and says why
    if (early() || busy || s.updating) throw new Error(s.updating ? `${s.name} is updating it: send it once it has` : busy ? 'an answer is on its way' : 'it just opened: try again')
    if (s.stale || !s.id) return setLost(p)
    setBusy(true)
    setErr('')
    try {
      const r = await api.call<{ gone?: boolean; open?: boolean }>('popupAnswer', { id: s.id, ...p })
      if (r?.gone) setLost(p)
      else if (!r?.open) closed() // A69: a stay window stays (Updating, till its agent changes it)
    } finally {
      setBusy(false)
    }
  }
  const pick = (choice: string) => void send({ choice }).catch((e: Error) => setErr(`Couldn't send it: ${e.message}`))
  const choices = s.choices ?? []
  const [moved, setMoved] = useState(false)
  // V58: two to four short choices are one capsule (.seg: Frosted's thumb slides to the one picked, slide.ts), a longer
  // one or a fifth a column of buttons as before; 1–9 pick by their place either way
  const capsule = choices.length >= 2 && choices.length <= 4 && choices.every(c => c.length <= CAPSULE_MAX)
  const [hot, setHot] = useState(0)
  useEffect(() => {
    if (!choices.length || choices.length > 9 || moved) return // choices that just changed: a key meant for the old ones picks nothing
    const k = (e: KeyboardEvent) => {
      const n = Number(e.key)
      const t = e.target as HTMLElement | null
      // never a box's (a terminal's too), nor a Needs you card's own 1–9; it shows without taking the focus, so elsewhere it's its
      if (!(n >= 1 && n <= choices.length) || e.metaKey || e.ctrlKey || e.altKey || t?.closest?.('input, textarea, select, [contenteditable], .need')) return
      e.preventDefault()
      setHot(n - 1)
      pick(choices[n - 1])
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [choices.join('\n'), busy, moved])
  const was = useRef(choices.join('\0'))
  useEffect(() => {
    if (was.current === choices.join('\0')) return
    was.current = choices.join('\0')
    setMoved(true)
    const t = setTimeout(() => setMoved(false), CHANGED_MS)
    return () => (clearTimeout(t), setMoved(false))
  }, [choices.join('\0')])
  // R65, R66: nothing waits any more: what you picked or typed, to copy or to send as a message
  const gone = !busy && (!!s.stale || !!lost)
  const words = gone && (lost ?? (vals && { values: vals }))
  const text = words ? showSaid(s, words) : ''
  const say = (t: string) => {
    if (!ask && secretHintOn() && secretsIn(t).length) return setAsk(true)
    setBusy(true)
    void tab!.say(t).then(closed, (e: Error) => (setErr(`Couldn't send it: ${e.message}`), setBusy(false)))
  }
  // F38: Draw and reply: the picture you look at (of two compared, the after), marked up in the app's editor, then in its
  // agent's prompt, not sent; the window out of the way (one that waits: a card)
  const pic = s.compare ? 1 : Math.min(at, (s.files?.length ?? 1) - 1)
  const [drawing, setDrawing] = useState(false)
  const draw = async () => {
    const got = await api.call<{ image?: string }>('popupFile', { id: s.id, n: pic, media: true })
    if (!got.image) throw new Error('over 10 MB')
    if (await tab!.draw!(await pngOf(got.image))) (told || s.stale || !onAside ? onClose : onAside)(), tab!.go()
  }
  const phone = s.files && host?.phone(s.files[Math.min(at, s.files.length - 1)])
  const rich = !!(s.files || s.ui || s.form)
  const html = /^\s*</.test(s.body)
  const doc = useMemo(() => (html ? page(s.body) : ''), [s.body, html])
  const told = !s.waits && !choices.length // it only shows
  return (
    <>
      <div className="widget-modal-head" ref={box}>
        <b className="shown-title">{s.title}</b>
        {tab ? (
          <button type="button" className="link small shown-from" data-tip="Go to its tab" onClick={() => (told || s.stale || !onAside ? onClose() : onAside(), tab.go())}>
            {s.name}
          </button>
        ) : (
          <span className="muted small">{s.name}</span>
        )}
        <span className="spacer" />
        {tab?.draw && s.files?.[pic]?.kind === 'image' && <IconButton icon="pencil" title={`Draw and reply: mark ${s.compare ? 'the after' : 'it'} up, and it goes into ${tab.name}'s prompt`} disabled={drawing} onClick={() => (setDrawing(true), void said(draw(), "Couldn't draw on it").finally(() => setDrawing(false)))} />}
        {phone && <IconButton icon="phone" title="Send to phone" disabled={sending} onClick={() => (setSending(true), void phone().finally(() => setSending(false)))} />}
        {!!left && <span className="muted small">{left} more</span>}
        {onOpenRun && s.run && <IconButton icon="flow" title="Open the run" onClick={onOpenRun} />}
        <IconButton icon="x" title="Close (Esc)" onClick={onClose} />
      </div>
      {rich && !s.body ? null : html ? (
        <iframe className="shown-frame" title={s.title} sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={doc} />
      ) : (
        <div className="shown-md">
          <Markdown src={s.body} />
        </div>
      )}
      {rich && (
        <Suspense fallback={<div className="shown-body" aria-busy="true" />}>
          <ShownBody s={s} host={host} send={send} vals={vals} setVals={v => (setVals(v), s.id && typedIn.set(s.id, v), onTouched?.())} onAsk={setAsk} at={at} setAt={setAt} />
        </Suspense>
      )}
      {gone && (
        <div className="secret-hint small shown-gone" role="alert">
          <Icon name="clock" size={13} /> The agent stopped waiting.{words ? (tab ? ' Your answer can still go as a message.' : ' You can still copy your answer.') : ''}
        </div>
      )}
      {s.updating && <div className="muted small shown-gone" role="status">Updating…</div> /* A69: answered, its agent changes it next */}
      {err && <div className="need-err small shown-gone" role="alert">{err}</div>}
      {told && tab && <ShownReply name={tab.name} onSend={t => tab.say(showReply(t, s.compare ? (s.files ?? []) : (s.files ?? []).slice(at, at + 1)))} />}
      <div className="shown-foot">
        {gone ? (
          <>
            <button type="button" onClick={onClose}>
              Close
            </button>
            {words && (
              <button type="button" onClick={() => void said(navigator.clipboard.writeText(text).then(closed), "Couldn't copy it")}>
                Copy answer
              </button>
            )}
            {words && tab && (
              <button type="button" className="primary" disabled={busy} onClick={() => say(text)}>
                {ask ? 'Send anyway' : 'Send as a message'}
              </button>
            )}
          </>
        ) : s.form ? (
          <>
            <button type="button" onClick={onClose}>
              Close
            </button>
            <button type="submit" form="shown-form" className="primary" disabled={busy || !!s.updating}>
              {ask ? 'Send anyway' : 'Send'}
            </button>
          </>
        ) : capsule ? (
          <div className="seg shown-seg" role="group" aria-label="Choices">
            {choices.map((c, i) => (
              <button key={c} type="button" className={i === hot ? 'on' : undefined} aria-current={i === hot ? 'true' : undefined} aria-keyshortcuts={String(i + 1)} disabled={busy || moved || !!s.updating} onClick={() => (setHot(i), pick(c))}>
                {c}
              </button>
            ))}
          </div>
        ) : choices.length ? (
          choices.map((c, i) => (
            <button key={c} className={i === 0 ? 'primary' : undefined} disabled={busy || moved || !!s.updating} onClick={() => pick(c)}>
              {c}
            </button>
          ))
        ) : (
          <button className={s.waits ? undefined : 'primary'} onClick={onClose}>
            {left ? 'Next' : 'Close'}
          </button>
        )}
      </div>
    </>
  )
}
// U62: a word back to the agent about what it shows, when it asked for none: it knows which file you looked at
function ShownReply({ name, onSend }: { name: string; onSend: (text: string) => Promise<unknown> }) {
  const [text, setText] = useState<string>()
  const [busy, setBusy] = useState(false)
  if (text === undefined)
    return (
      <button type="button" className="link small shown-reply" onClick={() => setText('')}>
        Reply to {name}…
      </button>
    )
  const go = () => (setBusy(true), void said(onSend(text.trim()).then(() => setText(undefined)), "Couldn't send it").finally(() => setBusy(false)))
  return (
    <form className="shown-reply" onSubmit={e => (e.preventDefault(), text.trim() && go())}>
      <input autoFocus value={text} aria-label={`Reply to ${name}`} placeholder={`Reply to ${name}`} onChange={e => setText(e.target.value)} />
      <button type="submit" disabled={busy || !text.trim()}>
        Send
      </button>
    </form>
  )
}

// U59: the corner's pile: a click within EARLY_MS of a card appearing or moving is one meant for what was there (a key's
// press, detail 0, is always yours); those that come while the pointer is over it wait (hold), so nothing moves under it;
// one that goes lets the others glide to their place (V49). There while it's empty too, clicks through it (.shown-pops):
// a screen reader reads what comes into a region it knows (U148)
function Pile({ order, empty, hold, children }: { empty: boolean; order: string; hold?: (on: boolean) => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const since = useRef(0)
  useLayoutEffect(() => void (since.current = performance.now()), [order])
  useFlip(box, '.shown-pops')
  const off = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => void (empty && (clearTimeout(off.current), hold?.(false))), [empty]) // the last card closed under the pointer: no leave comes
  useEffect(() => () => clearTimeout(off.current), [])
  return (
    <div
      ref={box}
      className="shown-pops"
      role="status"
      aria-atomic={false}
      onClickCapture={e => e.detail > 0 && performance.now() - since.current < EARLY_MS && (e.preventDefault(), e.stopPropagation())}
      onPointerEnter={() => (clearTimeout(off.current), hold?.(true))}
      onPointerLeave={() => void (off.current = setTimeout(() => hold?.(false), 200))} // the gap between two cards
    >
      {children}
    </div>
  )
}

// a Show you's or an end's popover: a card in the window's corner, the run going on. HTML shows as its words (DOMParser
// runs nothing); Show opens it as the window
const words = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''
export function ShownPops({ shows, notices = [], onShow, onOpenRun, onClose }: { shows: Shows; notices?: ReactElement[] /* each with its key */; onShow: (key: number) => void; onOpenRun: (p: ShowItem) => void; onClose: (key: number) => void }) {
  const [all, setAll] = useState(false) // the ones past CARDS_UP too
  useEffect(() => void (shows.cards.length <= CARDS_UP && setAll(false)), [shows.cards.length]) // a later pile folds again
  const [held, setHeld] = useState<{ cards: number[]; notes: string[] }>() // what was drawn as the pointer came over them
  const { cards: pops, more, from } = showCards(shows, all ? Infinity : undefined, held?.cards)
  const notes = held ? notices.filter(n => held.notes.includes(String(n.key))) : notices
  const late = more + notices.length - notes.length
  const drawn = { cards: pops.map(p => p.key), notes: notes.map(n => String(n.key)) }
  return (
    <Pile empty={!pops.length && !notices.length && !more} order={[...drawn.notes, ...drawn.cards].join()} hold={on => setHeld(on ? drawn : undefined)}>
      {notes}
      {pops.map(p => (
        <PopCard key={p.key} p={p} onShow={() => onShow(p.key)} onOpenRun={() => onOpenRun(p)} onClose={() => (onClose(p.key), refocus())} />
      ))}
      {late > 0 && (
        <button type="button" className="shown-pop shown-more" data-flip="more" onClick={() => (setAll(true), setHeld(undefined))}>
          +{late} more{from.length > 0 && `: ${from.slice(0, 3).join(', ')}${from.length > 3 ? '…' : ''}`}
        </button>
      )}
    </Pile>
  )
}
function PopCard({ p, onShow, onOpenRun, onClose }: { p: ShowItem; onShow: () => void; onOpenRun: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const pick = (choice: string) => {
    setBusy(true)
    void said(
      popupAnswer(p.id!, { choice }).then(gone => {
        onClose()
        if (gone) throw new Error(`“${choice}” didn't go: the agent stopped waiting for “${p.title}”`)
      }),
    ).finally(() => setBusy(false))
  }
  return (
    <div className="shown-pop" data-flip={p.key}>
      <div className="shown-pop-head">
        <Icon name={p.run ? 'flow' : 'bell'} />
        <b className="shown-title">{p.title}</b>
        <span className="spacer" />
        <IconButton icon="x" title="Close" onClick={() => (p.id && !p.stale && letGo(p.id), onClose())} />
      </div>
      {p.body ? (
        <div className="shown-pop-body">
          <Folded text={/^\s*</.test(p.body) ? words(p.body) : p.body} lines={4} />
        </div>
      ) : (
        p.files && <div className="shown-pop-body muted small">{p.files.map(f => f.name).join(', ')}</div>
      )}
      <div className="shown-pop-foot">
        <span className="muted small">{p.stale ? 'The agent stopped waiting' : p.name}</span>
        <span className="spacer" />
        {(p.body || p.files || p.ui || p.form) && (
          <button className="link" onClick={onShow}>
            Show
          </button>
        )}
        {p.run && (
          <button className="link" onClick={onOpenRun}>
            Open the run
          </button>
        )}
        {!p.stale &&
          p.choices?.map((c, i) => (
            <button key={c} className={i === 0 ? 'primary' : undefined} disabled={busy} onClick={() => pick(c)}>
              {c}
            </button>
          ))}
      </div>
    </div>
  )
}

// laki notice's card (daemon/alerts.ts): its words, × closes it, a choice answers it (the caller gets it), Open goes to
// the session it's about (--to: a tab, or a workspace without an agent; else the one that sent it)
export type Notice = { id: string; title: string; text: string; choices: string[]; tab?: string; to?: { ws: string; tab?: string; name: string } }

// a window's notices, from the daemon's events: it sends them again to a window as it connects, so a connection that
// opens starts over (a daemon started again has none: their waits failed). answer: × (none) or a choice, gone here at
// once, then in every window (alertDone)
export function useNotices() {
  const [notices, setNotices] = useState<Notice[]>([])
  useEffect(
    () =>
      api.on(m => {
        if (m.ev === 'open') setNotices([])
        else if (m.ev === 'notice') setNotices(q => (q.some(n => n.id === m.id) ? q : [...q, m as unknown as Notice]))
        else if (m.ev === 'alertDone') setNotices(q => q.filter(n => n.id !== m.id))
      }),
    [],
  )
  const answer = (n: Notice, choice?: string) => (setNotices(q => q.filter(x => x.id !== n.id)), void api.call('alertAnswer', { id: n.id, ...(choice !== undefined && { choice }) }).catch(() => {}))
  return { notices, answer }
}

// a floated window's (a tab's, Laki AI's, the simulator's): the same cards, without Open (the app's window has it)
export function FloatNotices() {
  const { notices, answer } = useNotices()
  return (
    <Pile empty={!notices.length} order={notices.map(n => n.id).join()}>
      {notices.map(n => (
        <NoticeCard key={n.id} n={n} onAnswer={c => answer(n, c)} />
      ))}
    </Pile>
  )
}
// U8: what happened while it was quiet, once it's over: who waits, what ended, which PRs moved; a row opens its tab
// (a PR's: its workspace); kept until closed
export function DigestCard({ d, onOpen, onClose }: { d: Digest; onOpen: (r: DigestRow) => void; onClose: () => void }) {
  return (
    <div className="shown-pop digest" data-flip="digest" role="region" aria-label="What happened while it was quiet">
      <div className="shown-pop-head">
        <Icon name="moon" />
        <b className="shown-title">
          While it was quiet ({hhmm(d.since)} to {hhmm(d.until)})
        </b>
        <span className="spacer" />
        <IconButton icon="x" title="Close" onClick={onClose} />
      </div>
      <div className="shown-pop-body">
        {!d.rows.length && <span className="muted">Nothing finished, asked or moved.</span>}
        {([['wait', 'Waiting for you'], ['done', 'Finished'], ['pr', 'Pull requests']] as const).map(([k, title]) =>
          (rows =>
            rows.length > 0 && (
              <div key={k} className="digest-group">
                <div className="digest-title">
                  {title} · {rows.length}
                </div>
                {rows.map((r, i) => (
                  <button key={i} type="button" className="digest-row" onClick={() => onOpen(r)}>
                    <b>{r.name}</b>
                    {r.text && <span>{r.text}</span>}
                  </button>
                ))}
              </div>
            ))(d.rows.filter(r => r.kind === k)),
        )}
      </div>
    </div>
  )
}

export function NoticeCard({ n, onAnswer, onOpen }: { n: Notice; onAnswer: (choice?: string) => void; onOpen?: () => void }) {
  return (
    <div className="shown-pop" data-flip={n.id}>
      <div className="shown-pop-head">
        <Icon name="bell" />
        <b className="shown-title">{n.title}</b>
        <span className="spacer" />
        <IconButton icon="x" title={n.choices.length ? 'Close without an answer' : 'Close'} onClick={() => onAnswer()} />
      </div>
      <div className="shown-pop-body">
        <Folded text={n.text} lines={6} />
      </div>
      {(n.to || onOpen || n.choices.length > 0) && (
        <div className="shown-pop-foot notice-foot">
          {n.to && <span className="muted small">for {n.to.name}</span>}
          <span className="spacer" />
          {onOpen && (
            <button className="link" onClick={onOpen}>
              Open
            </button>
          )}
          {n.choices.map((c, i) => (
            <button key={c} className={i === 0 ? 'primary' : undefined} onClick={() => onAnswer(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
