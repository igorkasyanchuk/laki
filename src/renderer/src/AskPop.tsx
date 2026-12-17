// U48: another tab's question answered where you are: a card over the status bar's pill, the Reader's line or a bot's
// live strip, with all it shows elsewhere (the whole command and its folder, hidden characters as their codes, an MCP
// tool's arguments, a diff, a secret in it, every choice, No with a note) and Open tab for one too long to read here.
// What it can't show (a secret to type, a form, a plan to edit: shared/botLive.ts asksHere) goes to its tab as before
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { optLabel } from '../../shared/ask'
import { asksHere } from '../../shared/botLive'
import type { TabView } from '../../shared/types'
import type { Call } from '../../shared/api'
import { AskArgs, AskCmd, AskDiff, AskSecretStrip, AskSteps, Choice, choiceProps, hiddenChips, useSayWhy } from './Diff'
import { Glyph } from './Glyph'
import { allowTap } from './haptic'
import { Backdrop, Elapsed, IconButton } from './ui'
import './ask-pop.css'
import { createPortal } from 'react-dom'

// its card (render it somewhere), and a click on a waiting one's row: true when the card opened, else the caller's own
// way (its tab). Closed, or answered: the focus back where it was, the composer's words untouched
export function useAskPop(tabs: TabView[], call: Call, onOpen: (t: TabView) => void, onFail: (e: Error) => void): [ReactNode, (t: TabView, at: HTMLElement | DOMRect) => boolean] {
  const [on, setOn] = useState<{ id: string; at: DOMRect } | null>(null)
  const back = useRef<Element | null>(null)
  const root = useRef<Element | null>(null) // where it's drawn: the row it's over may be in a composer, whose blur would hold it in (V39)
  const t = on ? tabs.find(x => x.id === on.id) : undefined
  const live = !!t && asksHere(t)
  const close = () => (setOn(null), requestAnimationFrame(() => (back.current as HTMLElement | null)?.focus?.({ preventScroll: true })))
  useEffect(() => void (on && !live && close()), [on, live]) // answered, here or elsewhere
  const open = (x: TabView, at: HTMLElement | DOMRect) => {
    if (!asksHere(x)) return false
    back.current = document.activeElement
    root.current = (at instanceof DOMRect ? back.current : at)?.closest('dialog') ?? document.querySelector('.app')
    setOn({ id: x.id, at: at instanceof DOMRect ? at : at.getBoundingClientRect() })
    return true
  }
  return [on && live && t && createPortal(<AskPop key={t.id} t={t} at={on.at} call={call} onClose={close} onOpen={() => (setOn(null), onOpen(t))} onFail={onFail} />, root.current ?? document.body), open]
}

function AskPop({ t, at, call, onClose, onOpen, onFail }: { t: TabView; at: DOMRect; call: Call; onClose: () => void; onOpen: () => void; onFail: (e: Error) => void }) {
  const a = t.ask!
  const box = useRef<HTMLDivElement>(null)
  const why = useSayWhy(a, (n, label, say) => (allowTap(label), void call('answer', { tab: t.id, n, label, ...(say && { say }) }).catch(onFail))) // label: a menu changed meanwhile isn't answered
  useEffect(() => {
    box.current?.focus({ preventScroll: true }) // the card, not a choice: ⏎ picks nothing
    const f = (e: KeyboardEvent) => e.key === 'Escape' && !(e.target as Element | null)?.closest?.('.say-why') && (e.preventDefault(), e.stopPropagation(), onClose())
    window.addEventListener('keydown', f, true) // before the terminal under it
    return () => window.removeEventListener('keydown', f, true)
  }, [])
  useLayoutEffect(() => {
    const el = box.current!
    const left = Math.max(8, Math.min(at.left - 8, window.innerWidth - el.offsetWidth - 8))
    el.style.left = `${left}px`
    el.style.setProperty('--ox', `${at.left + at.width / 2 - left}px`)
    // over the row it's for, as ever; under it when there's more room there (a bot's strip near the top): its head, with
    // Open tab, is never past the window's edge. A long ask scrolls in what's left
    const under = at.top - 48 < 240 && window.innerHeight - at.bottom > at.top
    el.style.setProperty('--oy', under ? '0px' : '100%')
    el.style.top = under ? `${at.bottom + 6}px` : ''
    el.style.bottom = under ? '' : `${Math.max(8, window.innerHeight - at.top + 6)}px`
    el.style.maxHeight = `${Math.max(120, under ? window.innerHeight - at.bottom - 14 : at.top - 48)}px`
  }, [at, a.question]) // not each render: a timer's tick isn't a move
  return (
    <Backdrop onClose={onClose}>
      <div className="tunnel-pop bg-pop ask-pop" ref={box} tabIndex={-1} role="dialog" aria-label={`${t.name} asks`} onKeyDown={e => !(e.target as Element).closest('.say-why') && void why.key(e)}>
        <div className="tunnel-head">
          <Glyph s="waiting" />
          <b className="grow">{t.name} asks</b>
          {(t.needAt ?? t.runAt) && <Elapsed since={(t.needAt ?? t.runAt)!} />}
          <button type="button" className="link" onClick={onOpen}>
            Open tab
          </button>
          <IconButton icon="x" title="Close (Esc)" onClick={onClose} />
        </div>
        <div className="ask-pop-body">
          <span>{hiddenChips(a.question ?? '') ?? a.question}</span>
          {t.held && <div className="muted small">Asked because it touches {t.held}</div>}
          {a.steps && <AskSteps ask={a} keys={data => void call('input', { tab: t.id, data }).catch(onFail)} />}
          {(a.tool || a.what) && !a.args && (
            <span className="rd-perm">
              {a.tool && <span className="tag">{a.tool}</span>} {!a.cmd && a.what && <span className="mono">{hiddenChips(a.what) ?? a.what}</span>}
            </span>
          )}
          <AskCmd ask={a} />
          {a.args && <AskArgs key={a.what} ask={a} />}
          {a.diff && <AskDiff key={a.what} diff={a.diff} />}
        </div>
        <AskSecretStrip ask={a} />
        <div className="need-opts">
          {a.options.map(o => why.beside(o,
            <button key={o.n} {...choiceProps(optLabel(a, o), t.preset, a)} {...why.on(o)} {...(why.no?.n === o.n && { 'data-tip': '⌥-click, a long press or N: say why' })}>
              <Choice text={optLabel(a, o)} agent={t.preset} n={`${o.n}. `} />
            </button>
          ))}
        </div>
        {why.box}
      </div>
    </Backdrop>
  )
}
