// laki show's cards (core.ts tabView reads them), out of core.ts (E3)
import { randomBytes } from 'node:crypto'
import { statSync } from 'node:fs'
import { basename, isAbsolute } from 'node:path'
import type { Card } from '../shared/types.ts'
import { agentCaller, changed, findTab, state } from './core.ts'
import { type ShownFile, showFile, shownName } from './showFile.ts'

// laki show: an agent's card under its tab (Card), one a tab (a newer one replaces it), kept in memory until you close
// it or the tab goes; its buttons only open what they name, and only on your click (App's ShowStrip)
const cards = new Map<string, Card>()
// from: an agent's files are its own and its workers' only (showFile.ts); yours, any on this Mac
export function show(p: { tab?: unknown; title?: unknown; text?: unknown; open?: unknown; from?: Parameters<typeof agentCaller>[0] }) {
  const tab = findTab(String(p.tab ?? ''))
  const me = agentCaller(p.from)
  const text = String(p.text ?? '').trim().slice(0, 4000)
  const title = String(p.title ?? '').trim().slice(0, 120) || undefined
  const targets = (Array.isArray(p.open) ? p.open : p.open ? [p.open] : []).map(String).slice(0, 4)
  if (!text && !targets.length) throw new Error('usage: laki show "<what to look at>" [--open <folder|file|url>]')
  const open: Card['open'] = targets.map(t => {
    if (/^https?:\/\/\S+$/i.test(t)) return { label: `Open ${t.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0]}`, target: t, kind: 'url' as const }
    if (me) return opens(showFile({ ws: me }, t))
    if (!isAbsolute(t)) throw new Error(`${t}: an absolute path or an http(s) link`)
    const st = (() => {
      try {
        return statSync(t)
      } catch {
        throw new Error(`${t}: not there`)
      }
    })()
    return st.isDirectory() ? { label: 'Show in Finder', target: t, kind: 'folder' as const } : { label: `Open ${basename(t)}`, target: t, kind: 'file' as const }
  })
  const c: Card = { id: randomBytes(4).toString('hex'), title, text, open, at: Date.now() }
  for (const id of cards.keys()) if (!state.tabs.some(t => t.id === id)) cards.delete(id) // ponytail: a closed tab's goes at the next show
  cards.set(tab.id, c)
  changed()
  return me ? { ...c, open: open.map(({ label, kind }) => ({ label, kind })) } : c // an agent hears what shows, not where on the disk it is
}
// a page of a workspace's opens in Laki's viewer, not outside it (App's ShowStrip)
const opens = (f: ShownFile): Card['open'][number] =>
  f.kind === 'folder' ? { label: 'Show in Finder', target: f.path, kind: 'folder' } : { label: `Open ${shownName(f)}`, target: f.path, kind: 'file', ...(f.ws && (f.kind === 'page' || (f.kind === 'md' && !f.wt)) && { view: { ws: f.ws, path: f.rel, ...(f.wt && { wt: true as const }) } }) }
export function showDone(tab: string) {
  if (cards.delete(tab)) changed()
}
export const cardOf = (tab: string) => cards.get(tab)
