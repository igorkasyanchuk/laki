// U126: what a click on a terminal, or on the rail, opens (test/term-links.test.ts)
// the rail's button: that kind's last workspace while it's open, else its first in the list's order; none open: none,
// and the main area shows its empty view, never another kind's
export const railPick = <W extends { id: string }, K>(kind: K, live: W[], order: W[], last: string | undefined, kindOf: (w: W) => K): string | undefined => (live.find(w => w.id === last && kindOf(w) === kind) ?? order.find(w => kindOf(w) === kind))?.id
// a web address in a terminal: ⌘-click in the app, as a file's or a link behind words: a plain click only puts the
// keyboard there (an app with the mouse gets it); in a browser elsewhere (a phone) a tap opens it
export const urlOpens = (e: { metaKey: boolean }, desktop: boolean) => e.metaKey || !desktop
// C64: where a ⌘-clicked address goes: Laki's own browser for a page of this Mac's (localhost, *.localhost), when the
// setting says so (⌥: the other way); a sign-in's (redirect_uri) and everything else to your browser
export const localUrl = (uri: string) => {
  try {
    const u = new URL(uri)
    return /^https?:$/.test(u.protocol) && /^(?:localhost|127\.0\.0\.1|\[::1\]|(?:[a-z0-9-]+\.)+localhost)$/i.test(u.hostname) && !/[?&#]redirect_uri=/i.test(uri)
  } catch {
    return false
  }
}
export const linkTo = (uri: string, set: 'out' | 'laki' | undefined, alt: boolean): 'laki' | 'out' => (localUrl(uri) && (set === 'laki') !== alt ? 'laki' : 'out')
// the page that shows it already: the same address, its #part and a last / aside
export const pageOf = <W extends { browser?: string }>(ws: W[], uri: string) => (key => ws.find(w => w.browser !== undefined && key(w.browser) === key(uri)))((s: string) => s.replace(/#.*$/, '').replace(/\/$/, ''))
