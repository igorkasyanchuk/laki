import type { WebviewTag } from 'electron'

// Leave or Stay: what Laki's own controls last asked a page to do (Back, Forward, Reload, an address), by its
// webContents id, so a Leave on that page's ask (main's will-prevent-unload) does it again. A page's own navigation (a
// link in it) isn't here: its ask is dropped, the page kept, as before
const tried = new Map<number, { go: () => unknown; at: number }>()
export function navTry<T>(v: WebviewTag, go: () => T): T {
  try {
    tried.set(v.getWebContentsId(), { go, at: Date.now() })
  } catch {} // not attached yet: no page to ask
  return go()
}
// what it tried, the last 3 s; take: once only
export const navTried = (guest: number, take = false) => (t => (t && Date.now() - t.at < 3000 ? (take && tried.delete(guest), t.go) : undefined))(tried.get(guest))
