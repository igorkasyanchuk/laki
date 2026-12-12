// laki show's cards (core.ts tabView reads them), out of core.ts (E3)
import { randomBytes } from 'node:crypto'
import { statSync } from 'node:fs'
import { basename, isAbsolute } from 'node:path'
import type { Card } from '../shared/types.ts'
import { changed, findTab, state } from './core.ts'

// laki show: an agent's card under its tab (Card), one a tab (a newer one replaces it), kept in memory until you close
// it or the tab goes; its buttons only open what they name, and only on your click (App's ShowStrip)
const cards = new Map<string, Card>()
export function show(p: { tab?: unknown; title?: unknown; text?: unknown; open?: unknown }) {
  const tab = findTab(String(p.tab ?? ''))
  const text = String(p.text ?? '').trim().slice(0, 4000)
  const title = String(p.title ?? '').trim().slice(0, 120) || undefined
  const targets = (Array.isArray(p.open) ? p.open : p.open ? [p.open] : []).map(String).slice(0, 4)
  if (!text && !targets.length) throw new Error('usage: laki show "<what to look at>" [--open <folder|file|url>]')
  const open = targets.map(t => {
    if (/^https?:\/\/\S+$/i.test(t)) return { label: `Open ${t.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0]}`, target: t, kind: 'url' as const }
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
  return c
}
export function showDone(tab: string) {
  if (cards.delete(tab)) changed()
}
export const cardOf = (tab: string) => cards.get(tab)
