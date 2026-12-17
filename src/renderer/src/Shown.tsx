// A workflow's Show you block (daemon/workflow.ts' popup): a window over the app with what the run shows you, read and
// closed (Esc, Close). HTML goes in a sandboxed frame: no scripts, nothing it loads but pictures, links open in the
// browser (main's window-open handler); anything else is Markdown.
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from './api'
import type { Digest, DigestRow } from '../../shared/types'
import { CARDS_UP, showCards, type ShowItem, type Shows } from '../../shared/showQueue'
import { hhmm } from '../../shared/tray'
import { Folded, Markdown } from './MarkdownView'
import { Modal } from './panels'
import type { ShownHost } from './ShownBody'
import { Icon, IconButton } from './ui'

const ShownBody = lazy(() => import('./ShownBody')) // F34: files, a live page, a form: loaded as the first one opens

// A20: a popup's (laki_show) too: no run, its id and choices (popupAnswer)
export type ShownWin = Omit<ShowItem, 'key'>
const popupAnswer = (id: string, choice?: string) => void api.call('popupAnswer', { id, ...(choice !== undefined && { choice }) }).catch(e => console.warn(`popup ${id}: ${(e as Error).message}`)) // gone already: answered in another window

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

export function ShownDialog({ s, left, host, onOpenRun, onClose: closed }: { s: ShownWin; left?: number; host?: ShownHost; onOpenRun?: () => void; onClose: () => void }) {
  // it came up under the pointer (the next one in turn takes the same place): a double-click's second press, or a click
  // meant for what was there, neither answers it nor closes it
  const since = useRef(0)
  useLayoutEffect(() => void (since.current = performance.now()), [s])
  const early = () => performance.now() - since.current < EARLY_MS
  // a popup's: Close answers it (none), a choice with that choice
  const onClose = useCallback(() => void (early() || (s.id && popupAnswer(s.id), closed())), [s.id, closed])
  const pick = (c: string) => void (early() || (s.id && popupAnswer(s.id, c), closed()))
  // a form's values, a page's value: the daemon checks them, and what it refuses keeps the window
  const send = async (p: object) => {
    if (early()) return
    const r = await api.call<{ gone?: boolean }>('popupAnswer', { id: s.id, ...p })
    if (r?.gone) throw new Error("Nothing waits for this any more: its time ran out, or Laki restarted. It didn't go")
    closed()
  }
  const rich = !!(s.files || s.ui || s.form)
  // U56: the keyboard on the window itself, never on a choice: a ⏎ meant for a terminal picks nothing. The next one in
  // turn takes the same window, so the focus still goes back where it was once the last closes (panels.tsx Modal)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.closest<HTMLElement>('.modal')?.focus({ preventScroll: true }), [s])
  useEffect(() => () => void refocus(), [])
  const html = /^\s*</.test(s.body)
  const doc = useMemo(() => (html ? page(s.body) : ''), [s.body, html])
  return (
    <Modal title={s.title} chromeless className={`widget-modal shown-modal${s.files ? ' l' : ''}${rich ? ' rich' : ''}`} onClose={onClose}>
        <div className="widget-modal-head" ref={box}>
          <b className="shown-title">{s.title}</b>
          <span className="muted small">{s.name}</span>
          <span className="spacer" />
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
            <ShownBody key={s.id} s={s} host={host} send={send} />
          </Suspense>
        )}
        <div className="shown-foot">
          {s.form && (
            <button type="button" onClick={onClose}>
              Close
            </button>
          )}
          {s.form ? (
            <button type="submit" form="shown-form" className="primary">
              Send
            </button>
          ) : s.choices?.length ? (
            s.choices.map((c, i) => (
              <button key={c} className={i === 0 ? 'primary' : undefined} onClick={() => pick(c)}>
                {c}
              </button>
            ))
          ) : (
            <button className={s.waits ? undefined : 'primary'} onClick={onClose}>
              {left ? 'Next' : 'Close'}
            </button>
          )}
        </div>
    </Modal>
  )
}

// a Show you's or an end's popover: a card in the window's corner, the run going on. HTML shows as its words (DOMParser
// runs nothing); Show opens it as the window
const words = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''
export function ShownPops({ shows, notices, onShow, onOpenRun, onClose }: { shows: Shows; notices?: ReactNode; onShow: (key: number) => void; onOpenRun: (p: ShowItem) => void; onClose: (key: number) => void }) {
  const [all, setAll] = useState(false) // the ones past CARDS_UP too
  useEffect(() => void (shows.cards.length <= CARDS_UP && setAll(false)), [shows.cards.length]) // a later pile folds again
  const { cards: pops, more, from } = showCards(shows, all ? Infinity : undefined)
  if (!pops.length && !notices) return null
  return (
    <div className="shown-pops" role="status">
      {notices}
      {pops.map(p => (
        <div key={p.key} className="shown-pop">
          <div className="shown-pop-head">
            <Icon name={p.run ? 'flow' : 'bell'} />
            <b className="shown-title">{p.title}</b>
            <span className="spacer" />
            <IconButton icon="x" title="Close" onClick={() => (p.id && popupAnswer(p.id), onClose(p.key), refocus())} />
          </div>
          {p.body ? (
            <div className="shown-pop-body">
              <Folded text={/^\s*</.test(p.body) ? words(p.body) : p.body} lines={4} />
            </div>
          ) : (
            p.files && <div className="shown-pop-body muted small">{p.files.map(f => f.name).join(', ')}</div>
          )}
          <div className="shown-pop-foot">
            <span className="muted small">{p.name}</span>
            <span className="spacer" />
            {(p.body || p.files || p.ui || p.form) && (
              <button className="link" onClick={() => onShow(p.key)}>
                Show
              </button>
            )}
            {p.run && (
              <button className="link" onClick={() => onOpenRun(p)}>
                Open the run
              </button>
            )}
            {p.choices?.map((c, i) => (
              <button key={c} className={i === 0 ? 'primary' : undefined} onClick={() => (popupAnswer(p.id!, c), onClose(p.key), refocus())}>
                {c}
              </button>
            ))}
          </div>
        </div>
      ))}
      {more > 0 && (
        <button type="button" className="shown-pop shown-more" onClick={() => setAll(true)}>
          +{more} more{from.length > 0 && `: ${from.slice(0, 3).join(', ')}${from.length > 3 ? '…' : ''}`}
        </button>
      )}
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
  if (!notices.length) return null
  return (
    <div className="shown-pops" role="status">
      {notices.map(n => (
        <NoticeCard key={n.id} n={n} onAnswer={c => answer(n, c)} />
      ))}
    </div>
  )
}
// U8: what happened while it was quiet, once it's over: who waits, what ended, which PRs moved; a row opens its tab
// (a PR's: its workspace); kept until closed
export function DigestCard({ d, onOpen, onClose }: { d: Digest; onOpen: (r: DigestRow) => void; onClose: () => void }) {
  return (
    <div className="shown-pop digest" role="region" aria-label="What happened while it was quiet">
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
    <div className="shown-pop">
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
