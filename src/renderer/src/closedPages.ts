// closed Browsers pages (App.tsx closePage), the newest last: Undo and ⇧⌘T on a Browsers page open the newest again with
// its address, the name you gave it, its color, group and pin
export type ClosedPage = { project: string; url?: string; name?: string; color?: string; group?: string; pinned?: boolean }
export const CLOSED_MAX = 10
export const closedPush = (l: ClosedPage[], p: ClosedPage) => [...l, p].slice(-CLOSED_MAX)
// the one asked for (an Undo's), else the newest; and the list without it
export const closedPop = (l: ClosedPage[], p?: ClosedPage): [ClosedPage | undefined, ClosedPage[]] => (x => [x, l.filter(y => y !== x)])(p && l.includes(p) ? p : p ? undefined : l.at(-1))
