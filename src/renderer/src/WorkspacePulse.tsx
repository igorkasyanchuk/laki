// U38: the workspace's other tabs at work or waiting on you (shared/botLive.ts workspacePulse), while you look at one: a
// pill in the status bar (a click lists them, each with Stop) and a line over the Reader's box (a click goes to the
// first). Nothing drawn when none is
import type { MouseEvent } from 'react'
import { workspacePulse } from '../../shared/botLive'
import { plainLine } from '../../shared/island'
import type { TabView } from '../../shared/types'
import { Glyph } from './Glyph'
import { Elapsed, type MenuItem } from './ui'

// a shell's tab, or an agent's preset, then its name
const named = (t: TabView) => (t.kind === 'agent' && t.preset && t.preset !== t.name ? `${t.preset} ${t.name}` : t.name)
const from = (t: TabView) => (t.status === 'waiting' ? (t.needAt ?? t.runAt) : t.runAt)
const count = (l: TabView[]) => (w => [l.length > w && `${l.length - w} working`, w && `${w} waiting`].filter(Boolean).join(' · '))(l.filter(t => t.status === 'waiting').length)

export function WorkspacePulse({ tabs, ws, active, call, openMenu, onOpen, onFail }: { tabs: TabView[]; ws: string; active?: string; call: (method: 'stopAll', p: { tab: string }) => Promise<unknown>; openMenu: (e: MouseEvent<HTMLElement>, items: MenuItem[]) => void; onOpen: (t: TabView) => void; onFail: (e: Error) => void }) {
  const l = workspacePulse(tabs, ws, active)
  if (!l.length) return null
  const items = (): MenuItem[] => [
    { head: count(l) },
    ...l.map((t): MenuItem => ({
      label: named(t),
      mark: <Glyph s={t.status} />,
      sub: plainLine(t.last, 90) || (t.status === 'waiting' ? 'Waiting for you' : t.kind === 'shell' ? 'A command runs' : 'Working'),
      run: () => onOpen(t),
      ...(t.kind === 'agent' && { close: { label: 'Stop its turn', run: () => void call('stopAll', { tab: t.id }).catch(onFail) } }),
    })),
  ]
  return (
    <button type="button" className="sb-bg sb-pulse" data-tone={l[0].status} aria-haspopup="menu" data-tip="This workspace's other tabs at work · click: the list" onClick={e => openMenu(e, items())}>
      <Glyph s={l[0].status} />
      {count(l)} · <span className="sb-pulse-name">{named(l[0])}</span>
      {from(l[0]) && <Elapsed since={from(l[0])!} />}
    </button>
  )
}

export function ReaderPulse({ others, onOpen }: { others: TabView[]; onOpen: (t: TabView) => void }) {
  const t = others[0]
  if (!t) return null
  return (
    <button type="button" className="rd-pulse" data-tone={t.status} data-tip="Go to it" onClick={() => onOpen(t)}>
      <Glyph s={t.status} />
      <b>{named(t)}</b>
      {from(t) && <Elapsed since={from(t)!} />}
      <span className="rd-pulse-last">{plainLine(t.last, 120) || (t.status === 'waiting' ? 'waits for you' : 'is at work')}</span>
      {others.length > 1 && <span className="muted">+{others.length - 1}</span>}
    </button>
  )
}
