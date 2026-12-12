// ⌘± on a page (E3, out of App.tsx)
import { useEffect, useState } from 'react'
import { type Dialog, settingsOf } from './appCtx'
import { load } from './ui'

const OWN_ZOOMS = [0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] // a page's own ⌘± steps, a browser's
const FIXED_PAGE = '.page-body:has(> :is(.desk-tabs, .desk-grid, .desk-empty, .wf-page))' // pages ⌘± leaves be (styles.css)
// ⌘± on a page: its own size over that, kept per page (laki.pageZooms, by its dialog's kind), as a browser keeps a
// site's; ⌘0 back to 100%
export function usePageZoom(dialog: Dialog, toast: (text: string, undo?: () => void, label?: string, ok?: boolean) => void) {
  const [ownZooms, setOwnZooms] = useState<Record<string, number>>(() => (z => (z && typeof z === 'object' && !Array.isArray(z) ? z : {}))(load<unknown>('laki.pageZooms', {})) as Record<string, number>)
  useEffect(() => void localStorage.setItem('laki.pageZooms', JSON.stringify(ownZooms)), [ownZooms])
  const pageKey = !dialog ? undefined : settingsOf(dialog) ? 'settings' : typeof dialog === 'string' ? dialog : Object.keys(dialog)[0]
  const own = (pageKey && OWN_ZOOMS.includes(ownZooms[pageKey]) && ownZooms[pageKey]) || 1
  const zoomPage = (d: number) => {
    const i = OWN_ZOOMS.indexOf(own)
    const z = d ? OWN_ZOOMS[Math.min(OWN_ZOOMS.length - 1, Math.max(0, i + d))] : 1
    if (!pageKey || z === own) return
    if (document.querySelector(FIXED_PAGE)) return toast('This page keeps its size: its tiles and blocks drag in fixed steps') // styles.css: no zoom there
    setOwnZooms(({ [pageKey]: _, ...rest }) => (z === 1 ? rest : { ...rest, [pageKey]: z }))
    toast(`This page: ${Math.round(z * 100)}%${z === 1 ? '' : ' (⌘0: 100%)'}`, undefined, undefined, true)
  }
  return { pageKey, own, zoomPage }
}
