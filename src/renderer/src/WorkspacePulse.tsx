// U38: the workspace's other tabs at work or waiting on you (shared/botLive.ts workspacePulse), while you look at one: a
// pill in the status bar (a click lists them, each with Stop) and a line over the Reader's box (a click goes to the
// first). U48: one that asks is answered from either, in a card over it (AskPop.tsx). Nothing drawn when none is
import { type MouseEvent, useRef } from 'react'
import { asksHere, workspacePulse } from '../../shared/botLive'
import type { Call } from '../../shared/api'
import { plainLine } from '../../shared/island'
import type { TabView } from '../../shared/types'
import { useAskPop } from './AskPop'
import { Glyph } from './Glyph'
import { Elapsed, type MenuItem } from './ui'

// a shell's tab, or an agent's preset, then its name
const named = (t: TabView) => (t.kind === 'agent' && t.preset && t.preset !== t.name ? `${t.preset} ${t.name}` : t.name)
const from = (t: TabView) => (t.status === 'waiting' ? (t.needAt ?? t.runAt) : t.runAt)
const count = (l: TabView[]) => (w => [l.length > w && `${l.length - w} working`, w && `${w} waiting`].filter(Boolean).join(' · '))(l.filter(t => t.status === 'waiting').length)

export function WorkspacePulse({ tabs, ws, active, call, openMenu, onOpen, onFail }: { tabs: TabView[]; ws: string; active?: string; call: Call; openMenu: (e: MouseEvent<HTMLElement>, items: MenuItem[]) => void; onOpen: (t: TabView) => void; onFail: (e: Error) => void }) {
  const l = workspacePulse(tabs, ws, active)
  const pill = useRef<HTMLButtonElement>(null)
  const [card, answer] = useAskPop(tabs, call, onOpen, onFail)
  if (!l.length) return <>{card}</>
  const items = (): MenuItem[] => [
    { head: count(l) },
    ...l.map((t): MenuItem => ({
      label: named(t),
      mark: <Glyph s={t.status} />,
      sub: plainLine(t.last, 90) || (t.status === 'waiting' ? 'Waiting for you' : t.kind === 'shell' ? 'A command runs' : 'Working'),
      run: () => (pill.current && answer(t, pill.current)) || onOpen(t), // a question: answered here
      ...(t.kind === 'agent' && { close: { label: 'Stop its turn', run: () => void call('stopAll', { tab: t.id }).catch(onFail) } }),
    })),
  ]
  return (
    <>
    <button ref={pill} type="button" className="sb-bg sb-pulse" data-tone={l[0].status} aria-haspopup="menu" data-tip="This workspace's other tabs at work · click: the list" onClick={e => openMenu(e, items())}>
      <Glyph s={l[0].status} />
      {count(l)} · <span className="sb-pulse-name">{named(l[0])}</span>
      {from(l[0]) && <Elapsed since={from(l[0])!} />}
    </button>
    {card}
    </>
  )
}

export function ReaderPulse({ others, call, onOpen, onFail }: { others: TabView[]; call: Call; onOpen: (t: TabView) => void; onFail: (e: Error) => void }) {
  const [card, answer] = useAskPop(others, call, onOpen, onFail)
  const t = others[0]
  if (!t) return <>{card}</>
  return (
    <>
    <button type="button" className="rd-pulse" data-tone={t.status} data-tip={asksHere(t) ? 'Answer it here' : 'Go to it'} onMouseDown={e => e.preventDefault() /* the box keeps the focus */} onClick={e => answer(t, e.currentTarget) || onOpen(t)}>
      <Glyph s={t.status} />
      <b>{named(t)}</b>
      {from(t) && <Elapsed since={from(t)!} />}
      <span className="rd-pulse-last">{plainLine(t.last, 120) || (t.status === 'waiting' ? 'waits for you' : 'is at work')}</span>
      {others.length > 1 && <span className="muted">+{others.length - 1}</span>}
    </button>
    {card}
    </>
  )
}
