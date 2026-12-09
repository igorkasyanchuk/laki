// Brief (Labs, settings.briefs; shared/brief.ts): the window's part outside the editor (Brief.tsx, loaded as it opens):
// where it applies, each workspace's list as last read (the tab bar's menu, its ⋯ item and ⌘K read it as they draw), the
// menu. A workspace on an SSH host or in the cloud has none (briefList's notHere: its agent can't read this Mac's files)
import type { BriefItem } from '../../shared/brief'
import { BRIEF, briefsOn } from '../../shared/brief'
import { hasCap } from '../../shared/caps'
import type { View } from '../../shared/types'
import { ago } from '../../shared/widget'
import { useEffect, useSyncExternalStore } from 'react'
import { api } from './api'
import type { MenuItem } from './ui'

export type BriefAt = { ws: string; tab?: string; id?: string; made?: number } // App's dialog { brief }: tab, the agent Send goes to; made: a new one's (its own page each time)
export const briefsHere = (view: View | undefined, ws?: { host?: string; project: string } | null) =>
  !!view && !!ws && briefsOn(view.settings) && hasCap(view, 'briefs') && !ws.host && !view.projects.find(p => p.id === ws.project)?.kind

const lists = new Map<string, BriefItem[]>()
const subs = new Set<() => void>()
const stale = () => {} // a list not read now (the daemon away, the setting just off): the last one stays
export const briefsLoad = (ws: string) => api.call<{ list: BriefItem[] }>('briefList', { ws }).then(r => (lists.set(ws, r.list), subs.forEach(f => f()), r.list))
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const briefsOf = (ws?: string) => (ws && lists.get(ws)) || []
// the list of ws, read again as it applies (the workspace or the setting changes)
export function useBriefs(ws: string | undefined, on: boolean) {
  useSyncExternalStore(subscribe, () => (ws ? lists.get(ws) : undefined))
  useEffect(() => void (on && ws && briefsLoad(ws).catch(stale)), [ws, on])
  return briefsOf(ws)
}
// the tab bar's menu (and its ⋯ item's): New brief…, then the workspace's, newest first
export const briefMenu = (list: BriefItem[], open: (id?: string) => void): MenuItem[] => [
  { label: `New ${BRIEF.toLowerCase()}…`, icon: 'filePlus', run: () => open() },
  ...list.map(b => ({ label: b.title, icon: 'fileText' as const, note: `${ago(b.modified)}${b.sent ? ' · sent' : ''}`, run: () => open(b.id) })),
]
