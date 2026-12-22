// U126: what a click on a terminal, or on the rail, opens (test/term-links.test.ts)
// the rail's button: that kind's last workspace while it's open, else its first in the list's order; none open: none,
// and the main area shows its empty view, never another kind's
export const railPick = <W extends { id: string }, K>(kind: K, live: W[], order: W[], last: string | undefined, kindOf: (w: W) => K): string | undefined => (live.find(w => w.id === last && kindOf(w) === kind) ?? order.find(w => kindOf(w) === kind))?.id
// a web address in a terminal: ⌘-click in the app, as a file's or a link behind words: a plain click only puts the
// keyboard there (an app with the mouse gets it); in a browser elsewhere (a phone) a tap opens it
export const urlOpens = (e: { metaKey: boolean }, desktop: boolean) => e.metaKey || !desktop
