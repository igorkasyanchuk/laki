// U11: a tree's keys (the sidebar's list, U183: the Files tab): one tab stop, ↑↓ Home End move, → opens or goes in, ← closes
// or goes up, Enter opens, Space picks (the sidebar's: as ⌘-click), ⇧F10 or the Menu key its menu. A button in a row keeps
// its own keys. Which row a key goes to: roving.ts nextRow
import type { KeyboardEvent } from 'react'
import { nextRow } from './roving'

export const ITEM = '[role=treeitem]'
export const rove = (tree: HTMLElement, to: HTMLElement) => {
  for (const x of tree.querySelectorAll<HTMLElement>(`${ITEM}[tabindex="0"]`)) if (x !== to) x.tabIndex = -1
  to.tabIndex = 0
}
// o: the Files tab's own Space, and ⌘Enter
export function treeKey(e: KeyboardEvent<HTMLElement>, o: { space?: (el: HTMLElement) => void; cmdEnter?: (el: HTMLElement) => void } = {}) {
  const el = e.target as HTMLElement
  if (el.getAttribute('role') !== 'treeitem') return
  if (o.cmdEnter && e.key === 'Enter' && e.metaKey && !e.ctrlKey && !e.altKey) return e.preventDefault(), e.stopPropagation(), o.cmdEnter(el)
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>(ITEM)].filter(x => x.offsetParent)
  const open = (x: HTMLElement) => (v => (v === null ? undefined : v === 'true'))(x.getAttribute('aria-expanded'))
  const to = nextRow(items.map(x => ({ level: Number(x.getAttribute('aria-level') ?? 1), open: open(x) })), items.indexOf(el), e.key)
  if (to === 'flip') e.preventDefault(), (el.querySelector<HTMLElement>('.project-chev') ?? el).click()
  else if (to !== undefined) e.preventDefault(), rove(e.currentTarget, items[to]), items[to].focus()
  else if (e.key === 'Enter') e.preventDefault(), el.click()
  else if (e.key === ' ') e.preventDefault(), o.space ? o.space(el) : el.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: el.classList.contains('ws') && !el.classList.contains('ws-new') }))
  else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
    e.preventDefault()
    const r = el.getBoundingClientRect()
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.x + 16, clientY: r.bottom - 4 }))
  }
}
