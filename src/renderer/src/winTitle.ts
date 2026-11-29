// this window's title (shared/title.ts: cleaned, 120 at most): document.title (a browser's tab) and, in the app, the
// bridge's title for main to set on this window alone. hide: Recording mode's private names, each put as "Laki"
import { useEffect } from 'react'
import { titleOf } from '../../shared/title'
import { bridge } from './api'

// doc (macOS): the local workspace it shows, its folder as the window's represented file (main's win-title) and its
// uncommitted changes as the close button's dot; none: a page, a host's workspace, Recording mode's private one
export function useWinTitle(text: string, hide: string[] = [], doc?: { path: string; dirty: boolean }) {
  const t = titleOf(text, hide)
  useEffect(() => {
    document.title = t
    bridge?.title?.(t, hide, doc ?? { path: '' })
  }, [t, doc?.path, doc?.dirty])
}
// a workspace as useWinTitle's doc: a local one's folder, whether anything's uncommitted
export const docOf = (ws?: { path: string; host?: string; stat?: { dirty?: number } } | null) => (ws && !ws.host ? { path: ws.path, dirty: (ws.stat?.dirty ?? 0) > 0 } : undefined)
export { hiddenNames, veiledWs } from '../../shared/title' // Recording mode's (pure: test/main-guards.test.ts)
