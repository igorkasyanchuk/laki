// Desktops (Labs, settings.desktops; shared/desktops.ts): the window's current desktop, kept as its selection is (read
// at start, then this window's own: Labs' New Window has its own), the sidebar head's button and its menu, a project's
// Move to desktop, ⌘K's. Off: none of it, every project listed, the desktops kept in the state
import { useEffect, useSyncExternalStore } from 'react'
import { type Desktop, deskSaid, desktopOf, desktopsOf, desktopStatus, onDesktop } from '../../shared/desktops'
import type { Project, View, WorkspaceView } from '../../shared/types'
import { api } from './api'
import { hasCap } from '../../shared/caps'
import { ask, askPick, askText, keep, load, type MenuItem, ON } from './ui'

let cur: string = load('laki.desktop', '')
const subs = new Set<() => void>()
export const desktopGo = (id: string) => void (id !== cur && ((cur = id), keep('laki.desktop', id), subs.forEach(f => f())))
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
const useCur = () => useSyncExternalStore(subscribe, () => cur)
export const desktopsOn = (v?: View | null) => v?.settings.desktops === true && hasCap(v, 'desktops') // an older daemon: none
// the window's current one: unknown or none, the first
export const desktopNow = (v?: View | null) => (l => l.find(d => d.id === cur) ?? l[0])(desktopsOf(v?.desktops))
const count = (v: View, d: Desktop) => onDesktop(v.projects.filter(p => !p.kind), d.id, v.desktops).length
// the head button's dot and tip: another desktop has one that asks you or finished unseen ('Work · Personal: 1 asks you')
export function desktopElsewhere(view: View) {
  const now = desktopNow(view)
  const st = desktopStatus(view)
  const there = desktopsOf(view.desktops).filter(d => d.id !== now.id && (st[d.id].asks || st[d.id].done))
  return { dot: there.length > 0, tip: [now.name, ...there.map(d => `${d.name}: ${deskSaid({ ...st[d.id], working: 0 })}`)].join(' · ') }
}

// the sidebar's: on, the current one, the projects it lists
export function useDesktop(view: View | null) {
  useCur()
  const on = desktopsOn(view)
  const now = desktopNow(view)
  return { on, now, shown: <P extends Project>(ps: P[]) => (on ? onDesktop(ps, now.id, view?.desktops) : ps) }
}
// the window's, from Dialogs (always there; the sidebar isn't while hidden): a new project lands on the current one
// (api.ts' desktop); a workspace opened from another desktop (Needs you, a notification, a link, ⌘K, ⌘J) or its project
// moved: the window goes there
export function useDesktopSync(view: View | null, ws?: WorkspaceView | null) {
  const { on, now } = useDesktop(view)
  useEffect(() => void (api.desktop = on ? now.id : undefined), [on, now.id])
  const its = on && ws ? view?.projects.find(p => p.id === ws.project) : undefined
  const there = its && !its.kind ? desktopOf(its, view?.desktops) : undefined
  useEffect(() => void (there && desktopGo(there)), [ws?.id, there])
}

type Call = (method: string, params: object) => Promise<unknown> // the app's: a failure toasted, then rejected
const toasted = () => {}
export const desktopNew = (call: Call) =>
  void askText('New desktop', { text: 'A set of projects of its own (Personal, Work). New projects land on the one you are on.', ok: 'Create' }).then(n => void (n !== null && call('desktopAdd', { name: n }).then(d => desktopGo((d as Desktop).id), toasted)))

// the head button's menu (its icon: layers, the current one's name in its tip): each desktop (the current checked, its projects' count), then New, Rename, Delete
export function desktopMenu(view: View, call: Call): MenuItem[] {
  const list = desktopsOf(view.desktops)
  const now = desktopNow(view)
  const n = count(view, now)
  const st = desktopStatus(view)
  const others = list.filter(d => d.id !== now.id)
  const rm = async () => {
    const go = (to?: string) => call('desktopRm', { id: now.id, ...(to && { to }) }).then(() => to && desktopGo(to), toasted)
    if (!n) return void ((await ask(`Delete “${now.name}”?`, { text: 'It has no projects.', ok: 'Delete', danger: true })) && go(others[0].id))
    // where its projects go: a dropdown of the others, Move
    const to = await askPick(`Delete “${now.name}”?`, { text: `Its ${n} project${n === 1 ? ' moves' : 's move'} to:`, ok: 'Move', options: others.map(d => ({ value: d.id, label: d.name })) })
    if (to) void go(to)
  }
  return [
    ...list.map(d => ({ label: d.name, icon: 'layers' as const, hint: d.id === now.id ? ON : undefined, note: [String(count(view, d)), deskSaid(st[d.id])].filter(Boolean).join(' · '), run: () => desktopGo(d.id) })),
    null,
    { label: 'New desktop…', icon: 'plus', run: () => desktopNew(call) },
    { label: 'Rename…', icon: 'pencil', run: () => void askText(`Rename ${now.name}`, { value: now.name, ok: 'Rename' }).then(name => void (name !== null && call('desktopSet', { id: now.id, name }).catch(toasted))) },
    { label: 'Delete…', icon: 'trash', danger: true, off: list.length < 2, tip: list.length < 2 ? 'There is always one desktop' : undefined, run: () => void (list.length > 1 && rm()) },
  ]
}
// a project's ⋯ Move to desktop ›: the others, then New desktop… (made, the project moved there: with only the first
// desktop, the way to a second); moved away, it leaves this list (the open workspace's: the window follows)
const moveTo = (p: Project, call: Call, d: string) => call('projectDesktop', { id: p.id, desktop: d })
export const moveItems = (view: View, p: Project, call: Call): MenuItem[] => {
  const others = desktopsOf(view.desktops).filter(d => d.id !== desktopOf(p, view.desktops))
  return [
    ...others.map(d => ({ label: d.name, run: () => void moveTo(p, call, d.id).catch(toasted) })),
    ...(others.length ? [null] : []),
    { label: 'New desktop…', icon: 'plus', tip: `A desktop of its own for ${p.name}`, run: () => void askText('New desktop', { text: `${p.name} moves to it.`, ok: 'Create' }).then(n => void (n !== null && call('desktopAdd', { name: n }).then(d => moveTo(p, call, (d as Desktop).id)).catch(toasted))) },
  ]
}
