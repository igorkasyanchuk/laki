// Layouts: each workspace's tabs as the app shows them, a split tree of sessions each (shared/layout.ts), kept here so
// every window, the phone, the CLI and Laki AI see one arrangement; and the window's ui ops (uiDo), out of core.ts (test/docs.test.ts
// CORE_MAX); core re-exports what other modules import from it. In core's cycle: nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import type { Edge, Layout } from '../shared/layout.ts'
import type { Tab } from '../shared/types.ts'
import { groupsOf, move, tabsOf as paneTabs } from '../shared/layout.ts'
import type { Conn } from './core.ts'
import { broadcast, changed, clients, findTab, findWs, state, tabsOf } from './core.ts'
import { save } from './stateSave.ts'
import { realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'
// a workspace's tabs: the stored ones less ended sessions, then one per session in none
export const layoutOf = (ws: string) => groupsOf(state.layouts?.[ws], tabsOf(ws).map(t => t.id))

// a Layout from a client: its shape checked, its sessions this workspace's, its splits within 10-90%
function layoutCheck(l: unknown, depth = 0): Layout | null {
  if (!l || typeof l !== 'object' || depth > 20) return null
  const x = l as Record<string, unknown>
  if (typeof x.tab === 'string') return { tab: x.tab }
  if (x.dir !== 'row' && x.dir !== 'col') return null
  const a = layoutCheck(x.a, depth + 1)
  const b = layoutCheck(x.b, depth + 1)
  return a && b ? { dir: x.dir, a, b, at: Math.min(0.9, Math.max(0.1, Number(x.at) || 0.5)) } : null
}
export function layoutSet(p: { ws: string; groups: unknown }) {
  const ws = findWs(p.ws)
  if (!Array.isArray(p.groups)) throw new Error('groups: a list of tabs')
  const groups = groupsOf(p.groups.map(g => layoutCheck(g)).filter((g): g is Layout => !!g), tabsOf(ws.id).map(t => t.id))
  state.layouts = { ...state.layouts, [ws.id]: groups }
  save()
  changed()
  return groups
}

// the pane a viewer is on in that workspace: the newest focused window's, else any's
function paneOn(ws: string) {
  const mine = (c: Conn) => (c.view?.tab && state.tabs.find(t => t.id === c.view!.tab)?.workspace === ws ? c.view.tab : undefined)
  const cs = [...clients].reverse()
  return cs.filter(c => c.view?.focused).map(mine).find(Boolean) ?? cs.map(mine).find(Boolean)
}

// a new tab's place: beside a pane (edge: right unless said), or with settings.splitNew beside the pane you're on;
// else a tab of its own (beside: null)
export function layoutPlace(t: Tab, beside?: string | null, edge: Edge = 'right') {
  const near = beside === null ? undefined : (beside ?? (state.settings?.splitNew ? paneOn(t.workspace) : undefined))
  if (!near || near === t.id) return
  const groups = layoutOf(t.workspace)
  if (!groups.some(g => paneTabs(g).includes(near))) return
  layoutSet({ ws: t.workspace, groups: move(groups, t.id, false, { pane: near, edge: EDGES.includes(edge) ? edge : 'right' }) })
}
const EDGES: Edge[] = ['left', 'right', 'top', 'bottom']

// Laki AI's and the CLI's: move a pane beside another (a split), or to a tab of its own
export function layoutMove(p: { tab: string; beside?: string; edge?: Edge }) {
  const t = findTab(p.tab)
  const groups = layoutOf(t.workspace)
  if (!p.beside) return layoutSet({ ws: t.workspace, groups: move(groups, t.id, false, 'bar') })
  const b = findTab(p.beside)
  if (b.workspace !== t.workspace) throw new Error(`${b.name} is in another workspace`)
  if (b.id === t.id) throw new Error('beside itself?')
  return layoutSet({ ws: t.workspace, groups: move(groups, t.id, false, { pane: b.id, edge: p.edge && EDGES.includes(p.edge) ? p.edge : 'right' }) })
}

// the app's windows select a tab (Laki AI's "show me"): every window on the socket (the phone's too)
export function tabFocus(p: { tab: string }) {
  const t = findTab(p.tab)
  broadcast({ ev: 'focus', tab: t.id })
  return { ok: true }
}

// Q13: the app's window moved as the user asks Laki AI (laki_ui): a workspace or tab shown, a laki:// link opened (a
// page, a Settings section: links select and fill in, never create or run), the tab full screen or back, a side panel
// tab shown or the panel shut, the open page closed. Said to every window; App's 'ui' does it
export const UI_PANELS = ['info', 'files', 'changes', 'commits', 'issue', 'canvas', 'review', 'preview', 'side', 'none'] as const
export function uiDo(p: { do?: unknown; ws?: unknown; tab?: unknown; link?: unknown; on?: unknown; panel?: unknown }) {
  if (p.do === 'show') {
    const t = typeof p.tab === 'string' && p.tab ? findTab(p.tab) : undefined
    const w = t ? findWs(t.workspace) : findWs(String(p.ws ?? ''))
    if (w.archived) throw new Error(`${w.name || w.id} is archived: Restore brings it back`)
    const tab = t ?? state.tabs.find(x => x.workspace === w.id && x.kind === 'agent') ?? state.tabs.find(x => x.workspace === w.id)
    if (!tab) throw new Error(`${w.name || w.id} has no tabs`)
    broadcast({ ev: 'ui', do: 'show', tab: tab.id })
    return { shown: tab.id }
  }
  if (p.do === 'link') {
    const link = String(p.link ?? '')
    if (!/^laki:\/\/[\w/?=&%.#:-]{1,500}$/.test(link)) throw new Error('a laki:// link: laki://settings/voice, laki://board, laki://ws/<id>…')
    broadcast({ ev: 'ui', do: 'link', link })
    return { opened: link }
  }
  if (p.do === 'full_screen') return broadcast({ ev: 'ui', do: 'full_screen', on: p.on !== false }), { full: p.on !== false }
  if (p.do === 'panel') {
    if (!UI_PANELS.includes(p.panel as (typeof UI_PANELS)[number])) throw new Error(`a panel: ${UI_PANELS.join(', ')}`)
    return broadcast({ ev: 'ui', do: 'panel', panel: p.panel }), { panel: p.panel }
  }
  if (p.do === 'close') return broadcast({ ev: 'ui', do: 'close' }), { closed: true }
  throw new Error('do: show, link, full_screen, panel or close')
}

// laki open <file>[:line] and laki://ws/<id>/file?path=…&line=…: a workspace's file in the app's preview beside its tabs,
// at that line (App's 'ui' file: openFile; a second open of it moves the same view, and the caller's tab keeps the
// keyboard). Its realpath must sit in a live workspace on this Mac (an agent's or a link's: that one), never elsewhere;
// it opens nothing else and adds no project
export function fileShow(p: { ws?: unknown; path?: unknown; line?: unknown; from?: { ws?: string } }) {
  const raw = String(p.path ?? '').trim()
  if (!raw) throw new Error('usage: laki open <file>[:line]')
  const named = p.from?.ws ?? (typeof p.ws === 'string' && p.ws ? p.ws : undefined)
  const own = named ? findWs(named) : undefined
  if (!isAbsolute(raw) && !own) throw new Error(`${raw}: a full path, or one in a workspace`)
  const real = (() => {
    try {
      return realpathSync(isAbsolute(raw) ? raw : join(own!.path, raw))
    } catch {
      throw new Error(`${raw}: not there`)
    }
  })()
  if (statSync(real).isDirectory()) throw new Error(`${raw}: a folder, not a file`)
  const rootOf = (path: string) => {
    try {
      return realpathSync(path)
    } catch {
      return ''
    }
  }
  // the deepest root that holds it (a project's own folder may hold another's)
  const w = state.workspaces
    .filter(x => !x.archived && !x.host && x.path && (!own || x.id === own.id))
    .map(x => ({ x, root: rootOf(x.path) }))
    .filter(({ root }) => root && real.startsWith(root + sep))
    .sort((a, b) => b.root.length - a.root.length)[0]
  if (!w) throw new Error(`${raw}: not a file of ${own ? own.name || own.id : 'a live workspace'}`)
  const path = relative(w.root, real)
  const line = Number(p.line) >= 1 ? Math.floor(Number(p.line)) : undefined
  broadcast({ ev: 'ui', do: 'file', ws: w.x.id, path, ...(line && { line }) })
  return { ws: w.x.id, path, ...(line && { line }) }
}
