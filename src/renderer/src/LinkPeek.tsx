// A link's hover card in a terminal (Term: 400 ms on a link, gone as the pointer leaves the link and the card): a
// GitHub PR's or issue's (the daemon's ghCard: gh, kept a minute; a click opens it on GitHub), an image's (Term's
// `image`: a file of the workspace or its storage folder, a pasted one; a web picture's link shows nothing; a click on
// it, or its ⤢, opens it larger: Term's modal, which outlives the card), or a Markdown file's, drawn (Term's `text`: a
// file of the workspace or its storage folder; the card scrolls, ⌘-click on the link opens it), or a plain text one's
// (JSON pretty-printed, a log, CSV, YAML…: as text, never run or drawn as HTML). A click anywhere on an image's, a
// Markdown's or a text's card opens it larger (Term's modal); the card stays 500 ms after the link is left (a picture's 1.5 s), room to
// get there
import { type RefObject, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode, type UIEvent, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { type GhCard, GH_LINK } from '../../shared/types'
import { api, openExternal } from './api'
import { ago } from './Info'
import { Icon, IconButton } from './ui'
import { Markdown } from './MarkdownView'
import { PEEK_PART, type PeekKind, type PeekText, partTo, peekOf, peekPlace, textShown } from './peek'
import { ciBreak, ciShort } from './text'

export { IMAGE, MD, peekOf, TEXT } from './peek'
const CHECKS: Record<string, string> = { pass: 'checks passed', fail: 'checks failed', pending: 'checks running', cancelled: 'checks cancelled' }
export type Peek = { uri: string; x: number; y: number; read?: () => Promise<PeekText | undefined | null> } // read: a local picture's data URL, a file's text (U165: a big one's start); null: nothing to show (no card)
const WIDTH: Record<PeekKind, number> = { gh: 376, img: 556, md: 696, text: 556 }

export type Big = { src: string; name: string; size: string; kind?: 'img' | 'md' | 'text' } // a card opened larger (Term's modal)
// onFile: the file itself (a big one's Open); says: what a click does, for its foot; onNone: no card after all
export function LinkPeek({ root, peek, onEnter, onLeave, onOpen, onFile, says = 'click for larger · ⌘-click the link to open', onNone, ...keys }: { root?: RefObject<HTMLDivElement | null> /* U166: its own box, for usePeek */; peek: Peek; onEnter: () => void; onLeave: () => void; onOpen: (b: Big) => void; onFile?: () => void; says?: string; onNone?: () => void; onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void; onBlur?: (e: FocusEvent<HTMLDivElement>) => void; onFocus?: () => void }) {
  const [card, setCard] = useState<GhCard>()
  const [src, setSrc] = useState<string>() // a picture's data URL, a Markdown file's text
  const [size, setSize] = useState('')
  const [err, setErr] = useState('')
  const [n, setN] = useState(0) // Retry
  const [none, setNone] = useState(false) // image() said null: no card at all
  const [big, setBig] = useState(0) // U165: a file past PEEK_TEXT: its size, only its start here
  const [upTo, setUpTo] = useState(PEEK_PART) // how much of a text is drawn: more as its end comes near
  const kind = peekOf(peek.uri)
  useEffect(() => {
    let live = true
    setErr('')
    setNone(false)
    const fail = (e: unknown) => live && setErr(String((e as Error)?.message ?? e))
    if (kind === 'gh') api.call<GhCard>('ghCard', { url: peek.uri }).then(c => live && setCard(c), fail)
    else
      (peek.read?.() ?? Promise.reject(new Error('Not a file of this workspace'))).then(s => live && (s && typeof s === 'object' ? (setBig(s.size), setSrc(s.start)) : typeof s === 'string' && (s || kind !== 'img') ? setSrc(s) : s === null ? (setNone(true), onNone?.()) : fail(kind !== 'img' ? 'Not shown: not text' : 'Not shown: over 10 MB')), fail)
    return () => void (live = false)
  }, [peek.uri, n])
  // U165: on the pointer's side with more room, never higher than it nor past the window's edges (peek.ts); what's in it scrolls
  const place = peekPlace(peek, { w: innerWidth, h: innerHeight }, WIDTH[kind ?? 'img'])
  const style = { ...place, ...({ '--room': `${place.maxHeight}px`, '--ox': `${peek.x - place.left}px`, '--oy': 'bottom' in place ? '100%' : '0px' } as CSSProperties) } // it grows from the pointer
  const [, owner, name, what, num] = GH_LINK.exec(peek.uri) ?? []
  const state = card && (card.draft && card.state === 'open' ? 'draft' : card.state)
  const file = decodeURIComponent(peek.uri.split(/[?#]/)[0].split('/').pop() ?? '')
  const text = useMemo(() => (src === undefined ? '' : kind === 'text' ? textShown(src, file) : src), [src, kind, file])
  const onScroll = (e: UIEvent<HTMLElement>) => (({ scrollHeight, scrollTop, clientHeight }) => upTo < text.length && scrollHeight - scrollTop - clientHeight < 800 && setUpTo(upTo + PEEK_PART))(e.currentTarget)
  const foot = (
    <span className="lp-meta muted">
      {file}
      {big > 0 && ` · the start of ${(big / (1 << 20)).toFixed(1)} MB`} · {says}
      {big > 0 && onFile && <button type="button" className="link" onClick={onFile}>Open</button>}
    </span>
  )
  const open = () => src && !err && onOpen({ src: kind === 'text' ? text : src, name: file, size, kind: kind === 'gh' ? undefined : kind })
  if (none) return null
  return createPortal(
    // a click anywhere on it but a link or a button of its own: larger. It ends here: what the card was drawn in (another
    // card, the Reader's pictures) would hear it too, as the card's parent in React
    <div ref={root} role="group" aria-label="Preview" className={`link-peek ${kind}`} style={style} onMouseEnter={onEnter} onMouseLeave={onLeave} {...keys} onClick={e => (e.stopPropagation(), kind !== 'gh' && !(e.target as HTMLElement).closest('a, button') && open())}>
      {kind === 'gh' ? (
        <>
        <button type="button" className="lp-gh" onClick={() => openExternal(card?.url ?? peek.uri)} data-tip="Open on GitHub">
          <span className="lp-head">
            <Icon name={(card ? card.kind === 'pr' : what === 'pull') ? 'pr' : 'circle'} size={13} />
            <span className="lp-repo">
              {owner}/{name} #{num}
            </span>
            {state && <span className={`lp-state ${state}`}>{state}</span>}
          </span>
          {card ? (
            <>
              <b className="lp-title">{card.title}</b>
              {!!card.labels?.length && (
                <span className="lp-labels">
                  {card.labels.slice(0, 5).map(l => (
                    <span key={l.name} className="tag-soft" style={l.color ? { borderColor: `#${l.color}` } : undefined}>
                      {l.name}
                    </span>
                  ))}
                </span>
              )}
              <span className="lp-meta muted">{[card.author, card.at && `updated ${ago(card.at)}`, card.review?.toLowerCase().replace(/_/g, ' '), card.comments !== undefined && `${card.comments} comment${card.comments === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</span>
              {card.kind === 'pr' && (
                <span className="lp-meta muted">
                  <span className="add">+{card.add}</span> <span className="del">−{card.del}</span>
                  {!!card.files && ` · ${card.files} file${card.files === 1 ? '' : 's'}`}
                  {card.checks && <span className={`lp-checks ${card.checks}`} data-tip={card.counts && ciBreak(card.counts) ? `Checks: ${ciBreak(card.counts)}` : undefined}> · {(card.counts && ciShort(card.counts)) || (CHECKS[card.checks] ?? `checks ${card.checks}`)}</span>}
                </span>
              )}
            </>
          ) : (
            !err && <span className="lp-wait muted">Asking GitHub…</span>
          )}
        </button>
        {err && !card && (
          // U166: a button of its own beside the one that opens GitHub: Enter and Space press it. It goes as it's pressed: the
          // focus stays in the card (lost, no blur comes, and Esc isn't the card's any more)
          <span className="lp-err">
            {err}{' '}
            <button type="button" className="link" onClick={e => (e.currentTarget.closest('.link-peek')?.querySelector<HTMLElement>('.lp-gh')?.focus(), setN(n + 1))}>
              Retry
            </button>
          </span>
        )}
        </>
      ) : kind === 'md' ? (
        <>
          {src !== undefined && !err ? <div className="lp-md" tabIndex={0} onScroll={onScroll}>{src.trim() ? <Markdown src={partTo(text, upTo)} /> : <span className="muted">Empty</span>}</div> : <span className={err ? 'lp-err' : 'lp-wait muted'}>{err || 'Loading…'}</span>}
          {foot}
        </>
      ) : kind === 'text' ? (
        <>
          {src !== undefined && !err ? <pre className="lp-text" tabIndex={0} onScroll={onScroll}>{src.trim() ? partTo(text, upTo) : 'Empty'}</pre> : <span className={err ? 'lp-err' : 'lp-wait muted'}>{err || 'Loading…'}</span>}
          {foot}
        </>
      ) : (
        <>
          {src && !err ? (
            <button type="button" className="lp-img" data-tip="Open larger" onClick={open}>
              <img src={src} alt="" onLoad={e => setSize(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`)} onError={() => setErr("Couldn't load it")} />
            </button>
          ) : (
            <span className={err ? 'lp-err' : 'lp-wait muted'}>{err || 'Loading…'}</span>
          )}
          {src && !err && <IconButton icon="maximize" title="Open larger" className="lp-open" onClick={open} />}
          <span className="lp-meta muted">
            {file}
            {size && ` · ${size}`}
            {src && !err && ` · ${says.split(' · ')[0]}`}
          </span>
        </>
      )}
    </div>,
    document.body,
  )
}

// U165: a link's card (peek: what for, at x, y; none: no card): 400 ms after the pointer rests on it or the keyboard
// reaches it, gone 500 ms after both leave link and card (U166: each link knows its own card by root: two may show for a
// moment, and one stays while the pointer is on it or the keyboard's focus in it). From the keyboard Tab goes into the card, Esc closes it and Tab
// past its ends goes on from the link. No hover on a touch screen: a tap does what a click does. on: for the link
export function usePeek(peek: ((x: number, y: number) => Peek) | undefined, o: { onOpen?: () => void; onFile?: () => void; says?: string; onNone?: () => void } = {}) {
  const [at, setAt] = useState<Peek | null>(null)
  const [show, hide, quiet] = [useRef(0), useRef(0), useRef(false)]
  const link = useRef<HTMLElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const held = () => [link.current, root.current].some(x => !!x && (x.matches(':hover') || (x.contains(document.activeElement) && !!document.activeElement?.matches(':focus-visible'))))
  useEffect(() => () => (clearTimeout(show.current), clearTimeout(hide.current)), [])
  const stay = () => clearTimeout(hide.current)
  const soon = (x: number, y: number) => (stay(), clearTimeout(show.current), at || !peek || (show.current = window.setTimeout(() => setAt(peek(x, y)), 400)))
  const off = () => (clearTimeout(show.current), stay(), (hide.current = window.setTimeout(() => held() || setAt(null), 500))) // time to reach the card
  const shut = () => (clearTimeout(show.current), stay(), setAt(null))
  const back = () => ((quiet.current = true), link.current?.focus(), (quiet.current = false))
  // Esc: the card's only while the keyboard is on the link or in the card (else it's the agent's), before anything else hears it
  useEffect(() => {
    if (!at) return
    const esc = (e: globalThis.KeyboardEvent) => {
      const f = document.activeElement
      const inCard = !!root.current?.contains(f)
      if (e.key !== 'Escape' || !(inCard || (f && f === link.current))) return
      e.preventDefault(), e.stopImmediatePropagation()
      shut(), inCard && back()
    }
    addEventListener('keydown', esc, true)
    return () => removeEventListener('keydown', esc, true)
  }, [at])
  const stops = () => [...(root.current?.querySelectorAll<HTMLElement>(':is([tabindex="0"], button, a[href])') ?? [])]
  const on = {
    onMouseEnter: (e: MouseEvent<HTMLElement>) => void ((link.current = e.currentTarget), matchMedia('(hover: hover)').matches && soon(e.clientX, e.clientY)),
    onMouseLeave: off,
    onFocus: (e: FocusEvent<HTMLElement>) => void ((link.current = e.currentTarget), !quiet.current && e.currentTarget.matches(':focus-visible') && (r => soon(r.left + 12, r.bottom - 6))(e.currentTarget.getBoundingClientRect())),
    onBlur: off,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => void (at && e.key === 'Tab' && !e.shiftKey && (to => to && (e.preventDefault(), to.focus(), stay()))(stops()[0])),
  }
  const inCard = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.key !== 'Tab') return
    const all = stops()
    if (document.activeElement !== (e.shiftKey ? all[0] : all.at(-1))) return
    if (e.shiftKey) e.preventDefault()
    back(), off() // from the link the browser goes on to what's after it
  }
  const card: ReactNode = at && <LinkPeek root={root} peek={at} onBlur={e => !e.currentTarget.contains(e.relatedTarget as Node | null) && off()} onFocus={stay /* also the card of a link in this one: its parent in React, not on the page, which would close with it */} onEnter={stay} onLeave={off} onOpen={() => (shut(), o.onOpen?.())} onFile={o.onFile && (() => (shut(), o.onFile!()))} says={o.says} onNone={o.onNone} onKeyDown={inCard} />
  return { on, card }
}
